import type { Locator, Page } from '@playwright/test';

// ============================================================================
// Canonical Domain Types (Opaque-Box — Zero imports from src/**)
// ============================================================================

export type DifficultyId = 'facile' | 'moyen' | 'difficile' | 'extreme';
export type SpeedLevel = 0 | 1 | 2 | 3 | 4;
export type MapScaleId = 'international' | 'national' | 'paris';
export type OriginProfileId =
  | 'maire_de_terrain'
  | 'ex_ministre'
  | 'outsider_mediatique'
  | 'chef_entreprise_syndicaliste';
export type CompassAxisId = 'economie' | 'social' | 'ecologie' | 'europe' | 'autorite';
export type NationalGaugeKey =
  | 'popularite'
  | 'financesPubliques'
  | 'economie'
  | 'tensionSociale'
  | 'sante'
  | 'securite'
  | 'ecologie'
  | 'credibilite';
export type InternationalPillarKey =
  | 'unionEuropeenne'
  | 'alliancesOccidentales'
  | 'influenceMondiale';
export type GaugeKey = NationalGaugeKey | InternationalPillarKey;
export type MinisterialPoleId =
  | 'pm'
  | 'bercy'
  | 'beauvau'
  | 'quai_dorsay'
  | 'sante_social'
  | 'ecologie_energie';
export type InternationalDossierId =
  | 'ue_budget_mercosur'
  | 'ukraine_defense_ue'
  | 'moyen_orient'
  | 'commerce_us_chine'
  | 'climat_cop'
  | 'energie_nucleaire'
  | 'afrique_sahel_maghreb'
  | 'indopacifique_outremer';
export type ParisHubId =
  | 'elysee'
  | 'matignon'
  | 'assemblee'
  | 'senat'
  | 'bercy'
  | 'beauvau'
  | 'quai_dorsay'
  | 'balard_brienne'
  | 'conseil_constit'
  | 'maison_radio'
  | 'studios_tv'
  | 'republique_concorde';
export type PersonNameMode = 'real' | 'fictional_safe';
export type DecisionMode = 'free_text' | 'guided' | 'consequence';
export type GamePhase = 'setup' | 'campaign' | 'between_rounds' | 'presidency' | 'ended';
export type GovernanceTabId =
  | 'parliament'
  | 'laws'
  | 'cabinet'
  | 'bercy'
  | 'diplomacy'
  | 'promises'
  | 'executive';
export type MobileNavTabId = 'map' | 'actions' | 'news' | 'institutions' | 'metrics';
export type MapLensId = 'polls' | 'unrest' | 'climate' | 'parrainages' | 'diplomacy';
export type HazardKind =
  | 'flood'
  | 'drought'
  | 'wildfire'
  | 'pandemic'
  | 'protest'
  | 'gilets_jaunes'
  | 'riot';
export type PromiseStatus = 'en_attente' | 'en_cours' | 'tenue' | 'trahie';
export type CabinetRiskCategory =
  | 'RADICALITY'
  | 'PROMISE_CONTRADICTION'
  | 'BUDGET_INCOHERENCE'
  | 'CONSTITUTIONAL_RISK'
  | 'CABINET_RED_LINE';

// ============================================================================
// Canonical Domain Constants
// ============================================================================

export const NATIONAL_GAUGE_KEYS: readonly NationalGaugeKey[] = [
  'popularite',
  'financesPubliques',
  'economie',
  'tensionSociale',
  'sante',
  'securite',
  'ecologie',
  'credibilite',
] as const;

export const INTERNATIONAL_PILLAR_KEYS: readonly InternationalPillarKey[] = [
  'unionEuropeenne',
  'alliancesOccidentales',
  'influenceMondiale',
] as const;

export const ALL_GAUGE_KEYS: readonly GaugeKey[] = [
  ...NATIONAL_GAUGE_KEYS,
  ...INTERNATIONAL_PILLAR_KEYS,
] as const;

export const COMPASS_AXIS_IDS: readonly CompassAxisId[] = [
  'economie',
  'social',
  'ecologie',
  'europe',
  'autorite',
] as const;

export const MINISTERIAL_POLE_IDS: readonly MinisterialPoleId[] = [
  'pm',
  'bercy',
  'beauvau',
  'quai_dorsay',
  'sante_social',
  'ecologie_energie',
] as const;

export const INTERNATIONAL_DOSSIER_IDS: readonly InternationalDossierId[] = [
  'ue_budget_mercosur',
  'ukraine_defense_ue',
  'moyen_orient',
  'commerce_us_chine',
  'climat_cop',
  'energie_nucleaire',
  'afrique_sahel_maghreb',
  'indopacifique_outremer',
] as const;

export const PARIS_HUB_IDS: readonly ParisHubId[] = [
  'elysee',
  'matignon',
  'assemblee',
  'senat',
  'bercy',
  'beauvau',
  'quai_dorsay',
  'balard_brienne',
  'conseil_constit',
  'maison_radio',
  'studios_tv',
  'republique_concorde',
] as const;

export const FRANCE_DROM_CODES: readonly ['01', '02', '03', '04', '06'] = [
  '01',
  '02',
  '03',
  '04',
  '06',
] as const;

export const FRANCE_METRO_REGION_CODES: readonly string[] = [
  '11', // Île-de-France
  '24', // Centre-Val de Loire
  '27', // Bourgogne-Franche-Comté
  '28', // Normandie
  '32', // Hauts-de-France
  '44', // Grand Est
  '52', // Pays de la Loire
  '53', // Bretagne
  '75', // Nouvelle-Aquitaine
  '76', // Occitanie
  '84', // Auvergne-Rhône-Alpes
  '93', // Provence-Alpes-Côte d'Azur
  '94', // Corse
] as const;

export const SPEED_INTERVAL_MS: Readonly<Record<Exclude<SpeedLevel, 0>, number>> = {
  1: 5000,
  2: 2500,
  3: 1200,
  4: 500,
} as const;

export const GAUGE_FRENCH_LABELS: Readonly<Record<GaugeKey, RegExp>> = {
  popularite: /^Popularit[ée]$/i,
  financesPubliques: /^Finances publiques$/i,
  economie: /^[ÉE]conomie$/i,
  tensionSociale: /^Tension sociale$/i,
  sante: /^Sant[ée]$/i,
  securite: /^S[ée]curit[ée]$/i,
  ecologie: /^[ÉE]cologie$/i,
  credibilite: /^Cr[ée]dibilit[ée]$/i,
  unionEuropeenne: /^Union europ[ée]enne$/i,
  alliancesOccidentales: /^Alliances occidentales$/i,
  influenceMondiale: /^Influence mondiale$/i,
} as const;

// ============================================================================
// Named Deterministic Seeds (F-60: ?seed=<integer>) for Tiers 1–4
// ============================================================================

