# Causette : back (FastAPI)

API du tuteur : transcription (Whisper), vérification grammaticale (LanguageTool), réponse et corrections (LLM), voix (Kokoro ou Piper).
Hébergée sur Oracle Cloud derrière Caddy (voir [../deploy/README.md](../deploy/README.md)).

> Document tenu à jour à chaque correction. Référence générale : [../documentation-causette.md](../documentation-causette.md).

## État

| Phase | Contenu | Code | Testé |
|---|---|---|---|
| 1 | `/api/chat` + chaîne LLM Groq → Gemini → Ollama | ✅ | ✅ (Groq ; bascule vers Gemini constatée) |
| 2 | Indices LanguageTool | ✅ | ✅ |
| 3 | `/api/voice` (Whisper) | ✅ | 🟡 décodage audio vérifié ; transcription à confirmer depuis le front |
| 4 | Voix de la réponse (Kokoro / Piper + bascule) | ✅ | 🟡 les deux moteurs testés seuls (FR et EN) ; à confirmer depuis le front |
| – | Prononciation (mots douteux, astuce, audio du mot dit / bien dit) | ✅ | 🟡 testé avec voix de synthèse (native et accentuée) ; à confirmer au micro |
| 6 | Streaming : `/api/chat/stream`, `/api/voice/stream` (NDJSON, voix phrase par phrase) | ✅ | ✅ TestClient et navigateur (faux micro) |
| – | Mises en situation (`scenario` : restaurant, entretien…) | ✅ | ✅ rôle tenu, étapes de la mission cochées à chaque tour, scène conclue à la fin |
| 7 | Profils matériels | ✅ | ❌ |
| 10 | Tests automatisés | ❌ | ❌ |

## Structure

```
backend/
├── main.py            routes, limites d'entrée, limitation de débit, chargement des moteurs
├── auth.py            vérification du JWT (HS256, secret partagé avec le front)
├── hardware.py        choix du profil (PROFILE, sinon GPU / RAM)
├── prompts.py         prompt système du tuteur « Causette »
├── scenarios.py       mises en situation : rôle de Causette, mission de l'apprenant et ses étapes
├── config.yaml        profils leger / standard / puissant
├── engines/
│   ├── llm.py         fournisseurs compatibles OpenAI, bascule automatique sur erreur
│   ├── grammar.py     appel LanguageTool (renvoie [] si indisponible, puis ne réessaie qu'après 60 s)
│   ├── streaming.py   extraction de "reply" dans le JSON en cours d'écriture, découpage en phrases
│   ├── stt.py         faster-whisper
│   └── tts.py         KokoroTTS / PiperTTS / FallbackTTS (bascule entre les deux)
├── models/            voix Piper, téléchargées automatiquement (non versionné)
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

### Modèles téléchargés automatiquement

Rien à installer à la main : chaque modèle est téléchargé au premier usage (le premier message vocal ou lu à voix haute est donc lent).

| Modèle | Taille | Emplacement |
|---|---|---|
| Whisper (`small` en profil `standard`) | ~500 Mo | cache Hugging Face (`HF_HOME`, `/models` dans Docker) |
| Kokoro-82M + `en_core_web_sm` (spaCy) | ~330 Mo | cache Hugging Face / `.venv` |
| Voix Piper `fr_FR-siwis-medium`, `en_US-lessac-medium` | ~60 Mo chacune | `PIPER_VOICES_DIR` (défaut `backend/models/`, `/models/piper` dans Docker) |

espeak-ng n'a pas besoin d'être installé sur Windows : Kokoro embarque sa propre copie (vérifié le 20/12 en FR et EN). Le `Dockerfile` l'installe quand même sous Linux.

Le profil est détecté automatiquement (≥ 8 Go de RAM → `standard`) ; on peut le forcer avec `PROFILE=` dans `.env`.

## Variables d'environnement (`.env`)

| Variable | Exemple | Rôle |
|---|---|---|
| `GROQ_API_KEY` / `GROQ_MODEL` | `gsk_...` / `qwen/qwen3.8-27b` | LLM principal |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | `AIza...` / `gemini-flash-lite-latest` | LLM de relais |
| `JWT_SECRET` | 64 caractères hexadécimaux | **identique** à celui du front |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | origines CORS, séparées par des virgules, sans `/` final (défaut : `http://localhost:3000`) |
| `LANGUAGETOOL_URL` | `http://localhost:8010` | remplacé par `http://languagetool:8010` dans Docker |
| `OLLAMA_URL` | `http://localhost:11434/v1` | remplacé par `http://ollama:11434/v1` dans Docker |
| `PROFILE` | *(vide)* | `leger` / `standard` / `puissant` pour forcer |
| `TTS_ENGINE` | *(vide)* | `kokoro` / `piper` : remplace seulement le moteur de voix du profil ; l'autre sert de secours |
| `PRONUNCIATION_THRESHOLD` | `0.6` | confiance Whisper sous laquelle un mot est signalé (plus haut = plus sévère) |
| `PIPER_VOICES_DIR` | *(vide)* | dossier des voix Piper (défaut `backend/models/` ; `/models/piper` dans Docker) |

