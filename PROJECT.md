# Project: Rassembler pour Régner

**Statut du plan :** `APPROVED_IN_EXECUTION` (Validation explicite de l'utilisateur le 2026-12-19T23:12:54Z — Exécution en cours)  
**Dernière mise à jour :** 2026-12-19T23:15:00Z  
**Demande source (verbatim) :** `.agents/teamwork/ORIGINAL_REQUEST.md`  
**Rapports d'exploration (Step 0 Survey) :**
- `.agents/teamwork/explorer_survey_1/handoff.md` (Repo, environnement local, stack & versions épinglées)
- `.agents/teamwork/explorer_survey_2/handoff.md` (Audit exhaustif des exigences, mécanique de jeu & contrats)
- `.agents/teamwork/explorer_survey_3/handoff.md` (Paysage politique 2027, NLP français local & cartes hors-ligne commerciales)

---

## Décisions verrouillées (`/grill-me` Tours 1 & 2)

| # | Choix | Décision validée par l'utilisateur |
|---|---|---|
| **1** | **1A** | **NLP français 100 % local & instantané (< 5 ms)**, hors-ligne, zéro coût API en beta + **connecteur LLM/IA optionnel** configurable dans les réglages plus tard. |
| **2** | **2A** | **Campagne dense dès le 4 janvier 2027** → clôture parrainages (12 mars) → 1er tour (18 avril) → débat (28 avril) → 2nd tour (2 mai) → investiture (13–14 mai) → **Quinquennat complet (2027–2032)** avec *Bilan du Quinquennat* + option **« Continuer en mode libre »** (et défaites anticipées possibles). |
| **3** | **3A** | **Fidélité Ve République authentique** : 500 parrainages (≥ 30 départements, max 50/dép., éliminatoires selon la difficulté), Assemblée nationale post-2024 fragmentée (577 députés, 0 majorité absolue) à l'investiture, choix **Dissolution Art. 12** vs **coalition / pacte de non-censure**, navette **Sénat (348)**, **49.3 limité**, **motion de censure à 289 voix** → démission obligatoire du PM (**Art. 50**). |
| **4** | **4B+** | **Vrais noms 2027 complets** + **ton satirique et piquant** (presse satirique politique) + **registre centralisé unique des personnalités (`src/data/personRegistry.ts`)** : aucun nom réel codé en dur ailleurs dans le code/textes, permettant de basculer ou remplacer tous les noms en 1 fichier avant soumission Play Store / App Store. |
| **5** | **5B** | **« Command Center sombre / Géopolitique »** exclusivement sombre (style *Democracy 4* / *Plague Inc.*), combiné à des **cartes SVG vectorielles 100 % hors-ligne** (Monde, France 18 régions incluant 5 DROM en encart, Paris 20 arrondissements + 12 lieux de pouvoir) et surcouches visuelles dynamiques. |
| **6** | **6A** | **Web / PWA** (React 19 + Vite 8 + TypeScript 5.9 + Tailwind CSS 4 + Zustand 5 + moteur pur découplé) + **Capacitor 8** (Android Play Store / iOS App Store), sauvegardes locales multi-slots + export/import JSON, sans compte ni serveur en V1. |
| **7** | **7** | **Sauvegarde automatique systématique à la fin de CHAQUE jour simulé ET immédiatement après CHAQUE décision du joueur** (reprise exacte garantie en cas de fermeture accidentelle), sauvegardes manuelles multi-slots autorisées dans toutes les difficultés (pas de blocage imposé ; option facultative en français clair *« Mode sans retour arrière »*). |
| **8** | **8A** | **Création du candidat en 3 étapes (< 1 min)** : Nom, Parti/Mouvement, **Programme en saisie libre** (boussole 5 axes & promesses suivies en direct), choix facultatif d'un **profil d'origine** (*Maire de terrain*, *Ex-ministre*, *Outsider médiatique*, *Chef d'entreprise / Syndicaliste*) + presets rapides. |
| **9** | **9A** | **1 Premier ministre + 5 pôles ministériels clés** (*Bercy / Économie*, *Beauvau / Intérieur*, *Quai d'Orsay / Diplomatie*, *Santé & Social*, *Écologie & Énergie*), issus du registre centralisé, avec loyauté, lignes rouges, ordres ciblés, protestations/fuites satiriques/démissions (+ motion de censure PM). |
| **10** | **10A** | **Rythme « stratégie nerveuse »** : ~15–20 min la campagne 2027, ~35–50 min le Quinquennat 2027–2032 en vitesse *Normal/Rapide*, avec plein contrôle pour ralentir jour par jour en crise ou accélérer en *Ultra*. |
| **11** | **11A** | **Effets sonores discrets synthétisés localement** (Web Audio API, bouton muet immédiat dans le HUD) + **vibrations haptiques légères sur mobile** (Capacitor Haptics) + **encarts « Une de presse satirique »** (hebdomadaire satirique fictif *Le Volatile Déchaîné*). |

---

## Architecture

### 1. Stack Technique & Versions Épinglées (Vérifiées sur l'environnement local)
Environnement local vérifié : Node `v22.23.5`, `npm 12.2.2`, OpenJDK `21`, Android SDK `34–36` (`/opt/android-sdk`), `/opt/ms-playwright` (`chromium-1255`, 0 dépendance manquante).

- **Frontend & UI** : `react@^19.3.1`, `react-dom@^19.3.1`, `vite@^8.4.4`, `@vitejs/plugin-react@^6.3.1`, `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`, `zustand@^5.1.0`, `lucide-react@^1.94.0`
- **Langage & Qualité** : `typescript@^5.9.3` *(épinglé `<6.1.0` pour compatibilité `typescript-eslint@8.76.0`)*, `@types/node@^22.20.8`, `eslint@^10.17.0`, `typescript-eslint@^8.76.0`, `eslint-plugin-react-hooks@^7.1.1`, `eslint-plugin-react-refresh@^0.5.8`
- **PWA & Mobile Stores** : `vite-plugin-pwa@^2.0.0` *(Service Worker enregistré uniquement si `!Capacitor.isNativePlatform()`)*, `@capacitor/core@^8.7.1`, `@capacitor/cli@^8.7.1`, `@capacitor/android@^8.7.1`, `@capacitor/ios@^8.7.1`, `@capacitor/haptics@^8.0.2`, `@capacitor/preferences@^8.0.1`, `@capacitor/status-bar@^8.0.4` *(Capacitor v8 obligatoire pour Node 22 + Java 21 + Android SDK 36)*
- **Cartographie build-time (100 % commerciale, 0 KB D3 au runtime)** : `world-atlas@2.0.2` (**ISC**), `d3-geo@3.1.2` (**ISC**), `d3-composite-projections@2.0.0` (**BSD-3-Clause**), `topojson-client@3.1.0` (**ISC**), + géométries IGN/Etalab **Licence Ouverte 2.0** (`france-geojson` 18 régions incluant 5 DROM + `geo.api.gouv.fr` 20 arrondissements de Paris). **INTERDICTION STRICTE** d'installer `@svg-maps/france.regions` (licence `CC-BY-NC-4.0` incompatible Play Store / App Store).
- **Tests** : `vitest@^5.1.2`, `@vitest/coverage-v8@^5.1.2`, `jsdom@^31.3.0`, `@testing-library/react@^16.3.3`, `@testing-library/jest-dom@^8.0.0`, `@testing-library/user-event@^14.6.15`, `@playwright/test@1.65.1` *(pin exact correspondant au cache `chromium-1255` dans `/opt/ms-playwright`, zéro téléchargement)*.

### 2. Principes Architecturaux Structurants
1. **Pureté absolue du moteur (`src/engine/**`)** : Zéro import de `react`, `react-dom`, DOM, `window`, `Math.random()`, `Date.now()`, ou `@capacitor/*` (vérifié par règle ESLint `no-restricted-imports`). Toute la simulation est pure, déterministe (PRNG Mulberry32 sérialisé dans `GameState`) et testable sans navigateur à des milliers de jours/seconde.
2. **Registre centralisé unique des personnalités (`src/data/personRegistry.ts`)** : Chaque candidat, Premier ministre ou ministre possède un identifiant stable (`'le_pen'`, `'bardella'`, `'melenchon'`, `'lisnard'`, `'glucksmann'`, `'philippe'`, `'lecornu'`, etc.). Tous les noms affichés, partis, titres et surnoms satiriques sont résolus via `resolvePerson(id, mode)` / `interpolatePersonTokens(text, mode)` — **zéro nom réel codé en dur** dans les templates d'événements, la presse ou les composants UI. Un mode de substitution intégré (`'real' | 'fictional_safe'`) permet de tester immédiatement le basculement complet des noms avant publication sur les stores.
3. **Architecture modulaire par hooks de phase (`SimulationPhaseModule`)** : `M1` définit le registre de modules (`src/engine/runtime.ts`), `M3` exécute le réducteur maître (`simulation.ts`), `M4` (Campagne 2027) et `M5` (Présidence 2027–2032) s'enregistrent via des modules totalement indépendants — garantissant **zéro conflit de fichiers** lors du développement parallèle `M4 || M5`, puis assemblage final dans `M6`.
4. **Sauvegarde automatique systématique (`storage.ts` + `useGameStore.ts`)** :
   - Déclenchée automatiquement **à la fin de chaque journée simulée** (`trigger: 'end_of_day'`) ET **immédiatement après chaque décision/action engagée par le joueur** (`trigger: 'post_decision'`), vers un slot dédié `autosave` persisté en IndexedDB/localStorage/Capacitor Preferences (avec écriture atomique et indicateur discret dans le HUD *« Sauvegardé »*).
   - En plus : 3+ slots manuels avec aperçu (nom, date, phase, difficulté, popularité) + export/import JSON pour les beta-testeurs.
5. **Direction artistique « Command Center sombre / Géopolitique » (`5B`)** :
   - Palette sombre haute lisibilité (fond obsidienne `#090D16`, cartes ardoise `#111827`, bordures acier `#1F2937`, chiffres tabulaires `font-variant-numeric: tabular-nums`), accents sémantiques francs : cyan/bleu (info/institution), ambre/jaune (tension sociale / Gilets Jaunes), cramoisi (crise/incendie/censure), émeraude (stabilité/prospérité), violet (pandémie), bleu-blanc-rouge très mesuré dans l'en-tête institutionnel.
   - Ergonomie tactile multi-écrans : `>= 44×44 px` sur tous les boutons et marqueurs de carte, `env(safe-area-inset-*)`, 3 zones sur Desktop (`>=1024px`), split + tiroir sur iPad (`768–1023px`), barre de navigation basse + feuilles modales sur Mobile (`<768px`).
6. **Testabilité E2E native** : Paramètre URL `?seed=2027` pour rendre les scénarios Playwright 100 % déterministes, attributs ARIA français + `data-testid` stables sur tous les contrôles critiques (jauges, horloge, vitesses, cartes, choix de décision, saisie libre, alertes cabinet, sauvegardes).

---

## Code Layout & Propriété Exclusive par Jalon

```text
rassembler-pour-regner/
├── .gitignore                        # [M1] Inclut node_modules/, dist/, .agents/, coverage/, playwright-report/, test-results/
├── README.md                         # [M1] Présentation, lancement web, tests, packaging mobile
├── PROJECT.md                        # [Orchestrateur] Index global vivant
├── TEST_INFRA.md                     # [E2E Track] Architecture & inventaire des tests E2E
├── TEST_READY.md                     # [E2E Track] Signal de complétude suite E2E Tiers 1–4
├── package.json                      # [M1] Dépendances épinglées & scripts npm
├── index.html                        # [M1] <html lang="fr" class="dark">, viewport-fit=cover, theme-color sombre
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json  # [M1]
├── vite.config.ts / vitest.config.ts / playwright.config.ts / capacitor.config.ts / eslint.config.js # [M1]
├── docs/MOBILE_RELEASE.md            # [M1] Guide Play Store (Android/AAB) & App Store (iOS/Xcode/TestFlight)
├── public/                           # [M1] favicon.svg, icons/ (PWA & stores 192/512/maskable/apple-touch)
├── scripts/
│   └── generate-map-data.mjs         # [M6] Script reproductible build-time -> SVG paths hors-ligne (<60 KB gzip)
├── src/
│   ├── main.tsx / App.tsx / index.css                    # [M1] (M6 met à jour l'assemblage GameScreen/bootstrap)
│   ├── engine/                       # MOTEUR TS PUR (ZÉRO React / DOM / Capacitor / Math.random)
│   │   ├── types.ts / prng.ts / constants.ts / difficulty.ts / clock.ts / runtime.ts / init.ts / index.ts  # [M1]
│   │   ├── nlp/                      # [M2] normalize.ts, lexicon.ts, polarity.ts, riskDetector.ts, analyzer.ts, llmAdapter.ts
│   │   ├── indicators.ts / consequences.ts / events.ts / rumors.ts / simulation.ts                         # [M3]
│   │   ├── campaign.ts / elections.ts                                                                       # [M4]
│   │   ├── parliament.ts / cabinet.ts / diplomacy.ts / fiscal.ts / legacy.ts                                # [M5]
│   │   └── bootstrap.ts              # [M6] Enregistre M4 (campagne) + M5 (présidence) dans runtime.ts
│   ├── data/
│   │   ├── personRegistry.ts         # [M2] REGISTRE UNIQUE des noms réels + pack pseudonymes configurables
│   │   ├── candidates2027.ts / cabinetPool.ts / originProfiles.ts / institutions.ts                        # [M2]
│   │   ├── eventsCatalog.ts / satiricalPress.ts                                                             # [M3]
│   │   ├── campaignEvents.ts / debateQuestions.ts                                                           # [M4]
│   │   ├── lawsCatalog.ts / diplomacyDossiers.ts                                                            # [M5]
│   │   └── maps/                     # [M6] worldPaths.json, francePaths.json, parisPaths.json
│   ├── platform/
│   │   ├── storage.ts                # [M1] Auto-save fin de journée + post-décision, slots manuels, export/import JSON
│   │   ├── nativeBridge.ts           # [M1] Capacitor 8 Haptics + StatusBar + isNativePlatform
│   │   └── audio.ts                  # [M1] Web Audio API FX locaux + état muet instantané
│   ├── store/
│   │   └── useGameStore.ts           # [M1] Bridge Zustand + déclencheurs auto-save systématiques
│   ├── hooks/
│   │   ├── useSimulationClock.ts / useKeyboardShortcuts.ts                                                  # [M1]
│   │   └── useSvgPanZoom.ts                                                                                 # [M6]
│   └── components/
│       ├── layout/                   # [M1] AppShell, TopHud (incl. bouton muet + badge auto-save), SpeedControls, MobileBottomNav, SettingsModal (incl. LLM & registre noms), SaveLoadModal
│       ├── common/                   # [M1] MetricGauge, Badge, ConfirmDialog, ResponsiveSheet, OnboardingCodexModal
│       ├── screens/
│       │   ├── TitleScreen.tsx / NewGameWizard.tsx                                                          # [M2]
│       │   ├── EndGameSummary.tsx                                                                           # [M5]
│       │   └── GameScreen.tsx                                                                               # [M6]
│       ├── modals/                   # [M3] DecisionModal, FreeTextModal (NLP + Alerte Cabinet)
│       ├── panels/                   # [M3] NewsFeedPanel, SatiricalPressCard, ChroniclePanel, MetricsPanel
│       ├── campaign/                 # [M4] CampaignActionsDrawer, ParrainagesTracker, PollsBarometerPanel, DebateModal, ElectionResultsModal
│       ├── governance/               # [M5] ParliamentHemicyclePanel, LawsPipelinePanel, CabinetCommandPanel, BercyFiscalPanel, DiplomacyDossiersPanel, PromiseLedgerPanel
│       └── maps/                     # [M6] ScaleSwitcher, InteractiveAtlasMap, WorldMapLayer, FranceMapLayer, ParisHubsLayer, MapInspectorDrawer, MapLegendOverlay
└── tests/
    ├── unit/                         # Vitest (`node` env) — m1-*.test.ts .. m6-*.test.ts
    ├── integration/                  # Vitest (`jsdom` + RTL) — m1-*.test.tsx .. m6-*.test.tsx
    └── e2e/                          # [E2E Track] Playwright 1.65.1 — Tiers 1–4 + Tier 5 adversarial
```

---

## Feature Inventory (64 Fonctionnalités — 100 % Assignées)

| # | Feature | Description | Milestone | Source |
|---|---|---|---|---|
| F-01 | Profil candidat omniscient | Création nom, parti/mouvement, slogan, couleur/emblème (3 étapes < 1 min) | M2 | ORIGINAL_REQUEST L6, 8A |
| F-02 | Boussole politique 5 axes en direct | Calcul temps réel (`Économie`, `Social`, `Europe`, `Écologie`, `Autorité`) depuis le programme libre | M2 | ORIGINAL_REQUEST L6/L12, 8A |
| F-03 | Programme initial en saisie libre | Saisie libre au démarrage extrayant axes + 3–8 promesses suivies + alerte Cabinet si radical | M2 | ORIGINAL_REQUEST L12, 1A/8A |
| F-04 | Profil d'origine facultatif & presets | *Maire de terrain*, *Ex-ministre*, *Outsider médiatique*, *Chef d'entreprise / Syndicaliste* + presets rapides | M2 | `/grill-me` 8A |
| F-05 | 4 modes de difficulté | `Facile`, `Moyen`, `Difficile`, `Extrême` détaillant les impacts mécaniques | M1 | ORIGINAL_REQUEST L6–L7 |
| F-06 | Aides graduées selon la difficulté | Visibilité des deltas, notoriété initiale, réseau de maires, résistance Parlement/PM | M1 | ORIGINAL_REQUEST L6 |
| F-07 | Tirage pandémie strictement verrouillé | `0 %` en Facile/Moyen ; `~20 %` (1 chance sur 5) par partie **uniquement** en Difficile & Extrême | M1 | ORIGINAL_REQUEST L7 |
| F-08 | Registre centralisé unique des personnalités | `personRegistry.ts` centralisant tous les vrais noms + mode pseudonymes remplaçable en 1 fichier avant stores | M2 | `/grill-me` 4B+ |
| F-09 | Déplacements & visites régionales | Tournées thématiques sur les 18 régions (usine, hôpital, ferme, commissariat, campus, mairie) | M4 | ORIGINAL_REQUEST L6/L15 |
| F-10 | Rencontres citoyens & corps intermédiaires | Syndicats, patrons/PME, agriculteurs, soignants, associations, élus | M4 | ORIGINAL_REQUEST L6 |
| F-11 | Course aux 500 parrainages de maires | ≥ 500 signatures sur ≥ 30 départements (max 50/dép.) avant clôture 12 mars 2027 (éliminatoire selon difficulté) | M4 | ORIGINAL_REQUEST L6, 3A |
| F-12 | Plateaux télévisés | JT 20h, grandes émissions, face-à-face (Q&A guidées + hybrides, fort impact / risque gaffe) | M4 | ORIGINAL_REQUEST L6/L13 |
| F-13 | Matinales & interviews radio | Actions agiles moins coûteuses pour imposer le tempo ou riposter à une rumeur | M4 | ORIGINAL_REQUEST L6/L16 |
| F-14 | 13 vrais candidats 2027 & sondages dynamiques | Roster complet spectre politique, modèle spatial softmax, baromètre sondages + événement dynamique 4 mars (Le Pen/Bardella) | M4 | ORIGINAL_REQUEST L6, 4B+ |
| F-15 | Soirée électorale 1er tour (18 avril 2027) | Résultats nationaux & régionaux, qualification Top 2 ou défaite commentée | M4 | ORIGINAL_REQUEST L6, 2A |
| F-16 | Entre-deux-tours & Débat télévisé (28 avril) | Reports de voix + duel multi-thèmes face au qualifié (réponses guidées + réplique libre) | M4 | ORIGINAL_REQUEST L6/L13, 2A |
| F-17 | Soirée électorale 2nd tour (2 mai) & Investiture | Résultats finaux 20h00 → défaite ou Passation à l'Élysée (13–14 mai 2027) conservant jauges & promesses | M4 | ORIGINAL_REQUEST L6, 2A |
| F-18 | Décisions exécutives & allocutions | Décrets, fonds d'urgence, allocutions présidentielles à fort levier | M5 | ORIGINAL_REQUEST L6/L8 |
| F-19 | Lutte pour la majorité (Assemblée 577 sièges) | Héritage XVIIe législature fragmentée (289 majorité) : Dissolution Art. 12 (législatives anticipées) OU coalition/non-censure + navette Sénat (348) | M5 | ORIGINAL_REQUEST L6, 3A |
| F-20 | Pipeline législatif & outils constitutionnels | Lois issues du programme, du catalogue ou de la saisie libre ; vote par groupe, Art. 49.3 (PLF/PLFSS illimité + 1/session), Art. 49.1/49.2, Conseil const. Art. 61 | M5 | ORIGINAL_REQUEST L6, 3A |
| F-21 | Suivi de fidélité au programme | Registre des promesses (`En attente`, `En cours`, `Tenue`, `Trahie`) impactant crédibilité & électorat | M5 | ORIGINAL_REQUEST L6/L12 |
| F-22 | Console fiscale & budgétaire Bercy | Impôts (IR, TVA, sociétés/capital), dépenses publiques, PLF annuel, règle des 3 % UE | M5 | ORIGINAL_REQUEST L6/L9 |
| F-23 | Nomination & autonomie du Premier ministre | Pool de ~24 vraies personnalités (via `personRegistry`), idéologie, poids parlementaire, loyauté, risque cohabitation | M5 | ORIGINAL_REQUEST L10, 9A |
| F-24 | Pilotage omniscient du PM + 5 pôles ministériels | *Bercy*, *Beauvau*, *Quai d'Orsay*, *Santé/Social*, *Écologie/Énergie* : ordres ciblés, avertissement → fuite satirique → démission volontaire | M5 | ORIGINAL_REQUEST L10, 9A |
| F-25 | Motion de censure → démission forcée du PM (Art. 50) | ≥ 289 voix renversent le gouvernement → modale `consequence` obligatoire (accepter démission & nommer nouveau PM / dissoudre) | M5 | ORIGINAL_REQUEST L10/L14, 3A |
| F-26 | Gouvernance internationale (UE, guerres, monde) | 8 dossiers actifs (UE/Déficit/Mercosur, Ukraine/Défense, Moyen-Orient, US/Chine, Climat/COP, Énergie, Afrique/Sahel, Indo-Pacifique/Outre-mer) | M5 | ORIGINAL_REQUEST L6/L15 |
| F-27 | Bilan du Quinquennat (2032) & Mode libre / Défaites | Score historique S–F, graphiques de mandat, option « Continuer en mode libre », défaites anticipées (destitution Art. 68 / démission) | M5 | ORIGINAL_REQUEST L6, 2A |
| F-28 | 8 jauges nationales + 3 piliers internationaux | Couplages dynamiques continus (popularité, finances, économie, tension sociale, santé, sécurité, écologie, crédibilité + UE, alliances, influence) | M3 | ORIGINAL_REQUEST L7–L9 |
| F-29 | File de conséquences différées & Chronique causale | Effets retardés traçables liant chaque crise/évolution à la décision d'origine | M3 | ORIGINAL_REQUEST L8–L9 |
| F-30 | Arc catastrophe Pandémie (Difficile/Extrême) | Crise sanitaire multi-étapes calibrée sur la jauge Santé, strictement conditionnée par F-07 | M3 | ORIGINAL_REQUEST L7 |
| F-31 | Inondations énormes | Catastrophes régionales cartographiées, plan ORSEC (`consequence`), aides & adaptation | M3 | ORIGINAL_REQUEST L7 |
| F-32 | Chaîne Sécheresses violentes → Incendies | Cascade explicite : sécheresse extrême déclenchant des méga-feux multi-régions | M3 | ORIGINAL_REQUEST L7 |
| F-33 | Guerres & chocs géopolitiques | Flambées internationales avec contrecoups inflation/énergie, ultimatums et choix de défense | M3 | ORIGINAL_REQUEST L6–L7 |
| F-34 | Émeutes & troubles civils | Embrasements urbains liés à la tension sociale et sécurité, dilemmes ordre vs apaisement | M3 | ORIGINAL_REQUEST L7 |
| F-35 | Manifestations & cascade « Retour des Gilets Jaunes » | Hausse d'impôts → finances+, popularité--, tension++ → manifestations nationales & Gilets Jaunes sur la carte | M3 | ORIGINAL_REQUEST L7–L9 |
| F-36 | Rassemblements obligatoires & agendas | Grands meetings, Salon de l'Agriculture, Congrès des Maires, 14 juillet, sommets UE | M3 | ORIGINAL_REQUEST L7 |
| F-37 | Rumeurs & Scandales (3 stades liés à la vitesse) | `Rumeur naissante` → `Polémique` → `Scandale d'État` : étouffable tôt en vitesse lente, escalade rapide si négligé | M3 | ORIGINAL_REQUEST L16 |
| F-38 | Presse satirique piquante (*Le Volatile Déchaîné*) | Encarts « Une de presse satirique » réactifs au ton mordant interpolant les noms depuis `personRegistry` | M3 | `/grill-me` 4B+, 11A |
| F-39 | Moteur NLP français local (< 5 ms) | Pipeline 6 étapes (normalisation, élisions, 18 domaines, négations/double négation, adversatifs, quantificateurs, anti-charabia) | M2 | ORIGINAL_REQUEST L12, 1A |
| F-40 | Connecteur LLM/IA optionnel (Settings) | Interface `PoliticalTextAnalyzer` prête à brancher un endpoint LLM optionnel avec repli automatique local | M2 | `/grill-me` 1A |
| F-41 | Saisie libre en cours de partie | Prendre la parole, proposer une mesure/loi ou directive libre à tout moment avec badges d'interprétation transparents | M3 | ORIGINAL_REQUEST L12 |
| F-42 | Porte d'avertissement Cabinet (5 classes de risques) | Détecte radicalité, contradiction programme, incohérence budgétaire, risque constitutionnel, ligne rouge PM/ministres → modale *« Êtes-vous sûr ? »* | M2 | ORIGINAL_REQUEST L12 |
| F-43 | Mode Réponse guidée (2 à 4 choix) | Modale standardisée avec invariant strict `2 <= choix <= 4` pour débats, visites, médias, crises, diplomatie | M3 | ORIGINAL_REQUEST L13 |
| F-44 | Mode Hybride (Guidée + Saisie libre) | Sur les dilemmes majeurs, 2–4 choix structurés + option « Réponse libre » passant par le NLP + alerte Cabinet | M3 | ORIGINAL_REQUEST L13 |
| F-45 | Mode Réponses en conséquences (1 choix obligatoire) | Modale bloquante à action unique sans échappatoire pour obligations constitutionnelles/logiques (Art. 50, ORSEC, échéances) | M3 | ORIGINAL_REQUEST L14 |
| F-46 | Sélecteur d'échelle fluide + badges d'alerte | Bascule instantanée `Monde | France | Paris` avec compteurs de crises/dossiers ouverts + drill-down tactile | M6 | ORIGINAL_REQUEST L15 |
| F-47 | Carte Internationale SVG hors-ligne (177 pays) | Source `world-atlas` (ISC), 8 zones/dossiers ouverts, marqueurs conflits/guerres, tiroir diplomatique | M6 | ORIGINAL_REQUEST L15, 5B |
| F-48 | Carte Nationale France SVG hors-ligne (18 régions + 5 DROM) | Source IGN `Licence Ouverte 2.0` (`geoConicConformalFrance`), 5 filtres choroplèthes, surcouches crises/Gilets Jaunes/incendies/inondations/tournées | M6 | ORIGINAL_REQUEST L15, 5B |
| F-49 | Carte Paris Institutions (20 arrondissements + 12 lieux) | Source IGN `Licence Ouverte 2.0`, lieux interactifs (Élysée, Matignon, Assemblée, Sénat, Bercy, Beauvau, Quai d'Orsay, Armées, Conseil const., Radio, TV, République) | M6 | ORIGINAL_REQUEST L15, 5B |
| F-50 | Pan/Pinch-Zoom tactile & cibles ≥ 44×44 px | Pointer Events natifs sans dépendance (`touch-action: none`, zoom `[1.0, 4.5]`), tiroirs adaptatifs PC/iPad/Mobile | M6 | ORIGINAL_REQUEST L5/L15 |
| F-51 | Horloge accélérée 5 vitesses & raccourcis | `Pause`, `Lent (5s/j)`, `Normal (2,5s/j)`, `Rapide (1,2s/j)`, `Ultra (0,5s/j)` + clavier (`Espace`, `1–4`) | M1 | ORIGINAL_REQUEST L16, 10A |
| F-52 | Auto-pause intelligente configurable | Pause obligatoire sur décisions bloquantes ; pause configurable sur flashs info, crises, rumeurs et échéances | M1 | ORIGINAL_REQUEST L16 |
| F-53 | Arbitrage mécanique vitesse vs contrôle | Rapide/Ultra saute les pauses mineures, accélère l'expiration des opportunités et l'escalade des rumeurs en scandales | M3 | ORIGINAL_REQUEST L16 |
| F-54 | Fil d'actualités Flash Info & Calendrier d'échéances | Dépêches urgentes cliquables vers l'échelle concernée + agenda des dates clés 2027–2032 | M3 | ORIGINAL_REQUEST L16 |
| F-55 | Thème Command Center sombre géopolitique | Interface exclusivement sombre haute lisibilité orientée data/stratégie sur tous les écrans | M1 | `/grill-me` 5B |
| F-56 | Interface responsive PC / iPad / Mobile | 3 breakpoints dédiés, barre basse mobile, zéro débordement horizontal, safe-area mobile | M1 | ORIGINAL_REQUEST L5 |
| F-57 | PWA & Empaquetage Mobile Capacitor 8 | Manifest PWA, icônes, SW conditionné à `!isNativePlatform()`, config Android/iOS + guide `docs/MOBILE_RELEASE.md` | M1 | ORIGINAL_REQUEST L5, 6A |
| F-58 | Sauvegarde automatique fin de journée ET post-décision | Persistance atomique systématique à chaque fin de jour simulé ET après chaque décision + bouton « Reprendre » exact | M1 | `/grill-me` #7 |
| F-59 | Sauvegardes manuelles multi-slots & Export/Import JSON | 3+ slots manuels dans toutes les difficultés + export/import JSON beta + option facultative « Mode sans retour arrière » | M1 | ORIGINAL_REQUEST L5, 6A/#7 |
| F-60 | PRNG déterministe sérialisé & seed URL `?seed=` | Reproductibilité complète sauvegarde/rechargement et tests E2E déterministes | M1 | Survey 1 & 2 |
| F-61 | Effets sonores Web Audio API + Muet HUD | Sons discrets synthétisés localement (zéro asset lourd) + bouton muet 1 clic dans le HUD | M1 | `/grill-me` 11A |
| F-62 | Retours haptiques Capacitor sur mobile | Vibrations légères sur flashs info, votes, crises (no-op propre sur navigateur web) | M1 | `/grill-me` 11A |
| F-63 | 100 % Français, Accessibilité WCAG AA & Codex | Terminologie Ve République authentique, ARIA, contraste daltonien (icônes + chiffres + tendances), aide contextuelle désactivable | M1 | ORIGINAL_REQUEST L5–L18 |
| F-64 | Crédits cartographiques & Tableau de bord statistiques Beta | Mentions IGN Licence Ouverte 2.0 / Natural Earth ISC + graphiques d'évolution & export diagnostic beta | M6 | Survey 2 & 3 |

*Vérification croisée : 64 / 64 fonctionnalités assignées à un jalon (0 non assignée).*

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|---|---|---|---|
| **M1** | **Socle Technique, Core State, Horloge, Auto-Save, Audio/Haptique & Coque Sombre** | Scaffolding Vite 8/React 19/TS 5.9/Tailwind 4/PWA/Capacitor 8, types canoniques, PRNG, difficultés & pandémie gate, horloge 5 vitesses, auto-save fin de journée & post-décision, Web Audio + Haptics, shell sombre responsive PC/iPad/Mobile | none | `IN_PROGRESS` (`4320766f140d49d54c9cf90553459130`) |
| **M2** | **Registre Personnalités 2027, NLP Français Local (< 5 ms) & Création Candidat** | `personRegistry.ts` unique & commutable, dataset 2027 (13 candidats, 24 PM/ministres, XVIIe Assemblée/Sénat), NLP français 6 étapes + 5 classes d'alertes Cabinet + port LLM optionnel, TitleScreen & NewGameWizard 3 étapes | M1 | `PLANNED` |
| **M3** | **Moteur Causal, Crises/Catastrophes, Rumeurs, Presse Satirique & 3 Modes d'Interaction** | 8+3 jauges couplées, file différée & chronique causale, cascade impôts→Gilets Jaunes, sécheresse→incendies, inondations, pandémie (Difficile/Extrême 20%), guerres/émeutes/rassemblements, rumeurs 3 stades liées à la vitesse, *Le Volatile Déchaîné*, DecisionModal & FreeTextModal | M1, M2 | `PLANNED` |
| **M4** | **Campagne Présidentielle 2027 (Terrain, 500 Parrainages, Médias, 1er/2nd Tours & Débat)** | Déplacements 18 régions, rencontres, 500 parrainages (≥30 dép., ≤50/dép., clôture 12 mars), TV/radio, sondages spatiaux 13 candidats (+ événement 4 mars), 1er tour 18 avril, débat interactif 28 avril, 2nd tour 2 mai & investiture | M1, M2, M3 | `PLANNED` |
| **M5** | **Présidence & Gouvernance 2027–2032 (Parlement, Lois, PM + 5 Ministres, Bercy, Diplomatie & Bilan)** | Assemblée 577 sièges (Art. 12 dissolution vs coalition), navette Sénat 348, lois programme/catalogue/libre, 49.3/49.2/50/61, 1 PM + 5 pôles ministériels autonomes (ordres, lignes rouges, fuites, démissions), Bercy, 8 dossiers UE/Monde, Bilan 2032 & Mode libre | M1, M2, M3 | `PLANNED` |
| **M6** | **Cartes Multi-Échelles Hors-Ligne (Monde/France/Paris), Assemblage Command Center & Finition Mobile** | Pipeline build-time commercial-safe (`world-atlas` ISC + IGN Licence Ouverte 2.0), 3 cartes SVG + 6 couches dynamiques + pan/pinch-zoom ≥44px, `GameScreen` complet, intégration M4+M5, crédits légaux & sync Capacitor 8 | M1, M2, M3, M4, M5 | `PLANNED` |
| **E2E** | **Piste de Tests E2E Boîte Noire (Tiers 1–4, Multi-Viewports & Hors-Ligne)** | Piste parallèle indépendante : `TEST_INFRA.md`, suite Playwright 1.65.1 (Desktop/iPad/Mobile + mode offline) couvrant les 64 fonctionnalités sur 4 tiers → `TEST_READY.md` | M1 (parallèle à M2–M6) | `IN_PROGRESS` (`e5133f9f28671431aa25dab08d180a51`) |
| **M7** | **Jalon Final : Passage 100 % E2E (Tiers 1–4) & Durcissement Adversarial (Tier 5)** | Phase 1 : passage séquentiel Tier 1 → 2 → 3 → 4 à 100 %. Phase 2 : boucle adversariale boîte blanche (Challengers → Worker → Reviewers) + Audit Forensique global avant rapport final au Sentinel | M6, E2E (`TEST_READY.md`) | `PLANNED` |

**Parallélisme des vagues d'exécution (après validation utilisateur) :**
- **Vague 1** : `M1`
- **Vague 2** : `M2` **||** démarrage de la piste `E2E` (infra + Tiers 1–4 boîte noire)
- **Vague 3** : `M3` (avec `E2E` en parallèle)
- **Vague 4** : `M4` **||** `M5` en parallèle strict (propriété fichiers 100 % disjointe)
- **Vague 5** : `M6` (cartes hors-ligne + assemblage complet + Capacitor sync)
- **Vague 6** : `M7` (Phase 1 : Tiers 1–4 à 100 % → Phase 2 : Tier 5 adversarial → Audit Forensique global)

---

## Interface Contracts (Sources de vérité canoniques dans `src/engine/types.ts` & `src/data/personRegistry.ts`)

### 1. Registre Centralisé des Personnalités (`src/data/personRegistry.ts` ↔ Tous modules)
```ts
export type PersonNameMode = 'real' | 'fictional_safe';

export interface PersonIdentity {
  id: string;                 // Stable key, e.g. 'le_pen', 'bardella', 'melenchon', 'lisnard', 'lecornu'
  realName: string;           // e.g. "Marine Le Pen"
  fictionalName: string;      // Built-in safe swap for instant store-readiness preview/switch
  realParty: string;
  fictionalParty: string;
  shortParty: string;
  gender: 'F' | 'M';
  satiricalNickname: string;  // Used only in satirical press cards (auto-swappable too)
  initials: string;
  accentColor: string;
}

export function resolvePerson(id: string, mode?: PersonNameMode): {
  displayName: string;
  partyName: string;
  shortParty: string;
  satiricalNickname: string;
  initials: string;
  accentColor: string;
};

// Replaces {{person:id}} and {{party:id}} tokens dynamically so ZERO real names exist in event/UI prose.
export function interpolatePersonTokens(template: string, mode?: PersonNameMode): string;
```

### 2. Difficulté, Horloge & Sauvegarde Automatique (`M1` ↔ `M2–M6`)
```ts
export type DifficultyLevel = 'facile' | 'moyen' | 'difficile' | 'extreme';
export type SimulationSpeed = 0 | 1 | 2 | 3 | 4; // 0=Pause, 1=Lent(5s), 2=Normal(2.5s), 3=Rapide(1.2s), 4=Ultra(0.5s)
export type GamePhase = 'setup' | 'campaign' | 'between_rounds' | 'presidency' | 'ended';
export type MapScale = 'international' | 'national' | 'paris';
export type AutoSaveTrigger = 'end_of_day' | 'post_decision' | 'manual';

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  pollBaselineBonus: number;
  choiceImpactVisibility: 'exact' | 'qualitative' | 'risk_only' | 'hidden';
  startingParrainages: number;
  parrainageEliminatory: boolean;     // Assisted in Facile, strict in Moyen/Difficile/Extrême
  parrainageGainMultiplier: number;
  pandemicEligible: boolean;          // HARD INVARIANT: false for facile/moyen; true for difficile/extreme
  pandemicProbability: number;        // HARD INVARIANT: 0 for facile/moyen; 0.20 (1/5) for difficile/extreme
  crisisFrequencyMultiplier: number;
  crisisSeverityMultiplier: number;
  parliamentHostilityBonus: number;
  pmLoyaltyDecayMultiplier: number;
  rumorTtlMultiplier: number;
}

export interface StorageService {
  saveAuto(state: GameState, trigger: 'end_of_day' | 'post_decision'): Promise<void>;
  loadAuto(): Promise<{ state: GameState; meta: SaveSlotMetadata } | null>;
  saveSlot(slotId: string, state: GameState): Promise<void>;
  loadSlot(slotId: string): Promise<GameState | null>;
  listSlots(): Promise<SaveSlotMetadata[]>;
  deleteSlot(slotId: string): Promise<void>;
  exportJson(state: GameState): string;
  importJson(rawJson: string): GameState;
}
```

### 3. Boussole 5 Axes, 3 Modes d'Interaction & NLP Français (`M1/M2` ↔ `M3/M4/M5`)
```ts
export interface IdeologyVector {
  economie: number;   // -100 (interventionniste) .. +100 (libéral)
  social: number;     // -100 (progressiste) .. +100 (conservateur)
  ecologie: number;   // -100 (productiviste) .. +100 (écologiste radical)
  europe: number;     // -100 (souverainiste) .. +100 (fédéraliste UE)
  autorite: number;   // -100 (décentralisateur/contre-pouvoirs) .. +100 (régalien/fermeté)
}

export type DecisionMode = 'free_text' | 'guided' | 'consequence';
// INVARIANTS enforced at runtime + tests:
// - mode === 'guided'      => 2 <= choices.length <= 4 (allowFreeTextHybrid optional)
// - mode === 'consequence' => choices.length === 1 && isBlocking === true (auto-pauses clock)
// - mode === 'free_text'   => choices.length === 0 (routed through PoliticalTextAnalyzer + Cabinet Risk Gate)

export interface PoliticalTextAnalyzer {
  analyze(
    input: string,
    mode: 'PROGRAM_DECLARATION' | 'DECISION' | 'SPEECH' | 'LAW_PROPOSAL' | 'MEDIA_ANSWER' | 'DIPLOMATIC_ORDER',
    context: AnalyzerGameContext
  ): Promise<FreeTextAnalysisResult> | FreeTextAnalysisResult;
}
```

### 4. Modules de Phase Découplés (`src/engine/runtime.ts` — `M1` ↔ `M3` ↔ `M4 || M5` ↔ `M6`)
```ts
export interface SimulationPhaseModule {
  id: 'campaign' | 'presidency';
  handlesPhases: GamePhase[];
  onDayAdvance(state: GameState): GameState;
  onAction(state: GameState, action: GameAction): GameState | null;
}

export function registerPhaseModule(mod: SimulationPhaseModule): void;
export function getRegisteredPhaseModules(): readonly SimulationPhaseModule[];
```

### 5. Cabinet (`1 PM + 5 Pôles`) & Audio/Haptique (`M1/M5`)
```ts
export type MinisterialPoleId =
  | 'pm'
  | 'bercy'         // Économie & Finances
  | 'beauvau'       // Intérieur & Sécurité
  | 'quai_dorsay'   // Europe & Affaires étrangères
  | 'sante_social'  // Santé & Solidarités
  | 'ecologie_energie'; // Écologie & Énergie

export type AudioCue = 'click' | 'breaking_news' | 'crisis_alert' | 'rumor' | 'vote_pass' | 'vote_fail' | 'censure' | 'save_tick';
```

---

## Verification & Quality Gates

Chaque jalon `M1`–`M6` passe par la boucle de vérification complète (`Explorers → Worker → vague parallèle : 2 Reviewers + 2 Challengers + 1 Forensic Auditor → Gate strict AND`) avec ces commandes canoniques :
- `npm run typecheck` (`tsc --noEmit`)
- `npm run lint` (`eslint .` — incluant contrôle de pureté `src/engine/**` et absence de `@svg-maps/france.regions`)
- `npm test` (`vitest run` — projets `engine` Node + `ui` jsdom)
- `npm run build` (`tsc --noEmit && vite build`)
- `npm run test:e2e` (`playwright test` sur Chromium pré-installé `/opt/ms-playwright`, Desktop `1280×800` + iPad `768×1024` + Mobile `390×844` + mode hors-ligne `context.setOffline(true)`)
- **Invariants durs audités** :
  1. Pandémie = `0 / 1000` en Facile/Moyen, `~20 %` (150–250 / 1000) en Difficile/Extrême.
  2. Hausse d'impôts → `financesPubliques +`, `popularite -`, `tensionSociale ++` → cascade *Retour des Gilets Jaunes* traçable.
  3. Sécheresse violente → cascade *Incendies* multi-régions.
  4. Saisie libre < 10 ms, gestion négations/adversatifs/chiffres, porte d'alerte Cabinet sur propositions radicales/contradictoires, zéro mutation sur charabia.
  5. Sauvegarde automatique vérifiée après CHAQUE fin de jour ET après CHAQUE décision (rechargement page = reprise exacte).
  6. Zéro nom réel codé en dur hors `src/data/personRegistry.ts` (bascule complète vers mode pseudonymes vérifiée).
  7. Cartes 3 échelles 100 % fonctionnelles en mode avion/offline (`0` requête réseau externe), cibles tactiles ≥ `44×44 px`, licences commerciales propres.
