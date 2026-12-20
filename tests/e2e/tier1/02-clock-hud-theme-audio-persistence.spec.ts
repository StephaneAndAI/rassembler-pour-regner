import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  NATIONAL_GAUGE_KEYS,
  advanceSimulatedDays,
  assertDarkCommandCenterTheme,
  assertFrenchUiOnly,
  assertNoHorizontalOverflow,
  assertPwaManifestValid,
  assertSafeAreaViewportMeta,
  assertSnapshotsEqual,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  captureGameSnapshot,
  closeCodexModal,
  closeSettingsModal,
  completeNewGameWizard,
  deleteManualSlot,
  exportSaveJsonToFile,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  freeTextModalLocators,
  gaugeLocator,
  gotoApp,
  hudLocators,
  importSaveJsonFile,
  installDeterministicClock,
  loadFromManualSlot,
  mapLocators,
  openCodexModal,
  openFreeTextModal,
  openNewsFeed,
  openSettingsModal,
  readAutoSaveBadge,
  readClockState,
  saveLoadLocators,
  saveToManualSlot,
  setSimulationSpeed,
  setSpeedWithKeyboard,
  setViewport,
  settingsLocators,
  startNewGameFromTitle,
  titleLocators,
  togglePauseWithKeyboard,
  waitForAutoSaveUpdate,
  wizardLocators,
} from '../helpers';
import type { ConsoleGuardHandle, MobileNavTabId, SpeedLevel } from '../helpers';

interface HeadBrowserGlobal {
  document: {
    documentElement: {
      className: string;
    };
    querySelector: (selector: string) => { getAttribute: (name: string) => string | null } | null;
  };
  getComputedStyle: (el: unknown) => { fontVariantNumeric: string };
}

const MOBILE_TABS: readonly MobileNavTabId[] = [
  'map',
  'actions',
  'news',
  'institutions',
  'metrics',
];