Un fournisseur sans clé est simplement ignoré ; Ollama est toujours tenté en dernier.

⚠️ Pas d'espace autour du `=` (`GROQ_API_KEY=...`) : python-dotenv le tolère, mais pas l'`env_file` de Docker.

## Contrat d'API

Toutes les routes `/api/*` exigent `Authorization: Bearer <jeton>` et sont limitées à **20 requêtes/minute/IP**.

### `GET /health`
`{ "status": "ok", "profile": "standard", "tts": "kokoro" }` (`tts` = moteur de voix préféré)

### `POST /api/chat` (JSON)
```json
{ "native_lang": "fr", "target_lang": "en", "level": "A2",
  "message": "Yesterday I go to the market",
  "history": [{ "role": "assistant", "content": "Hi! What did you do yesterday?" }],
  "want_audio": true, "scenario": "restaurant" }
```
`scenario` (facultatif, `free` par défaut) : `free`, `restaurant`, `interview`, `airport`, `hotel`, `doctor`, `shopping`, `directions`, `neighbour` (liste dans `scenarios.py`, la même que `lib/scenarios.ts` côté front). Causette joue alors le rôle (serveur, recruteur…) et fait avancer la situation vers la mission de l'apprenant. Accepté aussi par `/api/voice`, `/api/suggest` (idées adaptées au rôle) et `/api/summary` (la phrase d'ensemble dit si la mission est remplie).

`mission_done` (facultatif, mise en situation) : identifiants des étapes déjà réussies (ex. `["starter", "drink"]`, liste dans `scenarios.py`). Le tuteur sait ce qu'il reste à faire et renvoie la liste à jour : champ `mission_done` dans la réponse de `/api/chat` et `/api/voice` (`null` en discussion libre), événement `{"type": "mission", "done": [...]}` après `corrections` en streaming. Une étape ne se décoche jamais ; les identifiants inconnus sont ignorés. Quand la dernière étape est faite, Causette conclut la scène dans son rôle, sans nouvelle question. À l'oral (formulaire), `mission_done` est un texte JSON.

### `POST /api/voice` (multipart)
Champs : `audio` (webm/opus ou mp4), `native_lang`, `target_lang`, `level`, `history` (JSON en texte), `scenario` et `mission_done` (JSON en texte), facultatifs.

### Réponse (les deux routes)
```json
{ "transcript": null, "reply": "...",
  "corrections": [{ "original": "I go", "corrected": "I went", "explanation": "..." }],
  "audio_b64": "UklGRi...", "provider": "groq" }
```
`transcript` est rempli pour `/api/voice`.

`/api/voice` ajoute `pronunciation` (vide pour `/api/chat`) :
```json
"pronunciation": [{ "word": "weather", "heard": "wear", "confidence": 0.14, "phonetic": "wéther",
                    "tip": "Le 'th' : langue entre les dents…", "user_audio_b64": "UklG…", "correct_audio_b64": "UklG…" }]
```
`word` = mot que l'apprenant voulait dire (deviné par le tuteur), `heard` = mot compris par Whisper, `user_audio_b64` = extrait de l'enregistrement de l'apprenant autour du mot, `correct_audio_b64` = le mot prononcé par Causette (TTS).

Les 3 mots signalés au maximum ajoutent environ 1 s de synthèse vocale à la réponse. `audio_b64` vaut `null` si la synthèse échoue (le texte est quand même renvoyé).

