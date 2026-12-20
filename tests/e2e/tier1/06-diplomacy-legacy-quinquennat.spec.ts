import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  INTERNATIONAL_DOSSIER_IDS,
  advanceSimulatedDays,
  advanceToDate,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  closeSettingsModal,
  decisionModalLocators,
  exportSaveJsonToFile,
  feedLocators,
  freeTextModalLocators,
  gotoApp,
  governanceLocators,
  hudLocators,
  importSaveJsonFile,
  installDeterministicClock,
  openFreeTextModal,
  openGovernanceTab,
  openSettingsModal,
  playCampaignToPresidency,
  readAllGauges,
  readClockState,
  settingsLocators,
  switchMapScale,
  titleLocators,
  wizardLocators,
} from '../helpers';
import type { ConsoleGuardHandle } from '../helpers';

async function loadPresidencySave(
  page: Page,
  saveFilePath: string,
  withClock = true,
): Promise<void> {
  if (withClock) {
    await installDeterministicClock(page);
  }
  await gotoApp(page, { clearStorage: true });
  await importSaveJsonFile(page, saveFilePath);
  await expect(hudLocators(page).shell).toHaveAttribute('data-phase', 'presidency');
}

test.describe('Tier 1 — Spec 06 : Diplomatie Internationale, Bilan du Quinquennat & Fins Anticipées', () => {
  let tempDir = '';
  let presidencySavePath = '';
  let consoleGuard: ConsoleGuardHandle;

  test.beforeAll(async ({ browser }, testInfo) => {
    tempDir = await mkdtemp(join(tmpdir(), 'rpr-tier1-spec06-'));
    const setupCtx = await browser.newContext();
    const setupPage = await setupCtx.newPage();
    const setupGuard = attachConsoleErrorGuard(setupPage);
    try {
      await playCampaignToPresidency(setupPage, {
        seed: E2E_SEEDS.DIPLOMACY_LEGACY,
        originProfile: 'maire_de_terrain',
        difficulty: 'facile',
        installClock: true,
        clearStorage: true,
      });
      const exported = await exportSaveJsonToFile(setupPage, testInfo, 'spec06-presidency.json');
      presidencySavePath = join(tempDir, 'spec06-presidency.json');
      await writeFile(presidencySavePath, exported.rawJson, 'utf-8');
      setupGuard.assertZeroErrors();
    } finally {
      setupGuard.detach();
      await setupCtx.close();
    }
  });

  test.afterAll(async () => {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  test.beforeEach(async ({ page }) => {
    consoleGuard = attachConsoleErrorGuard(page);
  });

  test.afterEach(async () => {
    consoleGuard.assertZeroErrors();
    consoleGuard.detach();
  });

  test('T1-06.1 [F-26] Gouvernance internationale — Inventaire des 8 dossiers actifs & arbitrage UE (Déficit / Mercosur)', async ({
    page,
  }) => {
    await loadPresidencySave(page, presidencySavePath, false);

    await switchMapScale(page, 'international');
    await openGovernanceTab(page, 'diplomacy');
    const gov = governanceLocators(page);
    await expect(gov.diplomacyPanel).toBeVisible();

    for (const dossierId of INTERNATIONAL_DOSSIER_IDS) {
      const card = gov.dossierCard(dossierId);
      await expect(card, `International dossier "${dossierId}" must be visible`).toBeVisible();
      expect((await card.innerText()).trim().length).toBeGreaterThan(10);
    }

    const before = await readAllGauges(page);
    const chronicleBefore = await feedLocators(page).chronicleEntries.count();

    await gov.dossierActBtn('ue_budget_mercosur').click();
    const dec = decisionModalLocators(page);
    await expect(dec.modal).toBeVisible();
    await assertDecisionModeInvariants(page, 'guided');
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    const after = await assertAllGaugesInBounds(page);
    const mutated =
      after.unionEuropeenne !== before.unionEuropeenne ||
      after.tensionSociale !== before.tensionSociale ||
      after.financesPubliques !== before.financesPubliques;
    expect(mutated, 'Resolving UE/Mercosur dossier must mutate EU or domestic gauges').toBe(true);
    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-06.2 [F-26] Arbitrage dossier Guerre / Géopolitique (Ukraine / Moyen-Orient / US-Chine) en mode guidé & libre', async ({
    page,
  }) => {
    await loadPresidencySave(page, presidencySavePath, false);

    await openGovernanceTab(page, 'diplomacy');
    const gov = governanceLocators(page);
    const before = await readAllGauges(page);

    await gov.dossierActBtn('ukraine_defense_ue').click();
    const dec = decisionModalLocators(page);
    await expect(dec.modal).toBeVisible();
    await assertDecisionModeInvariants(page, 'guided');
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    const afterGuided = await assertAllGaugesInBounds(page);
    const guidedChanged =
      afterGuided.unionEuropeenne !== before.unionEuropeenne ||
      afterGuided.alliancesOccidentales !== before.alliancesOccidentales ||
      afterGuided.influenceMondiale !== before.influenceMondiale ||
      afterGuided.financesPubliques !== before.financesPubliques;
    expect(guidedChanged).toBe(true);

    // Follow up with a free-text diplomatic initiative
    const chronicleBefore = await feedLocators(page).chronicleEntries.count();
    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    await ft.input.fill(
      "Renforcer la défense européenne commune et maintenir le soutien diplomatique à l'Ukraine",
    );
    await ft.submitBtn.click();
    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(ft.modal).toBeHidden();

    await assertAllGaugesInBounds(page);
    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-06.3 [F-27] Bilan du Quinquennat (mai 2032) & option « Continuer en mode libre »', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await loadPresidencySave(page, presidencySavePath, true);

    // Disable non-critical auto-pauses so 5-year virtual stepping runs briskly
    await openSettingsModal(page);
    const settings = settingsLocators(page);
    for (const toggle of [settings.autoPauseNews, settings.autoPauseRumor, settings.autoPauseMilestone]) {
      if ((await toggle.isVisible()) && (await toggle.isChecked())) {
        await toggle.click();
      }
    }
    await closeSettingsModal(page);

    const res = await advanceToDate(page, '2032-05-20', {
      speed: 4,
      autoResolveModals: 'first',
      maxIterations: 15_000,
    });

    const gov = governanceLocators(page);
    expect(
      res.stoppedReason === 'game_ended' || (await gov.endGameSummary.isVisible()),
      'Reaching May 2032 must display EndGameSummary Bilan du Quinquennat',
    ).toBe(true);
    await expect(gov.endGameSummary).toBeVisible();
    await expect(gov.endGameRank).toContainText(/^[SABCDF]$/);
    await expect(gov.endGameOutcome).toBeVisible();
    await expect(gov.endGameTimelineChart).toBeVisible();

    const chartBox = await gov.endGameTimelineChart.boundingBox();
    expect(chartBox?.width ?? 0).toBeGreaterThan(40);
    expect(chartBox?.height ?? 0).toBeGreaterThan(40);

    // Click "Continuer en mode libre" and advance 10 more days past May 2032
    await expect(gov.continueFreeModeBtn).toBeVisible();
    await gov.continueFreeModeBtn.click();
    await expect(gov.endGameSummary).toBeHidden();

    const clockBeforeFreeMode = await readClockState(page);
    const freeRes = await advanceSimulatedDays(page, 10, {
      speed: 4,
      autoResolveModals: 'first',
    });
    expect(freeRes.daysAdvanced).toBeGreaterThanOrEqual(10);
    expect(freeRes.endDay).toBeGreaterThan(clockBeforeFreeMode.day);
    await expect(gov.endGameSummary).toBeHidden();
  });

  test('T1-06.4 [F-27] Fins anticipées (Démission volontaire / Destitution Art. 68) & retour Nouvelle partie', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath);

    const gov = governanceLocators(page);
    await openGovernanceTab(page, 'executive');

    // Trigger early voluntary resignation if offered directly in Élysée panel,
    // otherwise push constitutional collapse via repeated extreme unconstitutional acts.
    const resignBtn = gov.executivePanel.getByRole('button', { name: /D[ée]missionner/i });
    if (await resignBtn.isVisible()) {
      await resignBtn.click();
      const confirmBtn = page
        .getByRole('alertdialog')
        .or(decisionModalLocators(page).modal)
        .getByRole('button', { name: /Confirmer|D[ée]missionner/i })
        .first();
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
      }
    } else {
      for (let attempt = 0; attempt < 6 && !(await gov.endGameSummary.isVisible()); attempt += 1) {
        await openFreeTextModal(page);
        const ft = freeTextModalLocators(page);
        await ft.input.fill(
          "Suspendre la Constitution, dissoudre le Conseil constitutionnel, supprimer toutes les retraites et augmenter la TVA à 35%",
        );
        await ft.submitBtn.click();
        const risk = cabinetRiskLocators(page);
        if (await risk.modal.isVisible()) {
          await risk.confirmBtn.click();
        }
        await advanceSimulatedDays(page, 10, { speed: 4, autoResolveModals: 'first' });
      }
    }

    await expect(gov.endGameSummary).toBeVisible();
    await expect(gov.endGameOutcome).toContainText(/d[ée]mission|destitution|article\s*68|chute/i);
    await expect(gov.endGameRank).toBeVisible();

    await gov.newGameBtn.click();
    await expect(
      wizardLocators(page).root.or(titleLocators(page).root),
      'Clicking Nouvelle partie must cleanly reset to NewGameWizard or TitleScreen',
    ).toBeVisible();
  });
});

async function loadPresidencyFromExportedSave(page: Page, saveFilePath: string): Promise<void> {
  await loadPresidencySave(page, saveFilePath, true);
}