export const E2E_SEEDS = {
  // General & Tier 1 Domain Specs
  DEFAULT: 2027,
  ONBOARDING: 202701,
  CLOCK_HUD: 202702,
  CAUSAL_CRISES: 202703,
  CAMPAIGN_2027: 202704,
  PRESIDENCY: 202705,
  DIPLOMACY_LEGACY: 202706,
  MAPS_OFFLINE: 202707,

  // Tier 2 Boundary & Corner-Case Specs
  NLP_BOUNDARIES: 202721,
  PANDEMIC_TWIN: 202722,
  INSTITUTIONAL_LIMITS: 202723,
  SPEED_RUMOR_TTL: 202724,
  SAVE_CORRUPTION: 202725,
  RESPONSIVE_OFFLINE: 202726,

  // Tier 3 Cross-Feature Combination Specs
  FISCAL_CASCADE: 202731,
  FISCAL_FREETEXT: 202732,
  DROUGHT_WILDFIRE: 202733,
  MASSIVE_FLOODS: 202734,
  CABINET_REDLINE: 202735,
  PARLIAMENT_CENSURE: 202736,
  PROMISE_CONTRADICTION: 202737,
  SPEED_RUMOR_CRISIS: 202738,
  AUTOSAVE_RELOAD: 202739,
  REGISTRY_SWAP: 202740,

  // Tier 4 Full Real-World User Scenario Playthroughs
  CAMPAIGN_VICTORY: 202741,
  PRESIDENCY_QUINQUENNAT: 202742,
  DEFEAT_PARRAINAGES: 202743,
  DEFEAT_BALLOT: 202744,
  EXTREME_SURVIVAL: 202745,
  OFFLINE_PWA_BETA: 202746,
  SATIRICAL_SCANDAL: 202747,
  STORE_READY_A11Y: 202748,
  EXTREME_PANDEMIC_HIT: 202749,
  MOBILE_IPAD_TOUCH: 202750,
} as const;

// ============================================================================
// Canonical TEST_IDS Registry (Matches TEST_INFRA.md §3 Verbatim)
// ============================================================================

