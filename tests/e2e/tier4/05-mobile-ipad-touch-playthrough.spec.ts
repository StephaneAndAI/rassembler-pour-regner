import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  VIEWPORTS,
  advanceSimulatedDays,
  assertDecisionModeInvariants,
  assertMinTouchTargets,
  assertNoHorizontalOverflow,
  assertSafeAreaViewportMeta,
  assertSnapshotsEqual,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  captureGameSnapshot,
  closeCodexModal,
  closeSaveLoadModal,
  closeSettingsModal,
  decisionModalLocators,
  detectVisibleModal,
  ensureMobileTab,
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
  openFreeTextModal,
  openSaveLoadModal,
  openSettingsModal,
  performMapPanAndZoom,
  readAutoSaveBadge,
  selectFranceRegion,
  startNewGameFromTitle,
  switchMapScale,
  titleLocators,
  waitForAutoSaveUpdate,
  wizardLocators,
} from '../helpers';

test.describe('Tier 4.5 — Parcours tactiles Mobile (390×844) et iPad (768×1024)', () => {
  test('4.5A Parcours tactile complet Mobile 390×844 : 0px overflow, cibles >= 44×44 px, pan/zoom, saisie libre + guidée et reprise auto-save', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({
      viewport: VIEWPORTS.mobile,
      hasTouch: true,
      isMobile: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      colorScheme: 'dark',
    });

    try {
      const page = await context.newPage();
      const consoleGuard = attachConsoleErrorGuard(page);

      await installDeterministicClock(page);
      await gotoApp(page, { seed: E2E_SEEDS.MOBILE_IPAD_TOUCH, clearStorage: true });

      await assertSafeAreaViewportMeta(page);

      const title = titleLocators(page);
      await expect(title.root).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTargets(page, title.root.getByRole('button'), 44);

      // 1. Touch Onboarding 3-Step Wizard
      await startNewGameFromTitle(page);
      const wizard = wizardLocators(page);
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTargets(page, wizard.nextBtn, 44);

      await fillWizardStep1(page, {
        name: 'Nadia Benali',
        party: 'Élan Citoyen',
        slogan: 'Proximité et action',
      });
      await assertNoHorizontalOverflow(page);

      await fillWizardStep2(page, {
        originProfile: 'maire_de_terrain',
      });
      await assertNoHorizontalOverflow(page);

      await fillWizardStep3(page, {
        programText: "Soutenir les transports du quotidien, l'hôpital public et les familles.",
        difficulty: 'facile',
      });
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTargets(page, wizard.launchBtn, 44);

      const risk = cabinetRiskLocators(page);
      const hud = hudLocators(page);
      const feed = feedLocators(page);

      await wizard.launchBtn.click();
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await assertNoHorizontalOverflow(page);
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();
      if (await feed.codexModal.isVisible()) {
        await assertNoHorizontalOverflow(page);
        await closeCodexModal(page);
      }

      // 2. Mobile Bottom Navigation & HUD >= 44×44 px touch targets + 0px overflow across all tabs
      await expect(hud.mobileBottomNav).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTargets(
        page,
        hud.mobileBottomNav.locator('button, [role="tab"]'),
        44,
      );
      await assertMinTouchTargets(page, hud.topHud.locator('button'), 44);

      for (const tab of ['actions', 'news', 'institutions', 'metrics', 'map'] as const) {
        await ensureMobileTab(page, tab);
        await assertNoHorizontalOverflow(page);
      }

      // 3. 3-Scale Touch Maps, Pan/Zoom & Bottom Sheets
      const map = mapLocators(page);
      await switchMapScale(page, 'international');
      await assertNoHorizontalOverflow(page);
      await switchMapScale(page, 'national');
      await assertNoHorizontalOverflow(page);

      const zoomResult = await performMapPanAndZoom(page);
      expect(zoomResult.zoomedIn).toBeGreaterThan(zoomResult.initialZoom);

      await selectFranceRegion(page, '53');
      if (await map.inspectorDrawer.isVisible()) {
        await assertNoHorizontalOverflow(page);
        await assertMinTouchTargets(page, map.inspectorDrawer.getByRole('button'), 44);
        await map.inspectorCloseBtn.click();
      }

      await switchMapScale(page, 'paris');
      await assertNoHorizontalOverflow(page);
      await assertMinTouchTargets(page, map.parisHubs, 44);
      await map.parisHub('maison_radio').click();
      await assertNoHorizontalOverflow(page);
      if (await map.inspectorCloseBtn.isVisible()) {
        await map.inspectorCloseBtn.click();
      }

      // 4. Free-Text & Guided Decisions on Mobile
      const ft = freeTextModalLocators(page);
      await openFreeTextModal(page);
      await assertNoHorizontalOverflow(page);
      await ft.input.fill("Investir dans les hôpitaux publics et les PME locales sans augmenter la TVA");
      await ft.submitBtn.click();
      if (await risk.modal.isVisible()) {
        await assertNoHorizontalOverflow(page);
        await risk.confirmBtn.click();
      }
      if (await ft.modal.isVisible()) {
        await ft.closeBtn.click();
      }

      // Trigger a guided decision via TV/visit action on Mobile
      const camp = campaignLocators(page);
      const dec = decisionModalLocators(page);
      await openCampaignDrawer(page);
      await assertNoHorizontalOverflow(page);
      if ((await camp.tvBtn.isVisible()) && (await camp.tvBtn.isEnabled())) {
        await camp.tvBtn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
      }
      const mobileModal = await detectVisibleModal(page);
      if (mobileModal && mobileModal.kind === 'decision') {
        if (mobileModal.decisionMode === 'guided') {
          await assertDecisionModeInvariants(page, 'guided');
        }
        await assertNoHorizontalOverflow(page);
        await assertMinTouchTargets(page, dec.choices, 44);
        await dec.choiceByIndex(0).click();
      }

      // 5. Auto-Save End-of-Day + Hard Reload Exact Resume at 390×844
      const badgeBefore = await readAutoSaveBadge(page);
      await advanceSimulatedDays(page, 1, {
        speed: 4,
        autoResolveModals: 'first',
      });
      await waitForAutoSaveUpdate(page, badgeBefore.seq);
      const snapBeforeReload = await captureGameSnapshot(page);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(title.resumeBtn).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await title.resumeBtn.click();
      await expect(hud.shell).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const snapAfterReload = await captureGameSnapshot(page);
      assertSnapshotsEqual(snapBeforeReload, snapAfterReload);

      consoleGuard.assertZeroErrors();
    } finally {
      await context.close();
    }
  });

  test('4.5B Parcours tactile iPad 768×1024 : vue partagée / tiroir pliable, 3 échelles, modales et reprise auto-save', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({
      viewport: VIEWPORTS.ipad,
      hasTouch: true,
      isMobile: false,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      colorScheme: 'dark',
    });

    try {
      const page = await context.newPage();
      const consoleGuard = attachConsoleErrorGuard(page);

      await installDeterministicClock(page);
      await gotoApp(page, { seed: E2E_SEEDS.MOBILE_IPAD_TOUCH, clearStorage: true });

      const title = titleLocators(page);
      const hud = hudLocators(page);
      const wizard = wizardLocators(page);
      const risk = cabinetRiskLocators(page);
      const feed = feedLocators(page);
      const map = mapLocators(page);
      const ft = freeTextModalLocators(page);

      await assertNoHorizontalOverflow(page);
      await startNewGameFromTitle(page);

      await fillWizardStep1(page, {
        name: 'Thomas Delacroix',
        party: 'Cap Moderne',
        slogan: 'Bâtir la confiance',
      });
      await assertNoHorizontalOverflow(page);

      await fillWizardStep2(page, {
        originProfile: 'ex_ministre',
      });
      await assertNoHorizontalOverflow(page);

      await fillWizardStep3(page, {
        programText: "Moderniser l'industrie, sécuriser l'énergie nucléaire et protéger l'hôpital.",
        difficulty: 'facile',
      });
      await assertNoHorizontalOverflow(page);

      await wizard.launchBtn.click();
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();
      if (await feed.codexModal.isVisible()) {
        await closeCodexModal(page);
      }

      await assertNoHorizontalOverflow(page);

      // 1. iPad Split / Collapsible Drawer toggle >= 44×44 px
      if (await hud.tabletDrawerToggle.isVisible()) {
        await assertMinTouchTargets(page, hud.tabletDrawerToggle, 44);
        const beforeExpanded = await hud.tabletDrawerToggle.getAttribute('aria-expanded');
        await hud.tabletDrawerToggle.click();
        await assertNoHorizontalOverflow(page);
        const afterExpanded = await hud.tabletDrawerToggle.getAttribute('aria-expanded');
        expect(afterExpanded).not.toBe(beforeExpanded);
      }

      // 2. 3-Scale Touch Maps & Pan/Zoom at 768×1024
      await switchMapScale(page, 'international');
      await assertNoHorizontalOverflow(page);
      await switchMapScale(page, 'national');
      await performMapPanAndZoom(page);
      await selectFranceRegion(page, '84');
      await assertNoHorizontalOverflow(page);
      if (await map.inspectorCloseBtn.isVisible()) {
        await map.inspectorCloseBtn.click();
      }

      await switchMapScale(page, 'paris');
      await assertMinTouchTargets(page, map.parisHubs, 44);
      await map.parisHub('elysee').click();
      await assertNoHorizontalOverflow(page);
      if (await map.inspectorCloseBtn.isVisible()) {
        await map.inspectorCloseBtn.click();
      }

      // 3. Free-Text, Settings & Save/Load Modals with 0px overflow
      await openFreeTextModal(page);
      await assertNoHorizontalOverflow(page);
      await ft.input.fill("Soutenir nos agriculteurs et l'innovation énergétique européenne");
      await ft.submitBtn.click();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      if (await ft.modal.isVisible()) {
        await ft.closeBtn.click();
      }

      await openSettingsModal(page);
      await assertNoHorizontalOverflow(page);
      await closeSettingsModal(page);

      await openSaveLoadModal(page);
      await assertNoHorizontalOverflow(page);
      await closeSaveLoadModal(page);

      // 4. Auto-Save & Reload Resume at 768×1024
      const badgeBefore = await readAutoSaveBadge(page);
      await advanceSimulatedDays(page, 1, {
        speed: 4,
        autoResolveModals: 'first',
      });
      await waitForAutoSaveUpdate(page, badgeBefore.seq);
      const snapBeforeReload = await captureGameSnapshot(page);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(title.resumeBtn).toBeVisible();
      await title.resumeBtn.click();
      await expect(hud.shell).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const snapAfterReload = await captureGameSnapshot(page);
      assertSnapshotsEqual(snapBeforeReload, snapAfterReload);

      consoleGuard.assertZeroErrors();
    } finally {
      await context.close();
    }
  });
});
