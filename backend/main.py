import json
import logging
import os
from functools import lru_cache
from typing import Literal

from dotenv import load_dotenv

load_dotenv()  # avant les imports qui lisent l'environnement (auth.py)

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.concurrency import run_in_threadpool

from auth import require_token
from engines.grammar import grammar_hints
from engines.llm import TutorLLM
from hardware import load_profile
from prompts import tutor_system_prompt

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("causette")

MAX_MESSAGE_CHARS = 1000
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_HISTORY_TURNS = 10

Lang = Literal["fr", "en"]
Level = Literal["A1", "A2", "B1", "B2", "C1"]

profile_name, profile = load_profile()
llm = TutorLLM(local_model=profile["local_llm"])


# Whisper et le TTS sont lourds : chargés au premier usage, pour que la phase 1
# (texte seul) démarre sans eux.
@lru_cache(maxsize=1)
def get_stt():
    from engines.stt import SpeechToText
    return SpeechToText(profile["whisper_model"], profile["whisper_device"], profile["whisper_compute"])


@lru_cache(maxsize=1)
def get_tts():
    from engines.tts import build_tts
    return build_tts(profile["tts_engine"])


def synthesize(text: str, lang: str) -> str | None:
    if not text:
        return None
    try:
        return get_tts().synthesize_b64(text, lang)
    except Exception:  # la voix est un bonus : on renvoie quand même le texte
        log.exception("Échec de la synthèse vocale")
        return None


limiter = Limiter(key_func=get_remote_address)
app = FastAPI(title="Causette API")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()],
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
    history: list[HistoryMsg] = []
    want_audio: bool = False


def parse_history(raw: str) -> list[dict]:
    try:
        items = [HistoryMsg.model_validate(m) for m in json.loads(raw)]
    except (ValueError, TypeError):
        raise HTTPException(422, "Historique invalide")
    return [m.model_dump() for m in items]


async def run_tutor(native, target, level, message, history, input_mode, hints=None):
    if native == target:
        raise HTTPException(422, "La langue maternelle et la langue apprise doivent être différentes")
    messages = [{"role": "system", "content": tutor_system_prompt(native, target, level, input_mode)}]
    messages += history[-MAX_HISTORY_TURNS:]  # on limite l'historique pour économiser les tokens
    user_content = message
    if hints:
        user_content += f"\n\n[Grammar checker hints: {json.dumps(hints, ensure_ascii=False)}]"
    messages.append({"role": "user", "content": user_content})
    try:
        return await llm.complete_json(messages)
    except RuntimeError as e:
        log.error("%s", e)
        raise HTTPException(503, "Le tuteur est momentanément indisponible")


@app.get("/health")
def health():
    return {"status": "ok", "profile": profile_name}


@app.post("/api/chat")
@limiter.limit("20/minute")
async def chat(request: Request, req: ChatRequest, _=Depends(require_token)):
    hints = await grammar_hints(req.message, req.target_lang)
    history = [m.model_dump() for m in req.history]
    data, provider = await run_tutor(req.native_lang, req.target_lang, req.level,
                                     req.message, history, "text", hints)
    audio_b64 = await run_in_threadpool(synthesize, data["reply"], req.target_lang) if req.want_audio else None
    return {"transcript": None, **data, "audio_b64": audio_b64, "provider": provider}


@app.post("/api/voice")
@limiter.limit("20/minute")
async def voice(
    request: Request,
    audio: UploadFile = File(...),
    native_lang: Lang = Form(...),
    target_lang: Lang = Form(...),
    level: Level = Form("A2"),
    history: str = Form("[]"),
    _=Depends(require_token),
):
    data = await audio.read()
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Audio trop long")
    hist = parse_history(history)
    # Whisper est lourd et bloquant : on l'exécute dans un thread pour ne pas bloquer le serveur
    transcript = await run_in_threadpool(lambda: get_stt().transcribe(data, target_lang))
    if not transcript:
        return {"transcript": "", "reply": "", "corrections": [], "audio_b64": None, "provider": None}
    transcript = transcript[:MAX_MESSAGE_CHARS]
    hints = await grammar_hints(transcript, target_lang)
    result, provider = await run_tutor(native_lang, target_lang, level, transcript, hist, "voice", hints)
    audio_b64 = await run_in_threadpool(synthesize, result["reply"], target_lang)
    return {"transcript": transcript, **result, "audio_b64": audio_b64, "provider": provider}


# Phase 6 : WS /ws/conversation (streaming) — voir documentation, section 7.
