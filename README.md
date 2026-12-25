# Causette

Application de conversation orale et écrite pour apprendre une langue (FR ⇄ EN), avec correction des erreurs.
Documentation de référence : [documentation-causette.md](documentation-causette.md).

**Par où commencer : [ETAPES.md](ETAPES.md)** (guide pas à pas jusqu'à la mise en ligne).
Docker en bref : [DOCKER.md](DOCKER.md).
Idées d'amélioration (avec ce qui est déjà fait) : [IDEES.md](IDEES.md).

Documentation de chaque partie (tenue à jour à chaque correction) :
- [causette_frontend/README.md](causette_frontend/README.md) : front Next.js
- [backend/README.md](backend/README.md) : back FastAPI, contrat d'API
- [deploy/README.md](deploy/README.md) : Docker, Caddy, Oracle

```
causette/
├── causette_frontend/   # Next.js (Vercel) : écrans, /api/token
├── backend/             # FastAPI (Oracle) : Whisper, Kokoro/Piper, LanguageTool, LLM
└── deploy/              # docker-compose.yml + Caddyfile
```

## Lancer en local

```bash
# Back
cd backend
python -m venv .venv && .venv\Scripts\activate   # Linux/Mac : source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                            # puis remplir les clés
uvicorn main:app --reload --port 8000             # http://localhost:8000/docs

# LanguageTool (optionnel en phase 1)
docker run -d --name languagetool -p 8010:8010 erikvl87/languagetool

# Front
cd causette_frontend
npm install
npm run dev                                       # http://localhost:3000
```

`JWT_SECRET` doit être identique dans `backend/.env` et `causette_frontend/.env.local`.