export const TEST_IDS = {
  // 1. Title Screen
  titleScreen: 'title-screen',
  titleNewGameBtn: 'title-new-game-btn',
  titleResumeBtn: 'title-resume-btn',
  titleLoadBtn: 'title-load-btn',
  titleSettingsBtn: 'title-settings-btn',
  titleCodexBtn: 'title-codex-btn',
  titleCreditsBtn: 'title-credits-btn',
  betaVersionBadge: 'beta-version-badge',
  titleDisclaimer: 'title-disclaimer',

  // 2. 3-Step Candidate Wizard
  newGameWizard: 'new-game-wizard',
  wizardStepIndicator: 'wizard-step-indicator',
  wizardPrevBtn: 'wizard-prev-btn',
  wizardNextBtn: 'wizard-next-btn',
  wizardLaunchBtn: 'wizard-launch-btn',
  wizardInputName: 'wizard-input-name',
  wizardInputParty: 'wizard-input-party',
  wizardInputSlogan: 'wizard-input-slogan',
  wizardPresetsList: 'wizard-presets-list',
  wizardInputProgram: 'wizard-input-program',
  wizardCompass: 'wizard-compass',
  wizardCompassLabel: 'wizard-compass-label',
  wizardPromisesList: 'wizard-promises-list',
  wizardPromiseItem: 'wizard-promise-item',
  wizardNlpClarification: 'wizard-nlp-clarification',
  wizardDifficultyPandemicBadge: 'wizard-difficulty-pandemic-badge',
  wizardNoRollbackToggle: 'wizard-no-rollback-toggle',

  // 3. Shell, Top HUD, Clock, Audio, Auto-Save & Mobile Nav
  appShell: 'app-shell',
  topHud: 'top-hud',
  hudPlayerName: 'hud-player-name',
  hudPhaseBadge: 'hud-phase-badge',
  hudDate: 'hud-date',
  speedControls: 'speed-controls',
  hudPauseReason: 'hud-pause-reason',
  hudAutosaveBadge: 'hud-autosave-badge',
  hudAudioMuteToggle: 'hud-audio-mute-toggle',
  hudFreeTextBtn: 'hud-freetext-btn',
  hudSaveLoadBtn: 'hud-saveload-btn',
  hudSettingsBtn: 'hud-settings-btn',
  hudCodexBtn: 'hud-codex-btn',
  hudCreditsBtn: 'hud-credits-btn',
  mobileBottomNav: 'mobile-bottom-nav',
  tabletDrawerToggle: 'tablet-drawer-toggle',

  // 4. Metrics & Gauges
  metricsPanel: 'metrics-panel',

  // 5. Settings Modal
  settingsModal: 'settings-modal',
  settingsCloseBtn: 'settings-close-btn',
  settingsPersonMode: 'settings-person-mode',
  settingsPersonModeReal: 'settings-person-mode-real',
  settingsPersonModeFictional: 'settings-person-mode-fictional',
  settingsAutoPauseNews: 'settings-autopause-news',
  settingsAutoPauseRumor: 'settings-autopause-rumor',
  settingsAutoPauseMilestone: 'settings-autopause-milestone',
  settingsLlmToggle: 'settings-llm-toggle',
  settingsLlmEndpoint: 'settings-llm-endpoint',
  settingsLlmApiKey: 'settings-llm-apikey',
  settingsLlmTimeout: 'settings-llm-timeout',
  settingsLlmTestBtn: 'settings-llm-test-btn',
  settingsLlmEngineBadge: 'settings-llm-engine-badge',
  settingsAudioToggle: 'settings-audio-toggle',
  settingsHapticsToggle: 'settings-haptics-toggle',
  settingsOnboardingToggle: 'settings-onboarding-toggle',

  // 6. Save/Load Modal
  saveLoadModal: 'saveload-modal',
  saveLoadCloseBtn: 'saveload-close-btn',
  saveSlotAutosave: 'save-slot-autosave',
  saveSlotAutosaveLoad: 'save-slot-autosave-load',
  saveExportJsonBtn: 'save-export-json-btn',
  saveImportJsonInput: 'save-import-json-input',
  saveImportJsonBtn: 'save-import-json-btn',
  saveImportError: 'save-import-error',

  // 7. Three Interaction Modals & Cabinet Risk Gate
  decisionModal: 'decision-modal',
  decisionTitle: 'decision-title',
  decisionContext: 'decision-context',
  decisionCausedBy: 'decision-caused-by',
  decisionChoices: 'decision-choices',
  decisionChoiceDeltaPreview: 'decision-choice-delta-preview',
  decisionHybridToggle: 'decision-hybrid-toggle',
  decisionHybridInput: 'decision-hybrid-input',
  decisionHybridSubmit: 'decision-hybrid-submit',
  freeTextModal: 'freetext-modal',
  freeTextModeSelect: 'freetext-mode-select',
  freeTextInput: 'freetext-input',
  freeTextSubmit: 'freetext-submit',
  freeTextCloseBtn: 'freetext-close-btn',
  freeTextPreview: 'freetext-preview',
  freeTextDomainPill: 'freetext-domain-pill',
  freeTextLatency: 'freetext-latency',
  freeTextClarification: 'freetext-clarification',
  cabinetRiskModal: 'cabinet-risk-modal',
  cabinetRiskSpeaker: 'cabinet-risk-speaker',
  cabinetRiskMessage: 'cabinet-risk-message',
  cabinetRiskList: 'cabinet-risk-list',
  cabinetRiskConfirm: 'cabinet-risk-confirm',
  cabinetRiskReformulate: 'cabinet-risk-reformulate',
  cabinetRiskCancel: 'cabinet-risk-cancel',

  // 8. Campaign 2027 Panels
  campaignActionsDrawer: 'campaign-actions-drawer',
  campaignBudget: 'campaign-budget',
  campaignEnergy: 'campaign-energy',
  campaignMomentum: 'campaign-momentum',
  campaignActionVisit: 'campaign-action-visit',
  campaignActionMeeting: 'campaign-action-meeting',
  campaignActionMayors: 'campaign-action-mayors',
  campaignActionTv: 'campaign-action-tv',
  campaignActionRadio: 'campaign-action-radio',
  campaignVisitRegion: 'campaign-visit-region',
  campaignActionSubmit: 'campaign-action-submit',
  parrainagesTracker: 'parrainages-tracker',
  parrainagesTotal: 'parrainages-total',
  parrainagesDepts: 'parrainages-depts',
  parrainagesMaxDept: 'parrainages-max-dept',
  parrainagesDeadline: 'parrainages-deadline',
  parrainagesStatus: 'parrainages-status',
  pollsBarometerPanel: 'polls-barometer-panel',
  pollsPlayerRow: 'polls-player-row',
  pollsEventBanner: 'polls-event-banner',
  electionResultsModal: 'election-results-modal',
  electionOutcomeBadge: 'election-outcome-badge',
  electionContinueBtn: 'election-continue-btn',
  debateModal: 'debate-modal',
  debateOpponent: 'debate-opponent',
  debateRoundIndicator: 'debate-round-indicator',
  debateMomentumMeter: 'debate-momentum-meter',
  debateChoices: 'debate-choices',
  debateHybridToggle: 'debate-hybrid-toggle',
  debateFinishBtn: 'debate-finish-btn',

  // 9. Presidency & Governance Panels
  governanceTabs: 'governance-tabs',
  executivePanel: 'executive-panel',
  parliamentPanel: 'parliament-panel',
  parliamentHemicycleSvg: 'parliament-hemicycle-svg',
  parliamentSeatsTotal: 'parliament-seats-total',
  parliamentCoalitionSeats: 'parliament-coalition-seats',
  parliamentDissolveBtn: 'parliament-dissolve-btn',
  parliamentDissolveCooldown: 'parliament-dissolve-cooldown',
  parliamentSenatPanel: 'parliament-senat-panel',
  lawsPanel: 'laws-panel',
  lawActiveCard: 'law-active-card',
  lawEstimatedYes: 'law-estimated-yes',
  lawVoteBtn: 'law-vote-btn',
  lawAmendBtn: 'law-amend-btn',
  law493Btn: 'law-49-3-btn',
  law493Quota: 'law-49-3-quota',
  law491Btn: 'law-49-1-btn',
  lawCensureBanner: 'law-censure-banner',
  lawCensureTally: 'law-censure-tally',
  lawCcArt61Badge: 'law-cc-art61-badge',
  cabinetPanel: 'cabinet-panel',
  cabinetOrderModal: 'cabinet-order-modal',
  cabinetPoolModal: 'cabinet-pool-modal',
  bercyPanel: 'bercy-panel',
  bercyTaxIr: 'bercy-tax-ir',
  bercyTaxTva: 'bercy-tax-tva',
  bercyTaxCorporate: 'bercy-tax-corporate',
  bercyTaxRaiseBtn: 'bercy-tax-raise-btn',
  bercyTaxCutBtn: 'bercy-tax-cut-btn',
  bercyDeficitPct: 'bercy-deficit-pct',
  bercyEu3PctAlert: 'bercy-eu-3pct-alert',
  bercyApplyBtn: 'bercy-apply-btn',
  bercyPlfBtn: 'bercy-plf-btn',
  diplomacyPanel: 'diplomacy-panel',
  promiseLedgerPanel: 'promise-ledger-panel',
  promiseFidelityScore: 'promise-fidelity-score',
  endGameSummary: 'endgame-summary',
  endGameRank: 'endgame-rank',
  endGameOutcome: 'endgame-outcome',
  endGameTimelineChart: 'endgame-timeline-chart',
  endGameContinueFreeModeBtn: 'endgame-continue-free-mode-btn',
  endGameNewGameBtn: 'endgame-new-game-btn',
  endGameExportDiagnosticBtn: 'endgame-export-diagnostic-btn',

  // 10. News Feed, Rumors, Satirical Press, Chronicle, Codex & Credits
  newsFeedPanel: 'news-feed-panel',
  newsItem: 'news-item',
  calendarPanel: 'calendar-panel',
  calendarEventItem: 'calendar-event-item',
  rumorsPanel: 'rumors-panel',
  satiricalPressCard: 'satirical-press-card',
  satiricalPressMasthead: 'satirical-press-masthead',
  satiricalPressHeadline: 'satirical-press-headline',
  chroniclePanel: 'chronicle-panel',
  chronicleEntry: 'chronicle-entry',
  chronicleCausedBy: 'chronicle-caused-by',
  codexModal: 'codex-modal',
  codexCloseBtn: 'codex-close-btn',
  creditsModal: 'credits-modal',
  creditsCartography: 'credits-cartography',
  betaDiagnosticsPanel: 'beta-diagnostics-panel',
  betaExportDiagnosticBtn: 'beta-export-diagnostic-btn',
  creditsCloseBtn: 'credits-close-btn',

  // 11. 3-Scale Offline SVG Maps
  scaleSwitcher: 'scale-switcher',
  scaleBtnInternational: 'scale-btn-international',
  scaleBtnNational: 'scale-btn-national',
  scaleBtnParis: 'scale-btn-paris',
  mapSvgStage: 'map-svg-stage',
  mapZoomIn: 'map-zoom-in',
  mapZoomOut: 'map-zoom-out',
  mapZoomReset: 'map-zoom-reset',
  mapWorldLayer: 'map-world-layer',
  mapWorldCountry: 'map-world-country',
  mapFranceLayer: 'map-france-layer',
  mapFranceDromInset: 'map-france-drom-inset',
  mapTourArc: 'map-tour-arc',
  mapParisLayer: 'map-paris-layer',
  mapInspectorDrawer: 'map-inspector-drawer',
  mapInspectorTitle: 'map-inspector-title',
  mapInspectorDrilldownBtn: 'map-inspector-drilldown-btn',
  mapInspectorCloseBtn: 'map-inspector-close-btn',
  mapInspectorActionBtn: 'map-inspector-action-btn',
} as const;

