# Idées d'amélioration

Liste des ajouts possibles pour Causette, rangés par intérêt. Cocher une case quand c'est fait, avec la date.
Le détail technique de ce qui est fait se trouve dans le journal de chaque README ([front](causette_frontend/README.md), [back](backend/README.md)).

## Déjà fait

- [x] **Traduction de la transcription orale** (23/12/2026) : l'onglet *Discussion* est d'abord dans la langue pratiquée ; *Traduire* passe tout dans la langue maternelle, *Voir en anglais* revient à l'original.

## Rapide à faire, gros effet sur l'usage

- [x] **1. Causette dit son message d'accueil à voix haute** (24/12/2026). Avant, le mode oral commençait en silence. Route `/api/tts`.
- [x] **2. Bouton « Aide-moi »** (24/12/2026) quand on ne sait pas quoi dire : 3 phrases possibles, adaptées au niveau, avec traduction et écoute. Route `/api/suggest`.
- [x] **3. Réécouter et ralentir la réponse de Causette** (24/12/2026) : boutons *Réécouter* et *Plus lentement* (vitesse 0,75), très utiles en A1 et A2.
- [x] **4. Toucher un mot de la transcription** (24/12/2026) pour voir sa traduction dans le sens de la phrase et l'entendre. Route `/api/word`.

## Pour mieux apprendre

- [x] **5. Bilan en fin de conversation** (24/12/2026) : bouton *Bilan* dans l'en-tête ; chiffres, points forts, fautes qui reviennent, vocabulaire, mots mal prononcés, conseil. Route `/api/summary`.
- [x] **6. Mises en situation** (24/12/2026) : 8 situations (restaurant, entretien d'embauche, aéroport, hôtel, médecin, magasin, demander son chemin, nouveau voisin), choisies à l'étape 4 du réglage. Causette joue le rôle et fait avancer la situation, la carte *Mission* rappelle l'objectif, le bilan dit s'il est atteint. Le 25/12/2026 : étapes cochées en direct, fin de scène automatique, score en étoiles (1 à 3) avec le détail, autres missions proposées à la fin. Reste possible : un appel téléphonique (voix seule, sans orbe).
- [ ] **7. Carnet de révision** : les fautes et les mots mal prononcés deviennent des cartes à revoir à intervalles de plus en plus longs (répétition espacée).

## Plus confortable

- [x] **8. Mode mains libres** (24/12/2026) : interrupteur sous le micro. L'enregistrement part 1,8 s après la fin de la phrase, Causette réécoute après chaque réponse, pause après 8 s sans voix. Réglages à vérifier avec un vrai micro.
- [x] **9. Réponses plus rapides** (24/12/2026) : réponse affichée pendant qu'elle s'écrit, dite phrase par phrase (routes `/api/chat/stream`, `/api/voice/stream`). À l'oral, 6,6 s entre la fin de la phrase et la voix de Causette, contre ~12,7 s avant (et ~2,5 s gagnées par message quand LanguageTool n'est pas lancé). La transcription (~4 s) est maintenant l'étape la plus longue.
- [ ] **10. Application installable sur téléphone (PWA)**, avec une icône sur l'écran d'accueil.

## Plus tard (comptes et Postgres, phase 11 de la documentation)

- [ ] **11. Suivi des progrès** : jours d'affilée, minutes parlées, évolution des fautes.
- [ ] **12. D'autres langues** (espagnol, italien…). Whisper et Kokoro les gèrent déjà ; il faut surtout adapter le prompt et l'interface.

## À faire de toute façon

- [x] **Revue de l'interface (accessibilité, mobile)** (24/12/2026) : 17 points corrigés, écrans vérifiés à 375 px. Détail dans le [README du front](causette_frontend/README.md).
- [x] **Tout voir sans défiler sur PC** (24/12/2026) : accueil, réglages, modes écrit et oral tiennent dans la fenêtre (vérifié de 1280×600 à 1920×950).
- [x] **Refonte complète du design** : style « Atelier » (papier chaud, cartes blanches à filet fin, boutons noirs, bleu Causette en accent), appliqué à tous les écrans, puis épuré le 25/12/2026 (moins de décor, un seul bouton noir par écran). Le style « Carnet » (dessiné au crayon) a été essayé puis remplacé.
- [x] **Icône de l'app** (25/12/2026) : visage rond qui parle, d'où s'échappent des signes de langues (文, ア, A).
- [x] **Mode sombre** (24/12/2026) : suit le réglage du système, bouton lune / soleil pour choisir (accueil, réglages, en-tête sur PC).
- [ ] **Tester l'oral avec un vrai micro et sur un vrai téléphone.** Le seuil de prononciation n'a été réglé que sur des voix de synthèse.
- [ ] **Quelques tests automatiques pour le back** (routes, validation des entrées, lecture des réponses du modèle).

## Ordre conseillé pour la suite

1. Les tests au vrai micro et sur mobile, pour vérifier ce qui existe déjà.
2. **7** (carnet de révision) : il pourra reprendre les fautes et le vocabulaire du bilan.
3. **10** (application installable), utile pour le mode mains libres sur téléphone.
