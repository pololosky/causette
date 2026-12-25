import asyncio
import json
import logging
import os
from functools import lru_cache
from typing import Literal

from dotenv import load_dotenv

load_dotenv()  # avant les imports qui lisent l'environnement (auth.py)

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.concurrency import run_in_threadpool

from auth import require_token
from engines.grammar import grammar_hints
from engines.llm import TutorLLM, parse_suggestions, parse_summary, parse_translations, parse_tutor_json, parse_word
from engines.streaming import ReplyExtractor, SentenceSplitter, split_sentences
from engines.stt import clip_b64, doubtful_words
from hardware import load_profile
from scenarios import SCENARIOS, Scenario, clean_mission
from prompts import (
    suggestion_system_prompt,
    summary_system_prompt,
    translation_system_prompt,
    tutor_system_prompt,
    word_system_prompt,
)

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("causette")

MAX_MESSAGE_CHARS = 1000
MAX_AUDIO_BYTES = 10 * 1024 * 1024
# Mémoire du tuteur : nombre de derniers messages (user + assistant) envoyés au LLM.
# 20 messages = 10 échanges. Plus = meilleure mémoire, mais plus de jetons consommés sur les quotas.
MAX_HISTORY_MESSAGES = 20
# Au-delà, la requête est refusée (protège le serveur contre des historiques énormes)
MAX_HISTORY_RECEIVED = 60
# Prononciation : un mot dont la confiance Whisper est sous ce seuil est signalé (0–1).
# Plus haut = plus de mots signalés. Voir backend/README.md pour le réglage.
PRONUNCIATION_THRESHOLD = float(os.getenv("PRONUNCIATION_THRESHOLD", "0.6"))
MAX_PRONUNCIATION_WORDS = 3
# Traduction à la demande de la transcription (mode oral) : un seul appel pour tout le lot
MAX_TRANSLATE_TEXTS = 40

Lang = Literal["fr", "en"]
Level = Literal["A1", "A2", "B1", "B2", "C1"]

profile_name, profile = load_profile()
llm = TutorLLM(local_model=profile["local_llm"])
# TTS_ENGINE (kokoro | piper) dans .env remplace le moteur de voix du profil, sans toucher au reste
tts_engine = (os.getenv("TTS_ENGINE") or profile["tts_engine"]).strip().lower()


# Whisper et le TTS sont lourds : chargés au premier usage, pour que la phase 1
# (texte seul) démarre sans eux.
@lru_cache(maxsize=1)
def get_stt():
    from engines.stt import SpeechToText
    return SpeechToText(profile["whisper_model"], profile["whisper_device"], profile["whisper_compute"])


@lru_cache(maxsize=1)
def get_tts():
    from engines.tts import build_tts
    return build_tts(tts_engine)  # bascule seule sur l'autre moteur en cas d'échec


def synthesize(text: str, lang: str, speed: float = 1.0) -> str | None:
    if not text:
        return None
    try:
        return get_tts().synthesize_b64(text, lang, speed)
    except Exception:  # la voix est un bonus : on renvoie quand même le texte
        log.exception("Échec de la synthèse vocale")
        return None


# Une synthèse à la fois : le moteur de voix n'est pas prévu pour plusieurs fils en même temps,
# et le processeur est de toute façon partagé (en streaming, phrases et mots s'enchaînent ici).
_tts_lock = asyncio.Lock()


async def synthesize_async(text: str, lang: str, speed: float = 1.0) -> str | None:
    async with _tts_lock:
        return await run_in_threadpool(synthesize, text, lang, speed)


limiter = Limiter(key_func=get_remote_address)
app = FastAPI(title="Causette API")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


class HistoryMsg(BaseModel):
    role: Literal["user", "assistant"]  # jamais "system" venant du client
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    native_lang: Lang
    target_lang: Lang
    level: Level = "A2"
    message: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)
    history: list[HistoryMsg] = Field(default=[], max_length=MAX_HISTORY_RECEIVED)
    want_audio: bool = False
    scenario: Scenario = "free"  # mise en situation (scenarios.py) ; inconnue = 422
    mission_done: list[str] = Field(default=[], max_length=10)  # étapes déjà faites (identifiants de scenarios.py)


