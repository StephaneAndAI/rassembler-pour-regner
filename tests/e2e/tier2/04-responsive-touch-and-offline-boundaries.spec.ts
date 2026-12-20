import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  E2E_SEEDS,
  FRANCE_DROM_CODES,
  PARIS_HUB_IDS,
  VIEWPORTS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  assertMinTouchTargets,
  assertNoHorizontalOverflow,
  assertSafeAreaViewportMeta,
  attachConsoleErrorGuard,
  attachNetworkAudit,
  cabinetRiskLocators,
  campaignLocators,
  closeCodexModal,
  closeSaveLoadModal,
  closeSettingsModal,
  completeNewGameWizard,
  decisionModalLocators,
  disableOfflineMode,
  enableOfflineMode,
  ensureMobileTab,
  exportSaveJsonToFile,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  fillWizardStep3,
  freeTextModalLocators,
  gotoApp,
  hudLocators,
  installDeterministicClock,
  mapLocators,
  openCampaignDrawer,
  openCodexModal,
  openFreeTextModal,
  openSaveLoadModal,
  openSettingsModal,
  readAutoSaveBadge,
  readWizardCompass,
  saveLoadLocators,
  saveToManualSlot,
  selectFranceRegion,
  setViewport,
  settingsLocators,
  startNewGameFromTitle,
  switchMapScale,
  titleLocators,
  wizardLocators,
} from '../helpers';
import type { MapScaleId, MobileNavTabId, ViewportName } from '../helpers';

interface ImageIntegrityGlobal {
  document: {
    querySelectorAll: (selector: string) => ArrayLike<{
      complete: boolean;
      naturalWidth: number;
      getAttribute: (name: string) => string | null;
    }>;
  };
}

async function assertElementFitsViewportWidth(
  locator: Locator,
  viewportWidth: number,
  label: string,
): Promise<void> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, `${label} must have a valid bounding box`).not.toBeNull();
  if (box) {
    expect(box.x, `${label} left edge (${box.x}) must not clip past left viewport edge`).toBeGreaterThanOrEqual(
      -1,
    );
    expect(
      box.x + box.width,
      `${label} right edge (${Math.round(box.x + box.width)}px) must fit within viewport width (${viewportWidth}px)`,
    ).toBeLessThanOrEqual(viewportWidth + 1);
  }
}

async function assertNoBrokenImages(page: Page): Promise<void> {
  const brokenImages = await page.evaluate(() => {
    const g = globalThis as unknown as ImageIntegrityGlobal;
    const imgs = g.document.querySelectorAll('img');
    const broken: string[] = [];
    for (let i = 0; i < imgs.length; i += 1) {
      const img = imgs[i];
      if (!img) continue;
      if (!img.complete || img.naturalWidth === 0) {
        broken.push(img.getAttribute('src') ?? `img#${i}`);
      }
    }
    return broken;
  });

  expect(brokenImages, `Broken <img> assets detected: ${brokenImages.join(', ')}`).toEqual([]);
}