test.describe('Tier 1 — Spec 02 : Horloge, HUD, Thème, Audio, Persistance & Accessibilité', () => {
  let consoleGuard: ConsoleGuardHandle;

  test.beforeEach(async ({ page }) => {
    consoleGuard = attachConsoleErrorGuard(page);
  });

  test.afterEach(async () => {
    consoleGuard.assertZeroErrors();
    consoleGuard.detach();
  });

  test('T1-02.1 [F-51] Horloge accélérée 5 vitesses (0..4) & raccourcis clavier (Espace, 1–4)', async ({
    page,
  }) => {
    // Runs on real wall clock (installClock: false) to validate genuine simulation cadence
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CLOCK_HUD,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const hud = hudLocators(page);
    await expect(hud.date).toContainText(/4 janvier 2027/i);

    for (const speed of [1, 2, 3, 4, 0] as readonly SpeedLevel[]) {
      await setSimulationSpeed(page, speed);
    }

    // Keyboard shortcut '4' -> Ultra speed advances >= 2 real days within 4s
    const startSnap = await readClockState(page);
    await setSpeedWithKeyboard(page, 4);
    await expect(hud.speedControls).toHaveAttribute('data-speed', '4');

    await expect
      .poll(async () => (await readClockState(page)).day, { timeout: 5_000 })
      .toBeGreaterThanOrEqual(startSnap.day + 2);

    // Keyboard 'Space' -> Pause freezes the date
    await togglePauseWithKeyboard(page);
    await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');
    const pausedSnap = await readClockState(page);
    await page.waitForTimeout(1_200);
    const afterWaitSnap = await readClockState(page);
    expect(afterWaitSnap.day, 'Paused clock must keep simulated day frozen').toBe(pausedSnap.day);

    // Keyboard shortcuts 1, 2, 3
    for (const speed of [1, 2, 3] as const) {
      await setSpeedWithKeyboard(page, speed);
      await expect(hud.speedControls).toHaveAttribute('data-speed', String(speed));
    }
    await setSimulationSpeed(page, 0);
  });

  test('T1-02.2 [F-52] Auto-pause intelligente configurable', async ({ page }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CLOCK_HUD,
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    await openSettingsModal(page);
    const settings = settingsLocators(page);
    await expect(settings.autoPauseNews).toBeVisible();
    await expect(settings.autoPauseRumor).toBeVisible();
    await expect(settings.autoPauseMilestone).toBeVisible();

    if (!(await settings.autoPauseNews.isChecked())) {
      await settings.autoPauseNews.click();
    }
    await expect(settings.autoPauseNews).toBeChecked();
    await closeSettingsModal(page);

    // Verify setting persists on reopen
    await openSettingsModal(page);
    await expect(settings.autoPauseNews).toBeChecked();

    // Now disable auto-pause on minor news and verify clock advances smoothly past minor items
    await settings.autoPauseNews.click();
    await expect(settings.autoPauseNews).not.toBeChecked();
    await closeSettingsModal(page);

    await openSettingsModal(page);
    await expect(settings.autoPauseNews).not.toBeChecked();
    await closeSettingsModal(page);

    const res = await advanceSimulatedDays(page, 10, {
      speed: 3,
      autoResolveModals: 'first',
      resumeAutoPause: true,
    });
    expect(res.daysAdvanced).toBeGreaterThanOrEqual(10);

    await openNewsFeed(page);
    expect(await feedLocators(page).newsItems.count()).toBeGreaterThan(0);
  });

  test('T1-02.3 [F-55] Thème Command Center sombre géopolitique sur tous les écrans', async ({
    page,
  }) => {
    await gotoApp(page, { seed: E2E_SEEDS.CLOCK_HUD, clearStorage: true });
    await assertDarkCommandCenterTheme(page);

    const htmlHasDarkClass = await page.evaluate(() => {
      const g = globalThis as unknown as HeadBrowserGlobal;
      return /\bdark\b/.test(g.document.documentElement.className);
    });
    expect(htmlHasDarkClass, 'Expected <html class="dark"> for Command Center theme').toBe(true);

    await startNewGameFromTitle(page);
    await assertDarkCommandCenterTheme(page);

    await fillWizardStep1(page, {});
    await fillWizardStep2(page, {});
    await wizardLocators(page).difficultyCard('facile').click();
    await wizardLocators(page).programInput.fill(
      "Investir dans l'école, l'hôpital public et la transition énergétique.",
    );
    await wizardLocators(page).launchBtn.click();
    const risk = cabinetRiskLocators(page);
    const hud = hudLocators(page);
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }

    await assertDarkCommandCenterTheme(page);

    const tabularNumsUsed = await page.evaluate(() => {
      const g = globalThis as unknown as HeadBrowserGlobal;
      const dateEl = g.document.querySelector('[data-testid="hud-date"]');
      if (!dateEl) return false;
      return g.getComputedStyle(dateEl).fontVariantNumeric.includes('tabular-nums');
    });
    expect(tabularNumsUsed, 'HUD numeric date should use tabular-nums').toBe(true);

    await openSettingsModal(page);
    await assertDarkCommandCenterTheme(page);
    await closeSettingsModal(page);
  });

  test('T1-02.4 [F-56] Interface responsive PC (1280×800), iPad (768×1024) & Mobile (390×844)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CLOCK_HUD,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    await assertSafeAreaViewportMeta(page);

    const hud = hudLocators(page);
    const map = mapLocators(page);

    // 1. Desktop (1280x800)
    await setViewport(page, 'desktop');
    await assertNoHorizontalOverflow(page);
    await expect(map.stage).toBeVisible();
    await expect(hud.mobileBottomNav).toBeHidden();

    // 2. iPad (768x1024)
    await setViewport(page, 'ipad');
    await assertNoHorizontalOverflow(page);
    await expect(map.stage).toBeVisible();

    // 3. Mobile (390x844)
    await setViewport(page, 'mobile');
    await assertNoHorizontalOverflow(page);
    await expect(hud.mobileBottomNav).toBeVisible();

    for (const tab of MOBILE_TABS) {
      const tabBtn = hud.mobileNavTab(tab);
      await expect(tabBtn).toBeVisible();
      await tabBtn.click();
      await expect(tabBtn).toHaveAttribute('aria-selected', 'true');
      await assertNoHorizontalOverflow(page);
    }
  });

  test('T1-02.5 [F-57] PWA Manifest, icônes & compatibilité Capacitor WebView', async ({
    page,
  }) => {
    await gotoApp(page, { seed: E2E_SEEDS.CLOCK_HUD, clearStorage: true });
    await assertPwaManifestValid(page);

    const headMeta = await page.evaluate(() => {
      const g = globalThis as unknown as HeadBrowserGlobal;
      const themeColor =
        g.document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '';
      const manifestHref =
        g.document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? '';
      const hasAppleIcon = Boolean(g.document.querySelector('link[rel="apple-touch-icon"]'));
      return { themeColor, manifestHref, hasAppleIcon };
    });

    expect(headMeta.themeColor.length, '<meta name="theme-color"> must be set').toBeGreaterThan(0);
    expect(headMeta.hasAppleIcon, '<link rel="apple-touch-icon"> must be present').toBe(true);

    const manifestUrl = new URL(headMeta.manifestHref, page.url()).toString();
    const manifestRes = await page.request.get(manifestUrl);
    const manifest = (await manifestRes.json()) as {
      icons?: Array<{ src?: string; sizes?: string }>;
    };
    const icons = manifest.icons ?? [];
    for (const size of ['192', '512']) {
      const entry = icons.find((i) => (i.sizes ?? '').includes(size));
      expect(entry?.src, `Manifest icon ${size}x${size} must declare src`).toBeTruthy();
      const iconUrl = new URL(entry?.src ?? '', manifestUrl).toString();
      const iconRes = await page.request.get(iconUrl);
      expect(iconRes.status(), `Manifest icon ${iconUrl} must return HTTP 200`).toBe(200);
    }
  });

  test('T1-02.6 [F-58] Sauvegarde automatique systématique fin de journée ET post-décision', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CLOCK_HUD,
      name: 'Camille Moreau',
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    // Check A: End-of-Day Auto-Save
    const initialBadge = await readAutoSaveBadge(page);
    await advanceSimulatedDays(page, 3, { speed: 4, autoResolveModals: 'first' });
    const eodBadge = await waitForAutoSaveUpdate(page, initialBadge.seq, 'end_of_day');
    expect(eodBadge.trigger).toBe('end_of_day');

    const snapshotA = await captureGameSnapshot(page);
    expect(snapshotA.day).toBeGreaterThanOrEqual(3);

    await page.reload({ waitUntil: 'domcontentloaded' });
    const title = titleLocators(page);
    await expect(title.resumeBtn).toBeVisible();
    await expect(title.resumeBtn).toBeEnabled();
    await title.resumeBtn.click();
    await expect(hudLocators(page).shell).toBeVisible();

    const snapshotAfterReloadA = await captureGameSnapshot(page);
    assertSnapshotsEqual(snapshotA, snapshotAfterReloadA);

    // Check B: Post-Decision Auto-Save while clock is strictly PAUSED on the same day
    await setSimulationSpeed(page, 0);
    const badgeBeforeDecision = await readAutoSaveBadge(page);
    const dayBeforeDecision = (await readClockState(page)).day;

    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    await ft.input.fill(
      "Lancer un plan d'investissement pour l'hôpital public et recruter des infirmiers",
    );
    await ft.submitBtn.click();
    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(ft.modal).toBeHidden();

    const postDecisionBadge = await waitForAutoSaveUpdate(
      page,
      badgeBeforeDecision.seq,
      'post_decision',
    );
    expect(postDecisionBadge.trigger).toBe('post_decision');
    expect((await readClockState(page)).day).toBe(dayBeforeDecision);

    const snapshotB = await captureGameSnapshot(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(title.resumeBtn).toBeVisible();
    await title.resumeBtn.click();
    await expect(hudLocators(page).shell).toBeVisible();

    const snapshotAfterReloadB = await captureGameSnapshot(page);
    assertSnapshotsEqual(snapshotB, snapshotAfterReloadB);
  });

  test('T1-02.7 [F-59] Sauvegardes manuelles multi-slots, Export/Import JSON & option « Mode sans retour arrière »', async ({
    page,
    browser,
  }, testInfo) => {
    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.CLOCK_HUD, clearStorage: true });
    await startNewGameFromTitle(page);
    await fillWizardStep1(page, { name: 'Claire Moreau' });
    await fillWizardStep2(page, {});

    const wizard = wizardLocators(page);
    await expect(wizard.noRollbackToggle).toBeVisible();
    await expect(wizard.noRollbackToggle).not.toBeChecked();
    expect(await wizard.root.innerText()).not.toMatch(/\bIronman\b/i);

    // Launch in Difficile to confirm manual multi-slots are available across ALL difficulties
    await wizard.difficultyCard('difficile').click();
    await wizard.programInput.fill(
      "Renforcer les services publics, l'école et l'industrie française.",
    );
    await wizard.launchBtn.click();
    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(hudLocators(page).shell).toBeVisible();

    // Save Slot 1
    await saveToManualSlot(page, 1);
    const snapSlot1 = await captureGameSnapshot(page);

    // Advance 5 days and save Slot 2 & Slot 3
    await advanceSimulatedDays(page, 5, { speed: 4, autoResolveModals: 'first' });
    await saveToManualSlot(page, 2);
    await saveToManualSlot(page, 3);
    const snapSlot2 = await captureGameSnapshot(page);
    expect(snapSlot2.day).toBeGreaterThan(snapSlot1.day);

    // Verify metadata preview on Slot 1..3
    const saveLoad = saveLoadLocators(page);
    await hudLocators(page).saveLoadBtn.click();
    await expect(saveLoad.modal).toBeVisible();
    await expect(saveLoad.slot(1)).toContainText('Claire Moreau');
    await expect(saveLoad.slot(2)).toContainText('Claire Moreau');
    await expect(saveLoad.slot(3)).toContainText('Claire Moreau');

    // Export JSON via real UI
    const exported = await exportSaveJsonToFile(page, testInfo, 'tier1-manual-export.json');

    // Load Slot 1 and confirm rewind
    await loadFromManualSlot(page, 1);
    const afterRewind = await captureGameSnapshot(page);
    assertSnapshotsEqual(snapSlot1, afterRewind);

    // Delete Slot 3
    await deleteManualSlot(page, 3);

    // Fresh isolated context -> Import exported JSON -> verify exact restoration of snapSlot2
    const freshCtx = await browser.newContext();
    const freshPage = await freshCtx.newPage();
    const freshGuard = attachConsoleErrorGuard(freshPage);
    try {
      await gotoApp(freshPage, { clearStorage: true });
      await importSaveJsonFile(freshPage, exported.filePath);
      const importedSnap = await captureGameSnapshot(freshPage);
      assertSnapshotsEqual(snapSlot2, importedSnap);
      freshGuard.assertZeroErrors();
    } finally {
      freshGuard.detach();
      await freshCtx.close();
    }
  });

  test('T1-02.8 [F-60] Déterminisme PRNG sérialisé & seed URL ?seed=2027', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const guardA = attachConsoleErrorGuard(pageA);
    const guardB = attachConsoleErrorGuard(pageB);

    try {
      const setup = {
        seed: E2E_SEEDS.DEFAULT,
        name: 'Claire Moreau',
        party: 'Cap Républicain',
        difficulty: 'moyen' as const,
        installClock: true,
        clearStorage: true,
      };

      await completeNewGameWizard(pageA, setup);
      await completeNewGameWizard(pageB, setup);

      await advanceSimulatedDays(pageA, 10, { speed: 4, autoResolveModals: 'first' });
      await advanceSimulatedDays(pageB, 10, { speed: 4, autoResolveModals: 'first' });

      const snapA1 = await captureGameSnapshot(pageA);
      const snapB1 = await captureGameSnapshot(pageB);
      assertSnapshotsEqual(snapA1, snapB1);

      // Reload Context A from auto-save and advance 5 more days in both -> PRNG must remain identical
      await pageA.reload({ waitUntil: 'domcontentloaded' });
      await titleLocators(pageA).resumeBtn.click();
      await expect(hudLocators(pageA).shell).toBeVisible();

      await advanceSimulatedDays(pageA, 5, { speed: 4, autoResolveModals: 'first' });
      await advanceSimulatedDays(pageB, 5, { speed: 4, autoResolveModals: 'first' });

      const snapA2 = await captureGameSnapshot(pageA);
      const snapB2 = await captureGameSnapshot(pageB);
      assertSnapshotsEqual(snapA2, snapB2);

      guardA.assertZeroErrors();
      guardB.assertZeroErrors();
    } finally {
      guardA.detach();
      guardB.detach();
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('T1-02.9 [F-61][F-62] Effets sonores Web Audio API, bouton Muet HUD & Haptique Capacitor', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CLOCK_HUD,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const hud = hudLocators(page);
    await expect(hud.audioMuteToggle).toBeVisible();

    const initiallyPressed = await hud.audioMuteToggle.getAttribute('aria-pressed');
    await hud.audioMuteToggle.click();
    const toggledState = initiallyPressed === 'true' ? 'false' : 'true';
    await expect(hud.audioMuteToggle).toHaveAttribute('aria-pressed', toggledState);

    // Reload and confirm audio preference persists
    await page.reload({ waitUntil: 'domcontentloaded' });
    await titleLocators(page).resumeBtn.click();
    await expect(hud.shell).toBeVisible();
    await expect(hud.audioMuteToggle).toHaveAttribute('aria-pressed', toggledState);

    // Toggle back to unmuted and trigger UI interactions
    if (toggledState === 'true') {
      await hud.audioMuteToggle.click();
      await expect(hud.audioMuteToggle).toHaveAttribute('aria-pressed', 'false');
    }

    await openSettingsModal(page);
    const settings = settingsLocators(page);
    await expect(settings.audioToggle).toBeVisible();
    await expect(settings.hapticsToggle).toBeVisible();
    await settings.hapticsToggle.click();
    await settings.hapticsToggle.click();
    await closeSettingsModal(page);
  });

  test('T1-02.10 [F-63] 100 % Français, Accessibilité WCAG AA & Codex contextuel', async ({
    page,
  }) => {
    await gotoApp(page, { seed: E2E_SEEDS.CLOCK_HUD, clearStorage: true });
    await assertFrenchUiOnly(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CLOCK_HUD,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });
    await assertFrenchUiOnly(page);

    // Verify all 8 national gauges expose role="meter" and numeric values (never color alone)
    for (const key of NATIONAL_GAUGE_KEYS) {
      const gauge = gaugeLocator(page, key);
      await expect(gauge).toBeVisible();
      await expect(gauge).toHaveAttribute('role', 'meter');
      expect(await gauge.getAttribute('aria-valuenow')).not.toBeNull();
    }

    // Verify Settings modal ARIA dialog semantics + Escape dismissal
    await openSettingsModal(page);
    const settings = settingsLocators(page);
    await expect(settings.modal).toHaveAttribute('role', 'dialog');
    await expect(settings.modal).toHaveAttribute('aria-modal', 'true');
    await expect(settings.onboardingToggle).toBeVisible();
    await closeSettingsModal(page);

    // Open Codex modal and verify institutional/gameplay French documentation
    await openCodexModal(page);
    const feed = feedLocators(page);
    await expect(feed.codexModal).toHaveAttribute('role', 'dialog');
    const codexText = await feed.codexModal.innerText();
    expect(codexText).toMatch(/parrainages|500/i);
    expect(codexText).toMatch(/49\.3|censure/i);
    await closeCodexModal(page);
  });
});