class TranslateRequest(BaseModel):
    source_lang: Lang
    target_lang: Lang
    texts: list[str] = Field(min_length=1, max_length=MAX_TRANSLATE_TEXTS)


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)
    lang: Lang
    speed: float = Field(default=1.0, ge=0.5, le=1.5)  # 0,75 = « plus lentement »


class SuggestRequest(BaseModel):
    native_lang: Lang
    target_lang: Lang
    level: Level = "A2"
    history: list[HistoryMsg] = Field(min_length=1, max_length=MAX_HISTORY_RECEIVED)
    scenario: Scenario = "free"


class WordRequest(BaseModel):
    word: str = Field(min_length=1, max_length=60)
    sentence: str = Field(default="", max_length=MAX_MESSAGE_CHARS)
    source_lang: Lang
    target_lang: Lang


class SummaryCorrection(BaseModel):
    original: str = Field(max_length=500)
    corrected: str = Field(max_length=500)
    explanation: str = Field(default="", max_length=1000)


class SummaryRequest(BaseModel):
    native_lang: Lang
    target_lang: Lang
    level: Level = "A2"
    mode: Literal["writing", "speaking"]
    messages: list[HistoryMsg] = Field(min_length=2, max_length=MAX_HISTORY_RECEIVED)
    corrections: list[SummaryCorrection] = Field(default=[], max_length=60)
    mispronounced: list[str] = Field(default=[], max_length=30)
    scenario: Scenario = "free"


def parse_history(raw: str) -> list[dict]:
    try:
        data = json.loads(raw)
        if not isinstance(data, list) or len(data) > MAX_HISTORY_RECEIVED:
            raise ValueError
        items = [HistoryMsg.model_validate(m) for m in data]
    except (ValueError, TypeError):
        raise HTTPException(422, "Historique invalide")
    return [m.model_dump() for m in items]


def parse_mission(raw: str) -> list[str]:
    """Étapes déjà faites, reçues en JSON dans un formulaire (mode oral). Invalide = aucune."""
    try:
        data = json.loads(raw)
    except ValueError:
        return []
    return [str(x)[:30] for x in data[:10]] if isinstance(data, list) else []


def mission_after(scenario: str, before: list[str], result: dict) -> list[str] | None:
    """Étapes faites après ce tour : celles d'avant + celles que le tuteur coche (jamais décochées).
    None hors mise en situation."""
    if scenario not in SCENARIOS:
        return None
    return clean_mission(scenario, list(before) + (result.get("mission") if isinstance(result.get("mission"), list) else []))


def check_langs(native: str, target: str):
    if native == target:
        raise HTTPException(422, "La langue maternelle et la langue apprise doivent être différentes")


def tutor_messages(native, target, level, message, history, input_mode, hints=None, doubtful=None, scenario="free",
                   mission_done=()) -> list[dict]:
    check_langs(native, target)
    messages = [{"role": "system", "content": tutor_system_prompt(native, target, level, input_mode, scenario, list(mission_done))}]
    # Seuls les derniers messages (économise les jetons). Les anciennes réponses de Causette sont
    # remises au format JSON attendu : en texte simple, le modèle finit par les imiter et ne
    # renvoie plus de JSON (Groq refusait alors 3 réponses sur 5 avec un long historique).
    for m in history[-MAX_HISTORY_MESSAGES:]:
        if m["role"] == "assistant":
            m = {"role": "assistant", "content": json.dumps({"reply": m["content"]}, ensure_ascii=False)}
        messages.append(m)
    user_content = message
    if hints:
        user_content += f"\n\n[Grammar checker hints: {json.dumps(hints, ensure_ascii=False)}]"
    if doubtful:
        user_content += f"\n\n[Words the speech recognizer was unsure about (probably mispronounced): {json.dumps(doubtful, ensure_ascii=False)}]"
    user_content += "\n\n[Answer with the JSON object only.]"
    messages.append({"role": "user", "content": user_content})
    return messages