// ============================================================================
// Resilient Dual Locator Combinator (Strict-Mode-Safe .or(...))
// ============================================================================

export function resilient(primary: Locator, fallback: Locator): Locator {
  return primary.or(fallback);
}

// ============================================================================
// Container-Scoped Locator Factories
// ============================================================================

export function titleLocators(page: Page) {
  const root = resilient(
    page.getByTestId(TEST_IDS.titleScreen),
    page.locator('main').filter({
      has: page.getByRole('heading', { name: /Rassembler pour R[ée]gner/i }),
    }),
  );

  return {
    root,
    newGameBtn: resilient(
      page.getByTestId(TEST_IDS.titleNewGameBtn),
      root.getByRole('button', { name: /^Nouvelle partie$/i }),
    ),
    resumeBtn: resilient(
      page.getByTestId(TEST_IDS.titleResumeBtn),
      root.getByRole('button', { name: /^Reprendre/i }),
    ),
    loadBtn: resilient(
      page.getByTestId(TEST_IDS.titleLoadBtn),
      root.getByRole('button', { name: /^Charger une partie$/i }),
    ),
    settingsBtn: resilient(
      page.getByTestId(TEST_IDS.titleSettingsBtn),
      root.getByRole('button', { name: /^Param[èe]tres$/i }),
    ),
    codexBtn: resilient(
      page.getByTestId(TEST_IDS.titleCodexBtn),
      root.getByRole('button', { name: /^(Codex|Guide|Aide)$/i }),
    ),
    creditsBtn: resilient(
      page.getByTestId(TEST_IDS.titleCreditsBtn),
      root.getByRole('button', { name: /^(Cr[ée]dits|Mentions l[ée]gales)$/i }),
    ),
    versionBadge: page.getByTestId(TEST_IDS.betaVersionBadge),
    disclaimer: page.getByTestId(TEST_IDS.titleDisclaimer),
  };
}

const ORIGIN_FRENCH_LABELS: Readonly<Record<OriginProfileId, RegExp>> = {
  maire_de_terrain: /Maire de terrain/i,
  ex_ministre: /Ex-ministre/i,
  outsider_mediatique: /Outsider m[ée]diatique/i,
  chef_entreprise_syndicaliste: /Chef d'entreprise|Syndicaliste/i,
};

const COMPASS_FRENCH_LABELS: Readonly<Record<CompassAxisId, RegExp>> = {
  economie: /^[ÉE]conomie$/i,
  social: /^Social$/i,
  ecologie: /^[ÉE]cologie$/i,
  europe: /^Europe$/i,
  autorite: /^Autorit[ée]$/i,
};

const DIFFICULTY_FRENCH_LABELS: Readonly<Record<DifficultyId, RegExp>> = {
  facile: /^Facile/i,
  moyen: /^Moyen/i,
  difficile: /^Difficile/i,
  extreme: /^Extr[êe]me/i,
};

export function wizardLocators(page: Page) {
  const root = resilient(
    page.getByTestId(TEST_IDS.newGameWizard),
    page.locator('section[aria-label="Création du candidat"]'),
  );
  const compass = page.getByTestId(TEST_IDS.wizardCompass);

  return {
    root,
    stepIndicator: page.getByTestId(TEST_IDS.wizardStepIndicator),
    prevBtn: resilient(
      page.getByTestId(TEST_IDS.wizardPrevBtn),
      root.getByRole('button', { name: /^Pr[ée]c[ée]dent$/i }),
    ),
    nextBtn: resilient(
      page.getByTestId(TEST_IDS.wizardNextBtn),
      root.getByRole('button', { name: /^Suivant$/i }),
    ),
    launchBtn: resilient(
      page.getByTestId(TEST_IDS.wizardLaunchBtn),
      root.getByRole('button', { name: /^(Lancer la campagne|D[ée]marrer)$/i }),
    ),
    nameInput: resilient(
      page.getByTestId(TEST_IDS.wizardInputName),
      root.getByLabel(/Nom du candidat/i),
    ),
    partyInput: resilient(
      page.getByTestId(TEST_IDS.wizardInputParty),
      root.getByLabel(/Parti|Mouvement/i),
    ),
    sloganInput: resilient(
      page.getByTestId(TEST_IDS.wizardInputSlogan),
      root.getByLabel(/Slogan/i),
    ),
    colorOption: (id: string) => page.getByTestId(`wizard-color-${id}`),
    emblemOption: (id: string) => page.getByTestId(`wizard-emblem-${id}`),
    originCard: (id: OriginProfileId) =>
      resilient(
        page.getByTestId(`wizard-origin-${id}`),
        root.getByRole('button', { name: ORIGIN_FRENCH_LABELS[id] }),
      ),
    presetsList: page.getByTestId(TEST_IDS.wizardPresetsList),
    presetCard: (id?: string) =>
      id
        ? page.getByTestId(`wizard-preset-${id}`)
        : page.locator('[data-testid^="wizard-preset-"]'),
    programInput: resilient(
      page.getByTestId(TEST_IDS.wizardInputProgram),
      root.getByLabel(/Programme pr[ée]sidentiel|Votre programme/i),
    ),
    compass,
    compassAxis: (axis: CompassAxisId) =>
      resilient(
        page.getByTestId(`wizard-compass-axis-${axis}`),
        compass.getByRole('meter', { name: COMPASS_FRENCH_LABELS[axis] }),
      ),
    compassLabel: page.getByTestId(TEST_IDS.wizardCompassLabel),
    promisesList: page.getByTestId(TEST_IDS.wizardPromisesList),
    promiseItems: page.getByTestId(TEST_IDS.wizardPromiseItem),
    clarificationAlert: page.getByTestId(TEST_IDS.wizardNlpClarification),
    difficultyCard: (id: DifficultyId) =>
      resilient(
        page.getByTestId(`wizard-difficulty-${id}`),
        root.getByRole('button', { name: DIFFICULTY_FRENCH_LABELS[id] }),
      ),
    difficultyPandemicBadge: (id?: DifficultyId) =>
      id
        ? page
            .getByTestId(`wizard-difficulty-${id}`)
            .getByTestId(TEST_IDS.wizardDifficultyPandemicBadge)
        : page.getByTestId(TEST_IDS.wizardDifficultyPandemicBadge),
    noRollbackToggle: resilient(
      page.getByTestId(TEST_IDS.wizardNoRollbackToggle),
      root.getByRole('checkbox', { name: /Mode sans retour arri[èe]re/i }),
    ),
  };
}

