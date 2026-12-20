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
            "model": os.getenv("GROQ_MODEL", "llama-3.1-8b-instant"),
        })
    if os.getenv("GEMINI_API_KEY"):
        providers.append({
            "name": "gemini",
            "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
            "api_key": os.getenv("GEMINI_API_KEY"),
            "model": os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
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

    async def complete_json(self, messages: list[dict]) -> tuple[dict, str]:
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
                    temperature=0.6,
                    response_format={"type": "json_object"},
                )
                content = r.choices[0].message.content or "{}"
                return parse_tutor_json(content), p["name"]
            except OpenAIError as e:  # 429 quota, 5xx, délai dépassé, connexion…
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