async def run_tutor(native, target, level, message, history, input_mode, hints=None, doubtful=None, scenario="free",
                    mission_done=()):
    messages = tutor_messages(native, target, level, message, history, input_mode, hints, doubtful, scenario, mission_done)
    try:
        return await llm.complete_json(messages)
    except RuntimeError as e:
        log.error("%s", e)
        raise HTTPException(503, "Le tuteur est momentanément indisponible")


async def build_pronunciation(raw_tips, doubtful, tr, target: str) -> list[dict]:
    """Mots probablement mal prononcés : mot voulu (deviné par le tuteur), astuce,
    extrait dit par l'apprenant et bonne prononciation par Causette."""
    # Réponse du tuteur pour chaque mot douteux, retrouvée par le mot entendu
    tips = {}
    for p in raw_tips if isinstance(raw_tips, list) else []:
        if isinstance(p, dict):
            tips[str(p.get("heard") or p.get("word") or "").strip().lower()] = p
    if isinstance(raw_tips, list):
        # Le tuteur n'a gardé que les mots dont il a pu deviner la bonne forme : les autres étaient
        # corrects (ex. « The » en début de phrase) ou trop déformés pour proposer un mot fiable.
        doubtful = [w for w in doubtful if w.word.lower() in tips]
    # (liste absente = réponse mal formée : on garde les mots douteux, sans astuce)
    pronunciation = []
    for w in doubtful:
        tip = tips.get(w.word.lower(), {})
        # Mot que l'apprenant voulait dire (deviné par le tuteur) : c'est lui qu'on fait prononcer
        intended = str(tip.get("word") or w.word).strip()[:40] or w.word
        pronunciation.append({
            "word": intended,
            "heard": w.word,  # ce que la reconnaissance vocale a compris
            "confidence": round(w.probability, 2),
            "phonetic": str(tip.get("phonetic", "")),
            "tip": str(tip.get("tip", "")),
            "user_audio_b64": clip_b64(tr.audio, w.start, w.end),                          # le mot tel que dit
            "correct_audio_b64": await synthesize_async(intended, target),  # le mot bien dit
        })
    return pronunciation


@app.get("/health")
def health():
    return {"status": "ok", "profile": profile_name, "tts": tts_engine}


@app.post("/api/chat")
@limiter.limit("20/minute")
async def chat(request: Request, req: ChatRequest, _=Depends(require_token)):
    hints = await grammar_hints(req.message, req.target_lang)
    history = [m.model_dump() for m in req.history]
    data, provider = await run_tutor(req.native_lang, req.target_lang, req.level,
                                     req.message, history, "text", hints, scenario=req.scenario,
                                     mission_done=req.mission_done)
    data.pop("pronunciation", None)  # la prononciation n'a de sens qu'à l'oral
    data["mission_done"] = mission_after(req.scenario, req.mission_done, data)
    data.pop("mission", None)
    audio_b64 = await synthesize_async(data["reply"], req.target_lang) if req.want_audio else None
    return {"transcript": None, **data, "pronunciation": [], "audio_b64": audio_b64, "provider": provider}


async def ask_llm(messages: list[dict], parse, what: str, temperature: float = 0.6) -> dict:
    try:
        data, provider = await llm.complete_json(messages, parse=parse, temperature=temperature)
    except RuntimeError as e:
        log.error("%s", e)
        raise HTTPException(503, f"{what} est momentanément indisponible")
    return {**data, "provider": provider}


@app.post("/api/tts")
@limiter.limit("40/minute")
async def tts(request: Request, req: TTSRequest, _=Depends(require_token)):
    """Voix seule : message d'accueil, réécoute (normale ou lente), mot touché dans la transcription."""
    audio_b64 = await synthesize_async(req.text.strip(), req.lang, req.speed)
    if audio_b64 is None:
        raise HTTPException(503, "La synthèse vocale est momentanément indisponible")
    return {"audio_b64": audio_b64}


