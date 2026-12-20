# Causette : étapes à suivre

Guide pas à pas, de l'état actuel (code écrit, rien de testé) jusqu'à l'app en ligne.
Les commandes sont écrites pour **Windows / PowerShell** (terminal de VS Code).

> **Règle d'or :** une étape n'est terminée que quand son test « ✅ C'est bon si… » passe. Ne passe pas à la suivante avant.
> Après chaque correction, le README de la partie concernée est mis à jour ([backend](backend/README.md), [front](causette_frontend/README.md), [deploy](deploy/README.md)).

## Vue d'ensemble

| # | Étape | Partie | Durée indicative |
|---|---|---|---|
| 0 | Préparer l'environnement et le dépôt Git | tout | 30 min |
| 1 | Back : `/api/chat` en texte seul | back | 30 min |
| 2 | Front branché sur le back (app écrite complète) | front | 15 min |
| 3 | Grammaire avec LanguageTool | back | 15 min |
| 4 | Voix → texte (Whisper) | back | 30 min |
| 5 | Texte → voix (Kokoro ou Piper) | back | 30 min – 1 h |
| 6 | Docker en local | deploy | 30 min |
| 7 | Mise en ligne du back (Oracle + DuckDNS) | deploy | 1 – 2 h |
| 8 | Mise en ligne du front (Vercel) | front | 15 min |
| 9 | Plus tard : streaming, tests, comptes… | tout | – |

---

## Étape 0 : préparer l'environnement

### 0.1 Installer les outils