const SPEED_FRENCH_LABELS: Readonly<Record<SpeedLevel, RegExp>> = {
  0: /^Pause$/i,
  1: /^Lent/i,
  2: /^Normal/i,
  3: /^Rapide/i,
  4: /^(Ultra|Acc[ée]l[ée]r[ée])/i,
};

const MOBILE_NAV_FRENCH_LABELS: Readonly<Record<MobileNavTabId, RegExp>> = {
  map: /^Carte$/i,
  actions: /^Actions$/i,
  news: /^Actus$/i,
  institutions: /^Institutions$/i,
  metrics: /^(Bilan|Jauges)$/i,
};

export function hudLocators(page: Page) {
  const shell = page.getByTestId(TEST_IDS.appShell);
  const topHud = page.getByTestId(TEST_IDS.topHud);
  const speedControls = resilient(
    page.getByTestId(TEST_IDS.speedControls),
    topHud.getByRole('group', { name: /Vitesse de simulation/i }),
  );
  const mobileBottomNav = page.getByTestId(TEST_IDS.mobileBottomNav);

  return {
    shell,
    topHud,
    playerName: page.getByTestId(TEST_IDS.hudPlayerName),
    phaseBadge: page.getByTestId(TEST_IDS.hudPhaseBadge),
    date: page.getByTestId(TEST_IDS.hudDate),
    speedControls,
    speedBtn: (speed: SpeedLevel) =>
      resilient(
        page.getByTestId(`speed-btn-${speed}`),
        speedControls.getByRole('button', { name: SPEED_FRENCH_LABELS[speed] }),
      ),
    pauseReason: page.getByTestId(TEST_IDS.hudPauseReason),
    autosaveBadge: page.getByTestId(TEST_IDS.hudAutosaveBadge),
    audioMuteToggle: resilient(
      page.getByTestId(TEST_IDS.hudAudioMuteToggle),
      topHud.getByRole('button', { name: /Couper le son|Activer le son|Muet/i }),
    ),
    freeTextBtn: resilient(
      page.getByTestId(TEST_IDS.hudFreeTextBtn),
      topHud.getByRole('button', { name: /Saisie libre|Prendre la parole/i }),
    ),
    saveLoadBtn: resilient(
      page.getByTestId(TEST_IDS.hudSaveLoadBtn),
      topHud.getByRole('button', { name: /^Sauvegardes$/i }),
    ),
    settingsBtn: resilient(
      page.getByTestId(TEST_IDS.hudSettingsBtn),
      topHud.getByRole('button', { name: /^Param[èe]tres$/i }),
    ),
    codexBtn: resilient(
      page.getByTestId(TEST_IDS.hudCodexBtn),
      topHud.getByRole('button', { name: /^(Codex|Guide|Aide)$/i }),
    ),
    creditsBtn: resilient(
      page.getByTestId(TEST_IDS.hudCreditsBtn),
      topHud.getByRole('button', { name: /^(Cr[ée]dits|Mentions l[ée]gales)$/i }),
    ),
    mobileBottomNav,
    mobileNavTab: (tab: MobileNavTabId) =>
      resilient(
        page.getByTestId(`mobile-nav-tab-${tab}`),
        mobileBottomNav.getByRole('tab', { name: MOBILE_NAV_FRENCH_LABELS[tab] }),
      ),
    tabletDrawerToggle: page.getByTestId(TEST_IDS.tabletDrawerToggle),
  };
}

export function gaugeLocator(page: Page, key: GaugeKey): Locator {
  return resilient(
    page.getByTestId(`gauge-${key}`),
    page.getByRole('meter', { name: GAUGE_FRENCH_LABELS[key] }),
  );
}

export function settingsLocators(page: Page) {
  const modal = resilient(
    page.getByTestId(TEST_IDS.settingsModal),
    page.getByRole('dialog', { name: /^Param[èe]tres$/i }),
  );

  return {
    modal,
    closeBtn: resilient(
      page.getByTestId(TEST_IDS.settingsCloseBtn),
      modal.getByRole('button', { name: /^Fermer$/i }),
    ),
    personModeGroup: page.getByTestId(TEST_IDS.settingsPersonMode),
    personModeReal: resilient(
      page.getByTestId(TEST_IDS.settingsPersonModeReal),
      modal.getByRole('button', { name: /Vrais noms 2027/i }),
    ),
    personModeFictional: resilient(
      page.getByTestId(TEST_IDS.settingsPersonModeFictional),
      modal.getByRole('button', { name: /Noms fictifs|Pseudonymes/i }),
    ),
    autoPauseNews: page.getByTestId(TEST_IDS.settingsAutoPauseNews),
    autoPauseRumor: page.getByTestId(TEST_IDS.settingsAutoPauseRumor),
    autoPauseMilestone: page.getByTestId(TEST_IDS.settingsAutoPauseMilestone),
    llmToggle: page.getByTestId(TEST_IDS.settingsLlmToggle),
    llmEndpoint: page.getByTestId(TEST_IDS.settingsLlmEndpoint),
    llmApiKey: page.getByTestId(TEST_IDS.settingsLlmApiKey),
    llmTimeout: page.getByTestId(TEST_IDS.settingsLlmTimeout),
    llmTestBtn: page.getByTestId(TEST_IDS.settingsLlmTestBtn),
    llmEngineBadge: page.getByTestId(TEST_IDS.settingsLlmEngineBadge),
    audioToggle: page.getByTestId(TEST_IDS.settingsAudioToggle),
    hapticsToggle: page.getByTestId(TEST_IDS.settingsHapticsToggle),
    onboardingToggle: page.getByTestId(TEST_IDS.settingsOnboardingToggle),
  };
}

export function saveLoadLocators(page: Page) {
  const modal = resilient(
    page.getByTestId(TEST_IDS.saveLoadModal),
    page.getByRole('dialog', { name: /^Sauvegardes$/i }),
  );

  return {
    modal,
    closeBtn: resilient(
      page.getByTestId(TEST_IDS.saveLoadCloseBtn),
      modal.getByRole('button', { name: /^Fermer$/i }),
    ),
    autoSaveSlot: page.getByTestId(TEST_IDS.saveSlotAutosave),
    autoSaveLoadBtn: page.getByTestId(TEST_IDS.saveSlotAutosaveLoad),
    slot: (n: number) => page.getByTestId(`save-slot-${n}`),
    slotSaveBtn: (n: number) => page.getByTestId(`save-slot-${n}-save`),
    slotLoadBtn: (n: number) => page.getByTestId(`save-slot-${n}-load`),
    slotDeleteBtn: (n: number) => page.getByTestId(`save-slot-${n}-delete`),
    exportJsonBtn: resilient(
      page.getByTestId(TEST_IDS.saveExportJsonBtn),
      modal.getByRole('button', { name: /Exporter.*JSON/i }),
    ),
    importJsonInput: page.getByTestId(TEST_IDS.saveImportJsonInput),
    importJsonBtn: resilient(
      page.getByTestId(TEST_IDS.saveImportJsonBtn),
      modal.getByRole('button', { name: /Importer.*JSON/i }),
    ),
    importError: page.getByTestId(TEST_IDS.saveImportError),
  };
}

