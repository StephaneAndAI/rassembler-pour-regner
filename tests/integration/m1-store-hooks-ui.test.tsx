import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createGameStore } from '../../src/store/useGameStore';
import { createStorageService, MemoryStorageBackend } from '../../src/platform/storage';
import { createAudioController } from '../../src/platform/audio';
import { createNativeBridge } from '../../src/platform/nativeBridge';
import { useSimulationClock } from '../../src/hooks/useSimulationClock';
import { useKeyboardShortcuts } from '../../src/hooks/useKeyboardShortcuts';
import { TopHud } from '../../src/components/layout/TopHud';
import App from '../../src/App';

function makeIsolatedStore() {
  const backend = new MemoryStorageBackend();
  const storage = createStorageService(backend);
  const audio = createAudioController({ createContext: () => null });
  const native = createNativeBridge({ isNative: () => false });
  const store = createGameStore({ storage, audio, native });
  return { backend, storage, audio, native, store };
}

describe('M1 Store, Hooks & Dark Command Center UI Shell', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('useGameStore — Auto-Save, Bootstrap & Guards', () => {
    it('triggers serialized auto-save on EVERY stepDay (end_of_day) and EVERY commitDecision (post_decision)', async () => {
      const { store, storage } = makeIsolatedStore();

      await store.getState().startNewGame({ seed: 2027, difficulty: 'moyen' });
      expect(store.getState().lastSaveIndicator.trigger).toBe('post_decision');
      const seqAfterStart = store.getState().lastSaveIndicator.seq;

      await store.getState().stepDay();
      expect(store.getState().game.day).toBe(1);
      expect(store.getState().lastSaveIndicator.trigger).toBe('end_of_day');
      expect(store.getState().lastSaveIndicator.day).toBe(1);
      expect(store.getState().lastSaveIndicator.seq).toBe(seqAfterStart + 1);

      const autoAfterDay = await storage.loadAuto();
      expect(autoAfterDay?.state.day).toBe(1);
      expect(autoAfterDay?.meta.trigger).toBe('end_of_day');

      await store.getState().commitDecision('Plan santé', (prev) => ({
        ...prev,
        indicators: { ...prev.indicators, santePublique: 70 },
      }));
      expect(store.getState().lastSaveIndicator.trigger).toBe('post_decision');
      expect(store.getState().lastSaveIndicator.decisionLabel).toBe('Plan santé');
      expect(store.getState().lastSaveIndicator.seq).toBe(seqAfterStart + 2);

      // Fresh store instance resumes exact saved state from storage
      const store2 = createGameStore({ storage });
      const resumed = await store2.getState().resumeAutoSave();
      expect(resumed).toBe(true);
      expect(store2.getState().game.day).toBe(1);
      expect(store2.getState().game.indicators.santePublique).toBe(70);
    });

    it('parses ?seed= & ?difficulty=, enforces noRollbackMode, blocking pause guard, and persists mute', async () => {
      const { store, storage, audio } = makeIsolatedStore();

      await store.getState().bootstrapFromEnvironment('?seed=4242&difficulty=difficile');
      expect(store.getState().environmentSeed).toBe(4242);
      expect(store.getState().environmentDifficulty).toBe('difficile');

      await store.getState().startNewGame();
      expect(store.getState().game.seed).toBe(4242);
      expect(store.getState().game.difficulty).toBe('difficile');

      // Audio mute persists immediately
      await store.getState().toggleMute();
      expect(store.getState().preferences.soundMuted).toBe(true);
      expect(audio.isMuted()).toBe(true);
      const savedPrefs = await storage.loadPreferences();
      expect(savedPrefs.soundMuted).toBe(true);

      // noRollbackMode blocks manual save/load while keeping auto-save & export working
      await store.getState().updatePreferences({ noRollbackMode: true });
      expect(await store.getState().saveManualSlot('slot-1')).toBe(false);
      expect(await store.getState().loadManualSlot('slot-1')).toBe(false);
      await store.getState().stepDay();
      expect((await storage.loadAuto())?.state.day).toBe(1);
      expect(() => store.getState().exportCurrentSaveJson()).not.toThrow();

      // Blocking decision refuses unpause
      store.setState((prev) => ({
        game: {
          ...prev.game,
          speed: 0,
          pendingDecisions: [
            {
              id: 'dec-block',
              mode: 'consequence',
              title: 'Art. 50',
              subtitleFr: 'Matignon',
              bodyFr: 'Démission',
              scale: 'paris',
              isBlocking: true,
              choices: [{ id: 'ok', labelFr: 'Accepter', descriptionFr: 'OK', deltas: {} }],
              createdDay: 1,
            },
          ],
        },
      }));
      store.getState().setSpeed(2);
      expect(store.getState().game.speed).toBe(0);

      // CONTINUE_FREE_MODE transitions screen back from endgame to game
      store.setState((prev) => ({
        screen: 'endgame',
        game: {
          ...prev.game,
          phase: 'ended',
          endGame: {
            reason: 'quinquennat_completed',
            titleFr: 'Fin du quinquennat',
            summaryFr: 'Bilan 2032',
            grade: 'A',
            historicalScore: 84,
            promisesKept: 3,
            promisesTotal: 4,
            lawsPromulgated: 10,
            canContinueFreeMode: true,
          },
        },
      }));
      await store.getState().dispatchAction({ type: 'CONTINUE_FREE_MODE' });
      expect(store.getState().game.phase).toBe('presidency');
      expect(store.getState().screen).toBe('game');
    });
  });

  describe('useSimulationClock — Exact 5-Speed Intervals & Cleanup', () => {
    function ClockHarness({ store }: { store: ReturnType<typeof makeIsolatedStore>['store'] }) {
      useSimulationClock(store);
      return null;
    }

    it('advances at exact 5000/2500/1200/500ms intervals and stops on pause or unmount', async () => {
      vi.useFakeTimers();
      const { store } = makeIsolatedStore();
      await store.getState().startNewGame({ seed: 2027, difficulty: 'moyen' });

      const { unmount } = render(<ClockHarness store={store} />);

      // Speed 1 = 5000ms
      act(() => store.getState().setSpeed(1));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4900);
      });
      expect(store.getState().game.day).toBe(0);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      expect(store.getState().game.day).toBe(1);

      // Speed 2 = 2500ms
      act(() => store.getState().setSpeed(2));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2550);
      });
      expect(store.getState().game.day).toBe(2);

      // Speed 3 = 1200ms
      act(() => store.getState().setSpeed(3));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1250);
      });
      expect(store.getState().game.day).toBe(3);

      // Speed 4 = 500ms
      act(() => store.getState().setSpeed(4));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(550);
      });
      expect(store.getState().game.day).toBe(4);

      // Pause stops ticks
      act(() => store.getState().setSpeed(0));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(store.getState().game.day).toBe(4);

      // Unmount cleans interval
      act(() => store.getState().setSpeed(4));
      unmount();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(store.getState().game.day).toBe(4);
    });
  });

  describe('useKeyboardShortcuts — Space, 1–4 (QWERTY/AZERTY), Escape & Focus Shield', () => {
    function ShortcutsHarness({
      store,
    }: {
      store: ReturnType<typeof makeIsolatedStore>['store'];
    }) {
      useKeyboardShortcuts(store);
      return (
        <div>
          <input data-testid="free-input" aria-label="Saisie libre" />
          <textarea data-testid="free-textarea" aria-label="Programme" />
          <button type="button" data-testid="action-btn">
            Action
          </button>
        </div>
      );
    }

    it('handles Space, Digit1..4 (AZERTY-safe), Escape, and strictly shields editable inputs & buttons', async () => {
      const { store } = makeIsolatedStore();
      await store.getState().startNewGame({ seed: 2027 });

      render(<ShortcutsHarness store={store} />);

      // Space unpauses from 0 -> lastActiveSpeed (2)
      fireEvent.keyDown(window, { key: ' ', code: 'Space' });
      expect(store.getState().game.speed).toBe(2);

      // AZERTY Digit4 produces key "'" with code "Digit4"
      fireEvent.keyDown(window, { key: "'", code: 'Digit4' });
      expect(store.getState().game.speed).toBe(4);

      // Focus shield on <input> & <textarea>
      const input = screen.getByTestId('free-input');
      input.focus();
      fireEvent.keyDown(input, { key: ' ', code: 'Space' });
      fireEvent.keyDown(input, { key: '1', code: 'Digit1' });
      expect(store.getState().game.speed).toBe(4);

      const textarea = screen.getByTestId('free-textarea');
      textarea.focus();
      fireEvent.keyDown(textarea, { key: '2', code: 'Digit2' });
      expect(store.getState().game.speed).toBe(4);

      // Button focus shield on Space
      const btn = screen.getByTestId('action-btn');
      btn.focus();
      fireEvent.keyDown(btn, { key: ' ', code: 'Space' });
      expect(store.getState().game.speed).toBe(4);

      // Escape closes dismissible modal
      act(() => store.getState().openSettings(true));
      expect(store.getState().isSettingsOpen).toBe(true);
      fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
      expect(store.getState().isSettingsOpen).toBe(false);
    });
  });

  describe('Dark Command Center UI Shell (App, HUD, Gauges, Modals)', () => {
    it('navigates Title -> Setup -> Game, renders mapped TEST_INFRA gauges, commits live decision & opens modals', async () => {
      const { store } = makeIsolatedStore();
      render(<App storeHook={store} />);

      expect(screen.getByTestId('title-screen')).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('title-new-game-btn'));
      expect(screen.getByTestId('new-game-wizard')).toBeInTheDocument();
      expect(screen.getByTestId('wizard-step-indicator')).toHaveAttribute('data-step', '1');
      fireEvent.click(screen.getByTestId('wizard-next-btn'));
      expect(screen.getByTestId('wizard-step-indicator')).toHaveAttribute('data-step', '2');
      fireEvent.click(screen.getByTestId('wizard-next-btn'));
      expect(screen.getByTestId('wizard-step-indicator')).toHaveAttribute('data-step', '3');

      fireEvent.click(screen.getByTestId('wizard-difficulty-facile'));
      expect(screen.getByTestId('wizard-difficulty-pandemic-badge')).toHaveTextContent(/0 %/);

      fireEvent.click(screen.getByTestId('wizard-launch-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('app-shell')).toBeInTheDocument();
      });

      // Verify canonical HUD & observable attributes
      expect(screen.getByTestId('app-shell')).toHaveAttribute('data-phase', 'campaign');
      expect(screen.getByTestId('hud-date')).toHaveAttribute('data-day', '0');
      expect(screen.getByTestId('hud-date')).toHaveAttribute('data-date-iso', '2027-01-04');
      expect(screen.getByTestId('hud-date').className).toContain('tabular-nums');
      expect(screen.getByTestId('speed-controls')).toHaveAttribute('data-paused', 'true');
      expect(screen.getByTestId('speed-controls')).toHaveAttribute('data-speed', '0');

      // Verify hud-credits-btn opens credits-modal
      fireEvent.click(screen.getByTestId('hud-credits-btn'));
      expect(screen.getByTestId('credits-modal')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('credits-close-btn'));

      // Verify mapped MetricGauge testids (santePublique -> gauge-sante, relationsUE -> gauge-unionEuropeenne, alliancesDefense -> gauge-alliancesOccidentales)
      expect(screen.getByTestId('gauge-sante')).toHaveAttribute('role', 'meter');
      expect(screen.getByTestId('gauge-unionEuropeenne')).toHaveAttribute('role', 'meter');
      expect(screen.getByTestId('gauge-alliancesOccidentales')).toHaveAttribute('role', 'meter');
      expect(screen.getByTestId('gauge-influenceMondiale')).toHaveAttribute('role', 'meter');

      // Verify live cabinet decision updates autosave badge with post_decision
      const seqBefore = Number(
        screen.getByTestId('hud-autosave-badge').getAttribute('data-autosave-seq'),
      );
      fireEvent.click(screen.getByTestId('action-campaign-visit'));
      await waitFor(() => {
        const badge = screen.getByTestId('hud-autosave-badge');
        expect(badge).toHaveAttribute('data-autosave-trigger', 'post_decision');
        expect(Number(badge.getAttribute('data-autosave-seq'))).toBeGreaterThan(seqBefore);
      });

      // Open Settings modal and switch personNameMode to fictional_safe
      fireEvent.click(screen.getByTestId('hud-settings-btn'));
      expect(screen.getByTestId('settings-modal')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('settings-person-mode-fictional'));
      await waitFor(() => {
        expect(store.getState().preferences.personNameMode).toBe('fictional_safe');
      });
      fireEvent.click(screen.getByTestId('settings-close-btn'));

      // Open Save/Load modal, save to slot 1, test ConfirmDialog Escape interception (never orphaned!)
      fireEvent.click(screen.getByTestId('hud-saveload-btn'));
      expect(screen.getByTestId('saveload-modal')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('save-slot-1-save'));
      await waitFor(() => {
        expect(screen.getByTestId('save-slot-1-load')).not.toBeDisabled();
      });

      // Verify toast dismiss button enforces >= 44x44px touch target (min-h-11 min-w-11)
      const toastDismissBtn = screen.getByRole('button', { name: 'Fermer la notification' });
      expect(toastDismissBtn.className).toContain('min-h-11');
      expect(toastDismissBtn.className).toContain('min-w-11');

      // Open ConfirmDialog for delete; Escape must cancel ONLY ConfirmDialog and keep SaveLoadModal open
      fireEvent.click(screen.getByTestId('save-slot-1-delete'));
      expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
      expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
      expect(screen.getByTestId('saveload-modal')).toBeInTheDocument();

      const pasteArea = screen.getByLabelText(/Coller un contenu JSON/i);
      fireEvent.change(pasteArea, { target: { value: '{broken-json' } });
      fireEvent.click(screen.getByTestId('save-import-json-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('save-import-error')).toHaveAttribute('role', 'alert');
      });
      fireEvent.click(screen.getByTestId('saveload-close-btn'));

      // Open Codex modal and switch tabs
      fireEvent.click(screen.getByTestId('hud-codex-btn'));
      expect(screen.getByTestId('codex-modal')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('codex-tab-parlement'));
      expect(screen.getByText(/Article 49\.3/i)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('codex-close-btn'));

      // MobileBottomNav exposes role="tablist", role="tab", and aria-selected
      const mobileNav = screen.getByTestId('mobile-bottom-nav');
      expect(mobileNav.querySelector('[role="tablist"]')).not.toBeNull();
      const mapTab = screen.getByTestId('mobile-nav-tab-map');
      const metricsTab = screen.getByTestId('mobile-nav-tab-metrics');
      expect(mapTab).toHaveAttribute('role', 'tab');
      expect(mapTab).toHaveAttribute('aria-selected', 'true');
      expect(metricsTab).toHaveAttribute('role', 'tab');
      expect(metricsTab).toHaveAttribute('aria-selected', 'false');
      fireEvent.click(metricsTab);
      expect(metricsTab).toHaveAttribute('aria-selected', 'true');
      expect(mapTab).toHaveAttribute('aria-selected', 'false');
    });

    it('renders hud-freetext-btn as visible on mobile (no hidden class) with >= 44px touch target', () => {
      const { store } = makeIsolatedStore();
      const onFreeText = vi.fn();
      render(<TopHud storeHook={store} onOpenFreeText={onFreeText} />);
      const freeTextBtn = screen.getByTestId('hud-freetext-btn');
      expect(freeTextBtn.className).toContain('inline-flex');
      expect(freeTextBtn.className).toContain('min-h-11');
      expect(freeTextBtn.className).toContain('min-w-11');
      expect(freeTextBtn.className.split(/\s+/)).not.toContain('hidden');
      fireEvent.click(freeTextBtn);
      expect(onFreeText).toHaveBeenCalledTimes(1);
    });
  });
});