| Outil | Version | Vérifier avec |
|---|---|---|
| Python | **3.12** (pas 3.13 : Kokoro ne le supporte pas encore) | `py -3.12 --version` |
| Node.js | 20 LTS ou plus | `node --version` |
| Git | récent | `git --version` |
| Docker Desktop | récent (utile à partir de l'étape 3) | `docker --version` |

### 0.2 Créer les comptes et les clés

1. **Groq** (obligatoire pour l'étape 1) : https://console.groq.com → *API Keys* → *Create API Key*. Copie la clé (`gsk_...`), elle n'est affichée qu'une fois.
2. **Google AI Studio** (facultatif, LLM de relais) : https://aistudio.google.com → *Get API key* (`AIza...`).
3. **GitHub** : un compte, pour héberger le code.
4. Plus tard : **Vercel** (étape 8), **Oracle Cloud** et **DuckDNS** (étape 7).

### 0.3 Un seul dépôt Git pour tout le projet

Aujourd'hui, seul `causette_frontend/` est un dépôt Git (il ne contient que le commit initial de `create-next-app`). Le serveur Oracle devra cloner **tout** le projet : on fait donc un seul dépôt à la racine.

```powershell
cd C:\Users\folli\OneDrive\Bureau\projects\Causette
Remove-Item -Recurse -Force causette_frontend\.git   # supprime l'ancien dépôt (rien d'important dedans)
git init
git status
```

⚠️ Vérifie dans `git status` qu'**aucun** fichier `.env` ou `.env.local` n'apparaît. `backend/.env.example` doit apparaître (il ne contient pas de secret).

```powershell
git add .
git commit -m "Structure initiale de Causette"
```

Puis sur GitHub : *New repository* → nom `causette`, **privé**, sans README → suivre les instructions « push an existing repository ».

✅ **C'est bon si** le dépôt GitHub contient `backend/`, `causette_frontend/`, `deploy/` et aucun `.env`.

---

## Étape 1 : back, `/api/chat` en texte seul

### 1.1 Créer l'environnement Python

```powershell
cd C:\Users\folli\OneDrive\Bureau\projects\Causette\backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
```

> Si PowerShell refuse (« l'exécution de scripts est désactivée ») :
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, puis relance la commande d'activation.

Le début de ta ligne de commande doit maintenant afficher `(.venv)`.

### 1.2 Installer seulement ce qu'il faut pour la phase 1

On n'installe pas encore Whisper ni Kokoro (lourds, inutiles pour le texte) :

```powershell
pip install fastapi "uvicorn[standard]" python-multipart httpx openai pyyaml psutil pyjwt slowapi python-dotenv
```

### 1.3 Créer le fichier `.env`

```powershell
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
```

Ouvre `backend/.env` et remplis :

| Ligne | Valeur |
|---|---|
| `GROQ_API_KEY=` | ta clé Groq |
| `GEMINI_API_KEY=` | ta clé Gemini, ou **supprime la ligne** si tu n'en as pas |
| `JWT_SECRET=` | la chaîne générée par la commande ci-dessus |
| le reste | ne change rien |

> Une clé laissée à `gsk_...` ou `AIza...` (valeur d'exemple) fera échouer ce fournisseur : remplis-la ou supprime la ligne.

### 1.4 Lancer le back

```powershell
uvicorn main:app --reload --port 8000
```

Tu dois voir `[hardware] profil choisi : standard` (ou `leger`) puis `Application startup complete`.

Vérifie dans le navigateur : http://localhost:8000/health → `{"status":"ok","profile":"standard"}`.

### 1.5 Tester le tuteur

Dans un **deuxième** terminal (le premier fait tourner le serveur) :

```powershell
cd C:\Users\folli\OneDrive\Bureau\projects\Causette\backend
.venv\Scripts\Activate.ps1
$token = python -c "import jwt,os; from dotenv import load_dotenv; load_dotenv(); print(jwt.encode({'scope':'chat'}, os.environ['JWT_SECRET'], algorithm='HS256'))"
$body = @{ native_lang="fr"; target_lang="en"; level="A2"; message="Yesterday I go to school and I buyed a book"; history=@() } | ConvertTo-Json
Invoke-RestMethod -Uri http://localhost:8000/api/chat -Method Post -Headers @{Authorization="Bearer $token"} -ContentType "application/json" -Body $body | ConvertTo-Json -Depth 5
```

> Autre façon : http://localhost:8000/docs → `POST /api/chat` → *Try it out*. Dans le champ `authorization`, écris `Bearer ` suivi du jeton.

✅ **C'est bon si** la réponse contient :
- `reply` : une phrase en anglais qui se termine par une question ;
- `corrections` : au moins « go → went » et « buyed → bought », expliquées **en français** ;
- `provider` : `"groq"`.

### 1.6 Si ça casse

| Symptôme | Piste |
|---|---|
| `KeyError: 'JWT_SECRET'` au lancement | `.env` absent ou mal nommé (pas `.env.txt`) dans `backend/` |
| `401` | jeton généré avec un autre secret, ou `Bearer ` oublié |
| `503` + `Fournisseur groq indisponible` dans les logs | clé invalide, ou modèle renommé : vérifier `GROQ_MODEL` dans la console Groq |
| corrections absentes ou fausses | à noter : on ajustera le prompt (`prompts.py`) |

Note les problèmes rencontrés : ils iront dans le journal de [backend/README.md](backend/README.md).

---

## Étape 2 : front branché sur le back

Le back de l'étape 1 doit tourner.

### 2.1 Configurer

Ouvre `causette_frontend/.env.local` et remplace la valeur de `JWT_SECRET` par **exactement** celle de `backend/.env`.

### 2.2 Lancer

```powershell
cd C:\Users\folli\OneDrive\Bureau\projects\Causette\causette_frontend
npm install
npm run dev
```

### 2.3 Tester

1. Ouvre http://localhost:3000.
2. Choisis Français → English, niveau A2, *Commencer*.
3. Le message d'accueil de Causette s'affiche.
4. Écris `Yesterday I go to school` et envoie.

✅ **C'est bon si** la réponse s'affiche et que la correction « go → went » apparaît sous ton message (original barré, corrigé en vert, explication).

| Symptôme | Piste |
|---|---|
| Erreur CORS dans la console du navigateur (F12) | `ALLOWED_ORIGINS=http://localhost:3000` dans `backend/.env`, sans `/` final, puis relancer le back |
| `Erreur 401` | `JWT_SECRET` différent entre les deux fichiers ; relancer `npm run dev` après modification |
| `Jeton refusé (500)` | `JWT_SECRET` absent de `.env.local` |

🎉 À ce stade, **l'app écrite fonctionne de bout en bout**. Fais un commit.

---

## Étape 3 : grammaire avec LanguageTool

### 3.1 Lancer LanguageTool

Démarre Docker Desktop, puis :

```powershell
docker run -d --name languagetool -p 8010:8010 -e Java_Xms=512m -e Java_Xmx=1g erikvl87/languagetool
```

Attends environ 30 secondes, puis vérifie : http://localhost:8010/v2/languages doit afficher une liste de langues.

> Les fois suivantes : `docker start languagetool`.

### 3.2 Tester

Rien à changer dans le code : le back l'utilise déjà s'il répond. Envoie depuis le front des fautes d'orthographe et d'accord, par exemple en apprenant le français : `Les enfant sont aller a l'école`.

✅ **C'est bon si** les corrections d'orthographe et d'accord sont plus complètes qu'à l'étape 2. Si LanguageTool est arrêté, l'app doit continuer à marcher (le LLM corrige seul).

---

## Étape 4 : voix → texte (Whisper)

### 4.1 Installer le reste des dépendances

Arrête le back (Ctrl+C), puis dans `backend/` avec le `.venv` activé :

```powershell
pip install -r requirements.txt
```

C'est long : Kokoro installe PyTorch (plusieurs centaines de Mo). Si une erreur apparaît sur `kokoro` ou `piper-tts`, note le message : on corrigera `requirements.txt`.

Relance : `uvicorn main:app --reload --port 8000`.

### 4.2 Tester

1. Dans le front, clique 🎤 *Parler*, autorise le micro, dis une phrase en anglais avec une faute (« Yesterday I go to the cinema »), clique ⏹ *Arrêter*.
2. Le **premier** message vocal est lent : Whisper télécharge son modèle (~500 Mo pour `small`) puis le charge. Les suivants sont plus rapides.

✅ **C'est bon si** ta phrase transcrite apparaît comme ton message, avec ses corrections, puis la réponse de Causette.

| Symptôme | Piste |
|---|---|
| « Je n'ai rien entendu » | micro mal choisi dans Windows, ou enregistrement trop court |
| Erreur `413` | enregistrement de plus de 10 Mo (plusieurs minutes) |
| Transcription très lente | forcer `PROFILE=leger` dans `.env` (Whisper `base`) |

---

## Étape 5 : texte → voix

Deux options, selon ton profil (affiché au lancement du back) :

### Option A : Kokoro (profil `standard`, meilleure qualité)

1. Installe **espeak-ng** : sur le dépôt GitHub officiel `espeak-ng/espeak-ng`, section *Releases*, télécharge le `.msi` pour Windows (x64) et installe-le.
2. Relance le back.
3. Envoie un message depuis le front : le premier est lent (Kokoro télécharge son modèle depuis Hugging Face).

Si une erreur parlant d'**espeak** apparaît dans les logs pour le français, ajoute dans `backend/.env` :

```
PHONEMIZER_ESPEAK_LIBRARY=C:\Program Files\eSpeak NG\libespeak-ng.dll
```

### Option B : Piper (profil `leger`, très léger)

```powershell
cd backend\models
python -m piper.download_voices fr_FR-siwis-medium en_US-lessac-medium
cd ..
```

Puis mets `PROFILE=leger` dans `.env` et relance le back.

✅ **C'est bon si** la réponse de Causette est lue à voix haute, avec une voix française quand tu apprends le français, et anglaise pour l'anglais. Le bouton 🔊 permet de la réécouter.

> Si la synthèse échoue, le texte s'affiche quand même (sans son) : regarde les logs du back (`Échec de la synthèse vocale`).

Une fois l'étape réussie, on **fige les versions** dans `requirements.txt` (`pip freeze`) pour que le serveur installe exactement les mêmes. Fais un commit.

🎉 **La V1 complète tourne en local.**

---

## Étape 6 : Docker en local

But : vérifier que le back se construit et tourne dans un conteneur, comme sur le serveur.

1. Arrête le back lancé à la main et le conteneur LanguageTool de l'étape 3 (`docker stop languagetool`).
2. Dans `deploy/docker-compose.yml`, ajoute **temporairement** sous le service `backend` :
   ```yaml
       ports:
         - "8000:8000"
   ```
3. Lance (sans Caddy, qui échouerait en local faute de domaine) :
   ```powershell
   cd C:\Users\folli\OneDrive\Bureau\projects\Causette\deploy
   docker compose up --build backend languagetool
   ```
4. Le front (`npm run dev`) doit fonctionner exactement comme avant.
5. Retire les lignes `ports` ajoutées avant le commit.

✅ **C'est bon si** une conversation écrite et vocale marche avec le back dans Docker.

---

## Étape 7 : mise en ligne du back (Oracle Cloud)

Procédure détaillée avec captures de menus : [documentation-causette.md](documentation-causette.md), section 8. Résumé :

1. **Compte Oracle Cloud** : choisis bien la *home region* (définitive), par exemple Paris ou Marseille.
2. **VM** : Ubuntu 24.04, shape `VM.Standard.A1.Flex`, **2 OCPU / 12 Go maximum**, IP publique, télécharge la clé SSH.
3. **Ports 80 et 443** à ouvrir **à deux endroits** : la *Security List* dans la console Oracle, et `iptables` sur la VM (section 8.3).
4. **DuckDNS** : crée `causette-api` (ou une variante si pris) et mets l'IP publique de la VM.
5. **Sur la VM** :
   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker $USER      # puis se déconnecter / reconnecter
   git clone https://github.com/<ton-compte>/causette.git
   cd causette
   nano backend/.env                  # mêmes valeurs qu'en local, sauf ALLOWED_ORIGINS
   nano deploy/Caddyfile              # ton sous-domaine DuckDNS
   cd deploy
   docker compose up -d --build
   docker compose exec ollama ollama pull qwen3:4b
   ```
   Pour cloner un dépôt **privé**, il faudra un jeton GitHub (*Settings → Developer settings → Personal access tokens*) ou une clé SSH de déploiement.

✅ **C'est bon si** `https://causette-api.duckdns.org/health` répond depuis ton navigateur, avec le cadenas HTTPS.

Problèmes fréquents : *Out of capacity* (réessayer plus tard), certificat non obtenu (ports ou DNS), voir [deploy/README.md](deploy/README.md).

---

## Étape 8 : mise en ligne du front (Vercel)

1. https://vercel.com → *Add New* → *Project* → importe le dépôt `causette`.
2. **Root Directory** : `causette_frontend`.
3. **Environment Variables** :
   - `NEXT_PUBLIC_API_URL` = `https://causette-api.duckdns.org`
   - `JWT_SECRET` = la même valeur que dans `backend/.env` du serveur
4. *Deploy*, puis note l'URL obtenue (par exemple `https://causette.vercel.app`).
5. Sur la VM, ajoute cette URL dans `backend/.env` :
   ```
   ALLOWED_ORIGINS=https://causette.vercel.app,http://localhost:3000
   ```
   puis `cd ~/causette/deploy && docker compose up -d`.

✅ **C'est bon si** une conversation écrite **et** vocale fonctionne depuis l'URL Vercel, y compris sur ton téléphone.

🎉 **Causette est en ligne.** Chaque `git push` redéploie le front automatiquement ; pour le back : `git pull` puis `docker compose up -d --build` sur la VM.

---

## Étape 9 : la suite

À faire dans cet ordre, une fois l'app en ligne et stable :

| Priorité | Sujet | Pourquoi |
|---|---|---|
| 1 | Tests automatisés du back (pytest) | éviter les régressions à chaque modification |
| 2 | Ajustement du prompt sur de vraies conversations | c'est la qualité perçue de l'app |
| 3 | Streaming WebSocket (phase 6 de la doc) | réponse plus fluide, mais double la consommation de quota |
| 4 | Comptes utilisateurs + **PostgreSQL** (phase 11) | historique sauvegardé, jeton réservé aux inscrits |
| 5 | Suivi de progression, scénarios guidés, PWA | phases 12 à 16 |

---

## Suivi

Coche au fur et à mesure :

- [ ] 0. Environnement, clés, dépôt Git unique sur GitHub
- [ ] 1. `/api/chat` répond avec des corrections en français
- [ ] 2. App écrite complète en local
- [ ] 3. LanguageTool branché
- [ ] 4. Messages vocaux transcrits
- [ ] 5. Réponses lues à voix haute, versions figées
- [ ] 6. Back testé dans Docker
- [ ] 7. Back en ligne en HTTPS
- [ ] 8. Front en ligne sur Vercel
