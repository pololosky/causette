# Causette : front (Next.js)

Interface web en deux modes séparés, au style « Atelier » épuré (papier chaud, cartes blanches à filet fin, texte quasi noir, un seul bouton noir par écran, bleu Causette en accent) : **Écrire** (chat façon assistant IA, corrections sous chaque message) et **Parler** (orbe animée, voix, corrections en notifications).
Déployé sur Vercel. Parle **directement** au back (`NEXT_PUBLIC_API_URL`) ; seul le jeton est émis par Next.js.

> Document tenu à jour à chaque correction. Référence générale : [../documentation-causette.md](../documentation-causette.md).

⚠️ **Next.js 16.5** : certaines API diffèrent des versions précédentes. Avant d'écrire du code Next, consulter `node_modules/next/dist/docs/` (voir [AGENTS.md](AGENTS.md)). `cacheComponents` est activé dans [next.config.ts](next.config.ts).

## État

| Élément | Code | Testé avec le back |
|---|---|---|
| Accueil : choix du mode (Écrire / Parler) | ✅ | – |
| Choix langue maternelle / langue pratiquée / niveau | ✅ | – |
| Mode écrit (champ central puis conversation, corrections sous les messages) | ✅ | ❌ |
| Mode oral : enregistrement + onde du micro | ✅ | ❌ |
| Mode oral : orbe qui vibre avec la voix de Causette | ✅ | ❌ |
| Mode oral : corrections en notifications + panneau flottant (discussion / corrections) | ✅ | ❌ |
| Mode oral : prononciation (notification avec « Écouter », carte avec « Bonne prononciation » / « Ma prononciation ») | ✅ | ❌ |
| Route `/api/token` | ✅ | ✅ |
| Mises en situation (étape 4 du choix, carte *Mission*) | ✅ | ✅ |
| Mode oral : mains libres (arrêt au silence, écoute après chaque réponse) | ✅ | ✅ faux micro dans Chrome |
| Streaming : réponse écrite au fil de l'eau, voix phrase par phrase (phase 6, en NDJSON) | ✅ | ✅ |

Vérifications passées : `npx tsc --noEmit`, `npx eslint app components lib` et `npm run build` sans erreur.

## Structure

```
causette_frontend/
├── app/
│   ├── icon.svg              icône de l'app (onglet) : visage rond d'où s'échappent 文, ア, A ; favicon.ico et apple-icon.png en sont tirés
│   ├── layout.tsx            titre, lang="fr", police Figtree, script du thème dans <head>, viewport, <Providers>, <Toaster>
│   ├── globals.css           jetons Atelier clair + sombre (ink, muted, line, panel, primary, marker…), classes card / tile / btn / mark / wrong, orbe
│   ├── page.tsx              accueil : choix du mode Écrire / Parler
│   ├── writing/page.tsx      mode écrit  → <PracticeFlow mode="writing">
│   ├── speaking/page.tsx     mode oral   → <PracticeFlow mode="speaking">
│   └── api/token/route.ts    signe un JWT de 15 min avec JWT_SECRET (côté serveur)
├── components/
│   ├── Providers.tsx         MotionConfig reducedMotion="user" (réduire les animations si le système le demande)
│   ├── PracticeFlow.tsx      étape 1 : SetupStep, puis Header + WritingChat ou SpeakingRoom
│   ├── SetupStep.tsx         langue maternelle, langue pratiquée, niveau, situation
│   ├── MissionCard.tsx       rappel de la mise en situation : étapes cochées au fil de la conversation (2/4), rien en discussion libre
│   ├── ThemeToggle.tsx       bouton clair / sombre (accueil, réglages, en-tête sur PC)
│   ├── AppIcon.tsx           icône de l'app en SVG (même dessin que app/icon.svg) : logo et avatar de Causette
│   ├── Header.tsx, Logo.tsx  en-tête (affiché par chaque mode) : corrections, bilan, nouvelle conversation, réglages, autre mode
│   ├── MessageBubble.tsx     bulle noire pour l'utilisateur, carte blanche pour Causette (avec avatar)
│   ├── CorrectionCard.tsx    original barré en corail → corrigé surligné en jaune + explication (filet corail à gauche)
│   ├── Modal.tsx             fenêtre modale commune (focus, Tab, Échap, fond ; bas d'écran sur mobile, centrée sur PC)
│   ├── SummaryDialog.tsx     bilan de fin de conversation (score de la mission, autres missions, chiffres, analyse /api/summary, toutes les corrections)
│   ├── CorrectionsRecap.tsx  toutes les corrections, message par message (fenêtre, bilan, onglet du mode oral)
│   ├── CorrectionsDialog.tsx bouton « Corrections » de l'en-tête : le récapitulatif dans une fenêtre
│   ├── ListenButton.tsx      bouton rond « écouter » (voix de Causette, sinon voix du navigateur)
│   ├── PronunciationCard.tsx mot mal prononcé : phonétique, astuce, boutons lecture (bonne / ma prononciation)
│   ├── writing/WritingChat.tsx      champ central (accueil) puis fil + champ fixé en bas
│   └── speaking/
│       ├── SpeakingRoom.tsx  états idle → recording → thinking → speaking
│       ├── Orb.tsx           disque bleu sobre, reflets qui tournent, taille/halo selon le volume
│       ├── MicButton.tsx     bouton micro, anneaux + barres de fréquence (canvas)
│       ├── FloatingSheet.tsx panneau flottant commun (Échap, focus, fond grisé mobile) + bouton rond du bas (SheetTrigger)
│       ├── HelpButton.tsx    bouton « Aide-moi » (barre du bas, à gauche) + 3 idées de réponse
│       └── TranscriptPanel.tsx  bouton « Transcription » (à droite) + panneau Discussion / Corrections, badge, traduction, mots touchables
├── lib/
│   ├── api.ts                jeton (cache 14 min), streamChat, streamVoice (NDJSON), types, libellés langues/niveaux
│   ├── audio.ts              AudioContext partagé, useRecorder, useAudioPlayer (file de phrases), useAudioLevel, useSilenceDetector
│   ├── theme.ts              thème côté client : useTheme, saveTheme, resolveTheme
│   ├── theme-script.ts       script du <head> qui pose le thème avant l'affichage (sans React, lu par layout.tsx)
│   ├── scenarios.ts          mises en situation : titre, icône, mission et ses étapes, première réplique, idées de messages
│   ├── mission.ts            score d'une mission (étoiles et critères), notification des étapes réussies
│   ├── conversation.ts       sauvegarde des conversations (localStorage), historique envoyé au back
│   └── settings.ts           useStoredSettings (localStorage), saveSettings, accueil, idées de messages
└── .env.local                non versionné
```