export function decisionModalLocators(page: Page) {
  const modal = page.getByTestId(TEST_IDS.decisionModal);
  const choicesContainer = page.getByTestId(TEST_IDS.decisionChoices);

  return {
    modal,
    title: page.getByTestId(TEST_IDS.decisionTitle),
    context: page.getByTestId(TEST_IDS.decisionContext),
    causedBy: page.getByTestId(TEST_IDS.decisionCausedBy),
    choicesContainer,
    choices: choicesContainer.locator('[data-testid^="decision-choice-"]'),
    choiceByIndex: (index: number) => page.getByTestId(`decision-choice-${index}`),
    choiceDeltaPreviews: modal.getByTestId(TEST_IDS.decisionChoiceDeltaPreview),
    hybridToggle: resilient(
      page.getByTestId(TEST_IDS.decisionHybridToggle),
      modal.getByRole('button', { name: /R[ée]ponse libre/i }),
    ),
    hybridInput: page.getByTestId(TEST_IDS.decisionHybridInput),
    hybridSubmit: page.getByTestId(TEST_IDS.decisionHybridSubmit),
  };
}

export function freeTextModalLocators(page: Page) {
  const modal = page.getByTestId(TEST_IDS.freeTextModal);

  return {
    modal,
    modeSelect: page.getByTestId(TEST_IDS.freeTextModeSelect),
    input: page.getByTestId(TEST_IDS.freeTextInput),
    submitBtn: resilient(
      page.getByTestId(TEST_IDS.freeTextSubmit),
      modal.getByRole('button', { name: /^(Soumettre|Valider|Annoncer)$/i }),
    ),
    closeBtn: resilient(
      page.getByTestId(TEST_IDS.freeTextCloseBtn),
      modal.getByRole('button', { name: /^Fermer$/i }),
    ),
    preview: page.getByTestId(TEST_IDS.freeTextPreview),
    domainPills: modal.getByTestId(TEST_IDS.freeTextDomainPill),
    latencyBadge: page.getByTestId(TEST_IDS.freeTextLatency),
    clarificationAlert: page.getByTestId(TEST_IDS.freeTextClarification),
  };
}

export function cabinetRiskLocators(page: Page) {
  const modal = page.getByTestId(TEST_IDS.cabinetRiskModal);

  return {
    modal,
    speaker: page.getByTestId(TEST_IDS.cabinetRiskSpeaker),
    message: page.getByTestId(TEST_IDS.cabinetRiskMessage),
    risksList: page.getByTestId(TEST_IDS.cabinetRiskList),
    categoryBadge: (cat: string) => page.getByTestId(`cabinet-risk-category-${cat}`),
    confirmBtn: resilient(
      page.getByTestId(TEST_IDS.cabinetRiskConfirm),
      modal.getByRole('button', { name: /Maintenir|Confirmer malgr[ée]/i }),
    ),
    reformulateBtn: resilient(
      page.getByTestId(TEST_IDS.cabinetRiskReformulate),
      modal.getByRole('button', { name: /^Reformuler$/i }),
    ),
    cancelBtn: resilient(
      page.getByTestId(TEST_IDS.cabinetRiskCancel),
      modal.getByRole('button', { name: /^Annuler$/i }),
    ),
  };
}

export function campaignLocators(page: Page) {
  const drawer = page.getByTestId(TEST_IDS.campaignActionsDrawer);
  const pollsPanel = page.getByTestId(TEST_IDS.pollsBarometerPanel);
  const electionModal = page.getByTestId(TEST_IDS.electionResultsModal);
  const debateModal = page.getByTestId(TEST_IDS.debateModal);
  const debateChoices = page.getByTestId(TEST_IDS.debateChoices);

  return {
    drawer,
    budget: page.getByTestId(TEST_IDS.campaignBudget),
    energy: page.getByTestId(TEST_IDS.campaignEnergy),
    momentum: page.getByTestId(TEST_IDS.campaignMomentum),
    visitBtn: page.getByTestId(TEST_IDS.campaignActionVisit),
    meetingBtn: page.getByTestId(TEST_IDS.campaignActionMeeting),
    mayorsBtn: page.getByTestId(TEST_IDS.campaignActionMayors),
    tvBtn: page.getByTestId(TEST_IDS.campaignActionTv),
    radioBtn: page.getByTestId(TEST_IDS.campaignActionRadio),
    visitRegionSelect: page.getByTestId(TEST_IDS.campaignVisitRegion),
    visitThemeBtn: (theme: string) => page.getByTestId(`campaign-visit-theme-${theme}`),
    meetingGroupBtn: (group: string) => page.getByTestId(`campaign-meeting-group-${group}`),
    tvFormatBtn: (format: string) => page.getByTestId(`campaign-tv-format-${format}`),
    actionSubmitBtn: page.getByTestId(TEST_IDS.campaignActionSubmit),
    parrainagesTracker: page.getByTestId(TEST_IDS.parrainagesTracker),
    parrainagesTotal: page.getByTestId(TEST_IDS.parrainagesTotal),
    parrainagesDepts: page.getByTestId(TEST_IDS.parrainagesDepts),
    parrainagesMaxDept: page.getByTestId(TEST_IDS.parrainagesMaxDept),
    parrainagesDeadline: page.getByTestId(TEST_IDS.parrainagesDeadline),
    parrainagesStatus: page.getByTestId(TEST_IDS.parrainagesStatus),
    pollsPanel,
    pollsPlayerRow: page.getByTestId(TEST_IDS.pollsPlayerRow),
    pollsCandidateRows: pollsPanel.locator('[data-testid^="polls-candidate-row-"]'),
    pollsCandidateRow: (id: string) => page.getByTestId(`polls-candidate-row-${id}`),
    pollsEventBanner: page.getByTestId(TEST_IDS.pollsEventBanner),
    electionModal,
    electionResultRow: (id: string) => page.getByTestId(`election-result-row-${id}`),
    electionResultRows: electionModal.locator('[data-testid^="election-result-row-"]'),
    electionOutcomeBadge: page.getByTestId(TEST_IDS.electionOutcomeBadge),
    electionContinueBtn: page.getByTestId(TEST_IDS.electionContinueBtn),
    debateModal,
    debateOpponent: page.getByTestId(TEST_IDS.debateOpponent),
    debateRoundIndicator: page.getByTestId(TEST_IDS.debateRoundIndicator),
    debateMomentum: page.getByTestId(TEST_IDS.debateMomentumMeter),
    debateChoices,
    debateChoiceButtons: debateChoices.getByRole('button'),
    debateHybridToggle: page.getByTestId(TEST_IDS.debateHybridToggle),
    debateFinishBtn: page.getByTestId(TEST_IDS.debateFinishBtn),
  };
}

