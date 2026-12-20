import { Preferences } from '@capacitor/preferences';
import type {
  AutoSaveTrigger,
  GameState,
  SaveExportEnvelope,
  SaveSlotMetadata,
  StorageService,
  UserPreferences,
} from '../engine/types';
import { DEFAULT_AUTO_PAUSE, DEFAULT_USER_PREFERENCES, SCHEMA_VERSION } from '../engine/constants';
import { isValidGameState } from '../engine/init';
import { isNativePlatform } from './nativeBridge';

export const AUTOSAVE_SLOT_ID = 'autosave';
export const DEFAULT_MANUAL_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;

const KEY_PREFIX = 'rpr:v1:';
const INDEX_KEY = `${KEY_PREFIX}slots:index`;
const PREFS_KEY = `${KEY_PREFIX}preferences`;
const IDB_NAME = 'rpr_storage_v1';
const IDB_STORE = 'kv';
const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageValidationError';
  }
}

export interface StorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * In-memory backend for deterministic unit/integration testing.
 */
export class MemoryStorageBackend implements StorageBackend {
  private readonly store = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.store.delete(key);
  }

  rawMap(): Map<string, string> {
    return this.store;
  }
}

/**
 * Native Capacitor Preferences backend (Play Store / App Store).
 */
export class CapacitorPreferencesBackend implements StorageBackend {
  async getItem(key: string): Promise<string | null> {
    const res = await Preferences.get({ key });
    return res.value ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    await Preferences.set({ key, value });
  }

  async removeItem(key: string): Promise<void> {
    await Preferences.remove({ key });
  }
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function closeIdbSafely(db: IDBDatabase): void {
  try {
    db.close();
  } catch {
    // Ignore close errors
  }
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const result = typeof req.result === 'string' ? req.result : null;
        closeIdbSafely(db);
        resolve(result);
      };
      req.onerror = () => {
        closeIdbSafely(db);
        resolve(null);
      };
      tx.onabort = () => {
        closeIdbSafely(db);
        resolve(null);
      };
    } catch {
      closeIdbSafely(db);
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      closeIdbSafely(db);
      resolve(ok);
    };
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => finish(true);
      tx.onerror = () => finish(false);
      tx.onabort = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

async function idbRemove(key: string): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      closeIdbSafely(db);
      resolve();
    };
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => finish();
      tx.onerror = () => finish();
      tx.onabort = () => finish();
    } catch {
      finish();
    }
  });
}

/**
 * Web/PWA resilient backend: synchronous localStorage primary + guarded IndexedDB mirror/overflow.
 */
export class WebResilientStorageBackend implements StorageBackend {
  async getItem(key: string): Promise<string | null> {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        const localVal = window.localStorage.getItem(key);
        if (localVal !== null) return localVal;
      } catch {
        // Fall through to IndexedDB mirror
      }
    }
    return idbGet(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    let wroteLocal = false;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.setItem(key, value);
        wroteLocal = true;
      } catch {
        // Quota exceeded or restricted privacy mode — overflow to IndexedDB below
      }
    }
    const wroteIdb = await idbSet(key, value);
    if (!wroteLocal && wroteIdb) {
      // Evict stale localStorage entry so getItem() reads the newer IndexedDB record
      if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore secondary eviction failure
        }
      }
    }
    if (!wroteLocal && !wroteIdb) {
      throw new Error('Impossible de sauvegarder la partie dans le stockage local.');
    }
  }

  async removeItem(key: string): Promise<void> {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    }
    await idbRemove(key);
  }
}

interface StoredSlotRecord {
  meta: SaveSlotMetadata;
  state: GameState;
}

interface ChecksummedEnvelope {
  checksum: string;
  payloadJson: string;
}

function fnv1a32Hex(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

function slotPrimaryKey(slotId: string): string {
  return `${KEY_PREFIX}slot:${slotId}:primary`;
}

function slotBackupKey(slotId: string): string {
  return `${KEY_PREFIX}slot:${slotId}:backup`;
}

function slotStagingKey(slotId: string): string {
  return `${KEY_PREFIX}slot:${slotId}:staging`;
}

function packRecord(record: StoredSlotRecord): string {
  const payloadJson = JSON.stringify(record);
  const env: ChecksummedEnvelope = {
    checksum: fnv1a32Hex(payloadJson),
    payloadJson,
  };
  return JSON.stringify(env);
}

function unpackAndValidateRecord(raw: string | null): StoredSlotRecord | null {
  if (!raw) return null;
  try {
    const parsed = safeJsonParse(raw) as Partial<ChecksummedEnvelope> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.checksum !== 'string' ||
      typeof parsed.payloadJson !== 'string'
    ) {
      return null;
    }
    if (fnv1a32Hex(parsed.payloadJson) !== parsed.checksum) {
      return null;
    }
    const record = safeJsonParse(parsed.payloadJson) as Partial<StoredSlotRecord> | null;
    if (!record || typeof record !== 'object' || !record.meta || !record.state) {
      return null;
    }
    if (!isValidGameState(record.state)) {
      return null;
    }
    return record as StoredSlotRecord;
  } catch {
    return null;
  }
}