@app.post("/api/suggest")
@limiter.limit("20/minute")
async def suggest(request: Request, req: SuggestRequest, _=Depends(require_token)):
    """Bouton « Aide-moi » : 3 idées de réponse au dernier message de Causette."""
    if req.native_lang == req.target_lang:
        raise HTTPException(422, "Les deux langues doivent être différentes")
    convo = "\n".join(
        f"{'Tutor' if m.role == 'assistant' else 'Learner'}: {m.content}" for m in req.history[-MAX_HISTORY_MESSAGES:]
    )
    messages = [
        {"role": "system", "content": suggestion_system_prompt(req.native_lang, req.target_lang, req.level, req.scenario)},
        {"role": "user", "content": f"Conversation:\n{convo}\n\n[Answer with the JSON object only.]"},
    ]
    return await ask_llm(messages, parse_suggestions, "L'aide", temperature=0.6)


@app.post("/api/word")
@limiter.limit("40/minute")
async def word(request: Request, req: WordRequest, _=Depends(require_token)):
    """Mot touché dans la transcription : sa traduction dans le contexte de la phrase."""
    if req.source_lang == req.target_lang:
        raise HTTPException(422, "Les deux langues doivent être différentes")
    payload = {"word": req.word.strip(), "sentence": req.sentence.strip()}
    messages = [
        {"role": "system", "content": word_system_prompt(req.source_lang, req.target_lang)},
        {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
    ]
    return await ask_llm(messages, parse_word, "Le dictionnaire", temperature=0.2)


@app.post("/api/summary")
@limiter.limit("10/minute")
async def summary(request: Request, req: SummaryRequest, _=Depends(require_token)):
    """Bilan de fin de conversation : fautes qui reviennent, vocabulaire, points forts, conseil."""
    if req.native_lang == req.target_lang:
        raise HTTPException(422, "Les deux langues doivent être différentes")
    if not any(m.role == "user" for m in req.messages):
        raise HTTPException(422, "Aucun message de l'apprenant à analyser")
    convo = "\n".join(f"{'Tutor' if m.role == 'assistant' else 'Learner'}: {m.content}" for m in req.messages)
    corrections = [c.model_dump() for c in req.corrections]
    numbered = "\n".join(f"{i}. {c['original']} -> {c['corrected']} ({c['explanation']})" for i, c in enumerate(corrections)) or "(none)"
    words = ", ".join(w.strip() for w in req.mispronounced if w.strip()) or "(none)"
    # Liste à part : sans elle, le modèle prenait des mots de Causette pour des points forts de l'apprenant
    learner = "\n".join(f"- {m.content}" for m in req.messages if m.role == "user")
    messages = [
        {"role": "system", "content": summary_system_prompt(req.native_lang, req.target_lang, req.level, req.mode, req.scenario)},
        {"role": "user", "content": f"Conversation:\n{convo}\n\nLearner's messages only (use them for strengths):\n{learner}\n\nCorrections:\n{numbered}\n\nMispronounced words: {words}\n\n[Answer with the JSON object only.]"},
    ]
    learner_text = " ".join(m.content for m in req.messages if m.role == "user")
    return await ask_llm(messages, lambda c: parse_summary(c, corrections, learner_text), "Le bilan", temperature=0.4)


@app.post("/api/translate")
@limiter.limit("20/minute")
async def translate(request: Request, req: TranslateRequest, _=Depends(require_token)):
    if req.source_lang == req.target_lang:
        raise HTTPException(422, "Les deux langues doivent être différentes")
    if any(len(t) > 4000 for t in req.texts):
        raise HTTPException(422, "Texte trop long")
    texts = [t.strip() for t in req.texts]
    messages = [
        {"role": "system", "content": translation_system_prompt(req.source_lang, req.target_lang)},
        {"role": "user", "content": json.dumps({"texts": texts}, ensure_ascii=False)},
    ]
    try:
        data, provider = await llm.complete_json(
            messages, parse=lambda c: parse_translations(c, len(texts)), temperature=0.2)
    except RuntimeError as e:
        log.error("%s", e)
        raise HTTPException(503, "La traduction est momentanément indisponible")
    return {**data, "provider": provider}


@app.post("/api/voice")
@limiter.limit("20/minute")
async def voice(
    request: Request,
    audio: UploadFile = File(...),
    native_lang: Lang = Form(...),
    target_lang: Lang = Form(...),
    level: Level = Form("A2"),
    history: str = Form("[]"),
    scenario: Scenario = Form("free"),
    mission_done: str = Form("[]"),
    _=Depends(require_token),
):
    data = await audio.read()
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Audio trop long")
    hist = parse_history(history)
    done_before = parse_mission(mission_done)
    # Whisper est lourd et bloquant : on l'exécute dans un thread pour ne pas bloquer le serveur
    tr = await run_in_threadpool(lambda: get_stt().transcribe(data, target_lang))
    if not tr.text:
        return {"transcript": "", "reply": "", "corrections": [], "pronunciation": [], "audio_b64": None, "provider": None}
    transcript = tr.text[:MAX_MESSAGE_CHARS]
    # Mots dont Whisper est peu sûr : probablement mal prononcés
    doubtful = doubtful_words(tr.words, PRONUNCIATION_THRESHOLD, MAX_PRONUNCIATION_WORDS)
    hints = await grammar_hints(transcript, target_lang)
    result, provider = await run_tutor(native_lang, target_lang, level, transcript, hist, "voice", hints,
                                       doubtful=[w.word for w in doubtful], scenario=scenario, mission_done=done_before)
    result["mission_done"] = mission_after(scenario, done_before, result)
    result.pop("mission", None)
    pronunciation = await build_pronunciation(result.pop("pronunciation", None), doubtful, tr, target_lang)
    audio_b64 = await synthesize_async(result["reply"], target_lang)
    return {"transcript": transcript, **result, "pronunciation": pronunciation, "audio_b64": audio_b64, "provider": provider}


# --- Streaming : réponse affichée pendant qu'elle s'écrit, puis dite phrase par phrase -------------
# Réponse en NDJSON (un objet JSON par ligne), dans cet ordre :
#   transcript (oral)  → reply_delta… (texte au fil de l'eau) → reply (texte final, fait foi)
#   → corrections → mission (mise en situation) → audio… (une phrase chacun, dans l'ordre ; dès qu'elles sont prêtes, donc
#   souvent avant « reply ») → audio_end → pronunciation (oral) → done   — ou error à tout moment.
# Les routes sans streaming (/api/chat, /api/voice) restent disponibles.

NDJSON_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}  # pas de mise en tampon par un proxy


