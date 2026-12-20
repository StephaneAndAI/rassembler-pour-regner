import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  FRANCE_DROM_CODES,
  PARIS_HUB_IDS,
  advanceSimulatedDays,
  assertPwaManifestValid,
  assertSnapshotsEqual,
  attachConsoleErrorGuard,
  attachNetworkAudit,
  cabinetRiskLocators,
  campaignLocators,
  captureGameSnapshot,
  closeCodexModal,
  closeSaveLoadModal,
  detectVisibleModal,
  disableOfflineMode,
  enableOfflineMode,
  exportSaveJsonToFile,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  fillWizardStep3,
  freeTextModalLocators,
  gotoApp,
  hudLocators,
  importSaveJsonFile,
  installDeterministicClock,
  mapLocators,
  openCampaignDrawer,
  openFreeTextModal,
  openSaveLoadModal,
  readWizardCompass,
  saveLoadLocators,
  saveToManualSlot,
  startNewGameFromTitle,
  switchMapScale,
  titleLocators,
  wizardLocators,
} from '../helpers';

interface ServiceWorkerGlobalLike {
  navigator?: {
    serviceWorker?: {
      ready?: Promise<unknown>;
    };
  };
}

test.describe('Tier 4.6 — Beta-testeur 100 % hors-ligne (mode avion PWA, NLP local, 3 cartes SVG, slot manuel & JSON)', () => {
  test('4.6 Mode avion complet (setOffline) : manifeste PWA, 0 requête externe, Wizard + NLP négation, 3 cartes SVG (Monde/France+5 DROM/Paris 20+12), Slot 1 + Export/Import JSON', async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    const consoleGuard = attachConsoleErrorGuard(page);
    const netAudit = attachNetworkAudit(page);

    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.OFFLINE_PWA_BETA, clearStorage: true });
    await page.waitForLoadState('networkidle');

    // 1. Pre-flight PWA manifest & zero external requests during online boot
    await assertPwaManifestValid(page);
    netAudit.assertZeroExternalRequests();
    netAudit.assertZeroServerErrors();

    // Allow Service Worker (if registered by vite-plugin-pwa) a brief moment to become ready before airplane mode
    await page.evaluate(async () => {
      const g = globalThis as unknown as ServiceWorkerGlobalLike;
      const ready = g.navigator?.serviceWorker?.ready;
      if (ready) {
        await Promise.race([
          ready,
          new Promise<void>((resolve) => {
            setTimeout(resolve, 1500);
          }),
        ]);
      }
    });

    // 2. Switch to full Airplane Mode
    await enableOfflineMode(page);
    try {
      const title = titleLocators(page);
      const wizard = wizardLocators(page);
      const risk = cabinetRiskLocators(page);
      const hud = hudLocators(page);
      const feed = feedLocators(page);
      const ft = freeTextModalLocators(page);
      const camp = campaignLocators(page);
      const map = mapLocators(page);
      const saveLoad = saveLoadLocators(page);

      // 3. Offline 3-Step Wizard + Local French NLP with Negation
      await startNewGameFromTitle(page);
      await fillWizardStep1(page, {
        name: 'Sébastien Hors-Ligne',
        party: 'Mouvement Souverain',
        slogan: 'Indépendance totale',
      });
      await fillWizardStep2(page, {
        originProfile: 'maire_de_terrain',
      });

      const nlpStartMs = Date.now();
      await fillWizardStep3(page, {
        programText:
          "Baisser les charges des PME et soutenir l'hôpital public, mais ne pas augmenter la TVA.",
        difficulty: 'moyen',
      });
      const compass = await readWizardCompass(page);
      const nlpElapsedMs = Date.now() - nlpStartMs;

      expect(
        compass.promiseCount,
        'Le moteur NLP hors-ligne doit extraire au moins 2 promesses du programme',
      ).toBeGreaterThanOrEqual(2);
      expect(
        nlpElapsedMs,
        `L'analyse NLP locale hors-ligne doit rester fluide (< 2000ms E2E, obtenu ${nlpElapsedMs}ms)`,
      ).toBeLessThan(2000);

      const promisesText = await wizard.promisesList.innerText();
      expect(
        promisesText,
        'La négation « ne pas augmenter la TVA » doit être respectée dans les promesses extraites',
      ).not.toMatch(/augmenter la tva(?!.*non|.*ne pas|.*sans)/i);

      await wizard.launchBtn.click();
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();
      if (await feed.codexModal.isVisible()) {
        await closeCodexModal(page);
      }

      // 4. Offline Gameplay: In-Game Free-Text NLP + Campaign Action + 5 Simulated Days
      await openFreeTextModal(page);
      await ft.input.fill('Soutenir les artisans ruraux sans créer de nouvel impôt sur les ménages');
      await expect(ft.domainPills.first()).toBeVisible();
      if (await ft.latencyBadge.isVisible()) {
        const latencyText = await ft.latencyBadge.innerText();
        const msMatch = latencyText.replace(',', '.').match(/(\d+(?:\.\d+)?)\s*ms/i);
        if (msMatch?.[1]) {
          expect(
            Number.parseFloat(msMatch[1]),
            'La latence du moteur NLP local doit rester < 10 ms',
          ).toBeLessThan(10);
        }
      }
      await ft.submitBtn.click();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      if (await ft.modal.isVisible()) {
        await ft.closeBtn.click();
      }

      await openCampaignDrawer(page);
      if ((await camp.mayorsBtn.isVisible()) && (await camp.mayorsBtn.isEnabled())) {
        await camp.mayorsBtn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
        const m = await detectVisibleModal(page);
        if (m && m.kind === 'decision') {
          await page.getByTestId('decision-choice-0').click();
        }
      }

      await advanceSimulatedDays(page, 5, {
        speed: 4,
        autoResolveModals: 'first',
      });

      // 5. All 3 Offline SVG Maps Verification
      // 5a. World Map (>= 150 SVG paths + 8 diplomatic pins)
      await switchMapScale(page, 'international');
      await expect(map.worldLayer).toBeVisible();
      const worldCount = await map.worldCountries.count();
      expect(
        worldCount,
        `La carte Monde hors-ligne doit rendre >= 150 pays SVG (obtenu ${worldCount})`,
      ).toBeGreaterThanOrEqual(150);
      const firstWorldPathD = await map.worldCountries.first().getAttribute('d');
      expect((firstWorldPathD ?? '').length, 'Chaque pays SVG doit contenir une géométrie path non vide').toBeGreaterThan(5);
      expect(await map.intlPins.count(), 'Les 8 dossiers diplomatiques doivent être épinglés sur la carte Monde').toBeGreaterThanOrEqual(8);

      // 5b. France Map (18 regions including 5 DROM inset + choropleth lenses)
      await switchMapScale(page, 'national');
      await expect(map.franceLayer).toBeVisible();
      expect(
        await map.franceRegions.count(),
        'La carte France hors-ligne doit rendre exactement 18 régions (13 métropole + 5 DROM)',
      ).toBe(18);
      await expect(map.franceDromInset).toBeVisible();
      for (const dromCode of FRANCE_DROM_CODES) {
        await expect(map.franceRegion(dromCode)).toBeVisible();
      }
      for (const lens of ['polls', 'unrest', 'parrainages'] as const) {
        if (await map.lensBtn(lens).isVisible()) {
          await map.lensBtn(lens).click();
        }
      }

      // 5c. Paris Map (20 arrondissements + 12 institutional hubs)
      await switchMapScale(page, 'paris');
      await expect(map.parisLayer).toBeVisible();
      expect(
        await map.parisArrondissements.count(),
        'La carte Paris hors-ligne doit rendre les 20 arrondissements',
      ).toBe(20);
      expect(
        await map.parisHubs.count(),
        'La carte Paris hors-ligne doit rendre les 12 lieux de pouvoir',
      ).toBe(12);
      for (const hubId of PARIS_HUB_IDS) {
        await expect(map.parisHub(hubId)).toBeVisible();
      }

      // 6. Manual Slot 1 + Real JSON Export -> Different New Game -> JSON Import Exact Round-Trip
      const snapBeforeExport = await captureGameSnapshot(page);
      await saveToManualSlot(page, 1);

      await openSaveLoadModal(page);
      await expect(saveLoad.slot(1)).toContainText('Sébastien Hors-Ligne');
      const exported = await exportSaveJsonToFile(page, testInfo, 'offline-beta-save.json');
      await closeSaveLoadModal(page);

      // Start a completely different New Game offline
      const returnTitleBtn = page.getByRole('button', { name: /(Nouvelle partie|Accueil|Menu principal)/i }).first();
      if (await returnTitleBtn.isVisible()) {
        await returnTitleBtn.click();
      } else {
        await gotoApp(page, { seed: E2E_SEEDS.OFFLINE_PWA_BETA });
      }

      if (await title.newGameBtn.isVisible()) {
        await startNewGameFromTitle(page);
      }
      await expect(wizard.root).toBeVisible();

      await fillWizardStep1(page, {
        name: 'Candidat Temporaire',
        party: 'Parti Éphémère',
        slogan: 'Test écrasement',
      });
      await fillWizardStep2(page, {
        originProfile: 'outsider_mediatique',
      });
      await fillWizardStep3(page, {
        programText: 'Programme temporaire pour vérifier la restauration JSON.',
        difficulty: 'extreme',
      });
      await wizard.launchBtn.click();
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();
      await expect(hud.playerName).toContainText('Candidat Temporaire');

      // Import the previously exported real JSON file and verify exact state restoration
      await importSaveJsonFile(page, exported.filePath);
      await expect(hud.playerName).toContainText('Sébastien Hors-Ligne');
      const snapAfterImport = await captureGameSnapshot(page);
      assertSnapshotsEqual(snapBeforeExport, snapAfterImport);

      // 7. Strict Zero-Network & Zero-Error Gate
      netAudit.assertZeroExternalRequests();
      netAudit.assertZeroFailedAssets();
      netAudit.assertZeroServerErrors();
      consoleGuard.assertZeroErrors();
    } finally {
      await disableOfflineMode(page);
    }
  });
});
