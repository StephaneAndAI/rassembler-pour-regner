import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type {
  AudioCue,
  AutoPauseSettings,
  AutoSaveTrigger,
  DifficultyLevel,
  GameAction,
  GameState,
  MapScale,
  NewGameConfig,
  SaveSlotMetadata,
  SimulationSpeed,
  StorageService,
  UserPreferences,
} from '../engine/types';
import { DEFAULT_AUTO_PAUSE, DEFAULT_USER_PREFERENCES } from '../engine/constants';
import { parseSeed } from '../engine/prng';
import { advanceDayBase, applyBaseAction, isDecisionAction } from '../engine/runtime';
import { createInitialGameState } from '../engine/init';
import { AUTOSAVE_SLOT_ID, StorageValidationError, storageService } from '../platform/storage';
import { audioController, type AudioController } from '../platform/audio';
import { nativeBridge, type NativeBridge } from '../platform/nativeBridge';

export type AppScreen = 'title' | 'setup' | 'game' | 'endgame';
export type MobileTab = 'map' | 'actions' | 'news' | 'institutions' | 'metrics';

export interface SaveIndicatorState {
  trigger: AutoSaveTrigger | null;
  savedAt: string | null;
  day: number;
  seq: number;
  status: 'idle' | 'saving' | 'saved' | 'error';
  decisionLabel: string | null;
}

export interface ToastNotice {
  id: number;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}

export interface GameStoreDeps {
  storage?: StorageService;
  audio?: AudioController;
  native?: NativeBridge;
  advanceDay?: (state: GameState, autoPause: AutoPauseSettings) => GameState;
  applyAction?: (
    state: GameState,
    action: GameAction,
    autoPause: AutoPauseSettings,
  ) => GameState;
}

export interface GameStoreState {
  screen: AppScreen;
  game: GameState;
  preferences: UserPreferences;
  audioVolume: number;
  lastActiveSpeed: Exclude<SimulationSpeed, 0>;
  environmentSeed: number | null;
  environmentDifficulty: DifficultyLevel | null;
  bootstrapped: boolean;

  // Save metadata & indicator
  hasAutoSave: boolean;
  autoSaveMeta: SaveSlotMetadata | null;
  manualSlots: SaveSlotMetadata[];
  lastSaveIndicator: SaveIndicatorState;

  // Layout & modal UI state
  mobileTab: MobileTab;
  isTabletDrawerOpen: boolean;
  isSettingsOpen: boolean;
  isSaveModalOpen: boolean;
  isCodexOpen: boolean;
  isCreditsOpen: boolean;
  toast: ToastNotice | null;

  // Actions
  bootstrapFromEnvironment: (search?: string) => Promise<void>;
  refreshSlots: () => Promise<void>;
  setScreen: (screen: AppScreen) => void;
  setMobileTab: (tab: MobileTab) => void;
  setTabletDrawerOpen: (open: boolean) => void;
  setActiveScale: (scale: MapScale, targetCode?: string | null) => void;
  openSettings: (open: boolean) => void;
  openSaveModal: (open: boolean) => void;
  openCodex: (open: boolean) => void;
  openCredits: (open: boolean) => void;
  closeAllDismissibleModals: () => void;
  showToast: (message: string, severity?: ToastNotice['severity']) => void;
  dismissToast: () => void;

  // Game lifecycle & simulation
  startNewGame: (config?: Partial<NewGameConfig>) => Promise<void>;
  stepDay: () => Promise<void>;
  setSpeed: (speed: SimulationSpeed) => void;
  togglePause: () => void;
  commitDecision: (
    decisionLabel: string,
    updaterOrAction: GameAction | ((prev: GameState) => GameState),
    options?: { audioCue?: AudioCue; haptic?: 'light' | 'medium' | 'heavy' },
  ) => Promise<void>;
  dispatchAction: (action: GameAction, decisionLabel?: string) => Promise<void>;

  // Persistence
  resumeAutoSave: () => Promise<boolean>;
  saveManualSlot: (slotId: string, label?: string) => Promise<boolean>;
  loadManualSlot: (slotId: string) => Promise<boolean>;
  deleteManualSlot: (slotId: string) => Promise<boolean>;
  exportCurrentSaveJson: () => string;
  importSaveJson: (rawJson: string) => Promise<GameState>;