def ndjson(event: dict) -> str:
    return json.dumps(event, ensure_ascii=False) + "\n"


async def stream_turn(native, target, level, message, history, input_mode, scenario,
                      want_audio: bool, doubtful=(), tr=None, mission_done=()):
    """Un tour de conversation en streaming : rend les lignes NDJSON décrites ci-dessus."""
    events: asyncio.Queue = asyncio.Queue()

    async def produce():
        sentences: asyncio.Queue = asyncio.Queue()

        async def speak_sentences():
            # Les phrases sont dites dans l'ordre ; la suivante se prépare pendant que le navigateur
            # joue la précédente (la synthèse va environ deux fois plus vite que la lecture).
            index = 0
            while (text := await sentences.get()) is not None:
                b64 = await synthesize_async(text, target)
                await events.put({"type": "audio", "index": index, "text": text, "audio_b64": b64})
                index += 1

        speaker = asyncio.create_task(speak_sentences()) if want_audio else None
        try:
            hints = await grammar_hints(message, target)
            messages = tutor_messages(native, target, level, message, history, input_mode, hints,
                                      [w.word for w in doubtful], scenario, mission_done)
            extractor, splitter = ReplyExtractor(), SentenceSplitter()
            content, provider = "", None
            async for provider, chunk in llm.stream_text(messages):
                content += chunk
                piece = extractor.feed(chunk)
                if piece:
                    await events.put({"type": "reply_delta", "text": piece})
                    if speaker:
                        for sentence in splitter.feed(piece):
                            sentences.put_nowait(sentence)
            result = parse_tutor_json(content)
            reply = str(result.get("reply") or "").strip()
            if speaker:
                # Pas de JSON reconnu pendant le streaming : la réponse finale est dite d'un coup
                rest = splitter.flush() if extractor.text.strip() else split_sentences(reply)
                for sentence in rest:
                    sentences.put_nowait(sentence)
                sentences.put_nowait(None)
            await events.put({"type": "reply", "text": reply})
            corrections = result.get("corrections")
            await events.put({"type": "corrections", "corrections": corrections if isinstance(corrections, list) else []})
            mission = mission_after(scenario, list(mission_done), result)
            if mission is not None:
                await events.put({"type": "mission", "done": mission})  # étapes faites, toutes depuis le début
            if speaker:
                await speaker  # la réponse d'abord, les mots à reprononcer ensuite
                await events.put({"type": "audio_end"})  # plus aucune phrase à venir
            if input_mode == "voice":
                pronunciation = await build_pronunciation(result.get("pronunciation"), list(doubtful), tr, target)
                await events.put({"type": "pronunciation", "pronunciation": pronunciation})
            await events.put({"type": "done", "provider": provider})
        except RuntimeError as e:  # aucun fournisseur, ou réponse coupée en cours de route
            log.error("%s", e)
            await events.put({"type": "error", "message": "Le tuteur est momentanément indisponible"})
        except Exception:
            log.exception("Erreur pendant le streaming")
            await events.put({"type": "error", "message": "Erreur inattendue du serveur"})
        finally:
            if speaker and not speaker.done():
                speaker.cancel()
            await events.put(None)

    task = asyncio.create_task(produce())
    try:
        while (event := await events.get()) is not None:
            yield ndjson(event)
    finally:
        task.cancel()  # le navigateur a coupé (bouton « Annuler », page fermée) : on arrête tout


