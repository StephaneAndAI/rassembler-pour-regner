import { readFile, writeFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import { readAllGauges } from './assertions';
import type { GaugeSnapshot } from './assertions';
import { readClockState } from './clock';
import { closeSaveLoadModal, openSaveLoadModal } from './navigation';
import {
  ALL_GAUGE_KEYS,
  campaignLocators,
  governanceLocators,
  hudLocators,
  mapLocators,
  saveLoadLocators,
} from './selectors';
import type { GamePhase, MapScaleId } from './selectors';

export type AutoSaveTriggerType = 'end_of_day' | 'post_decision' | 'manual';

export interface AutoSaveBadgeSnapshot {
  trigger: AutoSaveTriggerType | null;
  day: number | null;
  seq: number | null;
  text: string;
}

export interface GameSnapshot {
  candidateName: string;
  phase: GamePhase | null;
  day: number;
  dateISO: string;
  dateLabel: string;
  activeScale: MapScaleId | null;
  gauges: GaugeSnapshot;
  parrainagesTotal: number | null;
  promiseStatuses: string[];
}

export interface ExportedSaveResult {
  filePath: string;
  rawJson: string;
}

interface StorageBrowserGlobal {
  localStorage?: { clear: () => void };
  sessionStorage?: { clear: () => void };
  indexedDB?: {
    databases?: () => Promise<Array<{ name?: string }>>;
    deleteDatabase: (name: string) => {
      onsuccess?: (() => void) | null;
      onerror?: (() => void) | null;
      onblocked?: (() => void) | null;
    };
  };
}

function parseAutoSaveTrigger(raw: string | null): AutoSaveTriggerType | null {
  if (raw === 'end_of_day' || raw === 'post_decision' || raw === 'manual') {
    return raw;
  }
  return null;
}

function parseGamePhase(raw: string | null): GamePhase | null {
  if (
    raw === 'setup' ||
    raw === 'campaign' ||
    raw === 'between_rounds' ||
    raw === 'presidency' ||
    raw === 'ended'
  ) {
    return raw;
  }
  return null;
}

function parseMapScale(raw: string | null): MapScaleId | null {
  if (raw === 'international' || raw === 'national' || raw === 'paris') {
    return raw;
  }
  return null;
}

export async function readAutoSaveBadge(page: Page): Promise<AutoSaveBadgeSnapshot> {
  const hud = hudLocators(page);
  await expect(hud.autosaveBadge).toBeVisible();

  const [triggerAttr, dayAttr, seqAttr, textRaw] = await Promise.all([
    hud.autosaveBadge.getAttribute('data-autosave-trigger'),
    hud.autosaveBadge.getAttribute('data-autosave-day'),
    hud.autosaveBadge.getAttribute('data-autosave-seq'),
    hud.autosaveBadge.innerText(),
  ]);

  const parsedDay = dayAttr !== null ? Number.parseInt(dayAttr, 10) : Number.NaN;
  const parsedSeq = seqAttr !== null ? Number.parseInt(seqAttr, 10) : Number.NaN;

  return {
    trigger: parseAutoSaveTrigger(triggerAttr),
    day: Number.isFinite(parsedDay) ? parsedDay : null,
    seq: Number.isFinite(parsedSeq) ? parsedSeq : null,
    text: textRaw.trim(),
  };
}

export async function waitForAutoSaveUpdate(
  page: Page,
  previousSeq: number | null,
  expectedTrigger?: 'end_of_day' | 'post_decision',
): Promise<AutoSaveBadgeSnapshot> {
  let latest: AutoSaveBadgeSnapshot = {
    trigger: null,
    day: null,
    seq: null,
    text: '',
  };

  await expect
    .poll(
      async () => {
        latest = await readAutoSaveBadge(page);
        const seqAdvanced =
          latest.seq !== null && (previousSeq === null || latest.seq > previousSeq);
        if (!seqAdvanced) {
          return false;
        }
        if (expectedTrigger && latest.trigger !== expectedTrigger) {
          return false;
        }
        return true;
      },
      {
        timeout: 10_000,
        message: `Expected hud-autosave-badge sequence to advance beyond ${String(previousSeq)}${
          expectedTrigger ? ` with trigger="${expectedTrigger}"` : ''
        }`,
      },
    )
    .toBe(true);

  return latest;
}

export async function captureGameSnapshot(page: Page): Promise<GameSnapshot> {
  const hud = hudLocators(page);
  const map = mapLocators(page);
  const camp = campaignLocators(page);
  const gov = governanceLocators(page);

  await expect(hud.shell).toBeVisible();

  const [candidateNameRaw, phaseAttr, clock] = await Promise.all([
    hud.playerName.innerText(),
    hud.shell.getAttribute('data-phase'),
    readClockState(page),
  ]);

  const activeScaleAttr = (await map.stage.isVisible())
    ? await map.stage.getAttribute('data-scale')
    : null;

  let parrainagesTotal: number | null = null;
  if (await camp.parrainagesTracker.isVisible()) {
    const rawTotal =
      (await camp.parrainagesTracker.getAttribute('data-total')) ??
      (await camp.parrainagesTotal.getAttribute('data-total'));
    const parsed = rawTotal !== null ? Number.parseInt(rawTotal, 10) : Number.NaN;
    if (Number.isFinite(parsed)) {
      parrainagesTotal = parsed;
    }
  }

  const promiseStatuses: string[] = [];
  if (await gov.promisesPanel.isVisible()) {
    const count = await gov.promiseRows.count();
    for (let i = 0; i < count; i += 1) {
      const status = (await gov.promiseRows.nth(i).getAttribute('data-status')) ?? '';
      promiseStatuses.push(status);
    }
  }

  const gauges = await readAllGauges(page);

  return {
    candidateName: candidateNameRaw.trim(),
    phase: parseGamePhase(phaseAttr),
    day: clock.day,
    dateISO: clock.dateISO,
    dateLabel: clock.dateLabel,
    activeScale: parseMapScale(activeScaleAttr),
    gauges,
    parrainagesTotal,
    promiseStatuses,
  };
}

export function assertSnapshotsEqual(a: GameSnapshot, b: GameSnapshot): void {
  expect(b.candidateName, 'Candidate name mismatch after reload/import').toBe(a.candidateName);
  expect(b.phase, 'Game phase mismatch after reload/import').toBe(a.phase);
  expect(b.day, 'Simulated day mismatch after reload/import').toBe(a.day);
  expect(b.dateISO, 'Simulated ISO date mismatch after reload/import').toBe(a.dateISO);

  for (const key of ALL_GAUGE_KEYS) {
    expect(b.gauges[key], `Gauge "${key}" mismatch after reload/import`).toBeCloseTo(
      a.gauges[key],
      2,
    );
  }

  if (a.activeScale !== null && b.activeScale !== null) {
    expect(b.activeScale, 'Active map scale mismatch after reload/import').toBe(a.activeScale);
  }

  if (a.parrainagesTotal !== null && b.parrainagesTotal !== null) {
    expect(b.parrainagesTotal, 'Parrainages total mismatch after reload/import').toBe(
      a.parrainagesTotal,
    );
  }

  if (a.promiseStatuses.length > 0 && b.promiseStatuses.length > 0) {
    expect(b.promiseStatuses, 'Promise ledger statuses mismatch after reload/import').toEqual(
      a.promiseStatuses,
    );
  }
}

export async function clearAllBrowserStorage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const g = globalThis as unknown as StorageBrowserGlobal;
    try {
      g.localStorage?.clear();
      g.sessionStorage?.clear();
      if (g.indexedDB?.databases) {
        const dbs = await g.indexedDB.databases();
        await Promise.all(
          dbs
            .filter((db): db is { name: string } => typeof db.name === 'string' && db.name.length > 0)
            .map(
              (db) =>
                new Promise<void>((resolve) => {
                  const req = g.indexedDB?.deleteDatabase(db.name);
                  if (!req) {
                    resolve();
                    return;
                  }
                  req.onsuccess = () => resolve();
                  req.onerror = () => resolve();
                  req.onblocked = () => resolve();
                }),
            ),
        );
      }
    } catch {
      // Ignore SecurityError if invoked on about:blank.
    }
  });
}