function buildMetadata(
  slotId: string,
  state: GameState,
  trigger: AutoSaveTrigger,
  label?: string,
  decisionLabel?: string,
): SaveSlotMetadata {
  const isAutoSave = slotId === AUTOSAVE_SLOT_ID;
  const defaultLabel = isAutoSave
    ? trigger === 'post_decision'
      ? `Sauvegarde auto (décision${decisionLabel ? ` : ${decisionLabel}` : ''})`
      : 'Sauvegarde auto (fin de journée)'
    : `Emplacement ${slotId.replace(/^slot-/, '')}`;

  return {
    slotId,
    label: label?.trim() || defaultLabel,
    trigger,
    savedAt: new Date().toISOString(),
    playerName: state.player.name,
    partyName: state.player.partyName,
    currentDate: state.currentDate,
    day: state.day,
    phase: state.phase,
    difficulty: state.difficulty,
    popularite: Math.round(state.indicators.popularite),
    isAutoSave,
    schemaVersion: state.schemaVersion,
    ...(decisionLabel ? { decisionLabel } : {}),
  };
}

function isValidManualSlotId(slotId: string): boolean {
  return slotId !== AUTOSAVE_SLOT_ID && /^[a-zA-Z0-9_-]{1,32}$/.test(slotId);
}

function createDefaultBackend(): StorageBackend {
  if (isNativePlatform()) {
    return new CapacitorPreferencesBackend();
  }
  return new WebResilientStorageBackend();
}

