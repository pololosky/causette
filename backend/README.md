# Causette : back (FastAPI)

API du tuteur : transcription (Whisper), vérification grammaticale (LanguageTool), réponse et corrections (LLM), voix (Kokoro ou Piper).
Hébergée sur Oracle Cloud derrière Caddy (voir [../deploy/README.md](../deploy/README.md)).

> Document tenu à jour à chaque correction. Référence générale : [../documentation-causette.md](../documentation-causette.md).

## État

| Phase | Contenu | Code | Testé |
|---|---|---|---|
| 1 | `/api/chat` + chaîne LLM Groq → Gemini → Ollama | ✅ | ❌ |
| 2 | Indices LanguageTool | ✅ | ❌ |
| 3 | `/api/voice` (Whisper) | ✅ | ❌ |
| 4 | Voix de la réponse (Kokoro / Piper) | ✅ | ❌ |
| 6 | `WS /ws/conversation` (streaming) | ❌ | ❌ |
| 7 | Profils matériels | ✅ | ❌ |
| 10 | Tests automatisés | ❌ | ❌ |

## Structure

```
backend/
├── main.py            routes, limites d'entrée, limitation de débit, chargement des moteurs
├── auth.py            vérification du JWT (HS256, secret partagé avec le front)
├── hardware.py        choix du profil (PROFILE, sinon GPU / RAM)
├── prompts.py         prompt système du tuteur « Causette »
├── config.yaml        profils leger / standard / puissant
├── engines/
│   ├── llm.py         fournisseurs compatibles OpenAI, bascule automatique sur erreur
│   ├── grammar.py     appel LanguageTool (renvoie [] si indisponible)
│   ├── stt.py         faster-whisper
│   └── tts.py         KokoroTTS / PiperTTS
├── models/            voix Piper (non versionné)
├── requirements.txt
├── Dockerfile
└── .env.example
```

## Lancer en local

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate              # Linux/Mac : source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env              # Linux/Mac : cp ; puis remplir les valeurs
uvicorn main:app --reload --port 8000
```

- Documentation interactive : http://localhost:8000/docs
- Jeton de test (sans le front) :
  `python -c "import jwt,os; from dotenv import load_dotenv; load_dotenv(); print(jwt.encode({'scope':'chat'}, os.environ['JWT_SECRET'], algorithm='HS256'))"`
- LanguageTool (facultatif, le LLM corrige seul sans lui) :
  `docker run -d --name languagetool -p 8010:8010 -e Java_Xms=512m -e Java_Xmx=1g erikvl87/languagetool`
- LLM de secours (facultatif) : installer Ollama, puis `ollama pull qwen3:4b`.

### Dépendances système selon le profil

| Profil | Voix | À installer |
|---|---|---|
| `standard` / `puissant` | Kokoro | **espeak-ng** (Windows : `.msi` du dépôt GitHub officiel ; Linux : `apt install espeak-ng`) |
| `leger` | Piper | voix dans `models/` : `python -m piper.download_voices fr_FR-siwis-medium en_US-lessac-medium` |

Le profil est détecté automatiquement (≥ 8 Go de RAM → `standard`) ; on peut le forcer avec `PROFILE=` dans `.env`.

## Variables d'environnement (`.env`)

| Variable | Exemple | Rôle |
|---|---|---|
| `GROQ_API_KEY` / `GROQ_MODEL` | `gsk_...` / `llama-3.1-8b-instant` | LLM principal |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | `AIza...` / `gemini-2.5-flash` | LLM de relais |
| `JWT_SECRET` | 64 caractères hexadécimaux | **identique** à celui du front |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | origines CORS, séparées par des virgules, sans `/` final |
| `LANGUAGETOOL_URL` | `http://localhost:8010` | remplacé par `http://languagetool:8010` dans Docker |
| `OLLAMA_URL` | `http://localhost:11434/v1` | remplacé par `http://ollama:11434/v1` dans Docker |
| `PROFILE` | *(vide)* | `leger` / `standard` / `puissant` pour forcer |

Un fournisseur sans clé est simplement ignoré ; Ollama est toujours tenté en dernier.

## Contrat d'API

Toutes les routes `/api/*` exigent `Authorization: Bearer <jeton>` et sont limitées à **20 requêtes/minute/IP**.

### `GET /health`
`{ "status": "ok", "profile": "standard" }`

### `POST /api/chat` (JSON)
```json
{ "native_lang": "fr", "target_lang": "en", "level": "A2",
  "message": "Yesterday I go to the market",
  "history": [{ "role": "assistant", "content": "Hi! What did you do yesterday?" }],
  "want_audio": true }
```

### `POST /api/voice` (multipart)
Champs : `audio` (webm/opus ou mp4), `native_lang`, `target_lang`, `level`, `history` (JSON en texte).

### Réponse (les deux routes)
```json
{ "transcript": null, "reply": "...",
  "corrections": [{ "original": "I go", "corrected": "I went", "explanation": "..." }],
  "audio_b64": "UklGRi...", "provider": "groq" }
```
`transcript` est rempli pour `/api/voice`. `audio_b64` vaut `null` si la synthèse échoue (le texte est quand même renvoyé).

### Validation et erreurs
| Code | Cas |
|---|---|
| 401 | jeton absent, invalide ou expiré |
| 413 | audio > 10 Mo |
| 422 | langue hors `fr`/`en`, niveau hors `A1`–`C1`, langues identiques, message vide ou > 1 000 caractères, historique mal formé ou rôle autre que `user`/`assistant` |
| 429 | limite de débit dépassée |
| 503 | aucun fournisseur LLM n'a répondu |

## Choix d'implémentation

- **Chargement différé** : Whisper et le TTS ne sont chargés qu'au premier appel qui en a besoin (`get_stt`, `get_tts`). La phase 1 démarre sans eux ; le premier message vocal est donc plus lent.
- **Historique** : seuls les 10 derniers tours sont envoyés au LLM ; les rôles `system` venant du client sont refusés (pas d'injection de prompt).
- **Ollama / Qwen3** : `/no_think` est ajouté au prompt système uniquement pour le fournisseur `local`.
- **Whisper et TTS** tournent dans un thread (`run_in_threadpool`) pour ne pas bloquer le serveur.
- La limitation de débit (`slowapi`) est en mémoire : valable avec un seul processus uvicorn.

## Problèmes connus / à vérifier

- Versions de `kokoro` et `piper-tts` non épinglées : à figer dans `requirements.txt` après le premier test réussi.
- Compatibilité de Kokoro sur ARM (VM Oracle) à confirmer lors du déploiement.
- Les noms de modèles Groq / Gemini changent souvent : vérifier dans les consoles.

## Journal des corrections

| Date | Changement |
|---|---|
| 2026-12-17 | Création du back (phases 1–4 et 7) à partir de la documentation : chargement différé des moteurs, validation stricte des entrées, `/no_think` pour Ollama, erreur 503 si aucun LLM. |
| 2026-12-20 | `.dockerignore` : exclut aussi `.env.*` et les clés `*.key` / `*.pem`, pour qu'aucun secret ne soit copié dans l'image Docker (le `.env` est passé au conteneur par `env_file` au lancement). |