### `POST /api/translate` (JSON)
Traduction à la demande de la transcription du mode oral, en un seul appel au LLM.
```json
{ "source_lang": "en", "target_lang": "fr", "texts": ["Hi! What did you do?", "I go to the cinema."] }
```
Réponse : `{ "translations": ["Salut ! Qu'as-tu fait ?", "Je suis allé au cinéma."], "provider": "groq" }` (même nombre, même ordre). 1 à 40 textes de 4 000 caractères max ; les fautes de l'apprenant sont traduites selon le sens, sans être corrigées. Si un fournisseur renvoie un nombre de traductions différent, le suivant prend le relais ; 503 si aucun ne répond correctement.

### `POST /api/tts` (JSON)
Voix seule : message d'accueil, boutons *Réécouter* / *Plus lentement*, mot touché dans la transcription, idées de *Aide-moi*.
```json
{ "text": "Hi! What did you do this weekend?", "lang": "en", "speed": 0.75 }
```
Réponse : `{ "audio_b64": "UklG…" }`. `speed` de 0,5 à 1,5 (1 par défaut ; 0,75 = plus lentement), via `speed` chez Kokoro et `length_scale` chez Piper. 503 si aucun moteur de voix ne marche. Limite : 40/minute.

### `POST /api/chat/stream` (JSON) et `POST /api/voice/stream` (multipart)
Mêmes entrées que `/api/chat` et `/api/voice`, mais la réponse arrive **au fil de l'eau** (utilisées par le front ; les deux routes sans streaming restent). Format NDJSON (`application/x-ndjson`) : un objet JSON par ligne, dans cet ordre :

| Événement | Contenu |
|---|---|
| `transcript` | (oral) `text` : ce que l'apprenant a dit. Vide = rien entendu, suivi directement de `done`. |
| `reply_delta` | `text` : morceau de réponse à ajouter au texte déjà reçu |
| `reply` | `text` : réponse complète, fait foi |
| `corrections` | `corrections` : même format que `/api/chat` |
| `audio` | `index`, `text` (la phrase), `audio_b64` (WAV, ou `null` si la synthèse échoue). Une phrase à la fois, dans l'ordre, **dès qu'elle est prête** : la première arrive souvent avant `reply`. |
| `audio_end` | plus aucune phrase à venir (`/api/voice/stream`, ou `/api/chat/stream` avec `want_audio`) |
| `pronunciation` | (oral) même format que `/api/voice` |
| `done` | `provider` |
| `error` | `message` : à tout moment, puis fin du flux (fournisseurs indisponibles, transcription échouée…) |

Les erreurs d'entrée (401, 413, 422) sont renvoyées avant le flux, comme pour les autres routes. Limite : 20/minute chacune.

Mesuré en local (CPU, profil `standard`, phrase de 4 s) : à l'oral, texte de la réponse à **4,8 s** et **première phrase dite à 6,3 s** après l'envoi, contre ~12 s pour entendre la réponse avec `/api/voice`. À l'écrit, premier mot en ~0,5 s.


### `POST /api/suggest` (JSON)
Bouton *Aide-moi* : 3 idées de réponse au dernier message de Causette, adaptées au niveau.
```json
{ "native_lang": "fr", "target_lang": "en", "level": "A2", "history": [{ "role": "assistant", "content": "What did you do this weekend?" }] }
```
Réponse : `{ "suggestions": [{ "text": "I watched a movie.", "translation": "J'ai regardé un film." }], "provider": "groq" }`. `history` obligatoire (1 à 60 messages, les 20 derniers sont utilisés).

