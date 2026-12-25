import json
import logging
import os

from openai import AsyncOpenAI, OpenAIError

log = logging.getLogger("llm")


def build_providers(local_model: str) -> list[dict]:
    providers = []
    if os.getenv("GROQ_API_KEY"):
        providers.append({
            "name": "groq",
            "base_url": "https://api.groq.com/openai/v1",
            "api_key": os.getenv("GROQ_API_KEY"),
            "model": os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b"),
        })
    if os.getenv("GEMINI_API_KEY"):
        providers.append({
            "name": "gemini",
            "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
            "api_key": os.getenv("GEMINI_API_KEY"),
            "model": os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest"),
        })
    providers.append({  # secours local, toujours en dernier
        "name": "local",
        "base_url": os.getenv("OLLAMA_URL", "http://localhost:11434/v1"),
        "api_key": "ollama",
        "model": local_model,
    })
    return providers


class TutorLLM:
    def __init__(self, local_model: str):
        self.providers = build_providers(local_model)
        self.clients = {
            p["name"]: AsyncOpenAI(base_url=p["base_url"], api_key=p["api_key"], timeout=25)
            for p in self.providers
        }

    async def complete_json(self, messages: list[dict], parse=None, temperature: float = 0.6) -> tuple[dict, str]:
        """Essaie chaque fournisseur dans l'ordre. `parse` transforme le texte JSON en dict ;
        s'il lève ValueError (réponse inutilisable), on passe au fournisseur suivant."""
        parse = parse or parse_tutor_json
        last_error = None
        for p in self.providers:
            msgs = messages
            if p["name"] == "local" and msgs and msgs[0]["role"] == "system":
                # Qwen3 : désactive le mode « réflexion », trop lent sur CPU
                msgs = [{**msgs[0], "content": msgs[0]["content"] + "\n/no_think"}, *msgs[1:]]
            try:
                r = await self.clients[p["name"]].chat.completions.create(
                    model=p["model"],
                    messages=msgs,
                    temperature=temperature,
                    response_format={"type": "json_object"},
                )
                content = r.choices[0].message.content or "{}"
                return parse(content), p["name"]
            except (OpenAIError, ValueError) as e:  # 429 quota, 5xx, délai dépassé, connexion, JSON inutilisable…
                log.warning("Fournisseur %s indisponible : %s", p["name"], e)
                last_error = e
        raise RuntimeError(f"Aucun fournisseur LLM disponible : {last_error}")

    async def stream_text(self, messages: list[dict], temperature: float = 0.6):
        """Réponse morceau par morceau : rend des couples (fournisseur, texte).
        Sans `response_format` : en mode JSON, Groq renvoie tout d'un bloc à la fin (le prompt
        demande quand même du JSON, et parse_tutor_json s'accommode d'un texte autour).
        On ne passe au fournisseur suivant qu'avant le premier morceau : après, l'apprenant
        a déjà vu le début de la réponse."""
        last_error = None
        for p in self.providers:
            msgs = messages
            if p["name"] == "local" and msgs and msgs[0]["role"] == "system":
                msgs = [{**msgs[0], "content": msgs[0]["content"] + "\n/no_think"}, *msgs[1:]]
            started = False
            try:
                stream = await self.clients[p["name"]].chat.completions.create(
                    model=p["model"], messages=msgs, temperature=temperature, stream=True,
                )
                async for chunk in stream:
                    delta = chunk.choices[0].delta.content if chunk.choices else None
                    if delta:
                        started = True
                        yield p["name"], delta
                if started:
                    return
                raise ValueError("réponse vide")
            except (OpenAIError, ValueError) as e:
                if started:
                    raise RuntimeError(f"Réponse interrompue ({p['name']}) : {e}") from e
                log.warning("Fournisseur %s indisponible : %s", p["name"], e)
                last_error = e
        raise RuntimeError(f"Aucun fournisseur LLM disponible : {last_error}")


def parse_tutor_json(content: str) -> dict:
    # Les petits modèles ajoutent parfois du texte autour du JSON : on extrait le bloc {...}
    start, end = content.find("{"), content.rfind("}")
    try:
        data = json.loads(content[start:end + 1])
    except (ValueError, json.JSONDecodeError):
        data = {"reply": content.strip(), "corrections": []}
    data.setdefault("reply", "")
    data.setdefault("corrections", [])
    return data


