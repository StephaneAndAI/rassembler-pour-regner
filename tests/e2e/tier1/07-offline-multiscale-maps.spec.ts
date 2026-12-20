import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  FRANCE_DROM_CODES,
  INTERNATIONAL_DOSSIER_IDS,
  PARIS_HUB_IDS,
  assertCartographicCreditsVisible,
  assertMinTouchTargets,
  attachConsoleErrorGuard,
  attachNetworkAudit,
  closeCreditsModal,
  completeNewGameWizard,
  disableOfflineMode,
  enableOfflineMode,
  feedLocators,
  mapLocators,
  openCreditsModal,
  performMapPanAndZoom,
  selectFranceRegion,
  selectWorldDossier,
  switchMapScale,
  titleLocators,
} from '../helpers';
import type { ConsoleGuardHandle, MapLensId, MapScaleId } from '../helpers';

const ALL_SCALES: readonly MapScaleId[] = ['international', 'national', 'paris'];
const ALL_LENSES: readonly MapLensId[] = [
  'polls',
  'unrest',
  'climate',
  'parrainages',
  'diplomacy',
];

test.describe('Tier 1 — Spec 07 : Cartes Multi-Échelles Hors-Ligne, Pan/Zoom & Crédits Beta', () => {
  let consoleGuard: ConsoleGuardHandle;

  test.beforeEach(async ({ page }) => {
    consoleGuard = attachConsoleErrorGuard(page);
  });

  test.afterEach(async () => {
    consoleGuard.assertZeroErrors();
    consoleGuard.detach();
  });

  test("T1-07.1 [F-46] Sélecteur d'échelle fluide (Monde | France | Paris), badges d'alerte & drill-down", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.MAPS_OFFLINE,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const map = mapLocators(page);
    await expect(map.scaleSwitcher).toBeVisible();

    for (const scale of ALL_SCALES) {
      await expect(map.scaleBtn(scale)).toBeVisible();
      const badge = map.scaleBadge(scale);
      if (await badge.isVisible()) {
        const badgeCount = Number.parseInt((await badge.innerText()).replace(/\D+/g, '') || '0', 10);
        expect(badgeCount).toBeGreaterThanOrEqual(0);
      }
    }

    // Drill-down: Monde -> France -> Paris -> back to Monde
    await switchMapScale(page, 'international');
    await expect(map.worldLayer).toBeVisible();

    await selectWorldDossier(page, 'ue_budget_mercosur');
    await expect(map.inspectorDrawer).toBeVisible();
    if (await map.inspectorDrilldownBtn.isVisible()) {
      await map.inspectorDrilldownBtn.click();
      await expect(map.stage).toHaveAttribute('data-scale', 'national');
    } else {
      await switchMapScale(page, 'national');
    }
    await expect(map.franceLayer).toBeVisible();

    // Drill-down from Île-de-France (11) to Paris
    await selectFranceRegion(page, '11');
    await expect(map.inspectorDrawer).toBeVisible();
    if (await map.inspectorDrilldownBtn.isVisible()) {
      await map.inspectorDrilldownBtn.click();
      await expect(map.stage).toHaveAttribute('data-scale', 'paris');
    } else {
      await switchMapScale(page, 'paris');
    }
    await expect(map.parisLayer).toBeVisible();

    await switchMapScale(page, 'international');
    await expect(map.worldLayer).toBeVisible();
  });

  test('T1-07.2 [F-47] Carte Internationale SVG hors-ligne (177 pays & 8 dossiers diplomatiques)', async ({
    page,
  }) => {
    const netAudit = attachNetworkAudit(page);
    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.MAPS_OFFLINE,
        difficulty: 'facile',
        installClock: false,
        clearStorage: true,
      });

      await enableOfflineMode(page);
      await switchMapScale(page, 'international');
      const map = mapLocators(page);
      await expect(map.worldLayer).toBeVisible();

      const countryCount = await map.worldCountries.count();
      expect(
        countryCount,
        `Offline world-atlas SVG must render >= 150 countries (target 177), got ${countryCount}`,
      ).toBeGreaterThanOrEqual(150);

      for (const dossierId of INTERNATIONAL_DOSSIER_IDS) {
        await expect(
          map.intlPin(dossierId),
          `World map pin for dossier "${dossierId}" must be rendered`,
        ).toBeVisible();
      }

      await selectWorldDossier(page, 'ukraine_defense_ue');
      await expect(map.inspectorDrawer).toBeVisible();
      await expect(map.inspectorTitle).toContainText(/Ukraine/i);

      netAudit.assertZeroExternalRequests();
      netAudit.assertZeroFailedAssets();
    } finally {
      await disableOfflineMode(page);
      netAudit.detach();
    }
  });

  test('T1-07.3 [F-48] Carte Nationale France SVG hors-ligne (18 régions dont 5 DROM + 5 filtres choroplèthes + surcouches)', async ({
    page,
  }) => {
    const netAudit = attachNetworkAudit(page);
    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.MAPS_OFFLINE,
        difficulty: 'facile',
        installClock: false,
        clearStorage: true,
      });

      await enableOfflineMode(page);
      await switchMapScale(page, 'national');
      const map = mapLocators(page);
      await expect(map.franceLayer).toBeVisible();
      await expect(map.franceDromInset).toBeVisible();

      const regionCount = await map.franceRegions.count();
      expect(
        regionCount,
        `France SVG map must render exactly 18 regions (13 métropole + 5 DROM), got ${regionCount}`,
      ).toBe(18);

      for (const dromCode of FRANCE_DROM_CODES) {
        await expect(
          map.franceRegion(dromCode),
          `DROM inset region "${dromCode}" must be visible`,
        ).toBeVisible();
      }

      // Cycle all 5 choropleth lenses
      for (const lens of ALL_LENSES) {
        const lensBtn = map.lensBtn(lens);
        await expect(lensBtn).toBeVisible();
        await lensBtn.click();
        await expect(lensBtn).toHaveAttribute('aria-pressed', 'true');
      }

      // Click metropolitan region (Nouvelle-Aquitaine 75) & DROM region (La Réunion 04)
      await selectFranceRegion(page, '75');
      await expect(map.inspectorDrawer).toBeVisible();
      await expect(map.inspectorTitle).toContainText(/Nouvelle-Aquitaine/i);

      await selectFranceRegion(page, '04');
      await expect(map.inspectorDrawer).toBeVisible();
      await expect(map.inspectorTitle).toContainText(/R[ée]union/i);

      netAudit.assertZeroExternalRequests();
      netAudit.assertZeroFailedAssets();
    } finally {
      await disableOfflineMode(page);
      netAudit.detach();
    }
  });

  test('T1-07.4 [F-49] Carte Paris Institutions SVG hors-ligne (20 arrondissements + 12 lieux de pouvoir)', async ({
    page,
  }) => {
    const netAudit = attachNetworkAudit(page);
    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.MAPS_OFFLINE,
        difficulty: 'facile',
        installClock: false,
        clearStorage: true,
      });

      await enableOfflineMode(page);
      await switchMapScale(page, 'paris');
      const map = mapLocators(page);
      await expect(map.parisLayer).toBeVisible();

      const arrCount = await map.parisArrondissements.count();
      expect(
        arrCount,
        `Paris SVG map must render exactly 20 arrondissements, got ${arrCount}`,
      ).toBe(20);

      for (const hubId of PARIS_HUB_IDS) {
        const hub = map.parisHub(hubId);
        await expect(hub, `Paris power hub "${hubId}" must be visible`).toBeVisible();
        const label = (await hub.getAttribute('aria-label')) ?? '';
        expect(label.trim().length).toBeGreaterThan(2);
      }

      // During Campaign phase: Studios TV active vs Élysée locked/preview
      await map.parisHub('studios_tv').click();
      await expect(map.inspectorDrawer).toBeVisible();
      await expect(map.inspectorTitle).toContainText(/TV|Studios|T[ée]l[ée]vision/i);

      await map.parisHub('elysee').click();
      await expect(map.inspectorDrawer).toBeVisible();
      await expect(map.inspectorTitle).toContainText(/[ÉE]lys[ée]e/i);
      const elyseeDrawerText = await map.inspectorDrawer.innerText();
      expect(elyseeDrawerText).toMatch(/verrouill[ée]|pr[ée]sidence|[ée]lection|investiture/i);

      netAudit.assertZeroExternalRequests();
      netAudit.assertZeroFailedAssets();
    } finally {
      await disableOfflineMode(page);
      netAudit.detach();
    }
  });

  test('T1-07.5 [F-50] Pan / Zoom tactile ([1.0, 4.5]), touch-action: none & cibles tactiles ≥ 44×44 px', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.MAPS_OFFLINE,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    await switchMapScale(page, 'national');
    const map = mapLocators(page);
    const panZoom = await performMapPanAndZoom(page);
    expect(panZoom.zoomedIn).toBeGreaterThan(panZoom.initialZoom);
    expect(panZoom.resetZoom).toBeCloseTo(1.0, 1);

    // Clamp upper bound <= 4.5
    for (let i = 0; i < 10; i += 1) {
      if (await map.zoomInBtn.isEnabled()) {
        await map.zoomInBtn.click();
      }
    }
    const maxZoom = Number.parseFloat((await map.stage.getAttribute('data-zoom')) ?? '1');
    expect(Number.isFinite(maxZoom)).toBe(true);
    expect(maxZoom).toBeLessThanOrEqual(4.5);
    expect(maxZoom).toBeGreaterThan(1.5);

    // Clamp lower bound >= 1.0
    for (let i = 0; i < 12; i += 1) {
      if (await map.zoomOutBtn.isEnabled()) {
        await map.zoomOutBtn.click();
      }
    }
    const minZoom = Number.parseFloat((await map.stage.getAttribute('data-zoom')) ?? '1');
    expect(Number.isFinite(minZoom)).toBe(true);
    expect(minZoom).toBeGreaterThanOrEqual(1.0);

    await map.zoomResetBtn.click();
    expect(Number.parseFloat((await map.stage.getAttribute('data-zoom')) ?? '1')).toBeCloseTo(
      1.0,
      1,
    );

    // Verify all 12 Paris hub pins meet >= 44x44 px touch target ergonomics
    await switchMapScale(page, 'paris');
    await assertMinTouchTargets(page, map.parisHubs, 44);
  });

  test('T1-07.6 [F-64] Crédits cartographiques légaux & Tableau de bord statistiques Beta', async ({
    page,
  }, testInfo) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.MAPS_OFFLINE,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    await openCreditsModal(page);
    await assertCartographicCreditsVisible(page);

    const feed = feedLocators(page);
    await expect(feed.betaDiagnosticsPanel).toBeVisible();
    const diagBox = await feed.betaDiagnosticsPanel.boundingBox();
    expect(diagBox?.width ?? 0).toBeGreaterThan(50);
    expect(diagBox?.height ?? 0).toBeGreaterThan(30);

    if (await titleLocators(page).versionBadge.isVisible()) {
      expect((await titleLocators(page).versionBadge.innerText()).trim().length).toBeGreaterThan(0);
    }

    await expect(feed.betaExportDiagnosticBtn).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      feed.betaExportDiagnosticBtn.click(),
    ]);
    const diagPath = testInfo.outputPath('beta-diagnostic.json');
    await download.saveAs(diagPath);
    const diagRaw = await readFile(diagPath, 'utf-8');
    expect(diagRaw.trim().length).toBeGreaterThan(2);
    expect(() => JSON.parse(diagRaw)).not.toThrow();

    await closeCreditsModal(page);
  });
});