### `POST /api/summary` (JSON)
Bilan de fin de conversation (bouton *Bilan* de l'en-tête, modes écrit et oral).
```json
{ "native_lang": "fr", "target_lang": "en", "level": "A2", "mode": "speaking",
  "messages": [{ "role": "user", "content": "Yesterday I go to the cinema." }, …],
  "corrections": [{ "original": "I go", "corrected": "I went", "explanation": "…" }],
  "mispronounced": ["weather"] }
```
Réponse :
```json
{ "headline": "C'était une conversation agréable…",
  "strengths": [{ "text": "Tu as raconté ta soirée dans l'ordre…", "quote": "after we eated a pizza" }],
  "mistakes": [{ "pattern": "Verbes irréguliers au passé", "explanation": "…",
                 "examples": [{ "original": "I go", "corrected": "I went" }] }],
  "vocabulary": [{ "word": "goosebumps", "translation": "frissons" }],
  "tip": "…", "provider": "groq" }
```
2 à 60 messages, dont au moins un de l'apprenant (sinon 422) ; 60 corrections et 30 mots max. Le modèle désigne les exemples de fautes par **numéro** de correction, et le back les remplace par les vraies corrections (`parse_summary`) : il ne peut pas inventer de faute, et un numéro hors liste est ignoré. Sans correction, `mistakes` est vide. Chaque point fort cite un passage de l'apprenant (`quote`) : le back l'écarte si la citation n'est pas dans ses messages (sans ce contrôle, 1 essai sur 2 citait des mots de Causette ; avec, 0 sur 3). Il ne doit pas décrire de sons (descriptions souvent fausses : « le *ea* de *weather* est long » vu en test). Limite : 10/minute.

### `POST /api/word` (JSON)
Mot touché dans la transcription : traduction **dans le sens de la phrase**, plus une remarque courte.
```json
{ "word": "book", "sentence": "I want to book a table for two.", "source_lang": "en", "target_lang": "fr" }
```
Réponse : `{ "translation": "réserver", "note": "verbe", "provider": "groq" }`. Limite : 40/minute.

### Validation et erreurs
| Code | Cas |
|---|---|
| 401 | jeton absent, invalide ou expiré |
| 413 | audio > 10 Mo |
| 422 | langue hors `fr`/`en`, niveau hors `A1`–`C1`, mise en situation inconnue, langues identiques, message vide ou > 1 000 caractères, historique mal formé, de plus de 60 messages, ou rôle autre que `user`/`assistant` |
| 429 | limite de débit dépassée |
| 503 | aucun fournisseur LLM n'a répondu (ou, pour `/api/tts`, aucun moteur de voix) |

## Choix d'implémentation

- **Chargement différé** : Whisper et le TTS ne sont chargés qu'au premier appel qui en a besoin (`get_stt`, `get_tts`). La phase 1 démarre sans eux ; le premier message vocal est donc plus lent.
- **Mémoire (historique)** : le LLM n'a pas de mémoire propre ; le front renvoie l'historique à chaque message. Le back en garde les **20 derniers messages** (`MAX_HISTORY_MESSAGES`, soit 10 échanges) et refuse au-delà de 60 reçus (`MAX_HISTORY_RECEIVED`, erreur 422). Les rôles `system` venant du client sont refusés (pas d'injection de prompt).
- **Format JSON** : dans l'historique envoyé au LLM, les anciennes réponses de Causette sont réécrites en `{"reply": ...}` et le message de l'utilisateur se termine par `[Answer with the JSON object only.]`. Sans cela, avec un long historique en texte simple, le modèle l'imitait et Groq refusait la réponse (`400 Failed to generate JSON`, 3 fois sur 5 en test).
- **Ollama / Qwen3** : `/no_think` est ajouté au prompt système uniquement pour le fournisseur `local`.
- **Prononciation** (`/api/voice`) : ce n'est pas une analyse phonétique, c'est une heuristique gratuite.
  1. Whisper transcrit mot par mot (`word_timestamps=True`) avec une confiance par mot.
  2. Les mots de 3 lettres et plus sous `PRONUNCIATION_THRESHOLD` (3 max, les pires d'abord) sont envoyés au tuteur.
  3. Le tuteur devine le mot **voulu** (Whisper comprend souvent un autre mot quand la prononciation est mauvaise : « wear » pour *weather*), donne une transcription phonétique simple et une astuce dans la langue maternelle. Il écarte les mots corrects ou trop déformés pour deviner ; s'il renvoie une liste vide, rien n'est signalé ; s'il ne renvoie pas de liste (réponse mal formée), les mots douteux sont gardés sans astuce.
  4. Le back découpe l'audio de l'apprenant autour du mot (`clip_b64`) et fait prononcer le mot voulu par le TTS.
- **Voix** : `FallbackTTS` essaie le moteur choisi (`TTS_ENGINE`, sinon profil), puis l'autre s'il ne se charge pas ou échoue. Un moteur qui n'a pas pu se charger n'est plus retenté avant le redémarrage. Si les deux échouent, `audio_b64` vaut `null`.
- **Whisper et TTS** tournent dans un thread (`run_in_threadpool`) pour ne pas bloquer le serveur. Une seule synthèse vocale à la fois (`synthesize_async`, verrou) : en streaming, les phrases et les mots à reprononcer s'enchaînent sans se disputer le moteur.
- **Streaming** (`stream_turn`) :
  1. `TutorLLM.stream_text` demande la réponse morceau par morceau, **sans** `response_format` : en mode JSON, Groq renvoie tout d'un bloc à la fin (mesuré : 1 seul morceau à 1 s, contre un premier morceau à 0,3–0,5 s sans). Le prompt demande toujours du JSON et `parse_tutor_json` sait l'extraire d'un texte autour (```json). Bascule vers le fournisseur suivant seulement avant le premier morceau.
  2. `ReplyExtractor` lit le texte de `"reply"` dans le JSON pas encore terminé (échappements `\"`, `\n`, `\u00e9` coupés entre deux morceaux gérés).
  3. `SentenceSplitter` coupe en phrases (`.`, `!`, `?`, `…` suivis d'un blanc ; moins de 12 caractères = collé à la suivante). Une tâche les fait dire une par une : la synthèse (≈ 2 fois plus rapide que la lecture : 2 s pour une phrase de 3,6 s) prépare la suivante pendant que le navigateur joue la précédente.
  4. Le navigateur coupe (bouton *Annuler*, page fermée) : la tâche est annulée.
- **LanguageTool absent** : sous Windows, une connexion refusée à `localhost:8010` coûtait ~2,5 s **à chaque message**. Délai de connexion réduit à 1 s, et après un échec on ne réessaie qu'au bout de 60 s (`RETRY_AFTER_S`).
- **Réponses vérifiées** : pour `/api/translate`, `/api/suggest` et `/api/word`, une réponse JSON mal formée ou incomplète (`parse_translations`, `parse_suggestions`, `parse_word` lèvent `ValueError`) fait passer au fournisseur suivant, comme une panne.
- La limitation de débit (`slowapi`) est en mémoire : valable avec un seul processus uvicorn.
- **Mises en situation** (`scenarios.py`) : pour chaque situation, le rôle de Causette, la mission de l'apprenant et ses étapes (identifiant → ce que l'apprenant doit avoir fait lui-même), en anglais pour le modèle. `scenario_rule` est ajoutée aux prompts du tuteur et des idées, `mission_rule` (étapes faites, celles qui restent, comment conclure) au tuteur, `scenario_summary_rule` au bilan. `clean_mission` ne garde que les identifiants connus ; `mission_after` (`main.py`) ajoute aux étapes d'avant celles que le tuteur coche. Une valeur inconnue est refusée par la validation (`Literal`, 422).

## Problèmes connus / à vérifier

- Prononciation : testée sur voix de synthèse (Kokoro anglais = natif ; Piper français lisant de l'anglais = fort accent). Natif : **aucune fausse alerte** sur 5 passages (confiances ≥ 0,81). Accent : mots retrouvés (« wear » → *weather*, « body » → *beautiful*) quand la phrase reste reconnaissable ; quand Whisper en fait une autre phrase plausible (« The world is but a fuel »), le mot voulu ne peut pas être deviné. Seuil à ajuster avec de vrais enregistrements au micro (bruit de fond = confiances plus basses).
- Tests en local avec `TestClient` : l'utiliser en `with TestClient(app) as c:`. Sans `with`, chaque requête ouvre une nouvelle boucle asyncio et le client OpenAI (connexions gardées ouvertes) échoue au 2e appel (`Event loop is closed` → faux 503). Sous uvicorn il n'y a qu'une boucle : pas de problème.
- Les traductions des idées *Aide-moi* sont faites par le même modèle (Qwen) : petites fautes de français possibles (« amüsant » vu une fois en test ; température baissée à 0,6).
- Une vraie évaluation phonème par phonème demanderait un outil spécialisé (phase 14 de la documentation).
- Oral : la transcription (Whisper `small`, CPU) reste l'étape la plus longue (~4,3 s pour 4 s de parole). Le premier appel après un redémarrage paie aussi le chargement des modèles (voix : ~18 s).
- Derrière un proxy (nginx…), le streaming suppose que les réponses ne soient pas mises en tampon : le back envoie `X-Accel-Buffering: no` et `Cache-Control: no-cache`.

- Accents illisibles (`passÃ©e`) dans la sortie de `Invoke-RestMethod` : défaut d'affichage de Windows PowerShell 5.1, pas de l'API (le front et le navigateur décodent bien l'UTF-8).

- `av` (PyAV) est bloqué sous la version 19 dans `requirements.txt` : av 19 casse `faster-whisper` 1.2.1 (`TypeError: open() got an unexpected keyword argument 'metadata_errors'`). À réévaluer quand une nouvelle version de faster-whisper sortira.
- `torch` est bloqué sous la version 2.16 : elle a supprimé `torch.jit.script`, encore utilisé par `curated-transformers` 0.1 (installé par `kokoro` → `misaki[en]` → `spacy-curated-transformers` 0.3). Passer à `spacy-curated-transformers` 2.x ne marche pas : il exige `thinc` 9 et `confection` 0.1, refusés par spaCy 3.8.
- Versions de `kokoro` (0.9.4) et `piper-tts` (1.9.2) non épinglées : à figer après le test complet depuis le front.
- Piper a renommé son module `piper` en `piper_tts` (l'ancien nom disparaîtra en 2.0) : le code utilise déjà `piper_tts`.
- Compatibilité de Kokoro sur ARM (VM Oracle) à confirmer lors du déploiement.
- Les noms de modèles Groq / Gemini changent souvent (`llama-3.1-8b-instant` et `gemini-2.5-flash` ont été retirés). Symptôme : `503` côté client et `NotFoundError 404` dans les logs. Lister les modèles disponibles :
  `python -c "import os; from dotenv import load_dotenv; load_dotenv(); from openai import OpenAI; print([m.id for m in OpenAI(base_url='https://api.groq.com/openai/v1', api_key=os.environ['GROQ_API_KEY']).models.list()])"`

## Journal des corrections

| Date | Changement |
|---|---|
| 2026-12-17 | Création du back (phases 1–4 et 7) à partir de la documentation : chargement différé des moteurs, validation stricte des entrées, `/no_think` pour Ollama, erreur 503 si aucun LLM. |
| 2026-12-20 | `.dockerignore` : exclut aussi `.env.*` et les clés `*.key` / `*.pem`, pour qu'aucun secret ne soit copié dans l'image Docker (le `.env` est passé au conteneur par `env_file` au lancement). |
| 2026-12-20 | Erreur 503 sur `/api/chat` : modèles par défaut retirés par les fournisseurs (404). Nouveaux défauts après comparaison sur le prompt du tuteur : Groq `qwen/qwen3.8-27b` (~0,5 s), Gemini `gemini-flash-lite-latest` (~2 s). `ALLOWED_ORIGINS` vaut `http://localhost:3000` par défaut. |
| 2026-12-20 | **Phase 1 validée** : `/api/chat` répond via Groq avec corrections expliquées en français. Après changement de clé dans `.env`, il faut redémarrer uvicorn (`--reload` ne surveille que les `.py`). |
| 2026-12-20 | Phase 3 : `/api/voice` plantait (500, `TypeError ... metadata_errors`) car pip installait PyAV 19, incompatible avec faster-whisper 1.2.1. Ajout de `av>=11,<19` dans `requirements.txt` ; décodage webm/opus et wav vérifié avec av 18.1.1. |
| 2026-12-20 | Voix : variable `TTS_ENGINE` (choisir Kokoro ou Piper sans changer de profil) et `FallbackTTS` (bascule automatique sur l'autre moteur). Voix Piper téléchargées automatiquement (`PIPER_VOICES_DIR`), passage au module `piper_tts`. Kokoro ne se chargeait pas avec PyTorch 2.16 (`torch.jit.script` supprimé) : ajout de `torch>=2.4,<2.16`. `Dockerfile` : index CPU de PyTorch. Testé : Kokoro et Piper en FR et EN, bascule Piper → Kokoro. `/health` renvoie `tts`. |
| 2026-12-21 | `Dockerfile` : modèle spaCy `en_core_web_sm` installé dans l'image (au lieu d'être retéléchargé par Kokoro à chaque recréation du conteneur) et `PYTHONUNBUFFERED=1` (le message `[hardware] profil choisi` apparaît enfin dans `docker compose logs`). |
| 2026-12-21 | Mémoire élargie de 10 à 20 messages (`MAX_HISTORY_MESSAGES`) ; historique reçu plafonné à 60. Correction de `400 Failed to generate JSON` chez Groq avec un long historique (cause : anciennes réponses en texte simple imitées par le modèle) : réponses passées remises au format JSON + rappel en fin de message. Testé : prénom donné au 2e message retrouvé au 15e, 4/4 réponses via Groq (avant : 2/5). |
| 2026-12-21 | Prononciation au mode oral : confiance mot à mot de Whisper, mots douteux envoyés au tuteur qui devine le mot voulu + phonétique + astuce, extrait audio de l'apprenant et prononciation correcte (TTS) dans la réponse (`pronunciation`). Seuil `PRONUNCIATION_THRESHOLD` (0,6) calibré sur voix native/accentuée. `SpeechToText.transcribe` renvoie désormais texte, mots et audio décodé. |
| 2026-12-23 | Route `POST /api/translate` (traduction de la transcription orale, un appel pour tout le lot). `TutorLLM.complete_json` accepte une fonction `parse` (une réponse mal formée → fournisseur suivant) et une `temperature` (0,2 pour la traduction). Testé : traduction EN → FR via Groq, 401 sans jeton, 422 pour langues identiques, liste vide ou plus de 40 textes. |
| 2026-12-24 | Routes `POST /api/tts` (voix seule avec vitesse réglable), `POST /api/suggest` (idées de réponse *Aide-moi*) et `POST /api/word` (traduction d'un mot dans sa phrase). Paramètre `speed` dans les moteurs de voix (Kokoro `speed`, Piper `length_scale`). Testé : 0,75 allonge l'audio (Kokoro 3,2 s → 4,4 s, Piper 3,2 s → 3,8 s) ; idées A1 et B2 via Groq ; « book » → « réserver » ; 401 sans jeton, 422 vitesse hors limites ou historique vide. |
| 2026-12-24 | Route `POST /api/summary` (bilan de fin de conversation) : prompt `summary_system_prompt`, `parse_summary` (exemples de fautes par numéro de correction → vraies corrections). Testé via Groq (~1,6 s) : 4 corrections regroupées en 3 thèmes, vocabulaire traduit ; 422 avec un seul message ou sans message de l'apprenant, 401 sans jeton, numéros hors liste ignorés. Prompt resserré après test : pas de description des sons ; points forts vérifiés par citation de l'apprenant (`quote`, écartés si absente de ses messages). |
| 2026-12-24 | Mises en situation : `scenarios.py` (8 situations), champ `scenario` sur `/api/chat`, `/api/voice`, `/api/suggest`, `/api/summary` (inconnu = 422). Testé via Groq : serveur qui enchaîne sur le plat, idées de commande, bilan « tu as réussi ta mission ». |
| 2026-12-24 | Streaming : `POST /api/chat/stream` et `POST /api/voice/stream` (NDJSON : transcription, texte au fil de l'eau, corrections, voix phrase par phrase, prononciation). `TutorLLM.stream_text`, `engines/streaming.py`, `tutor_messages` et `build_pronunciation` partagés avec les anciennes routes, verrou sur la synthèse. LanguageTool absent : ne coûte plus ~2,5 s par message. Testé : extracteur sur JSON coupé tous les 1, 2, 3 et 7 caractères ; oral 6,3 s jusqu'à la première phrase dite (avant ~12 s) ; silence → `transcript` vide puis `done` ; 401, 422 avant le flux. |
| 2026-12-25 | Étapes des missions : `steps` par situation dans `scenarios.py`, `mission_rule`, `clean_mission` ; champ `mission_done` en entrée (`/api/chat`, `/api/voice`, routes en streaming) et en sortie (champ `mission_done`, événement `mission`) ; `"mission"` dans le JSON demandé au tuteur ; scène conclue sans question à la dernière étape. Testé via Groq sur une partie au restaurant en 4 tours : `starter` → (question, rien) → `main` + `drink` → `bill`, dernière réplique « Here is the bill… good night! » ; discussion libre sans événement `mission`. |
