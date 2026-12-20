# Causette : déploiement

Fichiers pour faire tourner le back en production sur la VM Oracle (ARM, Ubuntu, Docker).
Le front, lui, est déployé sur Vercel (voir [../causette_frontend/README.md](../causette_frontend/README.md)).

> Document tenu à jour à chaque correction. Procédure complète de création de la VM : [../documentation-causette.md](../documentation-causette.md), section 8.

## État

| Étape | Fait |
|---|---|
| `docker-compose.yml` et `Caddyfile` écrits | ✅ |
| `docker compose up --build` testé en local | ❌ |
| VM Oracle créée, ports 80/443 ouverts | ❌ |
| Sous-domaine DuckDNS | ❌ |
| Back en ligne (`/health` répond en HTTPS) | ❌ |
| Front Vercel relié au back | ❌ |

## Services

| Service | Image | Rôle | Exposé sur Internet |
|---|---|---|---|
| `caddy` | `caddy:2` | HTTPS automatique, reverse proxy (WebSockets inclus) | 80, 443 |
| `backend` | construit depuis `../backend` | FastAPI | non (port 8000 interne) |
| `languagetool` | `erikvl87/languagetool` | grammaire | non |
| `ollama` | `ollama/ollama` | LLM de secours | non |

Volumes : `models` (cache Whisper/Kokoro, `HF_HOME=/models`), `ollama` (modèles), `caddy_data` (certificats).

## Avant le premier lancement

1. `backend/.env` rempli (voir [../backend/README.md](../backend/README.md)), avec `ALLOWED_ORIGINS` contenant l'URL Vercel.
2. Dans `Caddyfile`, remplacer `causette-api.duckdns.org` par ton sous-domaine si besoin.

## Commandes

```bash
cd deploy
docker compose up -d --build                       # lancer / mettre à jour
docker compose exec ollama ollama pull qwen3:4b    # une seule fois
docker compose ps                                  # tous les services "running"
docker compose logs -f backend
curl https://causette-api.duckdns.org/health
```

Mise à jour après modification : `cd ~/causette && git pull && cd deploy && docker compose up -d --build`.

En local, Caddy échouera à obtenir un certificat (domaine non pointé) : tester le back seul avec `docker compose up --build backend languagetool`.

## Budget mémoire (VM 12 Go)

| Service | RAM |
|---|---|
| Système + Docker | ~1 Go |
| Backend (Whisper small + Kokoro) | ~2–3 Go |
| LanguageTool | ~1–1,5 Go |
| Ollama + qwen3:4b | ~3–4 Go |
| **Total** | **~8–10 Go** |

Si la mémoire sature : baisser `Java_Xmx`, passer à `qwen3:1.7b`, ou `PROFILE=leger`.

## Problèmes connus / à vérifier

- Le backend n'expose pas de port en local : pour l'appeler sans Caddy, ajouter temporairement `ports: ["8000:8000"]`.
- Images ARM : `erikvl87/languagetool` et `ollama/ollama` existent en arm64 ; à confirmer pour les dépendances Python du back au premier build.

## Journal des corrections

| Date | Changement |
|---|---|
| 2026-12-17 | Création de `docker-compose.yml` et `Caddyfile` à partir de la documentation. |
