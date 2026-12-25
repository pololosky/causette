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
| (format) | **pas d'espace** autour du `=` |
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
| `Error loading ASGI app. Could not import module "main"` | uvicorn lancé depuis le mauvais dossier : il faut être **dans `backend/`** (`cd backend`), là où se trouve `main.py` |
| `KeyError: 'JWT_SECRET'` au lancement | `.env` absent ou mal nommé (pas `.env.txt`) dans `backend/` |
| `401` | jeton généré avec un autre secret, ou `Bearer ` oublié |
| `503` + `Fournisseur groq indisponible : ... 404 ... model ... does not exist` dans les logs | modèle retiré par Groq : mettre un modèle de la liste actuelle dans `GROQ_MODEL` (commande dans [backend/README.md](backend/README.md), « Problèmes connus ») |
| `503` + `401` / `invalid api key` dans les logs | clé invalide ou mal copiée |
| `503` + `Fournisseur local indisponible : Connection error` | normal si Ollama n'est pas installé : ce n'est le problème que si Groq et Gemini échouent aussi |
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
2. Choisis le mode **Écrire**, puis Français → English, niveau A2, *Commencer*.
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

La commande se lance **depuis n'importe quel dossier** : elle n'utilise aucun fichier du projet, elle télécharge LanguageTool et le fait tourner dans un conteneur. Débutant avec Docker ? Voir [DOCKER.md](DOCKER.md).

1. Démarre **Docker Desktop** et attends qu'il affiche *Engine running* (la baleine de la barre des tâches ne bouge plus).
2. Ouvre un **troisième terminal** dans VS Code (*Terminal → New Terminal*) ; garde ceux du back et du front ouverts.
3. Vérifie que Docker répond : `docker --version`.
4. Lance, **une seule fois** :

```powershell
docker run -d --name languagetool -p 8010:8010 -e Java_Xms=512m -e Java_Xmx=1g erikvl87/languagetool
```

La première fois, l'image est téléchargée (plusieurs centaines de Mo). La commande affiche ensuite une longue suite de caractères : c'est l'identifiant du conteneur, tout va bien.

| Morceau | Sens |
|---|---|
| `-d` | en arrière-plan (le terminal reste utilisable) |
| `--name languagetool` | nom du conteneur, pour le retrouver |
| `-p 8010:8010` | accessible sur `localhost:8010`, là où le back le cherche |
| `-e Java_Xms=512m -e Java_Xmx=1g` | 1 Go de mémoire maximum |
| `erikvl87/languagetool` | l'image (le logiciel) à utiliser |

Attends environ 30 secondes, puis vérifie : http://localhost:8010/v2/languages doit afficher une liste de langues. Pas besoin de redémarrer le back.

**Les fois suivantes**, ne refais pas `docker run` (erreur *name already in use*) :

```powershell
docker start languagetool    # relancer (après un redémarrage du PC par exemple)
docker stop languagetool     # arrêter pour libérer la mémoire
docker ps                    # voir les conteneurs qui tournent
```

On peut aussi utiliser les boutons ▶ / ■ de l'onglet *Containers* de Docker Desktop.

| Symptôme | Piste |
|---|---|
| `cannot connect to the Docker daemon` / `pipe ... not found` | Docker Desktop n'est pas démarré ou pas encore prêt |
| `name "/languagetool" is already in use` | le conteneur existe déjà : `docker start languagetool` |
| `port is already allocated` | un autre programme utilise le port 8010 |
| la page `/v2/languages` ne charge pas | attendre encore un peu ; voir les logs avec `docker logs languagetool` |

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

1. Sur l'accueil du front, choisis le mode **Parler**, puis tes langues. Appuie sur le bouton micro, autorise le micro, dis une phrase en anglais avec une faute (« Yesterday I go to the cinema »), puis appuie à nouveau sur le bouton (carré) pour envoyer.
2. Le **premier** message vocal est lent : Whisper télécharge son modèle (~500 Mo pour `small`) puis le charge. Les suivants sont plus rapides.

✅ **C'est bon si** les corrections arrivent en notifications et que ta phrase transcrite apparaît dans l'onglet *Discussion* du bouton flottant (en bas à droite), suivie de la réponse de Causette.

| Symptôme | Piste |
|---|---|
| Erreur 500 et `TypeError: open() got an unexpected keyword argument 'metadata_errors'` dans les logs | PyAV trop récent : `pip install "av>=11,<19"` puis redémarrer le back (déjà fixé dans `requirements.txt`) |
| « Je n'ai rien entendu » | micro mal choisi dans Windows, ou enregistrement trop court |
| Erreur `413` | enregistrement de plus de 10 Mo (plusieurs minutes) |
| Transcription très lente | forcer `PROFILE=leger` dans `.env` (Whisper `base`) |

---

## Étape 5 : texte → voix

### En bref : il n'y a rien à installer à la main

Un « modèle de voix », c'est un fichier qui sait transformer du texte en son. Causette en a deux, et **les deux se téléchargent tout seuls** la première fois qu'on en a besoin :

| Moteur | Qualité | Ce qui est téléchargé automatiquement | Où |
|---|---|---|---|
| **Kokoro** (par défaut) | voix très naturelle | modèle Kokoro (~330 Mo) + un petit modèle d'analyse de l'anglais | cache Hugging Face de ton compte Windows |
| **Piper** (secours) | correcte, plus robotique, très léger | 2 voix (`fr_FR-siwis-medium`, `en_US-lessac-medium`, ~60 Mo chacune) | `backend/models/` (ignoré par Git) |

Pas besoin non plus d'installer espeak-ng : Kokoro embarque sa propre copie.

