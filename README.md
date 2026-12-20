# Rassembler pour Régner

Jeu de stratégie et de simulation politique française **Command Center sombre / géopolitique** au ton **satirique et piquant** (*Le Volatile Déchaîné*) : menez la **campagne présidentielle de mai 2027** (déplacements, maires et 500 parrainages, TV/radio, 1er tour avec les 13 candidats, débat d'entre-deux-tours, 2nd tour) puis pilotez le **Quinquennat 2027–2032** (Assemblée fragmentée de 577 députés, dissolution Art. 12 ou coalition, lois, 49.3, motion de censure Art. 50, Premier ministre + 5 pôles ministériels autonomes, Bercy, crises systémiques & 8 dossiers internationaux).

Jouable immédiatement sur **navigateur (PC, iPad, mobile)** en mode hors-ligne (PWA) et prêt pour **Google Play Store & Apple App Store** via **Capacitor 8**.

## Lancement rapide

```bash
npm install
npm run dev
```

## Scripts disponibles

- `npm run dev` — serveur de développement Vite
- `npm run build` — vérification TypeScript + build de production PWA (`dist/`)
- `npm run preview` — prévisualisation locale du build de production (`http://127.0.0.1:4173`)
- `npm run typecheck` — contrôle strict TypeScript
- `npm run lint` — ESLint 10 (incluant la pureté stricte du moteur `src/engine/`)
- `npm test` — tests unitaires (moteur pur) & d'intégration (React/Store) via Vitest 5
- `npm run test:e2e` — tests E2E multi-écrans (Desktop, iPad, Mobile & hors-ligne) via Playwright
- `npm run maps:generate` — régénère les cartes vectorielles SVG hors-ligne (`src/data/maps/`)
- `npm run cap:sync` — construit `dist/` et synchronise Capacitor 8 Android/iOS

## Architecture & Packaging Mobile

- **Moteur pur & déterministe (`src/engine/`)** : aucune dépendance UI/DOM/Capacitor, PRNG sérialisé, NLP français local instantané (`< 5 ms`) + connecteur LLM optionnel.
- **Registre unique des personnalités (`src/data/personRegistry.ts`)** : tous les vrais noms 2027 sont centralisés avec bascule intégrée vers un pack pseudonymes avant soumission sur les stores.
- **Auto-sauvegarde garantie** : sauvegarde automatique à la fin de chaque journée simulée ET immédiatement après chaque décision, + slots manuels & export/import JSON.
- Voir [docs/MOBILE_RELEASE.md](docs/MOBILE_RELEASE.md) pour la publication Android (Play Store) et iOS (App Store).
