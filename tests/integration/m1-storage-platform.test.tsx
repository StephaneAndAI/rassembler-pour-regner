import { describe, it, expect, vi } from 'vitest';
import { createInitialGameState } from '../../src/engine/init';
import { advanceDayBase } from '../../src/engine/runtime';
import type { AudioCue, DifficultyLevel } from '../../src/engine/types';
import {
  AUTOSAVE_SLOT_ID,
  createStorageService,
  MemoryStorageBackend,
  StorageValidationError,
  WebResilientStorageBackend,
} from '../../src/platform/storage';
import { createNativeBridge } from '../../src/platform/nativeBridge';
import { createAudioController, type AudioContextLike } from '../../src/platform/audio';

describe('M1 Platform Layer (Storage, NativeBridge, Audio)', () => {
  describe('Resilient Atomic Storage Service', () => {
    it('saves and loads auto-save for both end_of_day and post_decision triggers', async () => {
      const backend = new MemoryStorageBackend();
      const storage = createStorageService(backend);

      const day0 = createInitialGameState({ seed: 2027, difficulty: 'moyen' });
      await storage.saveAuto(day0, 'post_decision', 'Lancement campagne');
      const loaded1 = await storage.loadAuto();
      expect(loaded1).not.toBeNull();
      expect(loaded1?.meta.trigger).toBe('post_decision');
      expect(loaded1?.meta.decisionLabel).toBe('Lancement campagne');
      expect(loaded1?.meta.label).toContain('Sauvegarde auto');
      expect(loaded1?.state.day).toBe(0);

      const day1 = advanceDayBase(day0);
      await storage.saveAuto(day1, 'end_of_day');
      const loaded2 = await storage.loadAuto();
      expect(loaded2?.meta.trigger).toBe('end_of_day');
      expect(loaded2?.meta.label).toBe('Sauvegarde auto (fin de journée)');
      expect(loaded2?.state.day).toBe(1);
      expect(loaded2?.state.currentDate).toBe('2027-01-05');

      await storage.clearAuto();
      expect(await storage.loadAuto()).toBeNull();
    });

    it('recovers transparently from corrupted primary using backup and self-heals primary', async () => {
      const backend = new MemoryStorageBackend();
      const storage = createStorageService(backend);

      const day0 = createInitialGameState({ seed: 2027, difficulty: 'facile' });
      const day1 = advanceDayBase(day0);

      await storage.saveAuto(day0, 'post_decision', 'Init');
      await storage.saveAuto(day1, 'end_of_day'); // Copies day0 into backup, writes day1 to primary

      // Corrupt primary key directly
      const primaryKey = `rpr:v1:slot:${AUTOSAVE_SLOT_ID}:primary`;
      await backend.setItem(primaryKey, '{"checksum":"deadbeef","payloadJson":"{corrupted"}');

      const recovered = await storage.loadAuto();
      expect(recovered).not.toBeNull();
      expect(recovered?.state.day).toBe(0);

      // Verify primary was self-healed
      const healedRaw = await backend.getItem(primaryKey);
      expect(healedRaw).not.toContain('deadbeef');
    });

    it('supports >= 3 manual slots across ALL 4 difficulty modes and deletes cleanly', async () => {
      const backend = new MemoryStorageBackend();
      const storage = createStorageService(backend);
      const difficulties: DifficultyLevel[] = ['facile', 'moyen', 'difficile', 'extreme'];

      for (let i = 0; i < difficulties.length; i += 1) {
        const diff = difficulties[i];
        const slotId = `slot-${i + 1}`;
        const st = createInitialGameState({ seed: 100 + i, difficulty: diff });
        await storage.saveSlot(slotId, st, `Test ${diff}`);
        const loaded = await storage.loadSlot(slotId);
        expect(loaded?.difficulty).toBe(diff);
        expect(loaded?.seed).toBe(st.seed);
      }

      const slots = await storage.listSlots();
      expect(slots.length).toBeGreaterThanOrEqual(4);

      await storage.deleteSlot('slot-2');
      expect(await storage.loadSlot('slot-2')).toBeNull();

      await expect(
        storage.saveSlot(AUTOSAVE_SLOT_ID, createInitialGameState({ seed: 1 })),
      ).rejects.toThrow(StorageValidationError);
    });

    it('round-trips JSON export/import and rejects invalid, tampered, or prototype-polluted payloads in French', () => {
      const storage = createStorageService(new MemoryStorageBackend());
      const state = createInitialGameState({
        seed: 2027,
        difficulty: 'difficile',
        playerName: 'Élise Moreau',
      });

      const exported = storage.exportJson(state);
      const imported = storage.importJson(exported);
      expect(imported.player.name).toBe('Élise Moreau');
      expect(imported.difficulty).toBe('difficile');

      // Invalid JSON
      expect(() => storage.importJson('{not-json')).toThrow(StorageValidationError);
      // Wrong app
      expect(() =>
        storage.importJson(JSON.stringify({ app: 'other-app', schemaVersion: 1, state })),
      ).toThrow(StorageValidationError);
      // Tampered facile pandemic save rejected with French message
      const facile = createInitialGameState({ seed: 2027, difficulty: 'facile' });
      const tampered = storage.exportJson(facile).replace(
        '"pandemicScheduledDay": null',
        '"pandemicScheduledDay": 300',
      );
      expect(() => storage.importJson(tampered)).toThrow(/Facile ou Moyen/i);

      // Prototype pollution stripping
      const polluted = exported.replace(
        '"app": "rassembler-pour-regner",',
        '"__proto__": {"polluted": true}, "app": "rassembler-pour-regner",',
      );
      const clean = storage.importJson(polluted);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(clean.seed).toBe(state.seed);
    });

    it('deep-merges persisted UserPreferences with defaults', async () => {
      const backend = new MemoryStorageBackend();
      const storage = createStorageService(backend);

      await backend.setItem(
        'rpr:v1:preferences',
        JSON.stringify({ personNameMode: 'fictional_safe', autoPause: { onRumor: false } }),
      );
      const prefs = await storage.loadPreferences();
      expect(prefs.personNameMode).toBe('fictional_safe');
      expect(prefs.autoPause.onRumor).toBe(false);
      expect(prefs.autoPause.onCrisis).toBe(true);
      expect(prefs.autoPause.onMilestoneDate).toBe(true);
      expect(prefs.llm.timeoutMs).toBe(3000);
    });

    it('evicts stale localStorage entry on QuotaExceededError overflow to IndexedDB and fails cleanly when both fail', async () => {
      const idbStore = new Map<string, string>();
      const closeSpy = vi.fn();
      let failIdbWrites = false;

      const makeMockIdb = () => ({
        open: () => {
          const openReq: Record<string, unknown> = {
            result: {
              objectStoreNames: { contains: () => true },
              createObjectStore: vi.fn(),
              close: closeSpy,
              transaction: (_store: string, mode: string) => {
                const tx: Record<string, unknown> = {
                  oncomplete: null,
                  onerror: null,
                  onabort: null,
                  objectStore: () => ({
                    get: (k: string) => {
                      const req: Record<string, unknown> = {
                        result: idbStore.get(k),
                        onsuccess: null,
                        onerror: null,
                      };
                      queueMicrotask(() => {
                        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
                      });
                      return req;
                    },
                    put: (v: string, k: string) => {
                      queueMicrotask(() => {
                        if (failIdbWrites) {
                          if (typeof tx.onerror === 'function') (tx.onerror as () => void)();
                        } else {
                          idbStore.set(k, v);
                          if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                        }
                      });
                    },
                    delete: (k: string) => {
                      idbStore.delete(k);
                      queueMicrotask(() => {
                        if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                      });
                    },
                  }),
                };
                if (mode === 'readonly') {
                  // no-op
                }
                return tx;
              },
            },
            onsuccess: null,
            onerror: null,
            onupgradeneeded: null,
          };
          queueMicrotask(() => {
            if (typeof openReq.onsuccess === 'function') (openReq.onsuccess as () => void)();
          });
          return openReq;
        },
      });

      const originalIdb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
      Object.defineProperty(globalThis, 'indexedDB', {
        configurable: true,
        writable: true,
        value: makeMockIdb(),
      });

      const key = 'rpr:v1:quota-test';
      window.localStorage.removeItem(key);

      try {
        const backend = new WebResilientStorageBackend();
        await backend.setItem(key, 'day-0-value');
        expect(window.localStorage.getItem(key)).toBe('day-0-value');
        expect(idbStore.get(key)).toBe('day-0-value');

        // Simulate localStorage QuotaExceededError on subsequent write
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        });

        await backend.setItem(key, 'day-1-value');
        // Stale localStorage entry must be evicted so getItem reads the newer IDB value!
        expect(window.localStorage.getItem(key)).toBeNull();
        expect(await backend.getItem(key)).toBe('day-1-value');
        expect(closeSpy).toHaveBeenCalled();

        // When BOTH localStorage and IndexedDB fail, setItem must reject cleanly
        failIdbWrites = true;
        await expect(backend.setItem(key, 'day-2-value')).rejects.toThrow(
          /Impossible de sauvegarder/,
        );

        setItemSpy.mockRestore();
      } finally {
        window.localStorage.removeItem(key);
        if (originalIdb) {
          Object.defineProperty(globalThis, 'indexedDB', originalIdb);
        } else {
          delete (globalThis as Record<string, unknown>).indexedDB;
        }
      }
    });
  });

  describe('Capacitor 8 Native Bridge', () => {
    it('safely no-ops on web/jsdom when not native', async () => {
      const impact = vi.fn(async () => {});
      const notification = vi.fn(async () => {});
      const selectionChanged = vi.fn(async () => {});
      const setStyle = vi.fn(async () => {});

      const bridge = createNativeBridge({
        isNative: () => false,
        haptics: { impact, notification, selectionChanged },
        statusBar: {
          setOverlaysWebView: vi.fn(async () => {}),
          setStyle,
          setBackgroundColor: vi.fn(async () => {}),
        },
      });

      expect(bridge.isNative()).toBe(false);
      await bridge.impact('heavy');
      await bridge.notify('warning');
      await bridge.selectionTick();
      await bridge.configureDarkStatusBar();

      expect(impact).not.toHaveBeenCalled();
      expect(notification).not.toHaveBeenCalled();
      expect(selectionChanged).not.toHaveBeenCalled();
      expect(setStyle).not.toHaveBeenCalled();
    });

    it('invokes haptics on native and isolates Android 15+ StatusBar errors across 3 independent try/catch blocks', async () => {
      const impact = vi.fn(async () => {});
      const notification = vi.fn(async () => {});
      const selectionChanged = vi.fn(async () => {});
      const setOverlaysWebView = vi.fn(async () => {
        throw new Error('Android 15 edge-to-edge');
      });
      const setStyle = vi.fn(async () => {});
      const setBackgroundColor = vi.fn(async () => {
        throw new Error('Deprecated on Android 15');
      });

      const bridge = createNativeBridge({
        isNative: () => true,
        haptics: { impact, notification, selectionChanged },
        statusBar: { setOverlaysWebView, setStyle, setBackgroundColor },
      });

      await bridge.impact('medium');
      await bridge.notify('success');
      await bridge.selectionTick();
      await expect(bridge.configureDarkStatusBar()).resolves.toBeUndefined();

      expect(impact).toHaveBeenCalledTimes(1);
      expect(notification).toHaveBeenCalledTimes(1);
      expect(selectionChanged).toHaveBeenCalledTimes(1);
      // Even though call 1 & call 3 threw, call 2 STILL ran cleanly!
      expect(setOverlaysWebView).toHaveBeenCalledTimes(1);
      expect(setStyle).toHaveBeenCalledTimes(1);
      expect(setBackgroundColor).toHaveBeenCalledTimes(1);

      bridge.setEnabled(false);
      await bridge.impact('light');
      expect(impact).toHaveBeenCalledTimes(1);
    });
  });

  describe('Web Audio API Synthesized FX Controller', () => {
    it('synthesizes all 8 AudioCues, respects mute immediately, and no-ops without AudioContext', () => {
      const oscStarts = vi.fn();
      const mockContext: AudioContextLike = {
        currentTime: 0,
        state: 'running',
        destination: {} as AudioNode,
        createOscillator: () => ({
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: oscStarts,
          stop: vi.fn(),
        }),
        createGain: () => ({
          gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        }),
      };

      const audio = createAudioController({ createContext: () => mockContext });
      const cues: AudioCue[] = [
        'click',
        'breaking_news',
        'crisis_alert',
        'rumor',
        'vote_pass',
        'vote_fail',
        'censure',
        'save_tick',
      ];

      for (const cue of cues) {
        expect(audio.play(cue)).toBe(true);
      }
      expect(oscStarts.mock.calls.length).toBeGreaterThanOrEqual(cues.length);

      audio.setMuted(true);
      expect(audio.play('click')).toBe(false);

      const headlessAudio = createAudioController({ createContext: () => null });
      expect(headlessAudio.play('crisis_alert')).toBe(false);
    });
  });
});