**Bascule automatique :** si le moteur choisi ne se charge pas ou plante, le back utilise l'autre tout seul (message `Voix produite par le moteur de secours` dans les logs). Si les deux échouent, le texte s'affiche quand même, sans son.

### 5.1 Tester

1. Les paquets sont déjà installés par l'étape 4 (`pip install -r requirements.txt`). Si tu avais installé avant le 20/12, relance-le une fois : PyTorch doit être en version 2.15 (la 2.16 casse Kokoro).
2. Redémarre le back.
3. Envoie un message depuis le front. Le **premier** est lent (30 s à 1 min) : téléchargement puis chargement du modèle. Les suivants prennent quelques secondes.

✅ **C'est bon si** la réponse de Causette est lue à voix haute, avec une voix française quand tu apprends le français, et anglaise pour l'anglais. Pendant qu'elle parle, l'orbe vibre au rythme de sa voix ; les corrections arrivent en notifications et restent dans le bouton flottant en bas à droite.

À essayer aussi : à l'ouverture d'une conversation neuve, Causette dit son accueil ; *Réécouter* et *Plus lentement* rejouent sa dernière réponse ; *Aide-moi* (en bas à gauche) propose 3 phrases ; dans l'onglet *Discussion*, toucher un mot affiche sa traduction et *Traduire* passe toute la discussion en français. Le bouton *Bilan* de l'en-tête (écrit et oral) résume la conversation : fautes qui reviennent, vocabulaire, conseil. À l'étape 4 du réglage, choisis une situation (restaurant, entretien…) : Causette joue le rôle et tu as une mission. L'interrupteur *Mains libres* sous le micro envoie ta phrase quand tu te tais. Les réponses s'affichent pendant qu'elles s'écrivent et la voix commence dès la première phrase.

### 5.2 Choisir le moteur (facultatif)

Dans `backend/.env`, puis redémarrer le back :

```
TTS_ENGINE=kokoro     # par défaut sur ton PC
TTS_ENGINE=piper      # pour essayer Piper
```

Ligne absente ou vide : moteur du profil (Kokoro en `standard`, Piper en `leger`). Pour vérifier lequel est actif : http://localhost:8000/health affiche `"tts": "kokoro"` ou `"tts": "piper"`.

### 5.3 Si ça casse

| Symptôme dans les logs du back | Piste |
|---|---|
| `module 'torch.jit' has no attribute 'script'` | PyTorch trop récent : `pip install "torch>=2.4,<2.16"` (déjà fixé dans `requirements.txt`) |
| `Impossible de charger le moteur de voix piper` + erreur réseau | pas d'accès Internet au premier lancement : les voix n'ont pas pu se télécharger |
| `Voix produite par le moteur de secours piper` | Kokoro a échoué : regarder l'erreur affichée juste avant |
| `Aucun moteur de voix n'a pu se charger` | les deux ont échoué : copier les erreurs au-dessus |

Une fois l'étape réussie, fais un commit.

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
3. Construis l'image du back, puis démarre les conteneurs (sans Caddy, qui échouerait en local faute de domaine) :
   ```powershell
   cd C:\Users\folli\OneDrive\Bureau\projects\Causette\deploy
   docker compose build backend
   docker compose up -d backend languagetool
   ```
   ⏳ **La première construction est longue (5 à 10 min)** : installation de PyTorch et de toutes les dépendances dans l'image. Ne ferme pas le terminal et **attends la ligne `deploy-backend  Built`**. Si elle n'apparaît pas, l'image n'existe pas et rien ne démarre. Les constructions suivantes réutilisent le cache et prennent quelques secondes.
   Ollama démarre aussi (le back en dépend) : la première fois, Docker télécharge son image (~8 Go).
4. Vérifie que tout tourne :
   ```powershell
   docker compose ps                    # backend, languagetool, ollama : "Up"
   docker compose logs --tail 20 backend   # doit finir par "Uvicorn running on http://0.0.0.0:8000"
   ```
   puis http://localhost:8000/health dans le navigateur.
5. Le front (`npm run dev`) doit fonctionner exactement comme avant. ⏳ **Le premier message prend 1 à 2 min** : le conteneur télécharge à nouveau Whisper et Kokoro (il ne voit pas ceux de ton PC). Ils sont ensuite gardés dans le volume `models`.
6. Retire les lignes `ports` ajoutées avant le commit.

Pour arrêter : `docker compose down` (garde les modèles téléchargés). Pour revenir au back « à la main » : `docker compose down`, puis `docker start languagetool` et `uvicorn` comme aux étapes 1 et 3. Les deux ne peuvent pas tourner en même temps (même port 8000).

✅ **C'est bon si** une conversation écrite et vocale marche avec le back dans Docker.

| Symptôme | Piste |
|---|---|
| `docker compose ps` n'affiche rien, `docker images` ne montre pas `deploy-backend` | la construction n'est pas allée au bout : relancer `docker compose build backend` et lire la dernière erreur |
| `port is already allocated` sur 8000 | un uvicorn lancé à la main tourne encore : l'arrêter (Ctrl+C dans son terminal) |
| Le front affiche une erreur au premier message | souvent un délai : attendre, regarder `docker compose logs -f backend` pendant le téléchargement des modèles |
| `Erreur 401` | `JWT_SECRET` de `backend/.env` différent de celui de `causette_frontend/.env.local` |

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
- [x] 1. `/api/chat` répond avec des corrections en français
- [x] 2. App écrite complète en local
- [x] 3. LanguageTool branché
- [ ] 4. Messages vocaux transcrits
- [ ] 5. Réponses lues à voix haute, versions figées
- [ ] 6. Back testé dans Docker
- [ ] 7. Back en ligne en HTTPS
- [ ] 8. Front en ligne sur Vercel
