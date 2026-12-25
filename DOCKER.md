# Docker : l'essentiel pour Causette

Petit guide pour utiliser Docker sans le maîtriser. Les commandes se tapent dans un terminal PowerShell (celui de VS Code convient), **depuis n'importe quel dossier**, sauf mention contraire.

## 1. Les trois mots à connaître

| Mot | Image mentale | Exemple dans Causette |
|---|---|---|
| **Image** | un logiciel prêt à installer, téléchargé une fois | `erikvl87/languagetool` |
| **Conteneur** | une copie de l'image qui tourne, isolée du reste du PC | le conteneur `languagetool` |
| **Port** | la porte par laquelle ton PC parle au conteneur | `localhost:8010` |

Une image, c'est la recette ; un conteneur, c'est le plat préparé avec. On peut arrêter, relancer ou jeter un conteneur sans toucher à l'image.

**Docker Desktop doit être démarré** pour que les commandes marchent (baleine immobile dans la barre des tâches, *Engine running*).

## 2. Les commandes du quotidien

| Je veux… | Commande |
|---|---|
| voir les conteneurs qui tournent | `docker ps` |
| voir **tous** les conteneurs, même arrêtés | `docker ps -a` |
| relancer un conteneur existant | `docker start languagetool` |
| l'arrêter | `docker stop languagetool` |
| voir ce qu'il affiche (erreurs, démarrage) | `docker logs languagetool` |
| suivre ses messages en direct (Ctrl+C pour sortir) | `docker logs -f languagetool` |
| voir la mémoire et le CPU utilisés | `docker stats` (Ctrl+C pour sortir) |
| le supprimer (il faudra refaire `docker run`) | `docker rm -f languagetool` |
| voir les images téléchargées | `docker images` |

Tout ça se fait aussi à la souris dans **Docker Desktop**, onglet *Containers* : ▶ démarrer, ■ arrêter, 🗑 supprimer, et un clic sur le nom pour voir les logs.

## 3. `docker run` : seulement la première fois

`docker run` **crée** un conteneur à partir d'une image (et la télécharge si besoin). On ne le fait qu'une fois :

```powershell
docker run -d --name languagetool -p 8010:8010 -e Java_Xms=512m -e Java_Xmx=1g erikvl87/languagetool
```

| Option | Rôle |
|---|---|
| `-d` | tourne en arrière-plan, le terminal reste libre |
| `--name languagetool` | le nom qu'on utilisera ensuite (`start`, `stop`, `logs`…) |
| `-p 8010:8010` | port **du PC** : port **du conteneur** |
| `-e NOM=valeur` | une variable d'environnement passée au logiciel |

Ensuite, c'est toujours `docker start languagetool`. Refaire `docker run` donne l'erreur *name already in use*.

## 4. Ma journée de travail sur Causette

```powershell
# 1. Démarrer Docker Desktop, puis :
docker start languagetool

# 2. Terminal du back (dans backend/, .venv activé)
uvicorn main:app --reload --port 8000

# 3. Terminal du front (dans causette_frontend/)
npm run dev

# En fin de journée, pour libérer ~1 Go de mémoire :
docker stop languagetool
```

Si LanguageTool est arrêté, l'app marche quand même : le LLM corrige seul, un peu moins précisément.

## 5. Plus tard : Docker Compose (étapes 6 et 7)

Quand il y a plusieurs conteneurs (back, LanguageTool, Ollama, Caddy), on ne les lance pas un par un : le fichier [deploy/docker-compose.yml](deploy/docker-compose.yml) les décrit tous, et une seule commande les gère.

Ces commandes se lancent **dans le dossier `deploy/`** (là où est le fichier) :

| Je veux… | Commande |
|---|---|
| tout construire et démarrer en arrière-plan | `docker compose up -d --build` |
| voir l'état des services | `docker compose ps` |
| suivre les logs du back | `docker compose logs -f backend` |
| relancer un service | `docker compose restart backend` |
| tout arrêter | `docker compose down` |
| lancer une commande dans un service | `docker compose exec ollama ollama pull qwen3:4b` |

`--build` reconstruit l'image du back : à mettre après chaque modification du code Python.

`docker compose down` arrête et supprime les conteneurs, mais **garde les volumes** (modèles téléchargés, certificats HTTPS) : rien n'est re-téléchargé au prochain `up`.

## 6. Quand ça ne marche pas

| Message | Cause | Solution |
|---|---|---|
| `cannot connect to the Docker daemon` / `pipe ... not found` | Docker Desktop n'est pas lancé ou pas prêt | le démarrer, attendre *Engine running* |
| `name "/languagetool" is already in use` | le conteneur existe déjà | `docker start languagetool` |
| `port is already allocated` | un autre programme ou conteneur utilise ce port | `docker ps` pour trouver le coupable, puis `docker stop <nom>` |
| le conteneur s'arrête tout seul | erreur au démarrage ou manque de mémoire | `docker logs languagetool` pour lire l'erreur |
| le PC rame | conteneurs gourmands | `docker stats`, puis arrêter ce qui ne sert pas |
| le disque se remplit | vieilles images et conteneurs inutilisés | `docker system prune` (supprime ce qui est **arrêté** et inutilisé ; confirme avec `y`) |
