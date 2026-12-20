# Causette : documentation complète du projet

> Application de conversation **orale et écrite** pour apprendre une langue, avec **correction des erreurs**.
> Version 1 : **français ⇄ anglais**.
> Architecture **hybride** : modèles vocaux auto-hébergés + LLM via API gratuite (avec modèle local de secours).

---

## Le nom : Causette

**Causette** vient de l'expression française *« faire la causette »* : bavarder tranquillement, de façon détendue et amicale. C'est exactement l'esprit de l'app : apprendre une langue en discutant, sans pression, avec un partenaire qui corrige gentiment.

| Élément | Valeur |
|---|---|
| Nom de l'app | **Causette** |
| Slogan (proposition) | *On fait la causette ?* / *Let's have a chat!* |
| Dossier / dépôt Git | `causette` |
| Front (Vercel) | `https://causette.vercel.app` |
| Back (Oracle + DuckDNS) | `https://causette-api.duckdns.org` |
| Ton du tuteur | Chaleureux, curieux, encourageant, jamais moqueur |

> ✅ Avant de lancer publiquement, vérifie que le nom est disponible : nom de domaine (`causette.app`, `causette.fr`…), Play Store / App Store et marques déposées.

Le tuteur se présente lui-même comme « Causette » : c'est défini dans le prompt système (`prompts.py`, phase 1).

---

## Sommaire