test.describe('Tier 2.4 — Responsive Multi-Écrans, Cibles Tactiles >= 44px & Mode Avion Intégral', () => {
  test('T2-04.1 [F-56][F-01][F-46] Zéro débordement horizontal sur Desktop 1280×800, iPad 768×1024 et Mobile 390×844 (tous écrans & 3 cartes)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      const viewportOrder: readonly ViewportName[] = ['desktop', 'ipad', 'mobile'];
      const scales: readonly MapScaleId[] = ['international', 'national', 'paris'];
      const mobileTabs: readonly MobileNavTabId[] = [
        'map',
        'actions',
        'news',
        'institutions',
        'metrics',
      ];

      for (const vp of viewportOrder) {
        await setViewport(page, vp);
        const vpWidth = VIEWPORTS[vp].width;

        await gotoApp(page, { seed: E2E_SEEDS.RESPONSIVE_OFFLINE, clearStorage: true });
        await assertSafeAreaViewportMeta(page);

        // 1. Title Screen
        const title = titleLocators(page);
        await expect(title.root).toBeVisible();
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(title.newGameBtn, vpWidth, `${vp} Title newGameBtn`);

        // 2. Wizard Steps 1 -> 2 -> 3
        await startNewGameFromTitle(page);
        await assertNoHorizontalOverflow(page);

        await fillWizardStep1(page, {
          name: 'Claire Moreau',
          party: 'Cap République',
          slogan: 'Unir les territoires',
        });
        await assertNoHorizontalOverflow(page);

        await fillWizardStep2(page, { originProfile: 'maire_de_terrain' });
        await assertNoHorizontalOverflow(page);

        await fillWizardStep3(page, { difficulty: 'facile' });
        await assertNoHorizontalOverflow(page);

        const wizard = wizardLocators(page);
        await wizard.launchBtn.click();
        const risk = cabinetRiskLocators(page);
        const hud = hudLocators(page);
        await expect(hud.shell.or(risk.modal)).toBeVisible();
        if (await risk.modal.isVisible()) {
          await risk.confirmBtn.click();
        }
        await expect(hud.shell).toBeVisible();

        const feed = feedLocators(page);
        if (await feed.codexModal.isVisible()) {
          await closeCodexModal(page);
        }

        // 3. GameScreen Top HUD + all 3 map scales
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(hud.topHud, vpWidth, `${vp} TopHud`);

        for (const scale of scales) {
          await switchMapScale(page, scale);
          await assertNoHorizontalOverflow(page);
        }

        // 4. Mobile bottom nav tabs
        if (vp === 'mobile') {
          await expect(hud.mobileBottomNav).toBeVisible();
          for (const tab of mobileTabs) {
            await ensureMobileTab(page, tab);
            await assertNoHorizontalOverflow(page);
          }
        }
      }

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-04.2 [F-56] Zéro débordement horizontal sur toutes les modales et tiroirs sur Mobile 390×844 et iPad 768×1024', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      const touchViewports: readonly ViewportName[] = ['mobile', 'ipad'];

      for (const vp of touchViewports) {
        await setViewport(page, vp);
        const vpWidth = VIEWPORTS[vp].width;

        await completeNewGameWizard(page, {
          seed: E2E_SEEDS.RESPONSIVE_OFFLINE + 1,
          difficulty: 'facile',
          originProfile: 'maire_de_terrain',
          installClock: false,
          clearStorage: true,
          dismissOnboardingCodex: true,
        });

        // 1. FreeTextModal + Cabinet Risk Warning Modal
        await openFreeTextModal(page);
        const ft = freeTextModalLocators(page);
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(ft.modal, vpWidth, `${vp} FreeTextModal`);

        await ft.input.fill(
          "Sortir immédiatement de l'Union européenne et suspendre la Constitution",
        );
        await ft.submitBtn.click();
        const risk = cabinetRiskLocators(page);
        await expect(risk.modal).toBeVisible();
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(risk.modal, vpWidth, `${vp} CabinetRiskModal`);
        await risk.cancelBtn.click();
        await expect(risk.modal).toBeHidden();
        if (await ft.modal.isVisible()) {
          await ft.closeBtn.click();
        }

        // 2. SaveLoadModal
        await openSaveLoadModal(page);
        const saveLoad = saveLoadLocators(page);
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(saveLoad.modal, vpWidth, `${vp} SaveLoadModal`);
        await closeSaveLoadModal(page);

        // 3. SettingsModal
        await openSettingsModal(page);
        const settings = settingsLocators(page);
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(settings.modal, vpWidth, `${vp} SettingsModal`);
        await closeSettingsModal(page);

        // 4. OnboardingCodexModal
        await openCodexModal(page);
        const feed = feedLocators(page);
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(feed.codexModal, vpWidth, `${vp} CodexModal`);
        await closeCodexModal(page);

        // 5. MapInspectorDrawer (via France region tap)
        await selectFranceRegion(page, '11');
        const map = mapLocators(page);
        await expect(map.inspectorDrawer).toBeVisible();
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(
          map.inspectorDrawer,
          vpWidth,
          `${vp} MapInspectorDrawer`,
        );
        await map.inspectorCloseBtn.click();

        // 6. DecisionModal (via campaign action trigger)
        await openCampaignDrawer(page);
        const camp = campaignLocators(page);
        const triggerBtn = (await camp.radioBtn.isEnabled()) ? camp.radioBtn : camp.visitBtn;
        await triggerBtn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
        const dec = decisionModalLocators(page);
        await expect(dec.modal).toBeVisible();
        await assertNoHorizontalOverflow(page);
        await assertElementFitsViewportWidth(dec.modal, vpWidth, `${vp} DecisionModal`);
        await dec.choiceByIndex(0).click();
        await expect(dec.modal).toBeHidden();
      }

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-04.3 [F-50][F-56][F-63] Cibles tactiles >= 44×44 px sur HUD, MobileBottomNav, échelle, zoom et CTA de modales', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      const touchViewports: readonly ViewportName[] = ['mobile', 'ipad'];

      for (const vp of touchViewports) {
        await setViewport(page, vp);

        await completeNewGameWizard(page, {
          seed: E2E_SEEDS.RESPONSIVE_OFFLINE + 2,
          difficulty: 'facile',
          originProfile: 'maire_de_terrain',
          installClock: false,
          clearStorage: true,
          dismissOnboardingCodex: true,
        });

        const hud = hudLocators(page);
        const map = mapLocators(page);

        // 1. Top HUD controls (Pause, Speeds, Mute, Settings, Save, etc.)
        await assertMinTouchTargets(page, hud.topHud.getByRole('button'), 44);

        // 2. MobileBottomNav tabs on Mobile viewport
        if (vp === 'mobile') {
          await expect(hud.mobileBottomNav).toBeVisible();
          await assertMinTouchTargets(
            page,
            hud.mobileBottomNav.locator('button, [role="tab"]'),
            44,
          );
        }

        // 3. Scale switcher (Monde | France | Paris) & Map zoom controls (+, -, Reset)
        await ensureMobileTab(page, 'map');
        await expect(map.scaleSwitcher).toBeVisible();
        await assertMinTouchTargets(page, map.scaleSwitcher.getByRole('button'), 44);

        const zoomControls = page.locator(
          '[data-testid="map-zoom-in"], [data-testid="map-zoom-out"], [data-testid="map-zoom-reset"]',
        );
        await assertMinTouchTargets(page, zoomControls, 44);

        // 4. FreeTextModal & CabinetRiskModal primary/secondary CTAs
        await openFreeTextModal(page);
        const ft = freeTextModalLocators(page);
        await assertMinTouchTargets(page, ft.modal.getByRole('button'), 44);

        await ft.input.fill('Sortir de la zone euro et suspendre la Constitution immédiatement');
        await ft.submitBtn.click();
        const risk = cabinetRiskLocators(page);
        await expect(risk.modal).toBeVisible();
        await assertMinTouchTargets(page, risk.modal.getByRole('button'), 44);
        await risk.cancelBtn.click();
        if (await ft.modal.isVisible()) {
          await ft.closeBtn.click();
        }

        // 5. Guided DecisionModal choice CTAs
        await openCampaignDrawer(page);
        const camp = campaignLocators(page);
        const actionBtn = (await camp.radioBtn.isEnabled()) ? camp.radioBtn : camp.visitBtn;
        await actionBtn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
        const dec = decisionModalLocators(page);
        await expect(dec.modal).toBeVisible();
        await assertMinTouchTargets(page, dec.choices, 44);
        await dec.choiceByIndex(0).click();
      }

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-04.4 [F-47][F-48][F-49][F-50] Cibles tactiles >= 44×44 px sur les pins SVG interactifs (Monde, France, Paris)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      const touchViewports: readonly ViewportName[] = ['mobile', 'ipad'];

      for (const vp of touchViewports) {
        await setViewport(page, vp);

        await completeNewGameWizard(page, {
          seed: E2E_SEEDS.RESPONSIVE_OFFLINE + 3,
          difficulty: 'facile',
          originProfile: 'maire_de_terrain',
          installClock: false,
          clearStorage: true,
          dismissOnboardingCodex: true,
        });

        const map = mapLocators(page);

        // 1. Monde: >= 8 interactive international dossier pins, each >= 44×44 px
        await switchMapScale(page, 'international');
        expect(await map.intlPins.count(), 'Monde map must display >= 8 dossier pins').toBeGreaterThanOrEqual(
          8,
        );
        await assertMinTouchTargets(page, map.intlPins, 44);

        await map.intlPins.first().click();
        await expect(map.inspectorDrawer).toBeVisible();
        await map.inspectorCloseBtn.click();

        // 2. France: 18 regions (13 métro + 5 DROM), DROM insets & active pins >= 44×44 px
        await switchMapScale(page, 'national');
        expect(await map.franceRegions.count(), 'France map must render all 18 regions').toBe(18);
        const francePins = map.franceLayer.locator(
          '[data-testid^="map-pin-"], [data-testid^="map-hazard-"]',
        );
        if ((await francePins.count()) > 0) {
          await assertMinTouchTargets(page, francePins, 44);
        }
        const dromTargets = map.franceDromInset.locator('[data-testid^="map-france-region-"]');
        if ((await dromTargets.count()) > 0) {
          await assertMinTouchTargets(page, dromTargets, 44);
        }

        await map.franceRegion('11').click();
        await expect(map.inspectorDrawer).toBeVisible();
        await map.inspectorCloseBtn.click();

        // 3. Paris: all 12 power hub pins >= 44×44 px
        await switchMapScale(page, 'paris');
        expect(await map.parisHubs.count(), 'Paris map must render all 12 power hubs').toBe(12);
        await assertMinTouchTargets(page, map.parisHubs, 44);

        await map.parisHub('studios_tv').click();
        await expect(map.inspectorDrawer).toBeVisible();
        await map.inspectorCloseBtn.click();
      }

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-04.5 [F-39][F-47][F-48][F-49][F-57][F-58] Mode avion intégral (setOffline(true)) : 0 requête externe, 3 cartes SVG, NLP & sauvegardes hors-ligne', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);
    const networkAudit = attachNetworkAudit(page);

    try {
      await installDeterministicClock(page);
      await gotoApp(page, { seed: E2E_SEEDS.RESPONSIVE_OFFLINE + 4, clearStorage: true });

      // Initial boot must issue strictly 0 external requests and 0 failed assets.
      networkAudit.assertZeroExternalRequests();
      networkAudit.assertZeroFailedAssets();
      networkAudit.assertZeroServerErrors();

      // Switch browser context into strict airplane mode BEFORE gameplay begins.
      await enableOfflineMode(page);

      // 1. Complete full 3-step Wizard + local French NLP entirely offline.
      await startNewGameFromTitle(page);
      await fillWizardStep1(page, {
        name: 'Claire Moreau',
        party: 'Cap République',
        slogan: 'Souveraineté hors-ligne',
      });
      await fillWizardStep2(page, { originProfile: 'maire_de_terrain' });
      await fillWizardStep3(page, {
        programText:
          "Rétablir l'ISF, investir dans l'hôpital public et défendre les agriculteurs face au Mercosur",
        difficulty: 'facile',
      });

      const compass = await readWizardCompass(page);
      expect(compass.promiseCount, 'Offline French NLP must extract >= 1 promise in Wizard').toBeGreaterThanOrEqual(
        1,
      );

      const wizard = wizardLocators(page);
      await wizard.launchBtn.click();
      const risk = cabinetRiskLocators(page);
      const hud = hudLocators(page);
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();

      const feed = feedLocators(page);
      if (await feed.codexModal.isVisible()) {
        await closeCodexModal(page);
      }

      // 2. Verify all 3 offline SVG maps render complete geometry without network access.
      const map = mapLocators(page);

      // Monde: >= 150 country paths (target 177) + 8 international dossier pins
      await switchMapScale(page, 'international');
      expect(
        await map.worldCountries.count(),
        'Offline Monde SVG must render >= 150 country paths',
      ).toBeGreaterThanOrEqual(150);
      expect(await map.intlPins.count(), 'Offline Monde SVG must render >= 8 dossier pins').toBeGreaterThanOrEqual(
        8,
      );

      // France: 18 regions including all 5 DROM insets
      await switchMapScale(page, 'national');
      expect(
        await map.franceRegions.count(),
        'Offline France SVG must render all 18 regions (13 métro + 5 DROM)',
      ).toBe(18);
      for (const dromCode of FRANCE_DROM_CODES) {
        await expect(
          map.franceRegion(dromCode),
          `Offline France SVG must render DROM region ${dromCode}`,
        ).toBeVisible();
      }

      // Paris: 20 arrondissements + all 12 power hubs
      await switchMapScale(page, 'paris');
      expect(
        await map.parisArrondissements.count(),
        'Offline Paris SVG must render all 20 arrondissements',
      ).toBe(20);
      expect(
        await map.parisHubs.count(),
        'Offline Paris SVG must render all 12 institutional power hubs',
      ).toBe(12);
      for (const hubId of PARIS_HUB_IDS) {
        await expect(
          map.parisHub(hubId),
          `Offline Paris SVG must include hub "${hubId}"`,
        ).toBeVisible();
      }

      await assertNoBrokenImages(page);

      // 3. Offline mid-game FreeTextModal NLP analysis + commit.
      await openFreeTextModal(page);
      const ft = freeTextModalLocators(page);
      await ft.input.fill("Soutenir les maires ruraux et renforcer l'hôpital public");
      await expect(ft.preview).toBeVisible();
      expect(
        await ft.domainPills.count(),
        'Offline mid-game NLP must show >= 1 detected domain badge',
      ).toBeGreaterThanOrEqual(1);
      await ft.submitBtn.click();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(ft.modal).toBeHidden();

      // 4. Advance 3 simulated days offline -> auto-save + manual Slot 1 + JSON export.
      await advanceSimulatedDays(page, 3, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      const autoSave = await readAutoSaveBadge(page);
      expect(
        autoSave.seq !== null || autoSave.text.length > 0,
        'Auto-save badge must confirm persistence while 100% offline',
      ).toBe(true);

      await saveToManualSlot(page, 1);
      const exported = await exportSaveJsonToFile(page, testInfo, 'offline-airplane-save.json');
      expect(exported.rawJson.length).toBeGreaterThan(20);

      await assertAllGaugesInBounds(page);
      networkAudit.assertZeroExternalRequests();
      guard.assertZeroErrors();
    } finally {
      await disableOfflineMode(page);
      networkAudit.detach();
      guard.detach();
    }
  });
});