@app.post("/api/chat/stream")
@limiter.limit("20/minute")
async def chat_stream(request: Request, req: ChatRequest, _=Depends(require_token)):
    """Comme /api/chat, en streaming. Avec want_audio, la réponse est aussi dite phrase par phrase."""
    check_langs(req.native_lang, req.target_lang)
    history = [m.model_dump() for m in req.history]
    lines = stream_turn(req.native_lang, req.target_lang, req.level, req.message, history, "text",
                        req.scenario, req.want_audio, mission_done=req.mission_done)
    return StreamingResponse(lines, media_type="application/x-ndjson", headers=NDJSON_HEADERS)


@app.post("/api/voice/stream")
@limiter.limit("20/minute")
async def voice_stream(
    request: Request,
    audio: UploadFile = File(...),
    native_lang: Lang = Form(...),
    target_lang: Lang = Form(...),
    level: Level = Form("A2"),
    history: str = Form("[]"),
    scenario: Scenario = Form("free"),
    mission_done: str = Form("[]"),
    _=Depends(require_token),
):
    """Comme /api/voice, en streaming : la transcription arrive d'abord, puis la réponse."""
    check_langs(native_lang, target_lang)
    data = await audio.read()
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Audio trop long")
    hist = parse_history(history)

    async def lines():
        try:
            tr = await run_in_threadpool(lambda: get_stt().transcribe(data, target_lang))
        except Exception:
            log.exception("Échec de la transcription")
            yield ndjson({"type": "error", "message": "La transcription a échoué"})
            return
        transcript = (tr.text or "")[:MAX_MESSAGE_CHARS]
        yield ndjson({"type": "transcript", "text": transcript})
        if not transcript:
            yield ndjson({"type": "done", "provider": None})
            return
        doubtful = doubtful_words(tr.words, PRONUNCIATION_THRESHOLD, MAX_PRONUNCIATION_WORDS)
        async for line in stream_turn(native_lang, target_lang, level, transcript, hist, "voice",
                                      scenario, True, doubtful, tr, parse_mission(mission_done)):
            yield line

    return StreamingResponse(lines(), media_type="application/x-ndjson", headers=NDJSON_HEADERS)