export function createStorageService(backend?: StorageBackend): StorageService {
  const store = backend ?? createDefaultBackend();

  async function readIndex(): Promise<Record<string, SaveSlotMetadata>> {
    const raw = await store.getItem(INDEX_KEY);
    if (!raw) return {};
    try {
      const parsed = safeJsonParse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, SaveSlotMetadata>;
      }
    } catch {
      // Rebuild lazily if index corrupted
    }
    return {};
  }

  async function writeIndex(index: Record<string, SaveSlotMetadata>): Promise<void> {
    await store.setItem(INDEX_KEY, JSON.stringify(index));
  }

  async function atomicWriteSlot(slotId: string, record: StoredSlotRecord): Promise<void> {
    const packed = packRecord(record);
    const pKey = slotPrimaryKey(slotId);
    const bKey = slotBackupKey(slotId);
    const sKey = slotStagingKey(slotId);

    // 1. Write new checksummed record to staging
    await store.setItem(sKey, packed);

    // 2. Preserve current valid primary into backup before overwriting primary
    const existingPrimary = await store.getItem(pKey);
    if (existingPrimary && unpackAndValidateRecord(existingPrimary) !== null) {
      await store.setItem(bKey, existingPrimary);
    }

    // 3. Commit primary
    await store.setItem(pKey, packed);

    // 4. Update metadata index
    const index = await readIndex();
    index[slotId] = record.meta;
    await writeIndex(index);

    // 5. Remove staging marker
    await store.removeItem(sKey);
  }

  async function readSlotResilient(slotId: string): Promise<StoredSlotRecord | null> {
    const pKey = slotPrimaryKey(slotId);
    const bKey = slotBackupKey(slotId);
    const sKey = slotStagingKey(slotId);

    const primaryRaw = await store.getItem(pKey);
    const primary = unpackAndValidateRecord(primaryRaw);
    if (primary) {
      return primary;
    }

    // Transparent recovery from backup + self-heal primary
    const backupRaw = await store.getItem(bKey);
    const backup = unpackAndValidateRecord(backupRaw);
    if (backup && backupRaw) {
      await store.setItem(pKey, backupRaw);
      const index = await readIndex();
      index[slotId] = backup.meta;
      await writeIndex(index);
      return backup;
    }

    // Last-resort recovery from interrupted staging write
    const stagingRaw = await store.getItem(sKey);
    const staging = unpackAndValidateRecord(stagingRaw);
    if (staging && stagingRaw) {
      await store.setItem(pKey, stagingRaw);
      await store.removeItem(sKey);
      const index = await readIndex();
      index[slotId] = staging.meta;
      await writeIndex(index);
      return staging;
    }

    return null;
  }

  return {
    async saveAuto(
      state: GameState,
      trigger: 'end_of_day' | 'post_decision',
      decisionLabel?: string,
    ): Promise<void> {
      if (!isValidGameState(state)) {
        throw new StorageValidationError('Impossible de sauvegarder un état de partie invalide.');
      }
      const meta = buildMetadata(AUTOSAVE_SLOT_ID, state, trigger, undefined, decisionLabel);
      await atomicWriteSlot(AUTOSAVE_SLOT_ID, { meta, state });
    },

    async loadAuto(): Promise<{ state: GameState; meta: SaveSlotMetadata } | null> {
      const record = await readSlotResilient(AUTOSAVE_SLOT_ID);
      if (!record) return null;
      return { state: record.state, meta: record.meta };
    },

    async clearAuto(): Promise<void> {
      await store.removeItem(slotPrimaryKey(AUTOSAVE_SLOT_ID));
      await store.removeItem(slotBackupKey(AUTOSAVE_SLOT_ID));
      await store.removeItem(slotStagingKey(AUTOSAVE_SLOT_ID));
      const index = await readIndex();
      delete index[AUTOSAVE_SLOT_ID];
      await writeIndex(index);
    },

    async saveSlot(slotId: string, state: GameState, label?: string): Promise<void> {
      if (!isValidManualSlotId(slotId)) {
        throw new StorageValidationError(`Identifiant d’emplacement invalide : « ${slotId} ».`);
      }
      if (!isValidGameState(state)) {
        throw new StorageValidationError('Impossible de sauvegarder un état de partie invalide.');
      }
      const meta = buildMetadata(slotId, state, 'manual', label);
      await atomicWriteSlot(slotId, { meta, state });
    },

    async loadSlot(slotId: string): Promise<GameState | null> {
      const record = await readSlotResilient(slotId);
      return record ? record.state : null;
    },

    async listSlots(): Promise<SaveSlotMetadata[]> {
      const index = await readIndex();
      const ids = new Set<string>([...Object.keys(index), AUTOSAVE_SLOT_ID, ...DEFAULT_MANUAL_SLOT_IDS]);
      const result: SaveSlotMetadata[] = [];

      for (const id of ids) {
        const rec = await readSlotResilient(id);
        if (rec) {
          result.push(rec.meta);
        }
      }

      return result.sort((a, b) => {
        if (a.slotId === AUTOSAVE_SLOT_ID) return -1;
        if (b.slotId === AUTOSAVE_SLOT_ID) return 1;
        return b.savedAt.localeCompare(a.savedAt);
      });
    },

    async deleteSlot(slotId: string): Promise<void> {
      if (!isValidManualSlotId(slotId)) {
        throw new StorageValidationError(`Impossible de supprimer l’emplacement « ${slotId} ».`);
      }
      await store.removeItem(slotPrimaryKey(slotId));
      await store.removeItem(slotBackupKey(slotId));
      await store.removeItem(slotStagingKey(slotId));
      const index = await readIndex();
      delete index[slotId];
      await writeIndex(index);
    },

    exportJson(state: GameState): string {
      if (!isValidGameState(state)) {
        throw new StorageValidationError('État de partie invalide pour l’export JSON.');
      }
      const meta = buildMetadata('export', state, 'manual', `Export — ${state.player.name}`);
      const envelope: SaveExportEnvelope = {
        app: 'rassembler-pour-regner',
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        meta,
        state,
      };
      return JSON.stringify(envelope, null, 2);
    },

    importJson(rawJson: string): GameState {
      if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
        throw new StorageValidationError('Le fichier de sauvegarde est vide.');
      }
      if (rawJson.length > MAX_IMPORT_BYTES) {
        throw new StorageValidationError('Le fichier JSON dépasse la taille maximale autorisée.');
      }

      let parsed: unknown;
      try {
        parsed = safeJsonParse(rawJson);
      } catch {
        throw new StorageValidationError(
          'Format JSON invalide : impossible de lire cette sauvegarde.',
        );
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new StorageValidationError('Structure de sauvegarde invalide.');
      }

      const env = parsed as Partial<SaveExportEnvelope> & { state?: unknown };
      if (env.app !== 'rassembler-pour-regner') {
        throw new StorageValidationError(
          'Ce fichier ne correspond pas à une sauvegarde « Rassembler pour Régner ».',
        );
      }
      if (
        typeof env.schemaVersion !== 'number' ||
        !Number.isInteger(env.schemaVersion) ||
        env.schemaVersion < 1 ||
        env.schemaVersion > SCHEMA_VERSION
      ) {
        throw new StorageValidationError(
          `Version de schéma incompatible (${String(env.schemaVersion)}).`,
        );
      }

      const candidate = env.state as Record<string, unknown> | undefined;
      if (
        candidate &&
        typeof candidate === 'object' &&
        (candidate.difficulty === 'facile' || candidate.difficulty === 'moyen') &&
        (candidate.pandemicScheduledDay !== null || candidate.pandemicTriggered === true)
      ) {
        throw new StorageValidationError(
          'Sauvegarde rejetée : une pandémie ne peut jamais exister en mode Facile ou Moyen.',
        );
      }

      if (!isValidGameState(env.state)) {
        throw new StorageValidationError(
          'Données de partie corrompues ou incomplètes : importation annulée.',
        );
      }

      return env.state;
    },

    async savePreferences(prefs: UserPreferences): Promise<void> {
      await store.setItem(PREFS_KEY, JSON.stringify(prefs));
    },

    async loadPreferences(): Promise<UserPreferences> {
      const raw = await store.getItem(PREFS_KEY);
      if (!raw) {
        return {
          ...DEFAULT_USER_PREFERENCES,
          autoPause: { ...DEFAULT_AUTO_PAUSE },
          llm: { ...DEFAULT_USER_PREFERENCES.llm },
        };
      }
      try {
        const parsed = safeJsonParse(raw) as Partial<UserPreferences> | null;
        if (!parsed || typeof parsed !== 'object') {
          return {
            ...DEFAULT_USER_PREFERENCES,
            autoPause: { ...DEFAULT_AUTO_PAUSE },
            llm: { ...DEFAULT_USER_PREFERENCES.llm },
          };
        }
        return {
          personNameMode:
            parsed.personNameMode === 'fictional_safe' ? 'fictional_safe' : 'real',
          soundMuted:
            typeof parsed.soundMuted === 'boolean'
              ? parsed.soundMuted
              : DEFAULT_USER_PREFERENCES.soundMuted,
          hapticsEnabled:
            typeof parsed.hapticsEnabled === 'boolean'
              ? parsed.hapticsEnabled
              : DEFAULT_USER_PREFERENCES.hapticsEnabled,
          autoPause: {
            onBreakingNews:
              typeof parsed.autoPause?.onBreakingNews === 'boolean'
                ? parsed.autoPause.onBreakingNews
                : DEFAULT_AUTO_PAUSE.onBreakingNews,
            onCrisis:
              typeof parsed.autoPause?.onCrisis === 'boolean'
                ? parsed.autoPause.onCrisis
                : DEFAULT_AUTO_PAUSE.onCrisis,
            onRumor:
              typeof parsed.autoPause?.onRumor === 'boolean'
                ? parsed.autoPause.onRumor
                : DEFAULT_AUTO_PAUSE.onRumor,
            onMilestoneDate:
              typeof parsed.autoPause?.onMilestoneDate === 'boolean'
                ? parsed.autoPause.onMilestoneDate
                : DEFAULT_AUTO_PAUSE.onMilestoneDate,
          },
          showCodexHints:
            typeof parsed.showCodexHints === 'boolean'
              ? parsed.showCodexHints
              : DEFAULT_USER_PREFERENCES.showCodexHints,
          noRollbackMode:
            typeof parsed.noRollbackMode === 'boolean'
              ? parsed.noRollbackMode
              : DEFAULT_USER_PREFERENCES.noRollbackMode,
          llm: {
            enabled:
              typeof parsed.llm?.enabled === 'boolean'
                ? parsed.llm.enabled
                : DEFAULT_USER_PREFERENCES.llm.enabled,
            endpoint:
              typeof parsed.llm?.endpoint === 'string'
                ? parsed.llm.endpoint
                : DEFAULT_USER_PREFERENCES.llm.endpoint,
            apiKey:
              typeof parsed.llm?.apiKey === 'string'
                ? parsed.llm.apiKey
                : DEFAULT_USER_PREFERENCES.llm.apiKey,
            model:
              typeof parsed.llm?.model === 'string' && parsed.llm.model.trim()
                ? parsed.llm.model
                : DEFAULT_USER_PREFERENCES.llm.model,
            timeoutMs:
              typeof parsed.llm?.timeoutMs === 'number' && Number.isFinite(parsed.llm.timeoutMs)
                ? Math.max(500, Math.min(10000, Math.round(parsed.llm.timeoutMs)))
                : DEFAULT_USER_PREFERENCES.llm.timeoutMs,
          },
        };
      } catch {
        return {
          ...DEFAULT_USER_PREFERENCES,
          autoPause: { ...DEFAULT_AUTO_PAUSE },
          llm: { ...DEFAULT_USER_PREFERENCES.llm },
        };
      }
    },
  };
}

export const storageService: StorageService = createStorageService();
