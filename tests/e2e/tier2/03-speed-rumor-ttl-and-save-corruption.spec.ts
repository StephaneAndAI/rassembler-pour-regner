import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  assertSnapshotsEqual,
  attachConsoleErrorGuard,
  captureGameSnapshot,
  closeSaveLoadModal,
  closeSettingsModal,
  completeNewGameWizard,
  detectVisibleModal,
  exportSaveJsonToFile,
  feedLocators,
  gotoApp,
  hudLocators,
  importMalformedJsonAndExpectError,
  loadFromManualSlot,
  openNewsFeed,
  openSaveLoadModal,
  openSettingsModal,
  readAllGauges,
  readAutoSaveBadge,
  saveLoadLocators,
  saveToManualSlot,
  settingsLocators,
  titleLocators,
  wizardLocators,
} from '../helpers';

interface XssBrowserGlobal {
  __xssPwned?: unknown;
  document: {
    querySelectorAll: (selector: string) => ArrayLike<{
      textContent: string | null;
      getAttribute: (name: string) => string | null;
    }>;
  };
}

interface LocalStorageInspectionGlobal {
  localStorage?: {
    length: number;
    key: (index: number) => string | null;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  };
}

async function readMaxRumorStageVisible(page: Page): Promise<number> {
  const feed = feedLocators(page);
  if (!(await feed.rumorsPanel.isVisible())) {
    return 0;
  }
  const count = await feed.rumorCards.count();
  let maxStage = 0;
  for (let i = 0; i < count; i += 1) {
    const raw = await feed.rumorCards.nth(i).getAttribute('data-stage');
    const parsed = raw !== null ? Number.parseInt(raw, 10) : 0;
    if (Number.isFinite(parsed) && parsed > maxStage) {
      maxStage = parsed;
    }
  }
  return maxStage;
}

function injectXssIntoSavePayload(node: unknown): void {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      injectXssIntoSavePayload(item);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === 'string') {
      if (key === 'name' || key === 'candidateName') {
        record[key] = '<img src=x onerror="window.__xssPwned=true">';
      } else if (key === 'partyName' || key === 'party') {
        record[key] = '<script>window.__xssPwned=true</script>';
      } else if (key === 'slogan') {
        record[key] = '<svg onload="window.__xssPwned=true">Test</svg>';
      }
    } else if (value && typeof value === 'object') {
      injectXssIntoSavePayload(value);
    }
  }
}