### Bibliothèques d'interface (gratuites, open source)

| Paquet | Licence | Rôle |
|---|---|---|
| `motion` | MIT | animations (orbe, panneau, apparitions des messages) |
| `sonner` | MIT | notifications (corrections du mode oral, erreurs) |
| `lucide-react` | ISC | icônes |
| Web Audio API | navigateur | volume en temps réel du micro et de la voix (aucune bibliothèque) |

### Style « Atelier » (`globals.css`)

- **Esprit** : sobre et « produit pro » (style minimaliste recommandé par ui-ux-pro-max). Fond papier chaud (`paper`), grands panneaux beige (`panel`), cartes blanches à filet fin (`line`) sans ombre, texte quasi noir (`ink`). Pas de décor gratuit : un seul bouton noir par écran, pastilles d'icônes neutres, ombres réservées à ce qui est posé par-dessus. Le bleu Causette (`primary`) est réservé au micro, à l'orbe, aux icônes et aux cases cochées.
- **Classes communes** : `headline` (titre semi-gras, lettres un peu serrées : -0,03 em), `card` (carte blanche à filet, 12 px), `card-hover` (filet plus marqué au survol, sans ombre), `tile` (pastille d'icône neutre : filet fin, fond papier), `lifted` (ombre douce des fenêtres et panneaux posés par-dessus), `btn` + `btn-dark` / `btn-outline` / `btn-quiet` (44 px de haut, coins de 8 px), `mark` (correction surlignée en jaune), `wrong` (faute barrée en corail).
- **Police** : Figtree (`font-sans`), hébergée avec le site par `next/font`.
- **Couleurs** : `marker` (surlignage jaune, texte `ink` dessus), `accent` (corail : faute barrée, compteur, filet des corrections ; 4,5:1 sur blanc), `accent-strong` (corail pour du texte sur le fond), `good` (réussite), `line-strong` (filet au survol, cases vides).
- **Arrondis** : 8 px pour les boutons et pastilles (`rounded-lg`), 12 px pour les cartes et blocs (`rounded-xl`), 16 px pour les bulles et grands panneaux (`rounded-2xl`).
- **Accueil** : un aperçu de chaque mode dans sa carte, lien texte « Commencer à … » ; le seul bouton noir est *Commencer* en haut. Les aperçus sont masqués sous 640 px de haut.
- **En-tête des modes** : *Bilan* en bouton à filet (seul bouton mis en avant), réglages en texte discret, séparateur fin entre les actions et la navigation.
- **Icône** : `app/icon.svg` (onglet), `app/favicon.ico` (16/32/48) et `app/apple-icon.png` (180, carré plein) ; mêmes tracés dans `AppIcon.tsx`. Les caractères sont dessinés au trait, pas tapés en texte : ils s'affichent pareil sur tous les appareils, sans police japonaise ou chinoise.

### Mode sombre

- **Choix du thème** : attribut `data-theme` sur `<html>`. Sans choix enregistré, l'app suit le réglage du système, en direct. Le bouton lune / soleil (`ThemeToggle`) enregistre le choix (`localStorage`, clé `causette-theme`) et le synchronise entre onglets.
- **Pas de clignotement** : `THEME_SCRIPT` (`lib/theme-script.ts`) s'exécute dans le `<head>` avant le premier affichage ; `suppressHydrationWarning` sur `<html>` (méthode du guide Next « Preventing flash before hydration »). En dev, `ThemeToggle` repose l'attribut que React efface au second montage.
- **`theme-script.ts` n'importe pas React** : `layout.tsx` est un composant serveur, et Next refuse qu'il importe un fichier qui utilise un hook (la page renvoyait une erreur 500).
- **Couleurs** : chaque jeton a sa valeur claire et sombre dans `globals.css` (`:root` / `[data-theme="dark"]`), les composants ne changent pas. En sombre : fond brun-noir chaud `#141312`, cartes `#22201e`, texte `#f2eee8`, boutons « noirs » devenus clairs, bleu éclairci `#5b7fff`. Contrastes vérifiés (texte secondaire 6,9:1, texte bleu 8,2:1).
- **Règles** : sur un fond `bg-ink`, écrire le texte en `text-on-ink` (jamais `text-white`) ; sur le surlignage jaune, `on-marker` (toujours foncé). Fonds des fenêtres en `bg-black/…` (un fond `bg-ink/…` deviendrait clair en sombre).
- **Bouton du thème** : dans l'accueil, les réglages, et l'en-tête sur PC seulement (sur mobile, l'en-tête est déjà plein).

### Règles d'interface (revue UI/UX du 24/12/2026)

- **Couleurs par rôle** (`globals.css`) : `primary` (bleu Causette : micro, orbe, icônes), `primary-strong` (survol, texte bleu), `primary-muted` (bordures), `primary-soft` (fonds bleutés), `ink` (texte principal, 18:1), `muted` (texte secondaire, 7,6:1), plus celles du style Atelier ci-dessus. Utiliser ces noms, jamais les teintes Tailwind (`blue-600`, `slate-500`…).
- **Zones tactiles** : 44 px minimum (`min-h-11`, `size-11`) pour tout bouton ; les boutons à icône seule ont un `aria-label`.
- **Mobile** : marges de sécurité des iPhone via `env(safe-area-inset-*)` ; hauteurs en `dvh` ; pas de focus automatique sur écran tactile (`pointer: fine` seulement).
- **Pas de défilement de la page sur PC** : les modes écrit et oral occupent exactement la hauteur de l'écran (`h-dvh` dans `PracticeFlow`). À l'écrit, seule la liste des messages défile (en-tête et champ toujours visibles) ; à l'oral, l'orbe prend la place restante (`h-full`, 240 px max sur mobile, 288 px sur PC) au lieu d'une taille fixe. Le choix des réglages passe sur deux colonnes en `lg`. Une zone qui défile doit être `relative` : sinon les textes `sr-only` (en position absolue) qu'elle contient allongent la page entière. Le clavier mobile réduit la page (`interactiveWidget: "resizes-content"`) au lieu de recouvrir le champ.
- **Animations** : `MotionConfig reducedMotion="user"` pour motion, `motion-safe:` pour les déplacements Tailwind, `prefers-reduced-motion` pour l'orbe. Animer seulement `transform` et `opacity` ; pas de filtre flou animé.
- **Focus clavier** : contour noir net (`:focus-visible`, couche `base`) ; le champ du mode écrit le remplace par son filet qui passe au noir.
- **Lecteurs d'écran** : l'état du mode oral est dans une zone `role="status"` ; titres `h1` (masqués visuellement si besoin) sur chaque écran ; décors (`orbe`, « C » du logo, flèches) en `aria-hidden`.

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

- **Stockage local refusé** (cookies bloqués, certains modes privés, page intégrée) : toutes les lectures et écritures du `localStorage` sont protégées. Les modes marchent quand même, avec les réglages par défaut et sans sauvegarde de la conversation.
- **Délais maximaux** : pour les réponses en streaming, délai **sans nouvel événement** (et non pour toute la réponse) : 90 s à l'oral (la transcription du tout premier message charge les modèles), 45 s à l'écrit ; 45 s pour les autres requêtes. Au-delà, message « Causette met trop de temps à répondre ». Après 10–12 s d'attente, un texte explique que la première réponse est plus longue.
- **Streaming** (`streamChat`, `streamVoice` dans `lib/api.ts`, routes `/api/chat/stream` et `/api/voice/stream`) : la réponse est lue ligne par ligne (NDJSON, `TextDecoderStream`). À l'écrit, le texte s'affiche pendant qu'il s'écrit et les corrections apparaissent sous le message juste après. À l'oral, le message de l'apprenant est ajouté dès la transcription, la réponse s'écrit dans la transcription, et chaque phrase est jouée dès qu'elle arrive (`useAudioPlayer` : `begin` / `push` / `end`, un seul analyseur pour toute la réponse, l'orbe ne retombe pas entre deux phrases). Un tour interrompu avant la réponse complète (erreur, *Annuler*) est retiré de la conversation.
- **Mises en situation** (`lib/scenarios.ts`, mêmes identifiants que `backend/scenarios.py`) : étape 4 du choix (discussion libre par défaut, restaurant, entretien d'embauche, aéroport, hôtel, médecin, magasin, demander son chemin, nouveau voisin), avec la mission affichée sous la grille. Causette ouvre par la réplique de son rôle (`greetingFor`) ; les idées de premiers messages du mode écrit sont celles de la situation (`startersFor`) ; la carte *Mission* reste en haut des deux modes ; le bilan dit si la mission est remplie.
- **Fin de mission et score** : chaque mission est découpée en étapes (`steps`, ex. restaurant : entrée, plat, boisson, addition). Le front envoie les étapes déjà faites (`mission_done`), le tuteur renvoie la liste à jour (événement `mission`), gardée sur le message de Causette (`mission`) : elle survit au rechargement. La carte *Mission* coche les étapes, une notification annonce chacune. Quand la dernière est faite, Causette conclut la scène et l'écran de fin s'ouvre seul (2 s après la réponse à l'écrit, quand la voix a fini à l'oral, sans relancer l'écoute en mains libres). Le bouton *Bilan* sert à terminer avant.
- **Étoiles** (`lib/mission.ts`, calculées dans le navigateur, sans appel au tuteur) : une par critère, et 0 tant que la mission n'est pas accomplie. Critères : mission accomplie ; au moins 70 % de messages sans faute ; à l'oral, au moins 70 % de messages sans mot à reprendre et *Aide-moi* utilisé au plus une fois (message marqué `helped`), à l'écrit, au moins 5 mots par message en moyenne. Le détail s'affiche avec les chiffres. Mission inachevée : ce qu'il reste à faire.
- **Après la mission** : *Continuer la conversation*, *Rejouer la mission* (efface et recommence, sans fenêtre de confirmation) ou une autre situation de la liste *Envie d'une autre mission ?* (lancée tout de suite, depuis le début). Le bouton *Nouvelle conversation* de l'en-tête demande confirmation dans une fenêtre de l'app (plus de `window.confirm`). Une conversation par situation (clé `…-<niveau>-<situation>`, inchangée pour la discussion libre : les conversations déjà enregistrées restent).
- **Parcours** : `/` (choix du mode) → `/writing` ou `/speaking`, qui commencent par le choix des langues. Les réglages sont pré-remplis avec les derniers utilisés (`localStorage`, clé `causette-settings`, lus via `useSyncExternalStore`). Cliquer sur le badge `FR → EN · A2` de l'en-tête ramène au choix des langues ; changer de réglages repart sur une conversation neuve.
- **Deux langues en V1** : choisir la langue maternelle fixe la langue pratiquée sur l'autre, et inversement.
- **Message d'accueil** : fixe (`GREETINGS`, ou réplique de la mise en situation), sans appel au LLM ; il fait partie de l'historique envoyé au back.
- **Mode écrit** : `streamChat` (sans voix). Les points d'attente disparaissent dès le premier mot. Entrée envoie avec un clavier physique ; sur écran tactile, Entrée va à la ligne et on envoie avec le bouton. Le message s'affiche tout de suite, les corrections apparaissent dessous à la réponse. En cas d'erreur, le message est retiré du fil et remis dans le champ.
- **Mode oral** :
  - barre du bas : *Aide-moi* · micro · *Transcription*, côte à côte (l'onde du micro est au-dessus, sans prendre de largeur). Un seul panneau ouvert à la fois ; Échap le ferme ; sur mobile, le panneau de transcription grise le fond (pas *Aide-moi*, pour pouvoir lire les idées en parlant). Appuyer sur le micro ferme la transcription ;
  - *Annuler* remplace *Réécouter* pendant que Causette réfléchit : l'envoi est abandonné (`AbortController`) ;
  - accueil parlé : « Causette se prépare à te parler… » pendant le chargement de la voix ; dans une conversation neuve, Causette dit son message d'accueil (`/api/tts`). Le clic sur *Commencer* débloque le son (`getAudioContext`), sans quoi le navigateur refuserait de jouer l'audio. Si l'utilisateur appuie sur le micro avant que la voix soit prête, l'accueil n'est pas joué ;
  - *Réécouter* et *Plus lentement* (sous le texte d'aide) rejouent la dernière réponse de Causette, à vitesse normale ou à 0,75 (la voix est resynthétisée plus lentement, sans voix grave déformée). Les voix déjà produites sont gardées en mémoire (`speechCache` dans `lib/api.ts`, 60 max, pas dans le `localStorage`) : réécouter à vitesse normale ne relance pas la synthèse ;
  - *Aide-moi* (en bas à gauche) : 3 idées de réponse dans la langue pratiquée, avec leur traduction et un bouton pour les écouter (`/api/suggest`). Les idées restent valables tant qu'aucun nouveau message n'arrive ; elles restent visibles pendant l'enregistrement, pour pouvoir les lire ;
  - un appui sur le micro démarre l'enregistrement, un second l'envoie (`streamVoice`) ; appuyer pendant que Causette parle lui coupe la parole (la suite de sa réponse n'est plus dite, mais le texte et les corrections arrivent quand même) ;
  - **mains libres** (interrupteur sous le micro, mémorisé : `causette-hands-free`) : l'enregistrement s'arrête seul **1,8 s après la fin de la phrase** et part tout de suite ; Causette réécoute dès qu'elle a fini de parler (accueil, réponse, réécoute). Détection dans `useSilenceDetector` : seuil adapté au bruit de la pièce (mesuré sur les 300 premières ms, puis quand personne ne parle), 250 ms de voix au minimum pour compter comme une phrase, 60 s au maximum. Personne ne parle pendant 8 s : le micro se coupe sans rien envoyer, et un appui sur le micro reprend. Activer l'interrupteur quand Causette attend lance l'écoute ; *Annuler*, une erreur ou « rien entendu » mettent aussi en pause. Un appui sur le micro pendant l'écoute envoie tout de suite ;
  - l'onde et les anneaux du micro, et l'orbe pendant la réponse, suivent le volume réel mesuré par un `AnalyserNode` (Web Audio), via des `MotionValue` (pas de re-rendu React à chaque image) ;
  - la voix est décodée et jouée par le même `AudioContext` (créé au premier clic, exigence des navigateurs) ;
  - chaque correction arrive en notification (8 s), puis reste dans l'onglet *Corrections* du panneau flottant ; le badge compte celles non vues ;
  - prononciation : chaque mot douteux arrive en notification avec un bouton *Écouter* (bonne prononciation), puis reste dans l'onglet *Corrections* avec deux boutons : *Bonne prononciation* (voix de Causette) et *Ma prononciation* (extrait de ton enregistrement). Les extraits audio ne sont pas sauvegardés dans le navigateur (trop lourds) : après rechargement, *Bonne prononciation* utilise la voix du navigateur (`speechSynthesis`) et *Ma prononciation* disparaît ;
  - traduction : l'onglet *Discussion* affiche d'abord la transcription dans la langue pratiquée ; le bouton *Traduire* la passe dans la langue maternelle, *Voir en anglais* (ou *en français*) revient à l'original. Les messages sans traduction sont traduits en un seul appel (`/api/translate`), puis la traduction est gardée avec le message (sauvegardée dans le navigateur, pas de nouvel appel en basculant). Tant que le mode traduit est actif, les nouveaux messages sont traduits à l'ouverture du panneau (par lots de 40) ;
  - mots touchables : dans la transcription originale, toucher un mot ouvre une petite fiche (traduction dans le sens de la phrase, remarque, bouton *Écouter*) via `/api/word`. Les mots déjà cherchés sont gardés en mémoire le temps de la session. Les mots sont du texte simple avec un seul gestionnaire de clic par message (pas un bouton par mot : un lecteur d'écran lit la phrase normalement et Tab ne s'arrête pas sur chaque mot) ; au clavier, *Traduire* traduit toute la discussion ;
  - retour haptique (`navigator.vibrate`) sur mobile au début et à la fin de l'enregistrement.
- **Bilan** (bouton *Bilan* de l'en-tête, deux modes) : fenêtre avec 3 chiffres calculés dans le navigateur (messages, mots, corrections), puis l'analyse du tuteur (`/api/summary`) : phrase d'ensemble, points forts (chacun avec la phrase de l'apprenant qui le prouve, en italique), fautes qui reviennent (regroupées, avec les vraies corrections en exemple), vocabulaire à retenir (bouton écouter), conseil. À l'oral, les mots mal prononcés sont listés avec un bouton pour entendre la bonne prononciation. Le bilan est gardé tant qu'aucun nouveau message n'arrive (le rouvrir ne relance pas l'appel) ; en cas d'échec, les chiffres restent et *Réessayer* relance. Fenêtre modale : focus à l'intérieur, Tab y reste, Échap ferme, focus rendu au bouton. *Nouvelle conversation* (avec confirmation) ou *Continuer la conversation*. Sans message de l'apprenant, la fenêtre l'invite à discuter d'abord.
- **Toutes les corrections** (bouton *Corrections* de l'en-tête, avec le nombre, dans les deux modes) : fenêtre qui reprend message par message la phrase de l'apprenant et ses corrections (et, à l'oral, les mots mal prononcés, avec leurs boutons d'écoute), avec en tête « 9 corrections dans 4 messages sur 10 ». Utile quand la conversation est longue. À l'écrit, le bouton ↳ à côté d'une phrase ferme la fenêtre, fait défiler jusqu'au message et l'entoure 1,8 s. La même liste est en bas du *Bilan* (section repliée *Toutes les corrections (n)*) et dans l'onglet *Corrections* du panneau du mode oral. L'en-tête est affiché par le mode (`WritingChat`, `SpeakingRoom`), qui connaît les messages ; `PracticeFlow` lui passe le reste (`HeaderProps`).
- **Mémoire** : les conversations sont sauvegardées dans le navigateur (`localStorage`, une par mode et par réglages : `causette-conv-<mode>-<maternelle>-<pratiquée>-<niveau>`, 200 messages max) et survivent au rechargement. Le bouton *Nouvelle conversation* de l'en-tête l'efface. Les 20 derniers messages sont envoyés au back (`HISTORY_LIMIT` dans `lib/conversation.ts`).
- **Jeton** : demandé à `/api/token`, réutilisé 14 minutes (il expire à 15).

## Déploiement (Vercel)

- Root Directory : `causette_frontend`
- Variables : `NEXT_PUBLIC_API_URL`, `JWT_SECRET`
- Puis ajouter l'URL Vercel dans `ALLOWED_ORIGINS` du back.

## Problèmes connus / à vérifier

- Vérifié à 375 px (Chrome piloté, écran tactile simulé) : accueil, choix des langues, mode oral (barre du bas sans chevauchement, panneau de transcription), mode écrit, sans débordement horizontal ; modes fonctionnels avec `localStorage` refusé. Pas encore testé sur un vrai iPhone / Android, ni en paysage.
- Mots touchables : pas d'équivalent clavier mot par mot (le bouton *Traduire* traduit toute la discussion).
- Le tout premier accueil parlé peut mettre 10 s à 1 min : le back charge le moteur de voix au premier usage.
- Sur iPhone, `navigator.vibrate` n'existe pas : pas de retour haptique (sans erreur).
- Mains libres : réglages (1,8 s de silence, seuil) testés seulement avec un faux micro (voix de synthèse puis silence numérique). À ajuster avec un vrai micro et du bruit de fond ; s'il coupe trop tôt, augmenter `SILENCE_AFTER_SPEECH_MS` dans `lib/audio.ts`.
- Vérifié sans défilement de la page (Chrome piloté) aux tailles de fenêtre PC 1280×600, 1366×657, 1280×720, 1536×730 et 1920×950 : accueil, réglages, mode écrit (vide et avec 16 messages), mode oral avec mission, panneaux *Transcription* et *Aide-moi* ouverts (entre l'en-tête et les boutons). Sur mobile, l'accueil et les réglages défilent encore (375 px de large) ; le mode oral tient en 375×667.

## Journal des corrections

| Date | Changement |
|---|---|
| 2026-12-17 | Création des écrans, composants, `lib/api.ts` et `/api/token` ; ajout de `jose`. |
| 2026-12-17 | Lecture des réglages via `useSyncExternalStore` pour corriger 2 erreurs ESLint (`set-state-in-effect`). |
| 2026-12-21 | Refonte de l'interface en blanc et bleu, en deux modes séparés : accueil avec choix Écrire / Parler, puis choix des langues. Mode écrit façon assistant IA. Mode oral : orbe animée selon la voix de Causette, onde du micro, corrections en notifications (`sonner`), panneau flottant Discussion / Corrections. Ajout de `motion`, `sonner`, `lucide-react` ; suppression de `/chat` et `Recorder.tsx` ; `npm run build` validé. |
| 2026-12-21 | Conversations sauvegardées dans le navigateur (survivent au rechargement, une par mode et par réglages) ; bouton *Nouvelle conversation* ; 20 derniers messages envoyés au back. Classes Tailwind v4 : `bg-gradient-to-*` → `bg-linear-to-*`. |
| 2026-12-21 | Prononciation au mode oral : type `Pronunciation`, `PronunciationCard`, notifications avec action *Écouter*, cartes dans l'onglet *Corrections* (badge compté), `playClip` / `speakWithBrowser` dans `lib/audio.ts`. Extraits audio exclus de la sauvegarde locale. |
| 2026-12-23 | Traduction de la transcription du mode oral : bouton *Traduire* / *Voir en …* dans l'onglet *Discussion*, champ `translation` sur les messages, `translateTexts` dans `lib/api.ts`. `npm run build` validé. |
| 2026-12-24 | Mode oral : accueil dit à voix haute, boutons *Réécouter* / *Plus lentement* (0,75), bouton *Aide-moi* (`HelpButton.tsx`, 3 idées à lire ou écouter), mots cliquables dans la transcription (fiche traduction + *Écouter*). `speak`, `rememberSpeech`, `suggestReplies`, `lookupWord` dans `lib/api.ts` ; `play` / `stop` de `useAudioPlayer` stables (`useCallback`). `npm run build` validé. |
| 2026-12-24 | Revue UI/UX (skill ui-ux-pro-max) : 17 corrections. Stockage local protégé (pages blanches si refusé) ; barre du bas du mode oral sans chevauchement, un seul panneau à la fois (`FloatingSheet` : Échap, focus, fond grisé mobile) ; mots touchables sans bouton par mot ; zones tactiles de 44 px ; contraste (`slate-400` → `muted`) ; `MotionConfig reducedMotion="user"` ; état du mode oral annoncé (`role="status"`), badge dans le nom du bouton ; délais maximaux, bouton *Annuler*, textes d'attente, accueil « se prépare » ; orbe sans filtre flou ; mode écrit adapté au tactile ; titres `h1`, groupes du choix des langues nommés, décors masqués ; Geist Mono retirée ; marges de sécurité iPhone et `dvh` ; accueil compact sur mobile avec retour au toucher ; jetons de couleur par rôle. Vérifié à 375 px par captures. |
| 2026-12-24 | Bilan de fin de conversation : bouton *Bilan* dans l'en-tête (`Header`, état dans `PracticeFlow`), `SummaryDialog` (tuiles de chiffres, points forts, fautes regroupées, prononciation, vocabulaire, conseil), `ListenButton`, `summarize` dans `lib/api.ts`. Logo sans texte sous 400 px (4 boutons dans l'en-tête). Vérifié à 375 px dans Chrome piloté : bilan affiché, focus dans la fenêtre, Échap ferme, réouverture sans nouvel appel. |
| 2026-12-24 | Mises en situation : `lib/scenarios.ts`, étape 4 « La situation » dans `SetupStep` (grille de 9 choix, mission affichée), `MissionCard` dans les deux modes, `greetingFor` / `startersFor` dans `lib/settings.ts`, `scenario` dans `Settings` (envoyé au back), clé de conversation par situation, situation dans le sous-titre du bilan et le nom du bouton Réglages. Vérifié à 375 px. |
| 2026-12-24 | Mode mains libres : `useSilenceDetector`, `readHandsFree` / `saveHandsFree` (`lib/audio.ts`), interrupteur `role="switch"` sous le micro, textes d'aide adaptés, boucle écoute → réponse → écoute. Testé dans Chrome avec un faux micro : envoi automatique ~1,8 s après la phrase, nouvelle écoute après la réponse, pause après 8 s de silence. Espacements du mode oral resserrés, orbe réduite sous 700 px de haut. |
| 2026-12-24 | Streaming : `streamChat` / `streamVoice` (NDJSON, délai sans événement), file de lecture des phrases dans `useAudioPlayer` (`SpeechQueue`), mode écrit et mode oral branchés sur `/api/chat/stream` et `/api/voice/stream`. `sendText`, `sendVoice` et `TutorResponse` retirés (les routes sans streaming restent côté back). Mesuré dans Chrome : à l'oral, 6,6 s entre la fin de la phrase et la voix de Causette (avant ~12,7 s). `npm run build` validé. |
| 2026-12-24 | Tout tient dans l'écran sur PC, sans défilement de la page. Modes écrit et oral en hauteur d'écran (`h-dvh`) : à l'écrit, seule la liste défile (l'en-tête disparaissait en défilant : textes `sr-only` hors de la liste, corrigé avec `relative`) ; à l'oral, orbe de taille adaptée à la place restante, carte *Mission* sur une ligne, panneaux remontés à 10rem du bas. Réglages sur deux colonnes en `lg` (langues côte à côte, 5 niveaux sur une ligne, situations sur 2 lignes, *Commencer* à côté de la mission, lien *Changer de mode* dans la carte). Accueil un peu resserré. `interactiveWidget: "resizes-content"` dans `layout.tsx`. Avant : réglages +172 à +316 px, oral +84 à +132 px sur portable. |
| 2026-12-24 | Récapitulatif de toutes les corrections : bouton *Corrections* (avec compteur) dans l'en-tête des deux modes → `CorrectionsDialog` ; section repliée *Toutes les corrections* dans le bilan ; même présentation (`CorrectionsRecap`, par message) dans l'onglet du mode oral. À l'écrit, saut vers le message depuis le récapitulatif ou le bilan. Fenêtre modale commune extraite du bilan (`Modal`). Vérifié dans Chrome à 1366×657 et 375×812 : compteur, liste, saut et surlignage, section du bilan, mode oral avec prononciation, en-tête mobile sans débordement (6 boutons). |
| 2026-12-24 | Aperçu de la refonte « dessinée » sur `/apercu` (page de test, non indexée, rien d'autre n'est modifié) : `app/apercu/page.tsx`, `app/apercu/sketch.css`, `components/sketch/SketchHome.tsx`. Bords tremblés (rayons irréguliers + filtre SVG `#sk-rough` sur les seuls calques de bordure et d'ombre, le texte reste net), ombre franche à l'encre, surligneur et flèche qui se dessinent (coupés si l'utilisateur réduit les animations), petits dessins au trait, papier pointé. Titres en Kalam, texte en Nunito (`next/font`, hébergées avec le site). Trois palettes à comparer : *Carnet*, *Feutres*, *Terracotta*. Vérifié dans Chrome : aucun défilement à 1366×657 et 1920×950 ; à 1280×600, 49 px de trop, soit la hauteur de la barre de test. |
| 2026-12-24 | Refonte « Carnet » appliquée à toute l'application (palette choisie parmi les 3 de l'aperçu ; page `/apercu` et `SketchHome` supprimées). Jetons dans `globals.css` (papier `#fbf8f1`, encre `#1f2a44`, bleu stylo `#2b59c3`, surligneur `#ffcf33`, corail `#f25c54`, contrastes vérifiés), classes `sk-*` communes, Kalam + Nunito à la place de Geist, filtre `#sk-rough` dans `layout.tsx`, notifications en carte dessinée. Accueil, logo, en-tête (bouton *Bilan* surligné, compteur corail), réglages, bulles dessinées, corrections (faute barrée corail, correction surlignée), prononciation, mission (post-it jaune), récapitulatif, bilan, fenêtres, mode oral (orbe en cercle griffonné avec halo jaune, micro, boutons ronds, panneaux, interrupteur *Mains libres*). `sketch/Doodles.tsx` pour les dessins partagés. Focus clavier en pointillés. Vérifié dans Chrome à 1366×657, 1280×600 et 375×812 : aucun défilement sur PC (accueil, réglages, écrit, récapitulatif, oral, panneau). `npm run build` validé. |
| 2026-12-24 | Aperçu d'une nouvelle direction « Atelier » sur `/apercu` (page de test, non indexée ; le reste de l'app garde Carnet) : `app/apercu/page.tsx`, `app/apercu/preview.css`, `components/preview/PreviewHome.tsx`. Inspirée des sites de prise de notes modernes (principes relevés sur evernote.com, sans reprendre leur identité) : papier chaud `#f9f6f2`, grand panneau beige `#f4eee5`, cartes blanches à filet `#e7e7e7`, texte `#141414`, boutons noirs, titre Figtree semi-gras à lettres serrées, étiquettes pastel, aperçu de chaque mode dans sa carte, morceaux d'interface (mission, bilan) qui flottent dans les marges. Vérifié dans Chrome : aucun défilement à 1280×600, 1366×657, 1536×730 et 1920×950 (les aperçus des modes sont masqués sous 640 px de haut). |
| 2026-12-24 | Refonte « Atelier » appliquée à toute l'application, à la place de Carnet (page `/apercu`, `components/preview/` et `components/sketch/` supprimés). Nouveaux jetons et classes communes dans `globals.css` (plus de filtre SVG ni de papier pointé), Figtree à la place de Kalam + Nunito, notifications en carte blanche. Accueil repris de l'aperçu ; logo noir ; en-tête (*Bilan* en bouton noir, réglages en carte à filet, compteur corail) ; réglages (choix noirs quand ils sont pris) ; bulles noires / cartes blanches ; corrections et prononciation en cartes à filet coloré à gauche ; mission avec pastille pêche ; fenêtres et panneaux en cartes blanches posées ; mode oral : orbe en disque bleu sobre (taches de lumière qui tournent, sans point pincé au centre), micro bleu, boutons ronds à filet, interrupteur classique. Vérifié dans Chrome à 1366×657, 1280×600 et 375×812 : aucun défilement sur PC (accueil, réglages, écrit, récapitulatif, oral, panneau). `npm run build` validé. |
| 2026-12-24 | Mode sombre pour Atelier : jetons clair / sombre dans `globals.css`, `lib/theme-script.ts` (script du `<head>`, sans clignotement), `lib/theme.ts` (`useTheme` par `useSyncExternalStore`, `saveTheme`), `ThemeToggle` dans l'accueil, les réglages et l'en-tête (PC). Jeton `on-ink` pour le texte des boutons et bulles foncés, `on-marker` pour le surlignage, fonds des fenêtres en noir transparent, micro éclairci au survol, `themeColor` clair / sombre. Erreur corrigée en route : `layout.tsx` importait un fichier contenant un hook (erreur 500), script séparé dans `theme-script.ts`. Vérifié dans Chrome : suit le système (sombre → `#141312`, clair → `#f9f6f2`), le bouton bascule et enregistre, le choix tient après rechargement ; tous les écrans en sombre à 1366×657, 1280×600 et 375×812, sans défilement sur PC. `npm run build` validé. |
| 2026-12-25 | Atelier épuré (skill ui-ux-pro-max, style minimaliste) : accueil sans cartes flottantes ni étiquettes pastel, titre plus petit (`text-6xl` max), cartes des modes avec lien texte au lieu d'un 2e bouton noir ; pastilles d'icônes neutres (`tile`) au lieu des pastels (jetons `lilac` / `peach` / `mint` et classe `chip` supprimés) ; arrondis unifiés (boutons 8 px, cartes 12 px) ; ombres retirées des cartes au survol et du champ d'écriture, adoucies sur les fenêtres, l'orbe et le micro ; titres moins serrés ; en-tête : *Bilan* en bouton à filet, réglages en texte discret, séparateur. Vérifié dans Chrome en clair et en sombre à 1366×657, 1280×600 et 375×812 : aucun défilement sur PC. `npm run build` validé. |
| 2026-12-25 | Icône de l'app : visage rond qui parle, d'où s'échappent 文, ア et A (tracés au trait), sur fond bleu Causette. `app/icon.svg`, `app/favicon.ico` (remplace celui de Next), `app/apple-icon.png`, composant `AppIcon` utilisé pour le logo et l'avatar de Causette (à la place du « C »). |
| 2026-12-25 | Fin de mission et score : étapes par situation (`steps` dans `lib/scenarios.ts`, `missionDone`, `missionComplete`), `lib/mission.ts` (`missionScore`, `announceSteps`, `openMissionEnd`), `mission_done` envoyé par `streamChat` / `streamVoice`, événement `mission`, champs `mission` et `helped` sur les messages. Carte *Mission* avec étapes cochées et compteur ; notification par étape (aucune à la dernière : l'écran de fin s'ouvre, notifications fermées) ; résultat en étoiles et critères en tête du bilan (titre *Fin de la mission*) ; liste des autres missions ; *Rejouer la mission* sans `window.confirm` ; confirmation de *Nouvelle conversation* dans une fenêtre de l'app. Vérifié dans Chrome avec le vrai back : partie au restaurant en 3 messages (1/4 → 3/4 → 4/4, écran de fin 3 étoiles) ; partie inachevée avec fautes en sombre (0 étoile, « il te reste : un plat, l'addition ») ; rejouer (aucune fenêtre du navigateur, conversation vide) ; passage à l'hôtel (0/3, réglages enregistrés) ; confirmation Annuler / Effacer. Aucun défilement sur PC. `npm run build` validé. |
| 2026-12-25 | Fin de mission à l'oral vérifiée dans Chrome avec un faux micro (phrase « Can I have the bill, please? » dite par la voix du back) et le vrai back, la mission restaurant à 3/4 : carte à 4/4 pendant que Causette réfléchit, réplique de clôture dite (« Here is your bill… goodbye! »), écran de fin ouvert seulement quand la voix a fini (3 étoiles, critère de prononciation et d'aide affiché). En mains libres, l'écoute ne repart pas derrière l'écran de fin ; au micro manuel, même résultat ; *Rejouer la mission* repart à 0/4 avec l'accueil redit. Aucun changement de code nécessaire. Non testé : le compteur *Aide-moi* en conditions réelles. |
