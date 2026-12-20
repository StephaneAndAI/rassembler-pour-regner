# Test Infrastructure & Opaque-Box E2E Contract — *Rassembler pour Régner*

**Track:** E2E Testing Track (`sub_orch_e2e_r2`)  
**Status:** `PHASE_A_PUBLISHED` (Ready for M1–M6 alignment & Phase B verification)  
**Target Stack:** Playwright `1.65.1` (pre-cached `/opt/ms-playwright/chromium-1255`), Vite preview (`http://127.0.0.1:4173`), TypeScript `5.9.3`  
**Requirements Sources:**
- `.agents/teamwork/ORIGINAL_REQUEST.md` (verbatim user prompt + 11 locked `/grill-me` decisions)
- `PROJECT.md` (64-feature inventory `F-01`–`F-64`, 7 hard audited invariants, interface contracts)

---

## 1. Core Architectural Principles (Strict Opaque-Box Purity)

1. **Zero Internal Coupling:**
   - Files under `tests/e2e/**` MUST NEVER import from `src/**`.
   - Tests MUST NEVER read/mutate `window.__debug`, Zustand stores, or hand-crafted internal save JSON schemas.
   - Tests MUST NEVER mock the simulation engine, PRNG, or local French NLP via `page.route()` (the sole permitted network-failure check is configuring `F-40`'s optional LLM setting to an unreachable loopback `http://127.0.0.1:1/...` to verify automatic fallback to the local NLP engine).
2. **Deterministic Seeding (`F-60`):**
   - Every test enters via relative URL `/?seed=<integer>` using named constants from `E2E_SEEDS` in `tests/e2e/helpers/selectors.ts`.
3. **Genuine Zero-Backdoor Time Progression (`page.clock`):**
   - Accelerated multi-day / multi-year tests call `installDeterministicClock(page)` (`page.clock.install()`) **before** `page.goto()` and advance virtual time strictly via bounded `page.clock.runFor(stepMs)` chunks (NEVER `page.clock.fastForward()`) while clicking the real HUD speed buttons (`0`–`4`) and resolving real UI modals.
   - Every `advanceSimulatedDays` / `advanceToDate` call restores live timers in `finally { await page.clock.resume(); }`.
   - Real-time latency (`F-39`) and unvirtualized wall-clock cadence (`F-51`) tests run without `page.clock.install()`.
4. **Legitimate Save / Export / Import:**
   - Valid JSON round-trips always export a real save produced by the running app (`page.waitForEvent('download')`) and re-import it via `SaveLoadModal`'s `<input type="file">`.
   - Only negative Tier 2 corruption/XSS tests feed synthetic malformed payloads to assert graceful French error alerts (`role="alert"`) and zero script execution.
5. **100% French UI, Dark Command Center & Store-Safe Identity Audit:**
   - `<html lang="fr" class="dark">` on every screen.
   - Dark surface luminance `< 0.12` and WCAG 2.1 AA contrast `>= 4.5:1` verified via offscreen 1×1 `<canvas>` pixel sampling (100% compatible with Tailwind v4 `oklch(...)` / `color-mix(...)`).
   - `assertNoRealPoliticianNamesVisible(page)` scans visible DOM text, SVG `<text>`/`<title>`, `aria-label`, `title`, and input values (ignoring `data-testid`) across all **38 real political figures** + unresolved `{{person:...}}` / `{{party:...}}` tokens when `personRegistry` is in `'fictional_safe'` mode.

---

## 2. Multi-Viewport & Offline Test Matrix

| Project / Profile | Viewport | Input Mode | Layout Expectations | Offline Coverage |
|---|---|---|---|---|
| **Desktop** (`desktop`) | `1280×800` | Mouse + Keyboard (`Space`, `1`–`4`, `Tab`, `Escape`) | 3-zone Command Center (side panels + central SVG map + news/chronicle), mobile bottom nav hidden | Full offline run (`context.setOffline(true)`), `0` external requests |
| **iPad** (`ipad`) | `768×1024` | Touch (`hasTouch: true`) | Split map + collapsible side drawer (`tablet-drawer-toggle`), `0px` horizontal overflow, touch targets `>= 44×44 px` | Verified in Tier 2 & Tier 4 |
| **Mobile** (`mobile`) | `390×844` | Touch (`hasTouch: true`, `isMobile: true`) | `MobileBottomNav` (`Carte`, `Actions`, `Actus`, `Institutions`, `Bilan`) + responsive bottom sheets, `viewport-fit=cover`, `0px` horizontal overflow, touch targets `>= 44×44 px` | Verified in Tier 2 & Tier 4 |

**Offline / Zero-External-Request Gate:**
- `attachNetworkAudit(page)` verifies **0 external host requests** (only `localhost` / `127.0.0.1` / `data:` / `blob:` / `about:`) on initial boot AND during full airplane mode (`context.setOffline(true)`).
- All 3 SVG maps (`Monde` 177 countries ISC, `France` 18 regions incl. 5 DROM IGN Licence Ouverte 2.0, `Paris` 20 arrondissements + 12 hubs), local French NLP, Web Audio API, and local persistence MUST work 100% offline with `0` failed requests and `0` console/page errors.

---

## 3. Canonical `data-testid` & French ARIA Locator Contract (Shared with M1–M6)

Every interactive or observable control exposes **both** its canonical `data-testid` AND idiomatic French ARIA markup. `tests/e2e/helpers/selectors.ts` pairs every `data-testid` with a strict-mode-safe, container-scoped French ARIA `.or(...)` fallback.

### 3.1 Observable Non-Backdoor Data Attributes
- `hud-date`: `data-day="<int>"`, `data-date-iso="YYYY-MM-DD"`, visible French date (e.g., `4 janvier 2027`).
- `app-shell`: `data-phase="setup|campaign|between_rounds|presidency|ended"`.
- `speed-controls`: `data-paused="true|false"`, `data-speed="0|1|2|3|4"`.
- `hud-autosave-badge`: `data-autosave-trigger="end_of_day|post_decision|manual"`, `data-autosave-day="<int>"`, `data-autosave-seq="<int>"`.
- `gauge-<key>`: `role="meter"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow="<0..100>"`, `data-gauge-value="<num>"`, `data-trend="up|down|flat"`.
- `decision-modal`: `data-decision-mode="free_text|guided|consequence"`, `data-blocking="true|false"`, `data-category="<cat>"`.
- `rumor-card-<id>`: `data-stage="1|2|3"`, `data-ttl-days="<int>"`.
- `promise-row-<id>`: `data-status="en_attente|en_cours|tenue|trahie"`.
- `map-svg-stage`: `data-scale="international|national|paris"`, `data-zoom="<float>"`, CSS `touch-action: none`.
- `election-results-modal`: `data-round="1|2"`, `data-outcome="qualified|elected|eliminated|defeated"`.

### 3.2 Screen-by-Screen Contract Summary

1. **Title Screen (`TitleScreen.tsx`):**
   `title-screen`, `title-new-game-btn`, `title-resume-btn`, `title-load-btn`, `title-settings-btn`, `title-codex-btn`, `title-credits-btn`, `beta-version-badge`, `title-disclaimer`.
2. **3-Step Candidate Wizard (`NewGameWizard.tsx`):**
   `new-game-wizard`, `wizard-step-indicator` (`data-step="1|2|3"`), `wizard-prev-btn`, `wizard-next-btn`, `wizard-launch-btn`, `wizard-input-name`, `wizard-input-party`, `wizard-input-slogan`, `wizard-color-<id>`, `wizard-emblem-<id>`, `wizard-origin-{maire_de_terrain,ex_ministre,outsider_mediatique,chef_entreprise_syndicaliste}`, `wizard-presets-list`, `wizard-preset-<id>`, `wizard-input-program`, `wizard-compass`, `wizard-compass-axis-{economie,social,ecologie,europe,autorite}`, `wizard-compass-label`, `wizard-promises-list`, `wizard-promise-item`, `wizard-nlp-clarification`, `wizard-difficulty-{facile,moyen,difficile,extreme}`, `wizard-difficulty-pandemic-badge`, `wizard-no-rollback-toggle`.
3. **Shell, Top HUD, Clock, Audio, Auto-Save & Mobile Nav (`layout/`):**
   `app-shell`, `top-hud`, `hud-player-name`, `hud-phase-badge`, `hud-date`, `speed-controls`, `speed-btn-{0,1,2,3,4}`, `hud-pause-reason`, `hud-autosave-badge`, `hud-audio-mute-toggle`, `hud-freetext-btn`, `hud-saveload-btn`, `hud-settings-btn`, `hud-codex-btn`, `hud-credits-btn`, `mobile-bottom-nav`, `mobile-nav-tab-{map,actions,news,institutions,metrics}`, `tablet-drawer-toggle`.
4. **8 National Gauges + 3 International Pillars (`MetricsPanel`, `MetricGauge`):**
   `metrics-panel`, `gauge-popularite`, `gauge-financesPubliques`, `gauge-economie`, `gauge-tensionSociale`, `gauge-sante`, `gauge-securite`, `gauge-ecologie`, `gauge-credibilite`, `gauge-unionEuropeenne`, `gauge-alliancesOccidentales`, `gauge-influenceMondiale`.
5. **Settings & Save/Load Modals (`SettingsModal`, `SaveLoadModal`):**
   - Settings: `settings-modal`, `settings-close-btn`, `settings-person-mode`, `settings-person-mode-real`, `settings-person-mode-fictional`, `settings-autopause-news`, `settings-autopause-rumor`, `settings-autopause-milestone`, `settings-llm-toggle`, `settings-llm-endpoint`, `settings-llm-apikey`, `settings-llm-timeout`, `settings-llm-test-btn`, `settings-llm-engine-badge`, `settings-audio-toggle`, `settings-haptics-toggle`, `settings-onboarding-toggle`.
   - Save/Load: `saveload-modal`, `saveload-close-btn`, `save-slot-autosave`, `save-slot-autosave-load`, `save-slot-<n>`, `save-slot-<n>-save`, `save-slot-<n>-load`, `save-slot-<n>-delete`, `save-export-json-btn`, `save-import-json-input`, `save-import-json-btn`, `save-import-error`.
6. **3 Interaction Modals & Cabinet Risk Gate (`DecisionModal`, `FreeTextModal`):**
   `decision-modal`, `decision-title`, `decision-context`, `decision-caused-by`, `decision-choices`, `decision-choice-<index>`, `decision-choice-delta-preview`, `decision-hybrid-toggle`, `decision-hybrid-input`, `decision-hybrid-submit`, `freetext-modal`, `freetext-mode-select`, `freetext-input`, `freetext-submit`, `freetext-close-btn`, `freetext-preview`, `freetext-domain-pill`, `freetext-latency`, `freetext-clarification`, `cabinet-risk-modal`, `cabinet-risk-speaker`, `cabinet-risk-message`, `cabinet-risk-category-<cat>`, `cabinet-risk-list`, `cabinet-risk-confirm`, `cabinet-risk-reformulate`, `cabinet-risk-cancel`.
7. **Campaign 2027 Panels (`components/campaign/`):**
   `campaign-actions-drawer`, `campaign-budget`, `campaign-energy`, `campaign-momentum`, `campaign-action-{visit,meeting,mayors,tv,radio}`, `campaign-visit-region`, `campaign-visit-theme-<theme>`, `campaign-meeting-group-<group>`, `campaign-tv-format-<fmt>`, `campaign-action-submit`, `parrainages-tracker`, `parrainages-total`, `parrainages-depts`, `parrainages-max-dept`, `parrainages-deadline`, `parrainages-status`, `polls-barometer-panel`, `polls-player-row`, `polls-candidate-row-<id>`, `polls-event-banner`, `election-results-modal`, `election-result-row-<id>`, `election-outcome-badge`, `election-continue-btn`, `debate-modal`, `debate-opponent`, `debate-round-indicator`, `debate-momentum-meter`, `debate-choices`, `debate-hybrid-toggle`, `debate-finish-btn`.
8. **Presidency & Governance Panels (`components/governance/`, `EndGameSummary`):**
   `governance-tabs`, `governance-tab-{parliament,laws,cabinet,bercy,diplomacy,promises,executive}`, `executive-panel`, `executive-action-{decree,address,emergency}`, `parliament-panel`, `parliament-hemicycle-svg`, `parliament-seats-total`, `parliament-coalition-seats`, `parliament-group-<id>`, `parliament-negotiate-<groupId>`, `parliament-dissolve-btn`, `parliament-dissolve-cooldown`, `parliament-senat-panel`, `laws-panel`, `laws-tab-{program,catalog,freetext}`, `law-catalog-item-<id>`, `law-draft-btn-<id>`, `law-active-card`, `law-estimated-yes`, `law-vote-btn`, `law-amend-btn`, `law-49-3-btn`, `law-49-3-quota`, `law-49-1-btn`, `law-censure-banner`, `law-censure-tally`, `law-cc-art61-badge`, `cabinet-panel`, `cabinet-card-{pm,bercy,beauvau,quai_dorsay,sante_social,ecologie_energie}`, `cabinet-loyalty-<poleId>`, `cabinet-status-<poleId>`, `cabinet-redlines-<poleId>`, `cabinet-order-btn-<poleId>`, `cabinet-replace-btn-<poleId>`, `cabinet-order-modal`, `cabinet-pool-modal`, `cabinet-pool-candidate-<personId>`, `bercy-panel`, `bercy-tax-{ir,tva,corporate}`, `bercy-tax-raise-btn`, `bercy-tax-cut-btn`, `bercy-spending-<domain>`, `bercy-deficit-pct`, `bercy-eu-3pct-alert`, `bercy-apply-btn`, `bercy-plf-btn`, `diplomacy-panel`, `diplomacy-dossier-{ue_budget_mercosur,ukraine_defense_ue,moyen_orient,commerce_us_chine,climat_cop,energie_nucleaire,afrique_sahel_maghreb,indopacifique_outremer}`, `diplomacy-act-btn-<dossierId>`, `promise-ledger-panel`, `promise-fidelity-score`, `promise-row-<id>`, `endgame-summary`, `endgame-rank`, `endgame-outcome`, `endgame-timeline-chart`, `endgame-continue-free-mode-btn`, `endgame-new-game-btn`, `endgame-export-diagnostic-btn`.
9. **News Feed, Rumors, Satirical Press, Chronicle, Codex & Credits (`panels/`, `common/`):**
   `news-feed-panel`, `news-item`, `news-filter-<urgency>`, `calendar-panel`, `calendar-event-item`, `rumors-panel`, `rumor-card-<id>`, `rumor-stage-<id>`, `rumor-ttl-<id>`, `rumor-stifle-btn-<id>`, `satirical-press-card`, `satirical-press-masthead`, `satirical-press-headline`, `chronicle-panel`, `chronicle-entry`, `chronicle-caused-by`, `codex-modal`, `codex-tab-<section>`, `codex-close-btn`, `credits-modal`, `credits-cartography`, `beta-diagnostics-panel`, `beta-export-diagnostic-btn`, `credits-close-btn`.
10. **3-Scale Offline SVG Maps (`components/maps/`):**
    `scale-switcher`, `scale-btn-{international,national,paris}`, `scale-badge-{international,national,paris}`, `map-svg-stage`, `map-zoom-in`, `map-zoom-out`, `map-zoom-reset`, `map-lens-btn-{polls,unrest,climate,parrainages,diplomacy}`, `map-world-layer`, `map-world-country`, `map-pin-intl-<dossierId>`, `map-france-layer`, `map-france-region-<inseeCode>`, `map-france-drom-inset`, `map-hazard-{flood,drought,wildfire,pandemic,protest,gilets_jaunes,riot}`, `map-tour-arc`, `map-paris-layer`, `map-paris-arr-<75101..75120>`, `map-paris-hub-{elysee,matignon,assemblee,senat,bercy,beauvau,quai_dorsay,balard_brienne,conseil_constit,maison_radio,studios_tv,republique_concorde}`, `map-inspector-drawer`, `map-inspector-title`, `map-inspector-drilldown-btn`, `map-inspector-close-btn`, `map-inspector-action-btn`.

---

## 4. Complete 64-Feature Coverage Matrix (`F-01`–`F-64` — 100% Mapped)

| Feature(s) | Milestone | Tier 1 Spec (`tests/e2e/tier1/`) | Tier 2 Boundary (`tests/e2e/tier2/`) | Tier 3 Combos (`tests/e2e/tier3/`) | Tier 4 Scenarios (`tests/e2e/tier4/`) |
|---|---|---|---|---|---|
| `F-01`–`F-08`, `F-39`, `F-40`, `F-42` | M1/M2 | `01-onboarding-difficulty-nlp.spec.ts` | `01-nlp-boundaries.spec.ts`, `02-difficulty-pandemic-and-institutional-limits.spec.ts`, `04-responsive-touch-and-offline-boundaries.spec.ts` | `01`, `04`, `06` | `01`, `03`, `04`, `05`, `06`, `08` |
| `F-51`, `F-52`, `F-55`–`F-63` | M1 | `02-clock-hud-theme-audio-persistence.spec.ts` | `02`, `03-speed-rumor-ttl-and-save-corruption.spec.ts`, `04` | `02`, `05`, `06` | `01`, `02`, `03`, `05`, `06`, `07`, `08` |
| `F-28`–`F-38`, `F-41`, `F-43`–`F-45`, `F-53`, `F-54` | M3 | `03-causal-engine-crises-press-modes.spec.ts` | `01`, `02`, `03` | `01`, `02`, `03`, `04`, `05`, `06` | `01`, `02`, `04`, `05`, `06`, `07`, `08` |
| `F-09`–`F-17` | M4 | `04-campaign-2027-elections.spec.ts` | `02`, `03` | `05`, `06` | `01`, `03`, `05`, `07` |
| `F-18`–`F-25` | M5 | `05-presidency-parliament-cabinet-bercy.spec.ts` | `02` | `01`, `03`, `04`, `06` | `02`, `04`, `07` |
| `F-26`, `F-27` | M5 | `06-diplomacy-legacy-quinquennat.spec.ts` | — | — | `02`, `03`, `04` |
| `F-46`–`F-50`, `F-64` | M6 | `07-offline-multiscale-maps.spec.ts` | `04` | `01`, `02`, `03`, `06` | `01`, `02`, `04`, `05`, `06`, `08` |

### Hard Invariants Mapping (All 7 Audited Invariants in `PROJECT.md`)
1. **Pandemic 0% Facile/Moyen vs ~20% Difficile/Extrême:** `tier1/01`, `tier1/03`, `tier2/02` (twin-seed proof), `tier4/04`.
2. **Tax Hike → Finances+, Popularité-, Tension++ → *Gilets Jaunes*:** `tier1/03`, `tier3/01` (both Bercy lever & Free-Text).
3. **Severe Drought → Multi-Region Wildfires:** `tier1/03`, `tier3/02`, `tier4/04`.
4. **Local French NLP (< 10 ms, negation/adversatives/quantifiers, Cabinet gate, 0 mutation on gibberish):** `tier1/01`, `tier1/03`, `tier2/01`, `tier3/04`.
5. **Auto-Save on EVERY end-of-day AND post-decision (reload resume):** `tier1/02`, `tier2/03`, `tier3/06`, `tier4/05`.
6. **Zero Hardcoded Real Names Outside `personRegistry.ts` (38-identity `'fictional_safe'` swap):** `tier1/01`, `tier3/06`, `tier4/08`.
7. **3-Scale Offline SVG Maps (`0` external requests, `>= 44×44 px` touch targets, commercial-safe credits):** `tier1/07`, `tier2/04`, `tier4/05`, `tier4/06`, `tier4/08`.

---

## 5. Suite Directory Structure & Progressive Testability

```text
tests/e2e/
├── helpers/
│   ├── selectors.ts    # Canonical TEST_IDS, E2E_SEEDS, resilient locator factories
│   ├── navigation.ts   # Deterministic URL entry + viewport-aware panel/scale routing
│   ├── wizard.ts       # 3-step Wizard driver + opaque-box playCampaignToPresidency()
│   ├── clock.ts        # Zero-backdoor page.clock.runFor() stepping & modal handlers
│   ├── assertions.ts   # Gauges, decision invariants, WCAG dark theme, French-only, 38-name leak check
│   ├── viewport.ts     # Desktop/iPad/Mobile presets, 0px overflow, >=44px touch targets
│   ├── offline.ts      # Network audit (0 external requests), setOffline(), PWA manifest check
│   ├── storage.ts      # Auto-save badge wait, multi-slot save/load, real JSON export/import
│   └── index.ts        # Barrel export consumed by all Tier 1–4 specs
├── tier1/              # 7 domain specs (59 tests) — progressive milestone testability (M1..M6)
│   ├── 01-onboarding-difficulty-nlp.spec.ts
│   ├── 02-clock-hud-theme-audio-persistence.spec.ts
│   ├── 03-causal-engine-crises-press-modes.spec.ts
│   ├── 04-campaign-2027-elections.spec.ts
│   ├── 05-presidency-parliament-cabinet-bercy.spec.ts
│   ├── 06-diplomacy-legacy-quinquennat.spec.ts
│   └── 07-offline-multiscale-maps.spec.ts
├── tier2/              # 4 boundary & corner-case specs (26 tests)
│   ├── 01-nlp-boundaries.spec.ts
│   ├── 02-difficulty-pandemic-and-institutional-limits.spec.ts
│   ├── 03-speed-rumor-ttl-and-save-corruption.spec.ts
│   └── 04-responsive-touch-and-offline-boundaries.spec.ts
├── tier3/              # 6 cross-feature combination specs (11 tests)
│   ├── 01-fiscal-protest-gilets-jaunes-cascade.spec.ts
│   ├── 02-climate-drought-wildfire-and-flood-chains.spec.ts
│   ├── 03-cabinet-redline-and-parliament-censure.spec.ts
│   ├── 04-freetext-contradiction-and-promise-ledger.spec.ts
│   ├── 05-speed-rumor-crisis-interaction.spec.ts
│   └── 06-autosave-reload-and-person-registry-swap.spec.ts
└── tier4/              # 8 full real-world user scenario playthroughs (11 tests)
    ├── 01-full-campaign-victory-playthrough.spec.ts
    ├── 02-presidency-quinquennat-playthrough.spec.ts
    ├── 03-campaign-defeat-and-recovery-playthrough.spec.ts
    ├── 04-extreme-crisis-survival-playthrough.spec.ts
    ├── 05-mobile-ipad-touch-playthrough.spec.ts
    ├── 06-offline-pwa-beta-tester-playthrough.spec.ts
    ├── 07-satirical-press-and-scandal-management-playthrough.spec.ts
    └── 08-store-ready-fictional-names-and-a11y-playthrough.spec.ts
```

**Progressive Testability:**
- `tier1/02` works as soon as **M1** lands (shell, clock, auto-save, slots, theme, audio).
- `tier1/01` & `tier2/01` work as soon as **M2** lands (Wizard, NLP, Cabinet gate, `personRegistry`).
- `tier1/03` & `tier3/04` work as soon as **M3** lands (causal engine, crises, rumors, satirical press, 3 modes).
- `tier1/04` & `tier4/01`, `03` work as soon as **M4** lands (Campaign 2027).
- `tier1/05`, `06` & `tier3/03` & `tier4/02` work as soon as **M5** lands (Presidency & Governance).
- `tier1/07`, `tier2/04`, `tier3/01`, `02`, `05`, `06`, `tier4/04`–`08` exercise the complete integrated app once **M6** lands.

---

## 6. Pass/Fail Criteria & Canonical Commands

- **Static Discovery & Type Gate (Phase B — `E2E-3` / `E2E-4`):**
  - `npx tsc --noEmit` → `0` TypeScript errors across `tests/e2e/**`.
  - `npx playwright test --list` → `0` parse/import/discovery errors; all **25 spec files** (`107` test cases) discovered cleanly.
  - Zero `src/**` imports, zero `window.__debug`, zero `page.clock.fastForward()`, zero vacuous `expect(true).toBe(true)`.
- **Full Runtime Gate (Milestone M7):**
  - `PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright npm run test:e2e` → **100% PASS** sequentially Tier 1 → Tier 2 → Tier 3 → Tier 4 across Desktop, iPad, Mobile, and Offline mode, with `0` uncaught `pageerror`, `0` external requests, and `0` real-name leaks in `'fictional_safe'` mode.