export async function saveToManualSlot(page: Page, slotNumber: 1 | 2 | 3): Promise<void> {
  const saveLoad = saveLoadLocators(page);
  const wasOpen = await saveLoad.modal.isVisible();
  if (!wasOpen) {
    await openSaveLoadModal(page);
  }

  const saveBtn = saveLoad.slotSaveBtn(slotNumber);
  await expect(saveBtn).toBeVisible();
  await saveBtn.click();
  await expect(saveLoad.slotLoadBtn(slotNumber)).toBeEnabled();

  if (!wasOpen) {
    await closeSaveLoadModal(page);
  }
}

export async function loadFromManualSlot(page: Page, slotNumber: 1 | 2 | 3): Promise<void> {
  const saveLoad = saveLoadLocators(page);
  const hud = hudLocators(page);
  if (!(await saveLoad.modal.isVisible())) {
    await openSaveLoadModal(page);
  }

  const loadBtn = saveLoad.slotLoadBtn(slotNumber);
  await expect(loadBtn).toBeVisible();
  await expect(loadBtn).toBeEnabled();
  await loadBtn.click();

  await expect(saveLoad.modal).toBeHidden();
  await expect(hud.shell).toBeVisible();
}

export async function deleteManualSlot(page: Page, slotNumber: 1 | 2 | 3): Promise<void> {
  const saveLoad = saveLoadLocators(page);
  const wasOpen = await saveLoad.modal.isVisible();
  if (!wasOpen) {
    await openSaveLoadModal(page);
  }

  const deleteBtn = saveLoad.slotDeleteBtn(slotNumber);
  await expect(deleteBtn).toBeVisible();
  await deleteBtn.click();

  // Confirm delete dialog if the UI asks for explicit confirmation.
  const confirmDialogBtn = page
    .getByRole('alertdialog')
    .getByRole('button', { name: /^(Confirmer|Supprimer)$/i });
  if (await confirmDialogBtn.isVisible()) {
    await confirmDialogBtn.click();
  }

  await expect(saveLoad.slotLoadBtn(slotNumber)).toBeDisabled();

  if (!wasOpen) {
    await closeSaveLoadModal(page);
  }
}

