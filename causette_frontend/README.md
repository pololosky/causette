# Causette : front (Next.js)

Interface web : choix des langues, conversation écrite et vocale, affichage des corrections, lecture de la voix.
Déployé sur Vercel. Parle **directement** au back (`NEXT_PUBLIC_API_URL`) ; seul le jeton est émis par Next.js.

> Document tenu à jour à chaque correction. Référence générale : [../documentation-causette.md](../documentation-causette.md).

⚠️ **Next.js 16.5** : certaines API diffèrent des versions précédentes. Avant d'écrire du code Next, consulter `node_modules/next/dist/docs/` (voir [AGENTS.md](AGENTS.md)). `cacheComponents` est activé dans [next.config.ts](next.config.ts).

## État

| Élément | Code | Testé avec le back |
|---|---|---|
| Écran 1 : choix langues / niveau | ✅ | – |
| Écran 2 : conversation écrite | ✅ | ❌ |
| Enregistrement vocal + envoi | ✅ | ❌ |
| Lecture de la voix (et 🔊 pour réécouter) | ✅ | ❌ |
| Route `/api/token` | ✅ | ❌ |
| Streaming WebSocket (phase 6) | ❌ | ❌ |

Vérifications passées : `npx tsc --noEmit` et `npx eslint app components lib` sans erreur.

## Structure

```
causette_frontend/
├── app/
│   ├── layout.tsx            titre, lang="fr", polices
│   ├── page.tsx              écran 1 : langue maternelle, langue apprise, niveau → localStorage
│   ├── chat/page.tsx         écran 2 : messages, champ texte, micro, corrections
│   └── api/token/route.ts    signe un JWT de 15 min avec JWT_SECRET (côté serveur)
├── components/
│   ├── Recorder.tsx          MediaRecorder (webm/opus, mp4 pour Safari)
│   ├── MessageBubble.tsx     bulle + corrections sous les messages de l'utilisateur
│   └── CorrectionCard.tsx    original barré → corrigé + explication
├── lib/
│   ├── api.ts                jeton (mis en cache 14 min), sendText, sendVoice, playAudio, types
│   └── settings.ts           useStoredSettings (localStorage), saveSettings, messages d'accueil
└── .env.local                non versionné
```

## Lancer en local

```bash
cd causette_frontend
npm install
npm run dev        # http://localhost:3000
```

Le back doit tourner sur `http://localhost:8000` (voir [../backend/README.md](../backend/README.md)).
Le micro fonctionne sur `localhost` sans HTTPS ; en production, HTTPS est obligatoire.

## Variables d'environnement

| Variable | Exemple | Visible dans le navigateur |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` / `https://causette-api.duckdns.org` | oui (sans danger) |
| `JWT_SECRET` | même valeur que `backend/.env` | **non** : ne jamais le préfixer `NEXT_PUBLIC_` |

En local : `.env.local`. En production : variables du projet Vercel.

## Fonctionnement

- **Réglages** : stockés dans `localStorage` (clé `causette-settings`) et lus avec `useSyncExternalStore` (pas de `setState` dans un `useEffect`, règle ESLint `react-hooks/set-state-in-effect`). Sans réglage, `/chat` renvoie vers `/`.
- **Message d'accueil** : fixe, selon la langue apprise (`GREETINGS`), sans appel au LLM. Il fait partie de l'historique envoyé au back.
- **Message écrit** : affiché tout de suite, puis remplacé par la version avec corrections à la réponse.
- **Message vocal** : affiché seulement après la transcription renvoyée par le back.
- **Historique** : tous les messages (rôle + texte) sont envoyés ; le back n'en garde que les 10 derniers.
- **Jeton** : demandé à `/api/token`, réutilisé 14 minutes (il expire à 15).

## Déploiement (Vercel)

- Root Directory : `causette_frontend`
- Variables : `NEXT_PUBLIC_API_URL`, `JWT_SECRET`
- Puis ajouter l'URL Vercel dans `ALLOWED_ORIGINS` du back.

## Problèmes connus / à vérifier

- `npm run build` pas encore lancé avec `cacheComponents` activé.
- Interface volontairement simple : peut être remplacée par un design maison en gardant `lib/api.ts`.
- Si le navigateur bloque la lecture automatique de l'audio, utiliser le bouton 🔊.

## Journal des corrections

| Date | Changement |
|---|---|
| 2026-12-17 | Création des écrans, composants, `lib/api.ts` et `/api/token` ; ajout de `jose`. |
| 2026-12-17 | Lecture des réglages via `useSyncExternalStore` pour corriger 2 erreurs ESLint (`set-state-in-effect`). |