0. [Le nom : Causette](#le-nom--causette)
1. [Objectifs et fonctionnalités](#1-objectifs-et-fonctionnalités)
2. [Architecture générale](#2-architecture-générale)
3. [Stack technique](#3-stack-technique)
4. [Communication entre les plateformes](#4-communication-entre-les-plateformes)
5. [Structure du projet](#5-structure-du-projet)
6. [Contrat d'API (back ⇄ front)](#6-contrat-dapi-back--front)
7. [Étapes de développement](#7-étapes-de-développement)
8. [Hébergement : back sur Oracle Cloud](#8-hébergement--back-sur-oracle-cloud)
9. [Hébergement : front sur Vercel](#9-hébergement--front-sur-vercel)
10. [Variables d'environnement](#10-variables-denvironnement)
11. [Sécurité](#11-sécurité)
12. [Coûts et limites des offres gratuites](#12-coûts-et-limites-des-offres-gratuites)
13. [Dépannage](#13-dépannage)
14. [Feuille de route](#14-feuille-de-route)

---

## 1. Objectifs et fonctionnalités

### Ce que fait l'app (V1)

- L'utilisateur choisit sa **langue maternelle** et la **langue à apprendre** (FR ou EN).
- Il peut **parler** (micro) ou **écrire** dans la langue apprise.
- L'IA :
  - **répond** dans la langue apprise, comme dans une vraie conversation (1 à 3 phrases et une question de relance) ;
  - **corrige** les erreurs du message de l'utilisateur (grammaire, vocabulaire, conjugaison, ordre des mots) ;
  - **explique** chaque correction **dans la langue maternelle** ;
  - **lit sa réponse à voix haute**.

### Ce que la V1 ne fait pas (encore)

- Évaluer la **prononciation** : Whisper « devine » le bon mot même si la prononciation est approximative.
- Gérer des comptes utilisateurs et suivre la progression (prévu en phase 11).

---

## 2. Architecture générale

```
                         ┌──────────────────────────────┐
                         │   Navigateur de l'utilisateur │
                         │   (interface Next.js)         │
                         └──────┬────────────────┬──────┘
               1. page web +     │                │ 3. requêtes API (HTTPS / WSS)
               2. jeton d'accès  │                │    texte, audio, jeton
                                 ▼                ▼
        ┌─────────────────────────────┐   ┌────────────────────────────────────────┐
        │  VERCEL (gratuit)            │   │  ORACLE CLOUD Always Free (ARM)         │
        │  Next.js                     │   │  2 OCPU / 12 Go RAM, Ubuntu + Docker    │
        │  - pages / interface         │   │                                         │
        │  - /api/token (émet un JWT)  │   │  ┌─────────┐    ┌────────────────────┐  │
        └─────────────────────────────┘   │  │  Caddy  │──▶│  Backend FastAPI     │  │
                                          │  │ (HTTPS) │    │  - Whisper (STT)    │  │
                                          │  └─────────┘    │  - Kokoro/Piper(TTS)│  │
                                          │                 │  - logique tuteur   │  │
                                          │                 └──┬──────┬───────────┘  │
                                          │                    │      │              │
                                          │        ┌───────────▼┐  ┌──▼──────────┐   │
                                          │        │LanguageTool│  │ Ollama      │   │
                                          │        │(grammaire) │  │ (LLM secours)│  │
                                          │        └────────────┘  └─────────────┘   │
                                          └───────────────────┬────────────────────┘
                                                              │ 4. appels LLM (HTTPS)
                                                              ▼
                                          ┌────────────────────────────────────────┐
                                          │  API LLM gratuites : Groq → Gemini      │
                                          │  (si quota épuisé → Ollama local)       │
                                          └────────────────────────────────────────┘
```

### Parcours d'un message vocal

1. L'utilisateur appuie sur 🎤 et parle. Le navigateur enregistre l'audio (`MediaRecorder`).
2. Le front envoie l'audio et un **jeton** au back (`POST /api/voice`).
3. Le back :
   1. **transcrit** l'audio avec Whisper ;
   2. **vérifie la grammaire** avec LanguageTool, qui produit des indices d'erreurs ;
   3. envoie l'historique, le message et les indices au **LLM** (Groq, puis Gemini, puis Ollama) ;
   4. reçoit un JSON `{ reply, corrections }` ;
   5. **génère la voix** de la réponse avec Kokoro ou Piper.
4. Le front affiche la transcription, la réponse et les corrections, puis joue l'audio.

---

## 3. Stack technique

| Rôle | Outil | Pourquoi |
|---|---|---|
| Front | **Next.js** (App Router, TypeScript, Tailwind) | Interface moderne, déploiement gratuit sur Vercel |
| Back | **Python 3.12 + FastAPI** | Tout l'écosystème IA est en Python ; WebSockets et documentation intégrés |
| Voix → texte | **faster-whisper** | Rapide sur CPU (int8), multilingue |
| Texte → voix | **Kokoro** (qualité) / **Piper** (très léger) | Tournent sur CPU, plus vite que le temps réel, voix FR et EN |
| Grammaire | **LanguageTool** (conteneur Docker) | Détection fiable et déterministe des erreurs FR/EN |
| LLM principal | **Groq** (API gratuite), puis **Gemini** | Rapide, bonne qualité, gratuit dans la limite des quotas |
| LLM de secours | **Ollama** + petit modèle (Qwen3 1.7B–4B) | Prend le relais quand les quotas sont atteints |
| Reverse proxy / HTTPS | **Caddy** | Certificat HTTPS gratuit et automatique |
| Nom de domaine | **DuckDNS** | Sous-domaine gratuit (`causette-api.duckdns.org`) |
| Conteneurs | **Docker + Docker Compose** | Déploiement en une seule commande |
| Hébergement back | **Oracle Cloud Always Free** (ARM Ampere A1) | 2 OCPU / 12 Go gratuits |
| Hébergement front | **Vercel** (offre Hobby) | Gratuit pour un projet personnel |

> 💡 Les trois fournisseurs LLM (Groq, Gemini, Ollama) proposent une **API compatible OpenAI**. Le back n'utilise donc qu'un seul client (`openai`) : changer de fournisseur revient à changer une URL et un nom de modèle.

---

## 4. Communication entre les plateformes

C'est le point le plus important du projet. Il y a **4 liaisons** :

### Liaison 1 : Navigateur ⇄ Vercel (Next.js)

- Le navigateur charge les pages depuis `https://causette.vercel.app`.
- HTTPS est fourni automatiquement par Vercel.

### Liaison 2 : Navigateur → Vercel `/api/token` (jeton d'accès)

**Problème :** si le navigateur appelle directement le back sans protection, n'importe qui peut l'utiliser et vider tes quotas Groq.
**Solution :** un **jeton JWT de courte durée** (15 min), signé avec un secret partagé (`JWT_SECRET`) que **seuls Vercel et le back connaissent**.

```
Navigateur ── POST /api/token ──▶ Next.js (côté serveur, sur Vercel)
                                   signe un JWT avec JWT_SECRET
Navigateur ◀── { token } ─────────
```

Le secret n'est **jamais** envoyé au navigateur : la route `/api/token` s'exécute côté serveur sur Vercel.

### Liaison 3 : Navigateur ⇄ Back Oracle (directement)

- Le navigateur appelle `https://causette-api.duckdns.org/api/...` avec l'en-tête `Authorization: Bearer <token>`.
- **Pourquoi en direct, et pas en passant par Vercel ?**
  - Les fonctions Vercel limitent la taille des requêtes (environ 4,5 Mo) et **ne gèrent pas les WebSockets**, indispensables pour le streaming (phase 6).
  - On évite aussi un aller-retour réseau supplémentaire.
- **CORS** : le back n'accepte que les origines autorisées (`https://causette.vercel.app` et `http://localhost:3000`).
- **Caddy** reçoit le trafic HTTPS (ports 80/443) et le transmet au conteneur FastAPI (port 8000, non exposé publiquement).
- Pour les **WebSockets** (phase 6), le jeton passe dans l'URL (`wss://.../ws/conversation?token=...`), car le navigateur ne permet pas d'ajouter des en-têtes à une connexion WebSocket.

### Liaison 4 : Back Oracle → API LLM

- Le back appelle Groq, puis Gemini, en HTTPS, avec les clés API stockées dans son fichier `.env`.
- Si un fournisseur répond « quota dépassé » (erreur 429) ou ne répond pas, le back passe au suivant.
- Dernier recours : **Ollama**, joint sur le réseau Docker interne (`http://ollama:11434/v1`).

### Liaisons internes (réseau Docker, invisibles depuis Internet)

| Depuis | Vers | Adresse |
|---|---|---|
| Caddy | Backend | `http://backend:8000` |
| Backend | LanguageTool | `http://languagetool:8010` |
| Backend | Ollama | `http://ollama:11434/v1` |

### Résumé des secrets

| Secret | Où il vit | Jamais dans |
|---|---|---|
| `JWT_SECRET` | Vercel (variable serveur) **et** `.env` du back | le code front, une variable `NEXT_PUBLIC_*` |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | `.env` du back uniquement | Vercel, le dépôt Git |

---

## 5. Structure du projet

```
causette/
├── frontend/                       # Next.js (déployé sur Vercel)
│   ├── app/
│   │   ├── page.tsx                # écran 1 : choix des langues et du niveau
│   │   ├── chat/page.tsx           # écran 2 : conversation
│   │   └── api/token/route.ts      # émet le jeton JWT (côté serveur)
│   ├── components/
│   │   ├── Recorder.tsx            # bouton micro et enregistrement
│   │   ├── MessageBubble.tsx       # bulle de message
│   │   └── CorrectionCard.tsx      # affichage d'une correction
│   ├── lib/api.ts                  # appels au back (jeton, texte, voix)
│   └── .env.local                  # variables locales (non versionnées)
│
├── backend/                        # FastAPI (déployé sur Oracle)
│   ├── main.py                     # routes HTTP et WebSocket
│   ├── auth.py                     # vérification du JWT
│   ├── hardware.py                 # détection CPU/GPU et choix du profil
│   ├── prompts.py                  # prompt système du tuteur
│   ├── engines/
│   │   ├── stt.py                  # Whisper
│   │   ├── tts.py                  # Kokoro / Piper
│   │   ├── llm.py                  # chaîne Groq → Gemini → Ollama
│   │   └── grammar.py              # LanguageTool
│   ├── config.yaml                 # profils léger / standard / puissant
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env                        # secrets (non versionné)
│
├── deploy/
│   ├── docker-compose.yml          # backend + languagetool + ollama + caddy
│   └── Caddyfile
├── .gitignore                      # doit contenir .env, .env.local, node_modules, __pycache__
└── README.md
```

---

## 6. Contrat d'API (back ⇄ front)

### `GET /health`
Vérifie que le back tourne. Réponse : `{ "status": "ok", "profile": "standard" }`

### `POST /api/chat` (message écrit)

En-tête : `Authorization: Bearer <token>`

```json
{
  "native_lang": "fr",
  "target_lang": "en",
  "level": "A2",
  "message": "Yesterday I go to the market and I buyed apples",
  "history": [
    { "role": "assistant", "content": "Hi! What did you do yesterday?" }
  ],
  "want_audio": true
}
```

Réponse :

```json
{
  "transcript": null,
  "reply": "Sounds nice! What else did you buy at the market?",
  "corrections": [
    {
      "original": "I go",
      "corrected": "I went",
      "explanation": "Avec « yesterday », on utilise le prétérit : go → went."
    },
    {
      "original": "I buyed",
      "corrected": "I bought",
      "explanation": "« buy » est irrégulier : buy → bought."
    }
  ],
  "audio_b64": "UklGRi...",
  "provider": "groq"
}
```

### `POST /api/voice` (message vocal)

En-tête : `Authorization: Bearer <token>`
Corps : `multipart/form-data` avec les champs
- `audio` : fichier (webm/opus ou mp4 selon le navigateur)
- `native_lang`, `target_lang`, `level` : texte
- `history` : JSON sérialisé en texte

Réponse : même format que `/api/chat`, avec `transcript` rempli.

### `WS /ws/conversation?token=...` (phase 6, streaming)

| Sens | Message | Rôle |
|---|---|---|
| client → serveur | `{"type":"start","native_lang":"fr","target_lang":"en","level":"A2","history":[...]}` | ouvre un tour de parole |
| client → serveur | *octets audio* | morceaux d'audio |
| client → serveur | `{"type":"end"}` | fin de l'enregistrement |
| serveur → client | `{"type":"transcript","text":"..."}` | ce que Whisper a compris |
| serveur → client | `{"type":"reply_delta","text":"..."}` | réponse mot par mot |
| serveur → client | `{"type":"audio","seq":0,"data":"<base64>"}` | audio phrase par phrase |
| serveur → client | `{"type":"corrections","items":[...]}` | corrections |
| serveur → client | `{"type":"done","provider":"groq"}` | fin du tour |
| serveur → client | `{"type":"error","message":"..."}` | erreur |

---

## 7. Étapes de développement

> Avance **phase par phase**, et vérifie que chaque phase fonctionne avant de passer à la suivante.

### Phase 0 : préparer l'environnement (sur ton PC)

**À installer :**
- **Git**
- **Python 3.12**
- **Node.js 20 LTS ou plus récent**
- **Docker Desktop** (Windows/Mac) ou **Docker Engine** (Linux), pour LanguageTool et Ollama
- Un éditeur : **VS Code**

**Comptes à créer (gratuits) :**
- **GitHub** (code)
- **Groq** : https://console.groq.com → *API Keys* → créer une clé
- **Google AI Studio** : https://aistudio.google.com → *Get API key* (clé Gemini)
- **Vercel** (connexion avec GitHub)
- **Oracle Cloud** (phase 9)
- **DuckDNS** (phase 9)

**Créer le dépôt :**

```bash
mkdir causette && cd causette
git init
mkdir backend frontend deploy
```

`.gitignore` :

```
.env
.env.local
__pycache__/
.venv/
node_modules/
.next/
models/
```

---

### Phase 1 : back minimal avec LLM (texte uniquement)

**Objectif :** `POST /api/chat` renvoie une réponse du tuteur.

```bash
cd backend
python -m venv .venv
# Windows : .venv\Scripts\activate
# Linux/Mac : source .venv/bin/activate
```

`requirements.txt` :

```
fastapi
uvicorn[standard]
python-multipart
httpx
openai
pyyaml
psutil
pyjwt
slowapi
numpy
soundfile
faster-whisper
kokoro
piper-tts
```

```bash
pip install -r requirements.txt
```

`.env` (back) :

```
GROQ_API_KEY=gsk_...
GEMINI_API_KEY=AIza...
JWT_SECRET=remplace_par_une_longue_chaine_aleatoire
ALLOWED_ORIGINS=http://localhost:3000
LANGUAGETOOL_URL=http://localhost:8010
OLLAMA_URL=http://localhost:11434/v1
PROFILE=
```

> Générer un secret : `python -c "import secrets; print(secrets.token_hex(32))"`

**`prompts.py` : le prompt système du tuteur**

```python
LANG_NAMES = {"fr": "French", "en": "English"}

def tutor_system_prompt(native: str, target: str, level: str, input_mode: str) -> str:
    voice_rule = (
        "The learner SPOKE this message (it was transcribed automatically). "
        "Ignore spelling, capitalization and punctuation; only correct grammar and vocabulary."
        if input_mode == "voice" else
        "The learner TYPED this message. Also correct spelling."
    )
    return f"""You are Causette, a friendly, patient language partner and tutor.
The learner's native language is {LANG_NAMES[native]}. They are learning {LANG_NAMES[target]} (CEFR level {level}).

Rules:
- Reply ONLY in {LANG_NAMES[target]}, in 1 to 3 short sentences adapted to level {level}, like a natural conversation. End with a follow-up question.
- Check the learner's LAST message for mistakes (grammar, conjugation, vocabulary, word order).
- {voice_rule}
- You may receive hints from an automatic grammar checker. Use them, but ignore false positives.
- Explain each correction briefly in {LANG_NAMES[native]}.
- Never correct things that are correct. If there is no mistake, return an empty list.
- Output ONLY valid JSON, with this exact shape:
{{"reply": "...", "corrections": [{{"original": "...", "corrected": "...", "explanation": "..."}}]}}
"""
```

**`engines/llm.py` : chaîne de fournisseurs avec bascule automatique**

```python
import json, os, logging
from openai import AsyncOpenAI, OpenAIError

log = logging.getLogger("llm")

def build_providers(local_model: str):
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
            try:
                r = await self.clients[p["name"]].chat.completions.create(
                    model=p["model"],
                    messages=messages,
                    temperature=0.6,
                    response_format={"type": "json_object"},
                )
                content = r.choices[0].message.content or "{}"
                return parse_tutor_json(content), p["name"]
            except OpenAIError as e:   # 429 quota, 5xx, délai dépassé, connexion…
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
```

> ⚠️ Les noms de modèles (Groq, Gemini) changent souvent. Ils sont donc configurables dans `.env` (`GROQ_MODEL`, `GEMINI_MODEL`). Vérifie la liste à jour dans la console de chaque fournisseur.

**`auth.py` : vérification du jeton**

```python
import os, jwt
from fastapi import Header, HTTPException

JWT_SECRET = os.environ["JWT_SECRET"]

def verify_token_value(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Jeton invalide ou expiré")

def require_token(authorization: str = Header(default="")) -> dict:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Jeton manquant")
    return verify_token_value(authorization.removeprefix("Bearer "))
```

**`main.py` (version phase 1)**

```python
import os
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from auth import require_token
from prompts import tutor_system_prompt
from engines.llm import TutorLLM
from hardware import load_profile

profile_name, profile = load_profile()
llm = TutorLLM(local_model=profile["local_llm"])

app = FastAPI(title="Causette API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    native_lang: str  # "fr" | "en"
    target_lang: str  # "fr" | "en"
    level: str = "A2"
    message: str
    history: list[dict] = []
    want_audio: bool = False

@app.get("/health")
def health():
    return {"status": "ok", "profile": profile_name}

async def run_tutor(native, target, level, message, history, input_mode, hints=None):
    messages = [{"role": "system", "content": tutor_system_prompt(native, target, level, input_mode)}]
    messages += history[-10:]  # on limite l'historique pour économiser les tokens
    user_content = message
    if hints:
        user_content += f"\n\n[Grammar checker hints: {hints}]"
    messages.append({"role": "user", "content": user_content})
    return await llm.complete_json(messages)

@app.post("/api/chat")
async def chat(req: ChatRequest, _=Depends(require_token)):
    data, provider = await run_tutor(req.native_lang, req.target_lang, req.level,
                                     req.message, req.history, "text")
    return {"transcript": None, **data, "audio_b64": None, "provider": provider}
```

**Lancer et tester :**

```bash
uvicorn main:app --reload --port 8000
```

- Ouvre http://localhost:8000/docs pour tester les routes.
- Pour tester sans le front, génère un jeton de test :

```bash
python -c "import jwt,os; print(jwt.encode({'scope':'chat'}, os.environ['JWT_SECRET'], algorithm='HS256'))"
```

✅ **Fin de la phase 1 :** un message comme « Yesterday I go to school » renvoie une réponse en anglais et une correction expliquée en français.

---

### Phase 2 : vérification grammaticale (LanguageTool)

Lancer LanguageTool en local :

```bash
docker run -d --name languagetool -p 8010:8010 -e Java_Xms=512m -e Java_Xmx=1g erikvl87/languagetool
```

**`engines/grammar.py`**

```python
import os, httpx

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
```

Dans `/api/chat`, appelle `hints = await grammar_hints(req.message, req.target_lang)`, puis passe `hints` à `run_tutor(...)`.

✅ **Fin de la phase 2 :** les corrections sont plus fiables, notamment l'orthographe et les accords.

---

### Phase 3 : voix → texte (Whisper)

**`engines/stt.py`**

```python
import io
from faster_whisper import WhisperModel

class SpeechToText:
    def __init__(self, model_size="small", device="cpu", compute_type="int8"):
        self.model = WhisperModel(model_size, device=device, compute_type=compute_type)

    def transcribe(self, audio_bytes: bytes, lang: str) -> str:
        segments, _info = self.model.transcribe(
            io.BytesIO(audio_bytes),   # webm/opus, mp4, wav… sont décodés automatiquement
            language=lang,             # "fr" ou "en" : la langue apprise
            vad_filter=True,           # ignore les silences
            beam_size=1,               # plus rapide sur CPU
        )
        return " ".join(s.text.strip() for s in segments).strip()
```

**Route `/api/voice`** (dans `main.py`) :

```python
import json
from fastapi import UploadFile, File, Form, HTTPException
from starlette.concurrency import run_in_threadpool
from engines.stt import SpeechToText

stt = SpeechToText(profile["whisper_model"], profile["whisper_device"], profile["whisper_compute"])

@app.post("/api/voice")
async def voice(
    audio: UploadFile = File(...),
    native_lang: str = Form(...),
    target_lang: str = Form(...),
    level: str = Form("A2"),
    history: str = Form("[]"),
    _=Depends(require_token),
):
    data = await audio.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Audio trop long")
    # Whisper est lourd et bloquant : on l'exécute dans un thread pour ne pas bloquer le serveur
    transcript = await run_in_threadpool(stt.transcribe, data, target_lang)
    if not transcript:
        return {"transcript": "", "reply": "", "corrections": [], "audio_b64": None, "provider": None}
    hints = await grammar_hints(transcript, target_lang)
    result, provider = await run_tutor(native_lang, target_lang, level, transcript,
                                       json.loads(history), "voice", hints)
    audio_b64 = await run_in_threadpool(tts.synthesize_b64, result["reply"], target_lang)
    return {"transcript": transcript, **result, "audio_b64": audio_b64, "provider": provider}
```

> Au premier lancement, faster-whisper télécharge le modèle (environ 500 Mo pour `small`).

✅ **Fin de la phase 3 :** un fichier audio envoyé depuis `/docs` est transcrit, puis corrigé.

---

### Phase 4 : texte → voix (Kokoro / Piper)

Kokoro a besoin d'**espeak-ng** pour le français :
- Linux : `sudo apt install espeak-ng`
- Windows : installer espeak-ng depuis son dépôt GitHub officiel (fichier `.msi`)

**`engines/tts.py`**

```python
import base64, io, wave
import numpy as np
import soundfile as sf

class KokoroTTS:
    # 'a' = anglais américain, 'f' = français
    LANG = {"en": ("a", "af_heart"), "fr": ("f", "ff_siwis")}

    def __init__(self):
        from kokoro import KPipeline
        self.pipelines = {lang: KPipeline(lang_code=code) for lang, (code, _) in self.LANG.items()}

    def synthesize_b64(self, text: str, lang: str) -> str:
        _, voice = self.LANG[lang]
        chunks = [np.asarray(audio) for _, _, audio in self.pipelines[lang](text, voice=voice)]
        buf = io.BytesIO()
        sf.write(buf, np.concatenate(chunks), 24000, format="WAV")
        return base64.b64encode(buf.getvalue()).decode()


class PiperTTS:
    # Télécharger les voix : python -m piper.download_voices fr_FR-siwis-medium en_US-lessac-medium
    VOICES = {"fr": "models/fr_FR-siwis-medium.onnx", "en": "models/en_US-lessac-medium.onnx"}

    def __init__(self):
        from piper import PiperVoice
        self.voices = {lang: PiperVoice.load(path) for lang, path in self.VOICES.items()}

    def synthesize_b64(self, text: str, lang: str) -> str:
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            self.voices[lang].synthesize_wav(text, wf)
        return base64.b64encode(buf.getvalue()).decode()


def build_tts(engine: str):
    return KokoroTTS() if engine == "kokoro" else PiperTTS()
```

Dans `main.py` : `tts = build_tts(profile["tts_engine"])`. Dans `/api/chat`, génère l'audio si `want_audio` vaut `true`.

> ⚠️ Chaque voix Piper a sa propre licence. Vérifie-la avant tout usage commercial.

✅ **Fin de la phase 4 :** les réponses contiennent un audio lisible.

---

### Phase 5 : front Next.js

```bash
cd ../frontend
npx create-next-app@latest .     # accepter TypeScript, App Router, Tailwind
npm install jose
```

`.env.local` :

```
NEXT_PUBLIC_API_URL=http://localhost:8000
JWT_SECRET=la_meme_valeur_que_dans_le_back
```

> `NEXT_PUBLIC_API_URL` est visible dans le navigateur, ce qui ne pose pas de problème. `JWT_SECRET` **ne commence pas** par `NEXT_PUBLIC_` : il reste côté serveur.

**`app/api/token/route.ts`**

```ts
import { SignJWT } from "jose";

export async function POST() {
  const secret = new TextEncoder().encode(process.env.JWT_SECRET);
  const token = await new SignJWT({ scope: "chat" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secret);
  return Response.json({ token });
}
```

**`lib/api.ts`**

```ts
const API = process.env.NEXT_PUBLIC_API_URL!;
let cached: { token: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (cached && Date.now() < cached.exp) return cached.token;
  const r = await fetch("/api/token", { method: "POST" });
  const { token } = await r.json();
  cached = { token, exp: Date.now() + 14 * 60 * 1000 }; // renouvelé avant expiration
  return token;
}

export type Correction = { original: string; corrected: string; explanation: string };
export type TutorResponse = {
  transcript: string | null;
  reply: string;
  corrections: Correction[];
  audio_b64: string | null;
  provider: string | null;
};
export type Settings = { native_lang: "fr" | "en"; target_lang: "fr" | "en"; level: string };
export type Msg = { role: "user" | "assistant"; content: string };

export async function sendText(s: Settings, message: string, history: Msg[]): Promise<TutorResponse> {
  const r = await fetch(`${API}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
    body: JSON.stringify({ ...s, message, history, want_audio: true }),
  });
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

export async function sendVoice(s: Settings, audio: Blob, history: Msg[]): Promise<TutorResponse> {
  const form = new FormData();
  form.append("audio", audio, "audio.webm");
  form.append("native_lang", s.native_lang);
  form.append("target_lang", s.target_lang);
  form.append("level", s.level);
  form.append("history", JSON.stringify(history));
  const r = await fetch(`${API}/api/voice`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getToken()}` },
    body: form,
  });
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

export function playAudio(b64: string | null) {
  if (b64) new Audio(`data:audio/wav;base64,${b64}`).play();
}
```

**`components/Recorder.tsx` : enregistrement (principe)**

```tsx
"use client";
import { useRef, useState } from "react";

export default function Recorder({ onAudio }: { onAudio: (b: Blob) => void }) {
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Safari ne gère pas le webm : on prend le premier format supporté
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
      .find((t) => MediaRecorder.isTypeSupported(t));
    rec.current = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    rec.current.ondataavailable = (e) => chunks.current.push(e.data);
    rec.current.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      onAudio(new Blob(chunks.current, { type: rec.current?.mimeType }));
    };
    rec.current.start();
    setRecording(true);
  }

  function stop() {
    rec.current?.stop();
    setRecording(false);
  }

  return (
    <button onClick={recording ? stop : start} className="rounded-full px-6 py-3 bg-blue-600 text-white">
      {recording ? "⏹ Arrêter" : "🎤 Parler"}
    </button>
  );
}
```

**Écrans à construire :**
1. **`app/page.tsx`** : deux listes (langue maternelle, langue à apprendre, qui doivent être différentes), le niveau (A1 → C1) et un bouton « Commencer ». Les choix sont enregistrés dans `localStorage`.
2. **`app/chat/page.tsx`** : la liste des messages, un champ texte avec un bouton Envoyer, le composant `Recorder`, et sous chaque message de l'utilisateur ses `CorrectionCard` (original barré → corrigé, avec l'explication).
3. L'IA ouvre la conversation avec un premier message d'accueil dans la langue apprise.

**Lancer :**

```bash
npm run dev     # http://localhost:3000
```

> Le micro fonctionne sur `localhost` sans HTTPS. En production, **HTTPS est obligatoire**.

✅ **Fin de la phase 5 :** l'app complète tourne en local.

---

### Phase 6 : streaming par WebSocket (fluidité)

**Objectif :** l'utilisateur entend le début de la réponse sans attendre qu'elle soit complète.

Principe côté back (`/ws/conversation`) :
1. Vérifier le jeton : `verify_token_value(websocket.query_params["token"])`.
2. Recevoir les morceaux d'audio jusqu'au message `{"type":"end"}`.
3. Transcrire, puis envoyer `transcript`.
4. Lancer **deux tâches en parallèle** (`asyncio.gather`) :
   - **Réponse** : appel LLM en mode `stream=True`, au format **texte simple** (pas JSON). Envoyer chaque morceau (`reply_delta`). Dès qu'une phrase est complète (`.`, `!`, `?`), la synthétiser et envoyer `audio`.
   - **Corrections** : un second appel LLM, non streamé, avec un prompt dédié qui renvoie uniquement `{"corrections": [...]}`. Envoyer `corrections`.
5. Envoyer `done`.

Côté front : une file de lecture audio qui joue les morceaux dans l'ordre de `seq`.

> Avec deux appels LLM par message, la consommation de quota double. Garde la route REST (phases 3 et 4) comme mode « économie ».

---

### Phase 7 : détection du matériel et profils

**`config.yaml`**

```yaml
profiles:
  leger:        # CPU, moins de 8 Go de RAM
    whisper_model: base
    whisper_device: cpu
    whisper_compute: int8
    tts_engine: piper
    local_llm: qwen3:1.7b
  standard:     # CPU, 8 Go de RAM ou plus (le serveur Oracle)
    whisper_model: small
    whisper_device: cpu
    whisper_compute: int8
    tts_engine: kokoro
    local_llm: qwen3:4b
  puissant:     # GPU NVIDIA détecté
    whisper_model: large-v3-turbo
    whisper_device: cuda
    whisper_compute: float16
    tts_engine: kokoro
    local_llm: qwen3:8b
```

**`hardware.py`**

```python
import os, shutil, psutil, yaml

def detect_profile_name() -> str:
    forced = os.getenv("PROFILE")          # permet de forcer un profil
    if forced:
        return forced
    ram_gb = psutil.virtual_memory().total / 1e9
    if shutil.which("nvidia-smi"):
        return "puissant"
    if ram_gb >= 8:
        return "standard"
    return "leger"

def load_profile() -> tuple[str, dict]:
    with open(os.path.join(os.path.dirname(__file__), "config.yaml"), encoding="utf-8") as f:
        profiles = yaml.safe_load(f)["profiles"]
    name = detect_profile_name()
    print(f"[hardware] profil choisi : {name}")
    return name, profiles[name]
```

**Ton PC sans carte NVIDIA :**
- Les profils `leger` et `standard` tournent entièrement sur CPU.
- Si ton PC a un GPU **AMD ou Intel**, tu peux faire tourner le LLM local avec **llama.cpp compilé avec Vulkan** (`llama-server`). Il expose lui aussi une API compatible OpenAI. Il suffit de mettre son adresse dans `OLLAMA_URL` (par exemple `http://localhost:8080/v1`) : le reste du code ne change pas.

**Télécharger le modèle de secours :**

```bash
ollama pull qwen3:4b       # ou qwen3:1.7b pour le profil léger
```

> Les modèles Qwen3 ont un mode « réflexion » qui ralentit les réponses. Ajoute `/no_think` à la fin du prompt système quand le fournisseur est `local`.

---

### Phase 8 : dockerisation

**`backend/Dockerfile`**

```dockerfile
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .

# Les modèles Whisper et Kokoro sont mis en cache dans un volume
ENV HF_HOME=/models

EXPOSE 8000
# --proxy-headers : récupère la vraie IP client transmise par Caddy (utile pour limiter les requêtes)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
```

**`deploy/docker-compose.yml`**

```yaml
services:
  backend:
    build: ../backend
    env_file: ../backend/.env
    environment:
      - LANGUAGETOOL_URL=http://languagetool:8010
      - OLLAMA_URL=http://ollama:11434/v1
    volumes:
      - models:/models
    depends_on:
      - languagetool
      - ollama
    restart: unless-stopped

  languagetool:
    image: erikvl87/languagetool
    environment:
      - Java_Xms=512m
      - Java_Xmx=1g
    restart: unless-stopped

  ollama:
    image: ollama/ollama
    volumes:
      - ollama:/root/.ollama
    restart: unless-stopped

  caddy:
    image: caddy:2
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data
    depends_on:
      - backend
    restart: unless-stopped

volumes:
  models:
  ollama:
  caddy_data:
```

**`deploy/Caddyfile`**

```
causette-api.duckdns.org {
    reverse_proxy backend:8000
}
```

> Caddy obtient le certificat HTTPS automatiquement et transmet aussi les WebSockets, sans configuration supplémentaire.

**Test en local :** `cd deploy && docker compose up --build`

**Budget mémoire estimé sur Oracle (12 Go) :**

| Service | RAM approximative |
|---|---|
| Système + Docker | ~1 Go |
| Backend (Whisper small + Kokoro) | ~2–3 Go |
| LanguageTool | ~1–1,5 Go |
| Ollama + qwen3:4b (chargé seulement quand il sert) | ~3–4 Go |
| Caddy | < 100 Mo |
| **Total** | **~8–10 Go** ✅ |

---

## 8. Hébergement : back sur Oracle Cloud

### 8.1 Créer le compte

1. Va sur https://www.oracle.com/cloud/free/ → *Start for free*.
2. **Région d'origine (home region) :** ⚠️ **elle est définitive**. Choisis une région proche de tes utilisateurs, par exemple *France Central (Paris)*, *France South (Marseille)*, *Spain Central (Madrid)* ou *South Africa (Johannesburg)*.
3. Une **carte bancaire** est demandée pour vérifier ton identité. Le compte reste gratuit tant que tu restes dans les limites « Always Free ».

### 8.2 Créer la machine virtuelle

1. Menu → *Compute* → *Instances* → *Create instance*.
2. **Image :** *Canonical Ubuntu 24.04*.
3. **Shape :** *Ampere* → `VM.Standard.A1.Flex` → **2 OCPU, 12 Go de RAM**.
   ⚠️ Ne dépasse pas ces valeurs : au-delà de la limite gratuite, toutes tes instances A1 sont désactivées.
4. **Réseau :** garde le VCN par défaut et coche *Assign a public IPv4 address*.
5. **Clé SSH :** télécharge la clé privée générée, ou colle ta clé publique.
6. **Boot volume :** 50 à 100 Go (200 Go maximum au total sur le compte gratuit).
7. Clique sur *Create*. Si tu vois *Out of capacity*, réessaie plus tard ou choisis un autre *Availability Domain*.

### 8.3 Ouvrir les ports 80 et 443 (deux niveaux à configurer)

**a) Dans la console Oracle :**
*Networking* → *Virtual Cloud Networks* → ton VCN → *Security Lists* → *Default Security List* → *Add Ingress Rules* :
- Source `0.0.0.0/0`, TCP, port **80**
- Source `0.0.0.0/0`, TCP, port **443**

**b) Dans Ubuntu** (les images Oracle bloquent tout sauf SSH par défaut) :

```bash
ssh -i ma-cle.key ubuntu@<IP_PUBLIQUE>
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

### 8.4 Nom de domaine gratuit (DuckDNS)

1. Connecte-toi sur https://www.duckdns.org.
2. Crée un sous-domaine, par exemple `causette-api`, ce qui donne `causette-api.duckdns.org`.
3. Mets l'**IP publique** de ta VM dans le champ *current ip* → *update ip*.
4. Vérifie avec `ping causette-api.duckdns.org`.

> Si `causette-api` est déjà pris, choisis une variante (`causette-app-api`, `causette-fr-api`…) et remplace-la partout : Caddyfile, `NEXT_PUBLIC_API_URL`. Même chose côté Vercel si `causette.vercel.app` est déjà utilisé.

### 8.5 Installer Docker et déployer

```bash
# Sur la VM
sudo apt update && sudo apt upgrade -y
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
exit   # puis reconnecte-toi en SSH pour appliquer le groupe

git clone https://github.com/<toi>/causette.git
cd causette

nano backend/.env          # colle tes secrets (voir section 10)
nano deploy/Caddyfile      # mets ton domaine DuckDNS

cd deploy
docker compose up -d --build

# Télécharger le modèle de secours dans Ollama
docker compose exec ollama ollama pull qwen3:4b
```

### 8.6 Vérifier

```bash
docker compose ps                     # tous les services doivent être "running"
docker compose logs -f backend        # logs du back
curl https://causette-api.duckdns.org/health
```

### 8.7 Mettre à jour après une modification

```bash
cd ~/causette && git pull
cd deploy && docker compose up -d --build
```

---

## 9. Hébergement : front sur Vercel

1. Pousse ton code sur GitHub.
2. Sur https://vercel.com → *Add New* → *Project* → importe ton dépôt.
3. **Root Directory :** `frontend`.
4. **Environment Variables :**
   - `NEXT_PUBLIC_API_URL` = `https://causette-api.duckdns.org`
   - `JWT_SECRET` = **la même valeur** que dans le `.env` du back
5. *Deploy*. Ton app est disponible sur `https://causette.vercel.app`.
6. **Retour sur le back :** ajoute l'URL Vercel dans `ALLOWED_ORIGINS` :
   ```
   ALLOWED_ORIGINS=https://causette.vercel.app,http://localhost:3000
   ```
   Puis relance le back avec `docker compose up -d`.

Chaque `git push` redéploie automatiquement le front.

> ℹ️ L'offre gratuite Hobby de Vercel est réservée aux projets **personnels et non commerciaux**. Si l'app devient commerciale, tu peux héberger le front sur la VM Oracle (voir ci-dessous).

### Variante : tout sur Oracle

Ajoute un service `frontend` (image Node, `npm run build && npm start`) dans le `docker-compose.yml`, puis dans le Caddyfile :

```
causette.duckdns.org {
    reverse_proxy /api/* backend:8000
    reverse_proxy /ws/* backend:8000
    reverse_proxy /health backend:8000
    reverse_proxy frontend:3000
}
```

> ⚠️ Dans cette variante, la route Next.js `/api/token` serait captée par la règle `/api/*`. Renomme-la par exemple en `/auth/token`.

Le front et le back partagent alors le même domaine : plus besoin de CORS.

---

## 10. Variables d'environnement

### Back : `backend/.env`

| Variable | Exemple | Rôle |
|---|---|---|
| `GROQ_API_KEY` | `gsk_...` | Clé Groq (LLM principal) |
| `GROQ_MODEL` | `llama-3.1-8b-instant` | Modèle Groq |
| `GEMINI_API_KEY` | `AIza...` | Clé Gemini (LLM de relais) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Modèle Gemini |
| `JWT_SECRET` | `3f9a...` (64 caractères) | Secret partagé avec Vercel |
| `ALLOWED_ORIGINS` | `https://causette.vercel.app,http://localhost:3000` | Origines autorisées (CORS) |
| `LANGUAGETOOL_URL` | `http://languagetool:8010` | LanguageTool (réseau Docker) |
| `OLLAMA_URL` | `http://ollama:11434/v1` | LLM local de secours |
| `PROFILE` | *(vide)* ou `leger` / `standard` / `puissant` | Force un profil (sinon détection automatique) |

### Front : Vercel ou `frontend/.env.local`

| Variable | Exemple | Visible dans le navigateur ? |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://causette-api.duckdns.org` | Oui (sans danger) |
| `JWT_SECRET` | même valeur que dans le back | **Non** (côté serveur uniquement) |

---

## 11. Sécurité

- **Ne jamais versionner** `.env` ni `.env.local` (vérifie le `.gitignore`).
- **Limiter le nombre de requêtes** avec `slowapi`, par exemple 20 requêtes par minute et par IP sur `/api/chat` et `/api/voice`, pour protéger tes quotas :

  ```python
  from slowapi import Limiter, _rate_limit_exceeded_handler
  from slowapi.util import get_remote_address
  from slowapi.errors import RateLimitExceeded
  from fastapi import Request

  limiter = Limiter(key_func=get_remote_address)
  app.state.limiter = limiter
  app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

  @app.post("/api/chat")
  @limiter.limit("20/minute")
  async def chat(request: Request, req: ChatRequest, _=Depends(require_token)):
      ...
  ```

- **Limiter la taille des entrées** : 1 000 caractères maximum par message, 10 Mo maximum par audio, 10 tours d'historique.
- **Jetons courts** (15 min) : un jeton volé ne sert pas longtemps.
- **Limite actuelle :** n'importe quel visiteur du site peut obtenir un jeton. Pour une vraie protection, ajoute des comptes utilisateurs (phase 11, par exemple avec Auth.js) et n'émets de jeton qu'aux utilisateurs connectés.
- **Confidentialité :** sur les offres gratuites, certains fournisseurs (dont Google pour Gemini, hors UE) peuvent utiliser les requêtes pour entraîner leurs modèles. Indique-le dans ta politique de confidentialité, et n'envoie aucune donnée personnelle sensible.
- **Mises à jour de la VM :** `sudo apt update && sudo apt upgrade` régulièrement. Garde SSH uniquement par clé (c'est le réglage par défaut sur Oracle).

---

## 12. Coûts et limites des offres gratuites

| Service | Coût | Limite principale |
|---|---|---|
| Oracle Always Free | 0 € | 2 OCPU / 12 Go ARM au total |
| Vercel Hobby | 0 € | Usage personnel et non commercial |
| DuckDNS | 0 € | Sous-domaine `.duckdns.org` |
| Let's Encrypt (via Caddy) | 0 € | – |
| Groq (gratuit) | 0 € | Quotas par minute et par jour, selon le modèle |
| Gemini (gratuit) | 0 € | Quotas par jour, visibles dans AI Studio |
| Ollama local | 0 € | Lent sur CPU, mais illimité |

> ⚠️ Les conditions des offres gratuites changent souvent : Oracle a divisé son offre ARM par deux en 2026, et Hugging Face a restreint son CPU gratuit. Revérifie-les de temps en temps. La chaîne de bascule Groq → Gemini → Ollama protège l'app si un fournisseur change ses règles.

---

## 13. Dépannage

| Problème | Cause probable | Solution |
|---|---|---|
| Le micro ne s'active pas | Page sans HTTPS ou permission refusée | Utiliser HTTPS (ou `localhost`) et autoriser le micro dans le navigateur |
| Erreur CORS dans la console | URL du front absente de `ALLOWED_ORIGINS` | Ajouter l'URL exacte, **sans `/` final**, puis relancer le back |
| `401 Jeton invalide` | `JWT_SECRET` différent entre Vercel et le back | Mettre exactement la même valeur des deux côtés, puis redéployer |
| Caddy n'obtient pas le certificat | Ports 80/443 fermés ou DNS incorrect | Vérifier la Security List **et** iptables (8.3), et l'IP dans DuckDNS |
| *Out of capacity* chez Oracle | Pas de place ARM dans la zone | Réessayer à un autre moment ou dans un autre Availability Domain |
| Instance Oracle désactivée | Ressources au-delà de 2 OCPU / 12 Go | Réduire la taille de l'instance pour revenir dans la limite |
| Réponses lentes | CPU limité | Profil `leger` (`PROFILE=leger`), Whisper `base`, Piper |
| Erreurs 429 dans les logs | Quota Groq atteint | Normal : la bascule vers Gemini puis Ollama prend le relais |
| L'audio ne marche pas sur iPhone | Safari enregistre en mp4 | Déjà géré par `isTypeSupported` dans `Recorder.tsx` |
| Mauvaise prononciation française (Kokoro) | espeak-ng absent | L'installer (déjà prévu dans le Dockerfile) |
| Le LLM local répond hors JSON | Petit modèle peu discipliné | `parse_tutor_json` gère ce cas ; sinon baisser la température ou ajouter `/no_think` |
| Le conteneur s'arrête faute de mémoire | RAM saturée | Réduire `Java_Xmx`, passer à `qwen3:1.7b`, ou Whisper `base` |

Commandes utiles :

```bash
docker compose logs -f backend     # logs du back
docker stats                       # RAM et CPU par conteneur
docker compose restart backend     # relancer le back
free -h                            # mémoire de la VM
```

---

## 14. Feuille de route

| Phase | Contenu |
|---|---|
| 0–5 | ✅ V1 : conversation écrite et orale, corrections, voix, en local |
| 6 | Streaming WebSocket (réponse plus fluide) |
| 7 | Profils matériels et LLM local de secours |
| 8–9 | Docker et mise en ligne (Oracle + Vercel) |
| 10 | Limitation des requêtes, tests, robustesse |
| 11 | Comptes utilisateurs (Auth.js), base de données (SQLite → PostgreSQL), historique |
| 12 | Suivi de progression : erreurs fréquentes, vocabulaire appris, révisions espacées |
| 13 | Scénarios guidés : restaurant, entretien d'embauche, voyage… |
| 14 | Évaluation de la prononciation (outil spécialisé) |
| 15 | Nouvelles langues (Whisper, Kokoro et LanguageTool en gèrent déjà beaucoup) |
| 16 | Application mobile (PWA installable) |

---

*Causette : document de référence du projet, à mettre à jour à chaque phase terminée.*