const GOVERNANCE_TAB_LABELS: Readonly<Record<GovernanceTabId, RegExp>> = {
  parliament: /^Parlement$/i,
  laws: /^Lois$/i,
  cabinet: /^Cabinet/i,
  bercy: /^Bercy$/i,
  diplomacy: /^Diplomatie$/i,
  promises: /^Promesses$/i,
  executive: /^[ÉE]lys[ée]e$/i,
};

export function governanceLocators(page: Page) {
  const tabs = page.getByTestId(TEST_IDS.governanceTabs);
  const promisesPanel = page.getByTestId(TEST_IDS.promiseLedgerPanel);
  const endGameSummary = page.getByTestId(TEST_IDS.endGameSummary);

  return {
    tabs,
    tab: (id: GovernanceTabId) =>
      resilient(
        page.getByTestId(`governance-tab-${id}`),
        tabs.getByRole('tab', { name: GOVERNANCE_TAB_LABELS[id] }),
      ),
    executivePanel: page.getByTestId(TEST_IDS.executivePanel),
    executiveActionBtn: (kind: 'decree' | 'address' | 'emergency') =>
      page.getByTestId(`executive-action-${kind}`),
    parliamentPanel: page.getByTestId(TEST_IDS.parliamentPanel),
    hemicycleSvg: page.getByTestId(TEST_IDS.parliamentHemicycleSvg),
    seatsTotal: page.getByTestId(TEST_IDS.parliamentSeatsTotal),
    coalitionSeats: page.getByTestId(TEST_IDS.parliamentCoalitionSeats),
    dissolveBtn: page.getByTestId(TEST_IDS.parliamentDissolveBtn),
    dissolveCooldown: page.getByTestId(TEST_IDS.parliamentDissolveCooldown),
    groupRow: (id: string) => page.getByTestId(`parliament-group-${id}`),
    negotiateBtn: (groupId: string) => page.getByTestId(`parliament-negotiate-${groupId}`),
    senatPanel: page.getByTestId(TEST_IDS.parliamentSenatPanel),
    lawsPanel: page.getByTestId(TEST_IDS.lawsPanel),
    lawsTab: (src: 'program' | 'catalog' | 'freetext') => page.getByTestId(`laws-tab-${src}`),
    lawCatalogItem: (id: string) => page.getByTestId(`law-catalog-item-${id}`),
    lawCatalogItems: page
      .getByTestId(TEST_IDS.lawsPanel)
      .locator('[data-testid^="law-catalog-item-"]'),
    lawDraftBtn: (id: string) => page.getByTestId(`law-draft-btn-${id}`),
    activeBillCard: page.getByTestId(TEST_IDS.lawActiveCard),
    estimatedYes: page.getByTestId(TEST_IDS.lawEstimatedYes),
    voteBtn: page.getByTestId(TEST_IDS.lawVoteBtn),
    amendBtn: page.getByTestId(TEST_IDS.lawAmendBtn),
    art493Btn: page.getByTestId(TEST_IDS.law493Btn),
    art493Quota: page.getByTestId(TEST_IDS.law493Quota),
    art491Btn: page.getByTestId(TEST_IDS.law491Btn),
    censureBanner: page.getByTestId(TEST_IDS.lawCensureBanner),
    censureTally: page.getByTestId(TEST_IDS.lawCensureTally),
    ccArt61Badge: page.getByTestId(TEST_IDS.lawCcArt61Badge),
    cabinetPanel: page.getByTestId(TEST_IDS.cabinetPanel),
    poleCard: (pole: MinisterialPoleId) => page.getByTestId(`cabinet-card-${pole}`),
    poleLoyalty: (pole: MinisterialPoleId) => page.getByTestId(`cabinet-loyalty-${pole}`),
    poleStatus: (pole: MinisterialPoleId) => page.getByTestId(`cabinet-status-${pole}`),
    poleRedlines: (pole: MinisterialPoleId) => page.getByTestId(`cabinet-redlines-${pole}`),
    poleOrderBtn: (pole: MinisterialPoleId) => page.getByTestId(`cabinet-order-btn-${pole}`),
    poleReplaceBtn: (pole: MinisterialPoleId) => page.getByTestId(`cabinet-replace-btn-${pole}`),
    orderModal: page.getByTestId(TEST_IDS.cabinetOrderModal),
    poolModal: page.getByTestId(TEST_IDS.cabinetPoolModal),
    poolCandidate: (personId: string) => page.getByTestId(`cabinet-pool-candidate-${personId}`),
    poolCandidates: page
      .getByTestId(TEST_IDS.cabinetPoolModal)
      .locator('[data-testid^="cabinet-pool-candidate-"]'),
    bercyPanel: page.getByTestId(TEST_IDS.bercyPanel),
    taxIr: page.getByTestId(TEST_IDS.bercyTaxIr),
    taxTva: page.getByTestId(TEST_IDS.bercyTaxTva),
    taxCorporate: page.getByTestId(TEST_IDS.bercyTaxCorporate),
    taxRaiseBtn: page.getByTestId(TEST_IDS.bercyTaxRaiseBtn),
    taxCutBtn: page.getByTestId(TEST_IDS.bercyTaxCutBtn),
    spendingControl: (domain: string) => page.getByTestId(`bercy-spending-${domain}`),
    deficitPct: page.getByTestId(TEST_IDS.bercyDeficitPct),
    eu3PctAlert: page.getByTestId(TEST_IDS.bercyEu3PctAlert),
    applyFiscalBtn: page.getByTestId(TEST_IDS.bercyApplyBtn),
    plfBtn: page.getByTestId(TEST_IDS.bercyPlfBtn),
    diplomacyPanel: page.getByTestId(TEST_IDS.diplomacyPanel),
    dossierCard: (id: InternationalDossierId) => page.getByTestId(`diplomacy-dossier-${id}`),
    dossierActBtn: (id: InternationalDossierId) => page.getByTestId(`diplomacy-act-btn-${id}`),
    promisesPanel,
    promiseFidelity: page.getByTestId(TEST_IDS.promiseFidelityScore),
    promiseRows: promisesPanel.locator('[data-testid^="promise-row-"]'),
    promiseRow: (id: string) => page.getByTestId(`promise-row-${id}`),
    endGameSummary,
    endGameRank: page.getByTestId(TEST_IDS.endGameRank),
    endGameOutcome: page.getByTestId(TEST_IDS.endGameOutcome),
    endGameTimelineChart: page.getByTestId(TEST_IDS.endGameTimelineChart),
    continueFreeModeBtn: resilient(
      page.getByTestId(TEST_IDS.endGameContinueFreeModeBtn),
      endGameSummary.getByRole('button', { name: /Continuer en mode libre/i }),
    ),
    newGameBtn: resilient(
      page.getByTestId(TEST_IDS.endGameNewGameBtn),
      endGameSummary.getByRole('button', { name: /Nouvelle partie/i }),
    ),
    exportDiagnosticBtn: page.getByTestId(TEST_IDS.endGameExportDiagnosticBtn),
  };
}

