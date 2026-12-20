import os

import httpx

LT_URL = os.getenv("LANGUAGETOOL_URL", "http://localhost:8010")
LT_LANG = {"fr": "fr", "en": "en-US"}  # "en-US" active aussi l'orthographe


async def grammar_hints(text: str, lang: str, max_hints: int = 6) -> list[dict]:
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.post(f"{LT_URL}/v2/check", data={"text": text, "language": LT_LANG[lang]})
            r.raise_for_status()
    except httpx.HTTPError:
        return []  # si LanguageTool est indisponible, le LLM corrige seul
    hints = []
    for m in r.json().get("matches", [])[:max_hints]:
        hints.append({
            "text": text[m["offset"]: m["offset"] + m["length"]],
            "message": m["message"],
            "suggestions": [x["value"] for x in m.get("replacements", [])[:3]],
        })
    return hints