def parse_translations(content: str, expected: int) -> dict:
    """Vérifie la réponse du traducteur : une liste de textes, autant que demandé.
    Lève ValueError sinon (le fournisseur suivant prend alors le relais)."""
    start, end = content.find("{"), content.rfind("}")
    data = json.loads(content[start:end + 1])  # JSONDecodeError hérite de ValueError
    items = data.get("translations") if isinstance(data, dict) else None
    if not isinstance(items, list) or len(items) != expected:
        raise ValueError(f"{expected} traductions attendues")
    return {"translations": [str(t).strip() for t in items]}


def _json_object(content: str) -> dict:
    start, end = content.find("{"), content.rfind("}")
    data = json.loads(content[start:end + 1])  # JSONDecodeError hérite de ValueError
    if not isinstance(data, dict):
        raise ValueError("objet JSON attendu")
    return data


def parse_suggestions(content: str) -> dict:
    """Idées de réponses : [{text, translation}], 1 à 3. ValueError si inutilisable."""
    items = _json_object(content).get("suggestions")
    out = []
    for s in items if isinstance(items, list) else []:
        if isinstance(s, dict) and str(s.get("text") or "").strip():
            out.append({"text": str(s["text"]).strip(), "translation": str(s.get("translation") or "").strip()})
    if not out:
        raise ValueError("aucune suggestion")
    return {"suggestions": out[:3]}


def parse_word(content: str) -> dict:
    """Traduction d'un mot dans sa phrase : {translation, note}. ValueError si inutilisable."""
    data = _json_object(content)
    translation = str(data.get("translation") or "").strip()
    if not translation:
        raise ValueError("traduction manquante")
    return {"translation": translation, "note": str(data.get("note") or "").strip()}


def _norm(text: str) -> str:
    return " ".join(text.lower().replace("’", "'").split())


def parse_summary(content: str, corrections: list[dict], learner_text: str = "") -> dict:
    """Bilan de fin de conversation. Deux vérifications contre les inventions du modèle :
    - les exemples de fautes sont des numéros de corrections, remplacés par les vraies corrections ;
    - chaque point fort cite l'apprenant (« quote ») : il est écarté si la citation n'est pas
      dans ses messages (le modèle prenait sinon des mots de Causette pour ceux de l'apprenant)."""
    data = _json_object(content)
    headline = str(data.get("headline") or "").strip()
    if not headline:
        raise ValueError("bilan sans phrase d'ensemble")

    mistakes = []
    for m in data.get("mistakes") if isinstance(data.get("mistakes"), list) else []:
        if not isinstance(m, dict) or not str(m.get("pattern") or "").strip():
            continue
        idx = [i for i in (m.get("examples") or []) if isinstance(i, int) and 0 <= i < len(corrections)]
        examples = [{"original": corrections[i]["original"], "corrected": corrections[i]["corrected"]} for i in dict.fromkeys(idx)][:3]
        mistakes.append({"pattern": str(m["pattern"]).strip(), "explanation": str(m.get("explanation") or "").strip(), "examples": examples})
    vocabulary = []
    for v in data.get("vocabulary") if isinstance(data.get("vocabulary"), list) else []:
        if isinstance(v, dict) and str(v.get("word") or "").strip():
            vocabulary.append({"word": str(v["word"]).strip(), "translation": str(v.get("translation") or "").strip()})
    learner = _norm(learner_text)
    strengths = []
    for s in data.get("strengths") if isinstance(data.get("strengths"), list) else []:
        if isinstance(s, dict):
            text, quote = str(s.get("text") or "").strip(), _norm(str(s.get("quote") or "")).strip(" .,!?\"'")
            if text and quote and quote in learner:
                strengths.append({"text": text, "quote": str(s["quote"]).strip().strip(".,!?\"'")})
    return {
        "headline": headline,
        "strengths": strengths[:3],
        "mistakes": mistakes[:4] if corrections else [],
        "vocabulary": vocabulary[:6],
        "tip": str(data.get("tip") or "").strip(),
    }