export function feedLocators(page: Page) {
  const newsPanel = page.getByTestId(TEST_IDS.newsFeedPanel);
  const calendarPanel = page.getByTestId(TEST_IDS.calendarPanel);
  const rumorsPanel = page.getByTestId(TEST_IDS.rumorsPanel);
  const chroniclePanel = page.getByTestId(TEST_IDS.chroniclePanel);
  const codexModal = page.getByTestId(TEST_IDS.codexModal);
  const creditsModal = page.getByTestId(TEST_IDS.creditsModal);

  return {
    newsPanel,
    newsItems: newsPanel.getByTestId(TEST_IDS.newsItem),
    newsFilter: (urgency: string) => page.getByTestId(`news-filter-${urgency}`),
    calendarPanel,
    calendarItems: calendarPanel.getByTestId(TEST_IDS.calendarEventItem),
    rumorsPanel,
    rumorCards: rumorsPanel.locator('[data-testid^="rumor-card-"]'),
    rumorCard: (id: string) => page.getByTestId(`rumor-card-${id}`),
    rumorStage: (id: string) => page.getByTestId(`rumor-stage-${id}`),
    rumorTtl: (id: string) => page.getByTestId(`rumor-ttl-${id}`),
    rumorStifleBtn: (id: string) => page.getByTestId(`rumor-stifle-btn-${id}`),
    satiricalCards: page.getByTestId(TEST_IDS.satiricalPressCard),
    satiricalMastheads: page.getByTestId(TEST_IDS.satiricalPressMasthead),
    satiricalHeadlines: page.getByTestId(TEST_IDS.satiricalPressHeadline),
    chroniclePanel,
    chronicleEntries: chroniclePanel.getByTestId(TEST_IDS.chronicleEntry),
    chronicleCausedBy: chroniclePanel.getByTestId(TEST_IDS.chronicleCausedBy),
    codexModal,
    codexTab: (section: string) => page.getByTestId(`codex-tab-${section}`),
    codexCloseBtn: resilient(
      page.getByTestId(TEST_IDS.codexCloseBtn),
      codexModal.getByRole('button', { name: /^Fermer$/i }),
    ),
    creditsModal,
    creditsCartography: page.getByTestId(TEST_IDS.creditsCartography),
    betaDiagnosticsPanel: page.getByTestId(TEST_IDS.betaDiagnosticsPanel),
    betaExportDiagnosticBtn: page.getByTestId(TEST_IDS.betaExportDiagnosticBtn),
    creditsCloseBtn: resilient(
      page.getByTestId(TEST_IDS.creditsCloseBtn),
      creditsModal.getByRole('button', { name: /^Fermer$/i }),
    ),
  };
}

const SCALE_FRENCH_LABELS: Readonly<Record<MapScaleId, RegExp>> = {
  international: /^(Monde|International)$/i,
  national: /^(France|National)$/i,
  paris: /^Paris$/i,
};

export function mapLocators(page: Page) {
  const scaleSwitcher = page.getByTestId(TEST_IDS.scaleSwitcher);
  const worldLayer = page.getByTestId(TEST_IDS.mapWorldLayer);
  const franceLayer = page.getByTestId(TEST_IDS.mapFranceLayer);
  const parisLayer = page.getByTestId(TEST_IDS.mapParisLayer);
  const inspectorDrawer = page.getByTestId(TEST_IDS.mapInspectorDrawer);

  return {
    scaleSwitcher,
    scaleBtn: (scale: MapScaleId) =>
      resilient(
        page.getByTestId(`scale-btn-${scale}`),
        scaleSwitcher.getByRole('button', { name: SCALE_FRENCH_LABELS[scale] }),
      ),
    scaleBadge: (scale: MapScaleId) => page.getByTestId(`scale-badge-${scale}`),
    stage: page.getByTestId(TEST_IDS.mapSvgStage),
    zoomInBtn: page.getByTestId(TEST_IDS.mapZoomIn),
    zoomOutBtn: page.getByTestId(TEST_IDS.mapZoomOut),
    zoomResetBtn: page.getByTestId(TEST_IDS.mapZoomReset),
    lensBtn: (lens: MapLensId) => page.getByTestId(`map-lens-btn-${lens}`),
    worldLayer,
    worldCountries: worldLayer.getByTestId(TEST_IDS.mapWorldCountry),
    intlPin: (id: InternationalDossierId) => page.getByTestId(`map-pin-intl-${id}`),
    intlPins: worldLayer.locator('[data-testid^="map-pin-intl-"]'),
    franceLayer,
    franceRegions: franceLayer.locator('[data-testid^="map-france-region-"]'),
    franceRegion: (code: string) => page.getByTestId(`map-france-region-${code}`),
    franceDromInset: page.getByTestId(TEST_IDS.mapFranceDromInset),
    hazardOverlay: (kind: string) => page.getByTestId(`map-hazard-${kind}`),
    tourArcs: franceLayer.getByTestId(TEST_IDS.mapTourArc),
    parisLayer,
    parisArrondissements: parisLayer.locator('[data-testid^="map-paris-arr-"]'),
    parisArrondissement: (inseeCode: string) => page.getByTestId(`map-paris-arr-${inseeCode}`),
    parisHub: (hub: ParisHubId) => page.getByTestId(`map-paris-hub-${hub}`),
    parisHubs: parisLayer.locator('[data-testid^="map-paris-hub-"]'),
    inspectorDrawer,
    inspectorTitle: page.getByTestId(TEST_IDS.mapInspectorTitle),
    inspectorDrilldownBtn: page.getByTestId(TEST_IDS.mapInspectorDrilldownBtn),
    inspectorCloseBtn: resilient(
      page.getByTestId(TEST_IDS.mapInspectorCloseBtn),
      inspectorDrawer.getByRole('button', { name: /^Fermer$/i }),
    ),
    inspectorActionBtn: page.getByTestId(TEST_IDS.mapInspectorActionBtn),
  };
}