export async function exportSaveJsonToFile(
  page: Page,
  testInfo: TestInfo,
  filename = 'exported-save.json',
): Promise<ExportedSaveResult> {
  const saveLoad = saveLoadLocators(page);
  const wasOpen = await saveLoad.modal.isVisible();
  if (!wasOpen) {
    await openSaveLoadModal(page);
  }

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    saveLoad.exportJsonBtn.click(),
  ]);

  const filePath = testInfo.outputPath(filename);
  await download.saveAs(filePath);
  const rawJson = await readFile(filePath, 'utf-8');

  expect(rawJson.trim().length, 'Exported save JSON must be non-empty').toBeGreaterThan(2);
  expect(() => JSON.parse(rawJson), 'Exported save file must be valid JSON').not.toThrow();

  if (!wasOpen) {
    await closeSaveLoadModal(page);
  }

  return { filePath, rawJson };
}

export async function importSaveJsonFile(page: Page, filePath: string): Promise<void> {
  const saveLoad = saveLoadLocators(page);
  const hud = hudLocators(page);
  if (!(await saveLoad.modal.isVisible())) {
    await openSaveLoadModal(page);
  }

  await saveLoad.importJsonInput.setInputFiles(filePath);

  if (
    (await saveLoad.modal.isVisible()) &&
    (await saveLoad.importJsonBtn.isVisible()) &&
    (await saveLoad.importJsonBtn.isEnabled())
  ) {
    await saveLoad.importJsonBtn.click();
  }

  await expect(saveLoad.importError).toBeHidden();
  await expect(saveLoad.modal).toBeHidden();
  await expect(hud.shell).toBeVisible();
}

export async function importMalformedJsonAndExpectError(
  page: Page,
  testInfo: TestInfo,
  rawContent: string,
  filename = 'malformed-save.json',
): Promise<string> {
  const filePath = testInfo.outputPath(filename);
  await writeFile(filePath, rawContent, 'utf-8');

  const saveLoad = saveLoadLocators(page);
  if (!(await saveLoad.modal.isVisible())) {
    await openSaveLoadModal(page);
  }

  await saveLoad.importJsonInput.setInputFiles(filePath);

  if (
    !(await saveLoad.importError.isVisible()) &&
    (await saveLoad.importJsonBtn.isVisible()) &&
    (await saveLoad.importJsonBtn.isEnabled())
  ) {
    await saveLoad.importJsonBtn.click();
  }

  await expect(saveLoad.importError).toBeVisible();
  const message = (await saveLoad.importError.innerText()).trim();
  expect(message.length, 'Malformed JSON import must display a French error alert').toBeGreaterThan(
    0,
  );
  return message;
}