  // Preferences & Audio
  updatePreferences: (patch: {
    personNameMode?: UserPreferences['personNameMode'];
    soundMuted?: boolean;
    hapticsEnabled?: boolean;
    showCodexHints?: boolean;
    noRollbackMode?: boolean;
    autoPause?: Partial<AutoPauseSettings>;
    llm?: Partial<UserPreferences['llm']>;
  }) => Promise<void>;
  toggleMute: () => Promise<void>;
  setAudioVolume: (volume: number) => void;
  playAudioCue: (cue: AudioCue) => void;
}

export type GameStoreHook = UseBoundStore<StoreApi<GameStoreState>>;

function parseDifficultyParam(raw: string | null): DifficultyLevel | null {
  if (!raw) return null;
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (
    normalized === 'facile' ||
    normalized === 'moyen' ||
    normalized === 'difficile' ||
    normalized === 'extreme'
  ) {
    return normalized;
  }
  return null;
}

function hasBlockingDecision(state: GameState): boolean {
  return state.pendingDecisions.some((d) => d.isBlocking || d.mode === 'consequence');
}

export function createGameStore(deps?: GameStoreDeps): GameStoreHook {
  const storage = deps?.storage ?? storageService;
  const audio = deps?.audio ?? audioController;
  const native = deps?.native ?? nativeBridge;
  const advanceDayFn = deps?.advanceDay ?? advanceDayBase;
  const applyActionFn = deps?.applyAction ?? applyBaseAction;

  // FIFO promise chain guarantees serialized auto-saves with zero race conditions
  let saveQueue: Promise<void> = Promise.resolve();
  let toastSeq = 0;

  return create<GameStoreState>((set, get) => {
    const pushToast = (message: string, severity: ToastNotice['severity'] = 'info') => {
      toastSeq += 1;
      set({ toast: { id: toastSeq, message, severity } });
    };

    const syncSlotList = async () => {
      try {
        const all = await storage.listSlots();
        const autoMeta = all.find((s) => s.slotId === AUTOSAVE_SLOT_ID) ?? null;
        const manuals = all.filter((s) => s.slotId !== AUTOSAVE_SLOT_ID);
        set({
          hasAutoSave: autoMeta !== null,
          autoSaveMeta: autoMeta,
          manualSlots: manuals,
        });
      } catch {
        // Keep current slot cache on transient error
      }
    };

    const persistAutoSave = (
      stateToSave: GameState,
      trigger: 'end_of_day' | 'post_decision',
      decisionLabel?: string,
    ): Promise<void> => {
      set((prev) => ({
        lastSaveIndicator: {
          ...prev.lastSaveIndicator,
          status: 'saving',
        },
      }));

      const run = async () => {
        try {
          await storage.saveAuto(stateToSave, trigger, decisionLabel);
          const nowIso = new Date().toISOString();
          set((prev) => ({
            hasAutoSave: true,
            lastSaveIndicator: {
              trigger,
              savedAt: nowIso,
              day: stateToSave.day,
              seq: prev.lastSaveIndicator.seq + 1,
              status: 'saved',
              decisionLabel: decisionLabel ?? null,
            },
          }));
          if (trigger === 'post_decision') {
            audio.play('save_tick');
          }
          await syncSlotList();
        } catch {
          set((prev) => ({
            lastSaveIndicator: {
              ...prev.lastSaveIndicator,
              status: 'error',
            },
          }));
        }
      };

      const nextPromise = saveQueue.then(run, run);
      saveQueue = nextPromise.catch(() => {});
      return nextPromise;
    };

    return {
      screen: 'title',
      game: createInitialGameState({ difficulty: 'moyen', seed: 2027 }),
      preferences: {
        ...DEFAULT_USER_PREFERENCES,
        autoPause: { ...DEFAULT_AUTO_PAUSE },
        llm: { ...DEFAULT_USER_PREFERENCES.llm },
      },
      audioVolume: audio.getVolume(),
      lastActiveSpeed: 2,
      environmentSeed: null,
      environmentDifficulty: null,
      bootstrapped: false,

      hasAutoSave: false,
      autoSaveMeta: null,
      manualSlots: [],
      lastSaveIndicator: {
        trigger: null,
        savedAt: null,
        day: 0,
        seq: 0,
        status: 'idle',
        decisionLabel: null,
      },

      mobileTab: 'map',
      isTabletDrawerOpen: false,
      isSettingsOpen: false,
      isSaveModalOpen: false,
      isCodexOpen: false,
      isCreditsOpen: false,
      toast: null,

      async bootstrapFromEnvironment(search?: string): Promise<void> {
        const rawSearch =
          search !== undefined
            ? search
            : typeof window !== 'undefined'
              ? window.location.search
              : '';
        const params = new URLSearchParams(rawSearch);
        const seedParam = params.get('seed');
        const diffParam = parseDifficultyParam(params.get('difficulty'));
        const envSeed =
          seedParam !== null && seedParam.trim().length > 0 ? parseSeed(seedParam, 2027) : null;

        const loadedPrefs = await storage.loadPreferences();
        audio.setMuted(loadedPrefs.soundMuted);
        native.setEnabled(loadedPrefs.hapticsEnabled);
        void native.configureDarkStatusBar();

        set((prev) => ({
          preferences: loadedPrefs,
          environmentSeed: envSeed,
          environmentDifficulty: diffParam,
          bootstrapped: true,
          game:
            prev.screen === 'title' && (envSeed !== null || diffParam !== null)
              ? createInitialGameState({
                  difficulty: diffParam ?? prev.game.difficulty,
                  seed: envSeed ?? prev.game.seed,
                })
              : prev.game,
        }));

        await syncSlotList();
      },

      async refreshSlots(): Promise<void> {
        await syncSlotList();
      },

      setScreen(screen: AppScreen): void {
        set({ screen });
      },

      setMobileTab(mobileTab: MobileTab): void {
        set({ mobileTab });
      },

      setTabletDrawerOpen(isTabletDrawerOpen: boolean): void {
        set({ isTabletDrawerOpen });
      },

      setActiveScale(scale: MapScale, targetCode?: string | null): void {
        const { game, preferences } = get();
        const next = applyActionFn(
          game,
          { type: 'SET_SCALE', scale, targetCode },
          preferences.autoPause,
        );
        audio.play('click');
        void native.selectionTick();
        set({ game: next });
      },

      openSettings(isSettingsOpen: boolean): void {
        set({
          isSettingsOpen,
          ...(isSettingsOpen ? { isSaveModalOpen: false, isCodexOpen: false, isCreditsOpen: false } : {}),
        });
      },

      openSaveModal(isSaveModalOpen: boolean): void {
        set({
          isSaveModalOpen,
          ...(isSaveModalOpen ? { isSettingsOpen: false, isCodexOpen: false, isCreditsOpen: false } : {}),
        });
        if (isSaveModalOpen) {
          void syncSlotList();
        }
      },

      openCodex(isCodexOpen: boolean): void {
        set({
          isCodexOpen,
          ...(isCodexOpen ? { isSettingsOpen: false, isSaveModalOpen: false, isCreditsOpen: false } : {}),
        });
      },

      openCredits(isCreditsOpen: boolean): void {
        set({
          isCreditsOpen,
          ...(isCreditsOpen ? { isSettingsOpen: false, isSaveModalOpen: false, isCodexOpen: false } : {}),
        });
      },

      closeAllDismissibleModals(): void {
        set({
          isSettingsOpen: false,
          isSaveModalOpen: false,
          isCodexOpen: false,
          isCreditsOpen: false,
          isTabletDrawerOpen: false,
        });
      },

      showToast(message: string, severity: ToastNotice['severity'] = 'info'): void {
        pushToast(message, severity);
      },

      dismissToast(): void {
        set({ toast: null });
      },

      async startNewGame(config?: Partial<NewGameConfig>): Promise<void> {
        const { environmentSeed, environmentDifficulty } = get();
        const difficulty = config?.difficulty ?? environmentDifficulty ?? 'moyen';
        const seed = config?.seed ?? environmentSeed ?? 2027;
        const fresh = createInitialGameState({
          ...config,
          difficulty,
          seed,
          initialPhase: config?.initialPhase ?? 'campaign',
        });

        set({
          game: fresh,
          screen: fresh.phase === 'ended' ? 'endgame' : 'game',
          mobileTab: 'map',
          isSettingsOpen: false,
          isSaveModalOpen: false,
          isCodexOpen: false,
          isCreditsOpen: false,
        });

        audio.play('click');
        void native.impact('light');
        await persistAutoSave(fresh, 'post_decision', 'Lancement de la campagne 2027');
      },

      async stepDay(): Promise<void> {
        const { game, preferences } = get();
        if (game.phase === 'setup' || game.phase === 'ended') {
          return;
        }
        if (hasBlockingDecision(game)) {
          set({
            game: {
              ...game,
              speed: 0,
            },
          });
          return;
        }

        const next = advanceDayFn(game, preferences.autoPause);

        if (next.lastAudioCue) {
          audio.play(next.lastAudioCue);
        } else if (next.activeCrises.length > game.activeCrises.length) {
          audio.play('crisis_alert');
          void native.notify('warning');
        } else if (next.activeRumors.length > game.activeRumors.length) {
          audio.play('rumor');
          void native.impact('light');
        } else if (next.newsFeed.length > game.newsFeed.length) {
          const newest = next.newsFeed[0];
          if (newest?.severity === 'critical') {
            audio.play('breaking_news');
            void native.impact('medium');
          }
        }

        set({
          game: next,
          screen: next.phase === 'ended' ? 'endgame' : get().screen,
        });

        await persistAutoSave(next, 'end_of_day');
      },

      setSpeed(speed: SimulationSpeed): void {
        const { game, preferences } = get();
        if (speed > 0 && hasBlockingDecision(game)) {
          pushToast('Décision obligatoire en attente : répondez avant de relancer l’horloge.', 'warning');
          set({
            game: {
              ...game,
              speed: 0,
            },
          });
          return;
        }
        const next = applyActionFn(game, { type: 'SET_SPEED', speed }, preferences.autoPause);
        audio.play('click');
        void native.selectionTick();
        set((prev) => ({
          game: next,
          lastActiveSpeed: speed !== 0 ? speed : prev.lastActiveSpeed,
        }));
      },

      togglePause(): void {
        const { game, lastActiveSpeed, setSpeed } = get();
        if (game.speed === 0) {
          setSpeed(lastActiveSpeed);
        } else {
          setSpeed(0);
        }
      },

      async commitDecision(
        decisionLabel: string,
        updaterOrAction: GameAction | ((prev: GameState) => GameState),
        options?: { audioCue?: AudioCue; haptic?: 'light' | 'medium' | 'heavy' },
      ): Promise<void> {
        const { game, preferences } = get();
        const next =
          typeof updaterOrAction === 'function'
            ? updaterOrAction(game)
            : applyActionFn(game, updaterOrAction, preferences.autoPause);

        set({
          game: next,
          screen: next.phase === 'ended' ? 'endgame' : game.phase === 'ended' ? 'game' : get().screen,
        });

        const cue = options?.audioCue ?? next.lastAudioCue ?? 'click';
        audio.play(cue);
        void native.impact(options?.haptic ?? 'medium');

        await persistAutoSave(next, 'post_decision', decisionLabel);
      },

      async dispatchAction(action: GameAction, decisionLabel?: string): Promise<void> {
        const { game, preferences } = get();
        if (action.type === 'ADVANCE_DAY') {
          await get().stepDay();
          return;
        }
        if (action.type === 'SET_SPEED') {
          get().setSpeed(action.speed);
          return;
        }

        const next = applyActionFn(game, action, preferences.autoPause);
        set({
          game: next,
          screen: next.phase === 'ended' ? 'endgame' : game.phase === 'ended' ? 'game' : get().screen,
        });

        if (next.lastAudioCue) {
          audio.play(next.lastAudioCue);
        }

        if (isDecisionAction(action)) {
          void native.impact('medium');
          await persistAutoSave(next, 'post_decision', decisionLabel ?? action.type);
        }
      },

      async resumeAutoSave(): Promise<boolean> {
        const loaded = await storage.loadAuto();
        if (!loaded) {
          pushToast('Aucune sauvegarde automatique disponible.', 'warning');
          return false;
        }
        set({
          game: { ...loaded.state, speed: 0 },
          screen: loaded.state.phase === 'ended' ? 'endgame' : 'game',
          isSaveModalOpen: false,
          lastSaveIndicator: {
            trigger: loaded.meta.trigger,
            savedAt: loaded.meta.savedAt,
            day: loaded.state.day,
            seq: get().lastSaveIndicator.seq + 1,
            status: 'saved',
            decisionLabel: loaded.meta.decisionLabel ?? null,
          },
        });
        audio.play('click');
        void native.impact('light');
        pushToast('Partie reprise depuis la sauvegarde automatique.', 'success');
        await syncSlotList();
        return true;
      },

      async saveManualSlot(slotId: string, label?: string): Promise<boolean> {
        const { game, preferences } = get();
        if (preferences.noRollbackMode) {
          pushToast(
            'Mode sans retour arrière actif : les sauvegardes manuelles sont désactivées.',
            'warning',
          );
          return false;
        }
        try {
          await storage.saveSlot(slotId, game, label);
          audio.play('save_tick');
          void native.notify('success');
          pushToast('Sauvegarde manuelle enregistrée.', 'success');
          await syncSlotList();
          return true;
        } catch (err) {
          const message =
            err instanceof StorageValidationError
              ? err.message
              : 'Échec de l’enregistrement de la sauvegarde.';
          pushToast(message, 'error');
          return false;
        }
      },

      async loadManualSlot(slotId: string): Promise<boolean> {
        const { preferences } = get();
        if (preferences.noRollbackMode) {
          pushToast(
            'Mode sans retour arrière actif : le chargement d’un emplacement manuel est désactivé.',
            'warning',
          );
          return false;
        }
        const loaded = await storage.loadSlot(slotId);
        if (!loaded) {
          pushToast('Impossible de charger cet emplacement (vide ou corrompu).', 'error');
          return false;
        }
        set({
          game: { ...loaded, speed: 0 },
          screen: loaded.phase === 'ended' ? 'endgame' : 'game',
          isSaveModalOpen: false,
        });
        audio.play('click');
        void native.impact('light');
        pushToast('Partie chargée avec succès.', 'success');
        await persistAutoSave({ ...loaded, speed: 0 }, 'post_decision', `Chargement ${slotId}`);
        return true;
      },

      async deleteManualSlot(slotId: string): Promise<boolean> {
        try {
          await storage.deleteSlot(slotId);
          audio.play('click');
          pushToast('Emplacement supprimé.', 'info');
          await syncSlotList();
          return true;
        } catch {
          pushToast('Impossible de supprimer cet emplacement.', 'error');
          return false;
        }
      },

      exportCurrentSaveJson(): string {
        return storage.exportJson(get().game);
      },

      async importSaveJson(rawJson: string): Promise<GameState> {
        const imported = storage.importJson(rawJson);
        const pausedImported: GameState = { ...imported, speed: 0 };
        set({
          game: pausedImported,
          screen: pausedImported.phase === 'ended' ? 'endgame' : 'game',
          isSaveModalOpen: false,
        });
        audio.play('save_tick');
        void native.notify('success');
        pushToast('Sauvegarde JSON importée avec succès.', 'success');
        await persistAutoSave(pausedImported, 'post_decision', 'Importation JSON');
        return pausedImported;
      },

      async updatePreferences(patch): Promise<void> {
        const prev = get().preferences;
        const next: UserPreferences = {
          personNameMode: patch.personNameMode ?? prev.personNameMode,
          soundMuted: patch.soundMuted ?? prev.soundMuted,
          hapticsEnabled: patch.hapticsEnabled ?? prev.hapticsEnabled,
          showCodexHints: patch.showCodexHints ?? prev.showCodexHints,
          noRollbackMode: patch.noRollbackMode ?? prev.noRollbackMode,
          autoPause: {
            ...prev.autoPause,
            ...(patch.autoPause ?? {}),
          },
          llm: {
            ...prev.llm,
            ...(patch.llm ?? {}),
          },
        };

        audio.setMuted(next.soundMuted);
        native.setEnabled(next.hapticsEnabled);
        set({ preferences: next });
        await storage.savePreferences(next);
      },

      async toggleMute(): Promise<void> {
        const currentMuted = get().preferences.soundMuted;
        await get().updatePreferences({ soundMuted: !currentMuted });
      },

      setAudioVolume(volume: number): void {
        audio.setVolume(volume);
        set({ audioVolume: audio.getVolume() });
      },

      playAudioCue(cue: AudioCue): void {
        audio.play(cue);
      },
    };
  });
}

export const useGameStore: GameStoreHook = createGameStore();
