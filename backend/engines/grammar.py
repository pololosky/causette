import logging
import os
import time

import httpx

log = logging.getLogger("grammar")

LT_URL = os.getenv("LANGUAGETOOL_URL", "http://localhost:8010")
LT_LANG = {"fr": "fr", "en": "en-US"}  # "en-US" active aussi l'orthographe
# LanguageTool absent (pas lancé en local) : sous Windows, chaque tentative de connexion
# refusée coûtait ~2,5 s à chaque message. On note son absence et on ne réessaie qu'après ce délai.
RETRY_AFTER_S = 60
_down_until = 0.0


async def grammar_hints(text: str, lang: str, max_hints: int = 6) -> list[dict]:
    global _down_until
    if time.monotonic() < _down_until:
        return []
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8, connect=1)) as c:
            r = await c.post(f"{LT_URL}/v2/check", data={"text": text, "language": LT_LANG[lang]})
            r.raise_for_status()
    except httpx.TransportError as e:  # connexion refusée, délai dépassé…
        log.warning("LanguageTool injoignable (%s) : le LLM corrige seul, nouvel essai dans %d s", type(e).__name__, RETRY_AFTER_S)
        _down_until = time.monotonic() + RETRY_AFTER_S
        return []
    except httpx.HTTPError:
        return []  # réponse en erreur pour ce texte : le LLM corrige seul
    _down_until = 0.0
    hints = []
    for m in r.json().get("matches", [])[:max_hints]:
        hints.append({
            "text": text[m["offset"]: m["offset"] + m["length"]],
            "message": m["message"],
            "suggestions": [x["value"] for x in m.get("replacements", [])[:3]],
        })
    return hints