test.describe('Tier 2.3 — Arbitrage Vitesse / Rumeurs TTL & Résilience Corruption / XSS Sauvegardes', () => {
  test('T2-03.1 [F-37][F-51][F-53][F-13] Étouffement précoce en Lent vs escalade Stade 1→2→3 en Ultra et delta popularité/crédibilité', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const guardA = attachConsoleErrorGuard(pageA);
    const guardB = attachConsoleErrorGuard(pageB);

    try {
      // Launch two identical runs on the exact same deterministic seed.
      await completeNewGameWizard(pageA, {
        seed: E2E_SEEDS.SPEED_RUMOR_TTL,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      await completeNewGameWizard(pageB, {
        seed: E2E_SEEDS.SPEED_RUMOR_TTL,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      // Context A (Lent): ensure auto-pause on rumor is ON.
      await openSettingsModal(pageA);
      const settingsA = settingsLocators(pageA);
      if ((await settingsA.autoPauseRumor.isVisible()) && !(await settingsA.autoPauseRumor.isChecked())) {
        await settingsA.autoPauseRumor.click();
      }
      await closeSettingsModal(pageA);

      // Context B (Ultra): disable minor auto-pauses so Ultra speeds past rumor TTL windows.
      await openSettingsModal(pageB);
      const settingsB = settingsLocators(pageB);
      for (const toggle of [settingsB.autoPauseRumor, settingsB.autoPauseNews]) {
        if ((await toggle.isVisible()) && (await toggle.isChecked())) {
          await toggle.click();
        }
      }
      await closeSettingsModal(pageB);

      // Context A: advance at Lent (speed 1) until first Stage 1 rumor appears, then immediately stifle it.
      const feedA = feedLocators(pageA);
      let rumorSpawnDay = 0;

      const spawnRes = await advanceSimulatedDays(pageA, 45, {
        speed: 1,
        autoResolveModals: 'first',
        resumeAutoPause: true,
        stopWhen: async (p) => {
          const f = feedLocators(p);
          return (await f.rumorCards.count()) > 0;
        },
      });

      expect(
        spawnRes.stoppedReason,
        'Expected a Stage 1 rumor to spawn within 45 days on deterministic seed',
      ).toBe('predicate_matched');
      rumorSpawnDay = spawnRes.endDay;

      const stageAtSpawn = await readMaxRumorStageVisible(pageA);
      expect(stageAtSpawn, 'Newly spawned rumor in Lent mode must start at Stage 1').toBe(1);

      const stifleBtn = feedA.rumorsPanel.locator('[data-testid^="rumor-stifle-btn-"]').first();
      await expect(stifleBtn).toBeVisible();
      await stifleBtn.click();

      // Advance Context A 15 more days at Lent, verifying the stifled rumor never escalates to Stage 2/3.
      let maxStageA = 1;
      await advanceSimulatedDays(pageA, 15, {
        speed: 1,
        autoResolveModals: 'first',
        resumeAutoPause: true,
        stopWhen: async (p) => {
          const st = await readMaxRumorStageVisible(p);
          if (st > maxStageA) maxStageA = st;
          return false;
        },
      });

      const gaugesA = await readAllGauges(pageA);

      // Context B: advance continuously at Ultra (speed 4) across the exact same day span WITHOUT stifling!
      let observedStage1B = false;
      let observedStage2B = false;
      let observedStage3B = false;
      let maxStageB = 0;

      const targetDaysB = rumorSpawnDay + 18;
      await advanceSimulatedDays(pageB, targetDaysB, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
        stopWhen: async (p) => {
          const stage = await readMaxRumorStageVisible(p);
          if (stage >= 1) observedStage1B = true;
          if (stage >= 2) observedStage2B = true;
          if (stage >= 3) observedStage3B = true;
          if (stage > maxStageB) maxStageB = stage;
          return false;
        },
      });

      const gaugesB = await readAllGauges(pageB);

      expect(maxStageA, 'Stifled rumor in Context A (Lent) must never escalate past Stage 1').toBeLessThanOrEqual(
        1,
      );
      expect(
        observedStage1B || observedStage2B || observedStage3B,
        'Context B (Ultra) must observe the unaddressed rumor lifecycle',
      ).toBe(true);
      expect(
        maxStageB,
        `Unaddressed rumor in Context B (Ultra) must escalate through Stage 2/3 (observed maxStage=${maxStageB})`,
      ).toBeGreaterThanOrEqual(2);

      // Strict differential impact: neglected scandal at Ultra hurts both Popularité and Crédibilité more than early stifle at Lent.
      expect(
        gaugesB.popularite,
        `Ultra neglected scandal Popularité (${gaugesB.popularite}) must be strictly lower than Lent stifled Popularité (${gaugesA.popularite})`,
      ).toBeLessThan(gaugesA.popularite);
      expect(
        gaugesB.credibilite,
        `Ultra neglected scandal Crédibilité (${gaugesB.credibilite}) must be strictly lower than Lent stifled Crédibilité (${gaugesA.credibilite})`,
      ).toBeLessThan(gaugesA.credibilite);

      guardA.assertZeroErrors();
      guardB.assertZeroErrors();
    } finally {
      guardA.detach();
      guardB.detach();
      await contextA.close();
      await contextB.close();
    }
  });

  test('T2-03.2 [F-51][F-53] Expiration propre des opportunités optionnelles chronométrées en Ultra sans blocage', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.SPEED_RUMOR_TTL + 1,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      // Disable optional minor auto-pauses to run Ultra without manual interruption on optional opportunities.
      await openSettingsModal(page);
      const settings = settingsLocators(page);
      for (const toggle of [settings.autoPauseNews, settings.autoPauseRumor]) {
        if ((await toggle.isVisible()) && (await toggle.isChecked())) {
          await toggle.click();
        }
      }
      await closeSettingsModal(page);

      const res = await advanceSimulatedDays(page, 20, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      expect(
        res.daysAdvanced,
        'Ultra simulation must smoothly advance 20 full days without stalling on expired opportunities',
      ).toBeGreaterThanOrEqual(20);

      // Verify no orphaned modal remains stuck open and News Feed remains intact.
      const stuckModal = await detectVisibleModal(page);
      expect(stuckModal, 'No broken or orphaned modal may remain after optional opportunity expirations').toBeNull();

      await openNewsFeed(page);
      const feed = feedLocators(page);
      expect(
        await feed.newsItems.count(),
        'News feed must remain active and populated after Ultra progression',
      ).toBeGreaterThan(0);

      await assertAllGaugesInBounds(page);
      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-03.3 [F-59] Import JSON malformé / tronqué / schéma incompatible : rejet role="alert" et 0 corruption Slot 1 & auto-save', async ({
    page,
  }, testInfo) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.SAVE_CORRUPTION,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      await advanceSimulatedDays(page, 3, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      const baseline = await captureGameSnapshot(page);
      await saveToManualSlot(page, 1);

      await openSaveLoadModal(page);
      const saveLoad = saveLoadLocators(page);
      const slot1TextBefore = (await saveLoad.slot(1).innerText()).trim();
      expect(slot1TextBefore.length, 'Slot 1 must display saved metadata preview').toBeGreaterThan(0);

      const invalidPayloads: ReadonlyArray<{ name: string; content: string }> = [
        { name: 'truncated.json', content: '{"schemaVersion":1,"player":{"name":"Claire"' },
        { name: 'empty.json', content: '   \n\t  ' },
        { name: 'wrong-root-array.json', content: '[1, 2, 3]' },
        { name: 'missing-schema.json', content: '{"foo":"bar"}' },
        {
          name: 'incompatible-version.json',
          content: '{"schemaVersion":9999,"player":{"name":"Futur"}}',
        },
      ];

      for (const payload of invalidPayloads) {
        const errMessage = await importMalformedJsonAndExpectError(
          page,
          testInfo,
          payload.content,
          payload.name,
        );
        expect(errMessage.length, `Rejection alert for ${payload.name} must be non-empty`).toBeGreaterThan(
          5,
        );

        const roleAttr = await saveLoad.importError.getAttribute('role');
        const hasAlertAncestor =
          roleAttr === 'alert' || (await page.locator('[role="alert"]').filter({ has: saveLoad.importError }).count()) > 0;
        expect(
          hasAlertAncestor,
          `Malformed JSON error for ${payload.name} must expose accessible role="alert"`,
        ).toBe(true);
      }

      // Slot 1 metadata must be 100% uncorrupted after all 5 rejections.
      expect((await saveLoad.slot(1).innerText()).trim()).toBe(slot1TextBefore);
      await expect(saveLoad.slotLoadBtn(1)).toBeEnabled();

      // Active state must remain identical to baseline.
      await closeSaveLoadModal(page);
      assertSnapshotsEqual(baseline, await captureGameSnapshot(page));

      // Loading Slot 1 still restores exact baseline.
      await loadFromManualSlot(page, 1);
      assertSnapshotsEqual(baseline, await captureGameSnapshot(page));

      // Reloading the page and resuming auto-save still restores exact baseline.
      await page.reload({ waitUntil: 'domcontentloaded' });
      const title = titleLocators(page);
      await expect(title.resumeBtn).toBeVisible();
      await expect(title.resumeBtn).toBeEnabled();
      await title.resumeBtn.click();
      await expect(hudLocators(page).shell).toBeVisible();
      assertSnapshotsEqual(baseline, await captureGameSnapshot(page));

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-03.4 [F-59] Import JSON avec payload XSS (<img onerror>, <script>) : zéro exécution de script', async ({
    page,
  }, testInfo) => {
    const guard = attachConsoleErrorGuard(page);
    let dialogFired = false;
    const onDialog = (): void => {
      dialogFired = true;
    };
    page.on('dialog', onDialog);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.SAVE_CORRUPTION + 1,
        difficulty: 'facile',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      await advanceSimulatedDays(page, 1, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      // Export a genuine app-produced save JSON and inject XSS vectors into string identity fields.
      const exported = await exportSaveJsonToFile(page, testInfo, 'xss-base-export.json');
      const parsed: unknown = JSON.parse(exported.rawJson);
      injectXssIntoSavePayload(parsed);

      const xssFilePath = testInfo.outputPath('xss-mutated-save.json');
      await writeFile(xssFilePath, JSON.stringify(parsed), 'utf-8');

      // Initialize canary flag to strictly false prior to import.
      await page.evaluate(() => {
        const g = globalThis as unknown as XssBrowserGlobal;
        g.__xssPwned = false;
      });

      await openSaveLoadModal(page);
      const saveLoad = saveLoadLocators(page);
      await saveLoad.importJsonInput.setInputFiles(xssFilePath);
      if (
        (await saveLoad.modal.isVisible()) &&
        (await saveLoad.importJsonBtn.isVisible()) &&
        (await saveLoad.importJsonBtn.isEnabled())
      ) {
        await saveLoad.importJsonBtn.click();
      }

      // Either the validator cleanly rejects it (importError visible) OR it imports with inert text escaping.
      const hud = hudLocators(page);
      await expect(saveLoad.importError.or(hud.shell)).toBeVisible();

      const xssAudit = await page.evaluate(() => {
        const g = globalThis as unknown as XssBrowserGlobal;
        const scripts = g.document.querySelectorAll('script');
        let maliciousScriptCount = 0;
        for (let i = 0; i < scripts.length; i += 1) {
          const text = scripts[i]?.textContent ?? '';
          if (text.includes('__xssPwned')) {
            maliciousScriptCount += 1;
          }
        }

        const imgs = g.document.querySelectorAll('img');
        let onErrorImgCount = 0;
        for (let i = 0; i < imgs.length; i += 1) {
          const onerrorAttr = imgs[i]?.getAttribute('onerror');
          if (onerrorAttr && onerrorAttr.includes('__xssPwned')) {
            onErrorImgCount += 1;
          }
        }

        return {
          xssPwned: Boolean(g.__xssPwned),
          maliciousScriptCount,
          onErrorImgCount,
        };
      });

      expect(xssAudit.xssPwned, 'XSS canary window.__xssPwned MUST remain strictly false').toBe(
        false,
      );
      expect(dialogFired, 'No browser alert/confirm dialog may be triggered by imported JSON').toBe(
        false,
      );
      expect(
        xssAudit.maliciousScriptCount,
        'Zero injected <script> nodes containing XSS payload may exist in DOM',
      ).toBe(0);
      expect(
        xssAudit.onErrorImgCount,
        'Zero injected <img onerror> elements may exist in DOM',
      ).toBe(0);

      guard.assertZeroErrors();
    } finally {
      page.off('dialog', onDialog);
      guard.detach();
    }
  });

  test('T2-03.5 [F-58] Absence auto-save sur stockage vierge et récupération gracieuse sur auto-save corrompu en localStorage', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      // Sub-case A: Fresh empty storage -> TitleScreen clean, Nouvelle partie enabled, Reprendre disabled/hidden.
      await gotoApp(page, { seed: E2E_SEEDS.SAVE_CORRUPTION + 2, clearStorage: true });
      const title = titleLocators(page);
      await expect(title.root).toBeVisible();
      await expect(title.newGameBtn).toBeVisible();
      await expect(title.newGameBtn).toBeEnabled();

      if (await title.resumeBtn.isVisible()) {
        await expect(title.resumeBtn).toBeDisabled();
      } else {
        await expect(title.resumeBtn).toBeHidden();
      }

      // Sub-case B: Play a real game so auto-save writes naturally, discover existing localStorage keys dynamically (zero hardcoded key names!), corrupt them, and reload.
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.SAVE_CORRUPTION + 2,
        difficulty: 'facile',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: false,
        dismissOnboardingCodex: true,
      });

      await advanceSimulatedDays(page, 2, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });
      await readAutoSaveBadge(page);

      const corruptedKeys = await page.evaluate(() => {
        const g = globalThis as unknown as LocalStorageInspectionGlobal;
        const ls = g.localStorage;
        if (!ls) return [] as string[];

        const discoveredKeys: string[] = [];
        for (let i = 0; i < ls.length; i += 1) {
          const k = ls.key(i);
          if (k) {
            discoveredKeys.push(k);
          }
        }

        const saveLikeKeys = discoveredKeys.filter((k) =>
          /auto|save|slot|state|game|rpr|rassembler/i.test(k),
        );
        const targetKeys = saveLikeKeys.length > 0 ? saveLikeKeys : discoveredKeys;

        for (const key of targetKeys) {
          ls.setItem(key, '{corrupt_autosave_json_truncated');
        }
        return targetKeys;
      });

      expect(
        corruptedKeys.length,
        'Auto-save must persist at least one discoverable localStorage key after simulated days',
      ).toBeGreaterThan(0);

      // Reload with corrupted localStorage -> must NOT white-screen or throw uncaught pageerror.
      await page.reload({ waitUntil: 'domcontentloaded' });

      await expect(title.root).toBeVisible();
      await expect(title.newGameBtn).toBeVisible();
      await expect(title.newGameBtn).toBeEnabled();

      if (await title.resumeBtn.isVisible()) {
        await expect(title.resumeBtn).toBeDisabled();
      }

      // Starting a brand-new game after corrupted storage recovery must work cleanly.
      await title.newGameBtn.click();
      await expect(wizardLocators(page).root).toBeVisible();

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });
});
