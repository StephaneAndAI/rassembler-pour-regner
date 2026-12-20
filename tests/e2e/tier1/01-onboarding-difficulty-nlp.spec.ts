import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  COMPASS_AXIS_IDS,
  E2E_SEEDS,
  advanceSimulatedDays,
  assertNoRealPoliticianNamesVisible,
  attachConsoleErrorGuard,
  attachNetworkAudit,
  cabinetRiskLocators,
  campaignLocators,
  closeSettingsModal,
  completeNewGameWizard,
  decisionModalLocators,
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
  openNewsFeed,
  openSettingsModal,
  readAllGauges,
  readGauge,
  readWizardCompass,
  setPersonNameMode,
  settingsLocators,
  startNewGameFromTitle,
  switchMapScale,
  titleLocators,
  wizardLocators,
} from '../helpers';
import type { ConsoleGuardHandle, DifficultyId, OriginProfileId } from '../helpers';

const DIFFICULTIES: readonly DifficultyId[] = ['facile', 'moyen', 'difficile', 'extreme'];
const ORIGINS: readonly OriginProfileId[] = [
  'maire_de_terrain',
  'ex_ministre',
  'outsider_mediatique',
  'chef_entreprise_syndicaliste',
];

async function readParrainagesCount(page: Page): Promise<number> {
  await openCampaignDrawer(page);
  const camp = campaignLocators(page);
  await expect(camp.parrainagesTracker).toBeVisible();
  const attr =
    (await camp.parrainagesTracker.getAttribute('data-total')) ??
    (await camp.parrainagesTotal.getAttribute('data-total'));
  if (attr !== null) {
    const parsed = Number.parseInt(attr, 10);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  const text = await camp.parrainagesTotal.innerText();
  const match = text.match(/(\d+)/);
  return match?.[1] ? Number.parseInt(match[1], 10) : 0;
}

async function readPlayerPollPercent(page: Page): Promise<number> {
  const camp = campaignLocators(page);
  if (!(await camp.pollsPlayerRow.isVisible())) {
    await openCampaignDrawer(page);
  }
  await expect(camp.pollsPlayerRow).toBeVisible();
  const text = await camp.pollsPlayerRow.innerText();
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*%/);
  expect(match, `Expected percentage in polls-player-row, got "${text}"`).not.toBeNull();
  return Number.parseFloat((match?.[1] ?? '0').replace(',', '.'));
}

test.describe('Tier 1 — Spec 01 : Onboarding, Difficultés, Registre & NLP Français', () => {
  let consoleGuard: ConsoleGuardHandle;

  test.beforeEach(async ({ page }) => {
    consoleGuard = attachConsoleErrorGuard(page);
  });

  test.afterEach(async () => {
    consoleGuard.assertZeroErrors();
    consoleGuard.detach();
  });

  test('T1-01.1 [F-01] Création du profil candidat omniscient en 3 étapes (< 1 min)', async ({
    page,
  }) => {
    await gotoApp(page, { seed: E2E_SEEDS.ONBOARDING, clearStorage: true });

    const title = titleLocators(page);
    await expect(title.root).toBeVisible();
    await expect(title.root).toContainText(/Rassembler pour R[ée]gner/i);
    await expect(title.newGameBtn).toBeVisible();

    await startNewGameFromTitle(page);
    const wizard = wizardLocators(page);
    await expect(wizard.stepIndicator).toHaveAttribute('data-step', '1');

    const colorChoice = page.locator('[data-testid^="wizard-color-"]').first();
    if (await colorChoice.isVisible()) {
      await colorChoice.click();
    }
    const emblemChoice = page.locator('[data-testid^="wizard-emblem-"]').first();
    if (await emblemChoice.isVisible()) {
      await emblemChoice.click();
    }

    await fillWizardStep1(page, {
      name: 'Claire Moreau',
      party: 'Mouvement Civique 2027',
      slogan: 'La République en action',
    });

    await expect(wizard.stepIndicator).toHaveAttribute('data-step', '2');
    await fillWizardStep2(page, { originProfile: 'maire_de_terrain' });

    await expect(wizard.stepIndicator).toHaveAttribute('data-step', '3');
    await fillWizardStep3(page, {
      programText:
        "Moderniser l'hôpital public, défendre nos maires ruraux, protéger le pouvoir d'achat et investir dans le nucléaire.",
      difficulty: 'moyen',
    });

    await wizard.launchBtn.click();
    const risk = cabinetRiskLocators(page);
    const hud = hudLocators(page);
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }

    await expect(hud.shell).toBeVisible();
    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');
    await expect(hud.playerName).toContainText('Claire Moreau');
    await expect(hud.date).toHaveAttribute('data-date-iso', '2027-01-04');
    await expect(hud.date).toContainText(/4 janvier 2027/i);
    await expect(hud.phaseBadge).toContainText(/Campagne/i);
  });

  test('T1-01.2 [F-02][F-03][F-39] Boussole politique 5 axes en direct & extraction de promesses par le NLP français local', async ({
    page,
  }) => {
    const netAudit = attachNetworkAudit(page);
    try {
      await gotoApp(page, { seed: E2E_SEEDS.ONBOARDING, clearStorage: true });
      await startNewGameFromTitle(page);
      await fillWizardStep1(page, {
        name: 'Camille Laurent',
        party: 'Avenir Commun',
        slogan: 'Un cap clair',
      });
      await fillWizardStep2(page, {});

      const wizard = wizardLocators(page);
      await expect(wizard.stepIndicator).toHaveAttribute('data-step', '3');

      const leftEcoProgram =
        "Augmenter le SMIC à 1600 euros, rétablir l'ISF, retraite à 60 ans, investir dans l'hôpital public et accélérer la planification écologique";
      const t0 = Date.now();
      await wizard.programInput.fill(leftEcoProgram);

      await expect
        .poll(async () => (await readWizardCompass(page)).promiseCount, { timeout: 3_000 })
        .toBeGreaterThanOrEqual(3);
      const turnaroundMs = Date.now() - t0;

      const leftSnap = await readWizardCompass(page);
      for (const axis of COMPASS_AXIS_IDS) {
        await expect(wizard.compassAxis(axis)).toBeVisible();
        expect(leftSnap.axes[axis]).toBeGreaterThanOrEqual(-100);
        expect(leftSnap.axes[axis]).toBeLessThanOrEqual(100);
      }
      expect(leftSnap.axes.economie, 'Left program should yield economie < 0').toBeLessThan(0);
      expect(leftSnap.axes.ecologie, 'Ecological program should yield ecologie > 0').toBeGreaterThan(
        0,
      );
      expect(leftSnap.promiseCount).toBeGreaterThanOrEqual(3);
      expect(leftSnap.promiseCount).toBeLessThanOrEqual(8);
      expect(turnaroundMs, `Local NLP live UI update took ${turnaroundMs}ms`).toBeLessThan(1500);

      const rightProgram =
        'Baisser massivement les impôts et la dépense publique, fermer les frontières, construire des prisons et relancer le nucléaire EPR';
      await wizard.programInput.fill(rightProgram);

      await expect
        .poll(async () => (await readWizardCompass(page)).axes.economie, { timeout: 3_000 })
        .toBeGreaterThan(0);
      const rightSnap = await readWizardCompass(page);

      expect(rightSnap.axes.economie).toBeGreaterThan(leftSnap.axes.economie);
      expect(rightSnap.axes.autorite, 'Sovereignist/security program should yield autorite > 0').toBeGreaterThan(
        0,
      );

      netAudit.assertZeroExternalRequests();
    } finally {
      netAudit.detach();
    }
  });

  test("T1-01.3 [F-04] Profil d'origine facultatif & presets rapides", async ({ page, browser }) => {
    await gotoApp(page, { seed: E2E_SEEDS.ONBOARDING, clearStorage: true });
    await startNewGameFromTitle(page);
    await fillWizardStep1(page, {
      name: 'Hélène Vidal',
      party: 'Territoires Unis',
      slogan: 'Proche des maires',
    });

    const wizard = wizardLocators(page);
    await expect(wizard.stepIndicator).toHaveAttribute('data-step', '2');

    for (const origin of ORIGINS) {
      const card = wizard.originCard(origin);
      await expect(card).toBeVisible();
      expect((await card.innerText()).trim().length).toBeGreaterThan(10);
    }

    await fillWizardStep2(page, { originProfile: 'maire_de_terrain' });
    await fillWizardStep3(page, { difficulty: 'moyen' });
    await wizard.launchBtn.click();
    const hud = hudLocators(page);
    await expect(hud.shell).toBeVisible();
    const maireParrainages = await readParrainagesCount(page);

    // Session B: Outsider médiatique on identical seed & difficulty
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    const guardB = attachConsoleErrorGuard(pageB);
    try {
      await completeNewGameWizard(pageB, {
        seed: E2E_SEEDS.ONBOARDING,
        originProfile: 'outsider_mediatique',
        difficulty: 'moyen',
        installClock: false,
        clearStorage: true,
      });
      const outsiderParrainages = await readParrainagesCount(pageB);
      expect(
        maireParrainages,
        `Maire de terrain (${maireParrainages}) must start with more parrainages than Outsider médiatique (${outsiderParrainages})`,
      ).toBeGreaterThan(outsiderParrainages);
      guardB.assertZeroErrors();
    } finally {
      guardB.detach();
      await ctxB.close();
    }

    // Session C: Optional origin skipped + quick preset
    const ctxC = await browser.newContext();
    const pageC = await ctxC.newPage();
    const guardC = attachConsoleErrorGuard(pageC);
    try {
      await gotoApp(pageC, { seed: E2E_SEEDS.ONBOARDING, clearStorage: true });
      await startNewGameFromTitle(pageC);
      await fillWizardStep1(pageC, {
        name: 'Julien Mercier',
        party: 'Mouvement Libre',
        slogan: 'Sans étiquette',
      });
      const wizardC = wizardLocators(pageC);
      const firstPreset = wizardC.presetCard().first();
      await expect(firstPreset).toBeVisible();
      await firstPreset.click();
      await wizardC.nextBtn.click();
      await expect(wizardC.stepIndicator).toHaveAttribute('data-step', '3');

      const presetProgram = await wizardC.programInput.inputValue();
      expect(presetProgram.trim().length, 'Quick preset must populate program text').toBeGreaterThan(
        20,
      );
      const compassC = await readWizardCompass(pageC);
      expect(compassC.promiseCount).toBeGreaterThanOrEqual(3);

      await wizardC.difficultyCard('facile').click();
      await wizardC.launchBtn.click();
      const riskC = cabinetRiskLocators(pageC);
      const hudC = hudLocators(pageC);
      await expect(hudC.shell.or(riskC.modal)).toBeVisible();
      if (await riskC.modal.isVisible()) {
        await riskC.confirmBtn.click();
      }
      await expect(hudC.shell).toBeVisible();
      guardC.assertZeroErrors();
    } finally {
      guardC.detach();
      await ctxC.close();
    }
  });

  test('T1-01.4 [F-05][F-06] 4 modes de difficulté & aides graduées mécaniques', async ({
    page,
    browser,
  }) => {
    await gotoApp(page, { seed: E2E_SEEDS.ONBOARDING, clearStorage: true });
    await startNewGameFromTitle(page);
    await fillWizardStep1(page, {
      name: 'Claire Moreau',
      party: 'Cap 2027',
      slogan: 'Clarté',
    });
    await fillWizardStep2(page, {});

    const wizard = wizardLocators(page);
    const difficultyDescriptions = new Set<string>();
    for (const diff of DIFFICULTIES) {
      const card = wizard.difficultyCard(diff);
      await expect(card).toBeVisible();
      difficultyDescriptions.add((await card.innerText()).trim());
    }
    expect(difficultyDescriptions.size).toBe(4);

    // Session A: Facile
    await fillWizardStep3(page, { difficulty: 'facile' });
    await wizard.launchBtn.click();
    await expect(hudLocators(page).shell).toBeVisible();

    const facileParrainages = await readParrainagesCount(page);
    const facilePoll = await readPlayerPollPercent(page);

    // Trigger a guided campaign encounter in Facile to inspect exact numeric delta previews
    const campA = campaignLocators(page);
    await openCampaignDrawer(page);
    await campA.radioBtn.click();
    if (await campA.actionSubmitBtn.isVisible()) {
      await campA.actionSubmitBtn.click();
    }
    const decA = decisionModalLocators(page);
    await expect(decA.modal).toBeVisible();
    const facilePreviewCount = await decA.choiceDeltaPreviews.count();
    expect(facilePreviewCount, 'Facile must display delta previews on guided choices').toBeGreaterThan(
      0,
    );
    const facilePreviewText = await decA.choiceDeltaPreviews.first().innerText();
    expect(facilePreviewText).toMatch(/[+-]\s*\d+/);

    // Session B: Extrême
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    const guardB = attachConsoleErrorGuard(pageB);
    try {
      await completeNewGameWizard(pageB, {
        seed: E2E_SEEDS.ONBOARDING,
        name: 'Claire Moreau',
        party: 'Cap 2027',
        slogan: 'Clarté',
        difficulty: 'extreme',
        installClock: false,
        clearStorage: true,
      });

      const extremeParrainages = await readParrainagesCount(pageB);
      const extremePoll = await readPlayerPollPercent(pageB);

      expect(facileParrainages).toBeGreaterThan(extremeParrainages);
      expect(facilePoll).toBeGreaterThan(extremePoll);

      const campB = campaignLocators(pageB);
      await openCampaignDrawer(pageB);
      await campB.radioBtn.click();
      if (await campB.actionSubmitBtn.isVisible()) {
        await campB.actionSubmitBtn.click();
      }
      const decB = decisionModalLocators(pageB);
      await expect(decB.modal).toBeVisible();
      const extremePreviews = await decB.choiceDeltaPreviews.allInnerTexts();
      for (const txt of extremePreviews) {
        expect(
          txt,
          `Extrême difficulty must hide exact numeric deltas, found "${txt}"`,
        ).not.toMatch(/[+-]\s*\d+/);
      }
      guardB.assertZeroErrors();
    } finally {
      guardB.detach();
      await ctxB.close();
    }
  });

  test('T1-01.5 [F-07] Affichage & verrouillage strict du tirage pandémie par difficulté', async ({
    page,
    browser,
  }) => {
    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.ONBOARDING, clearStorage: true });
    await startNewGameFromTitle(page);
    await fillWizardStep1(page, {});
    await fillWizardStep2(page, {});

    const wizard = wizardLocators(page);
    await expect(wizard.difficultyPandemicBadge('facile')).toContainText(
      /0\s*%|d[ée]sactiv|aucune/i,
    );
    await expect(wizard.difficultyPandemicBadge('moyen')).toContainText(
      /0\s*%|d[ée]sactiv|aucune/i,
    );
    await expect(wizard.difficultyPandemicBadge('difficile')).toContainText(
      /20\s*%|1\s*chance\s*sur\s*5|rare/i,
    );
    await expect(wizard.difficultyPandemicBadge('extreme')).toContainText(
      /20\s*%|1\s*chance\s*sur\s*5|rare/i,
    );

    // Run Facile for 60 simulated days and confirm zero pandemic triggers
    await fillWizardStep3(page, { difficulty: 'facile' });
    await wizard.launchBtn.click();
    await expect(hudLocators(page).shell).toBeVisible();

    await advanceSimulatedDays(page, 60, { speed: 4, autoResolveModals: 'first' });
    await switchMapScale(page, 'national');
    expect(await mapLocators(page).hazardOverlay('pandemic').count()).toBe(0);
    await openNewsFeed(page);
    expect(await feedLocators(page).newsPanel.innerText()).not.toMatch(/pand[ée]mie/i);

    // Run Moyen in a separate context for 60 simulated days
    const ctxM = await browser.newContext();
    const pageM = await ctxM.newPage();
    const guardM = attachConsoleErrorGuard(pageM);
    try {
      await completeNewGameWizard(pageM, {
        seed: E2E_SEEDS.ONBOARDING + 1,
        difficulty: 'moyen',
        installClock: true,
        clearStorage: true,
      });
      await advanceSimulatedDays(pageM, 60, { speed: 4, autoResolveModals: 'first' });
      await switchMapScale(pageM, 'national');
      expect(await mapLocators(pageM).hazardOverlay('pandemic').count()).toBe(0);
      await openNewsFeed(pageM);
      expect(await feedLocators(pageM).newsPanel.innerText()).not.toMatch(/pand[ée]mie/i);
      guardM.assertZeroErrors();
    } finally {
      guardM.detach();
      await ctxM.close();
    }
  });

  test("T1-01.6 [F-08] Registre centralisé des personnalités — bascule 'real' ↔ 'fictional_safe'", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.ONBOARDING,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const camp = campaignLocators(page);
    if (!(await camp.pollsPanel.isVisible())) {
      await openCampaignDrawer(page);
    }
    await expect(camp.pollsPanel).toBeVisible();

    const realPollsText = await camp.pollsPanel.innerText();
    expect(realPollsText).toContain('Marine Le Pen');
    expect(realPollsText).toContain('Jean-Luc Mélenchon');
    expect(realPollsText).toContain('David Lisnard');
    expect(realPollsText).toContain('Raphaël Glucksmann');
    expect(realPollsText).toContain('Édouard Philippe');

    const candidateCountBefore = await camp.pollsCandidateRows.count();
    expect(candidateCountBefore).toBeGreaterThanOrEqual(13);

    await setPersonNameMode(page, 'fictional_safe');

    // Audit visible DOM across the entire active view for ZERO real politician leaks
    await assertNoRealPoliticianNamesVisible(page);
    expect(await camp.pollsCandidateRows.count()).toBe(candidateCountBefore);

    // Switch back to real names and confirm immediate restoration
    await setPersonNameMode(page, 'real');
    const restoredText = await camp.pollsPanel.innerText();
    expect(restoredText).toContain('Marine Le Pen');
    expect(restoredText).toContain('Jean-Luc Mélenchon');
  });

  test("T1-01.7 [F-03][F-39][F-42] Porte d'avertissement Cabinet (5 classes de risques : radicalité, contradiction, budget, constitution, ligne rouge)", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.ONBOARDING,
      difficulty: 'moyen',
      installClock: false,
      clearStorage: true,
    });

    const gaugesBefore = await readAllGauges(page);
    const feed = feedLocators(page);
    const chronicleBefore = await feed.chronicleEntries.count();

    const radicalDraft =
      "Sortir immédiatement de l'Union européenne, quitter l'OTAN, suspendre la Constitution et interdire toutes les grèves";

    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    const risk = cabinetRiskLocators(page);

    await ft.input.fill(radicalDraft);
    await ft.submitBtn.click();

    await expect(risk.modal).toBeVisible();
    await expect(risk.modal).toHaveAttribute('role', 'dialog');
    await expect(risk.speaker).toBeVisible();
    await expect(risk.message).toContainText(/s[ûu]r|risqu|alerte|avertissement/i);
    await expect(risk.risksList).toBeVisible();
    expect((await risk.risksList.innerText()).trim().length).toBeGreaterThan(15);

    // 1. Reformuler keeps draft text intact and mutates nothing
    await risk.reformulateBtn.click();
    await expect(risk.modal).toBeHidden();
    await expect(ft.modal).toBeVisible();
    expect(await ft.input.inputValue()).toBe(radicalDraft);

    // 2. Annuler aborts with zero mutation
    await ft.submitBtn.click();
    await expect(risk.modal).toBeVisible();
    await risk.cancelBtn.click();
    await expect(risk.modal).toBeHidden();
    if (await ft.modal.isVisible()) {
      await ft.closeBtn.click();
    }

    const gaugesAfterCancel = await readAllGauges(page);
    expect(gaugesAfterCancel.unionEuropeenne).toBe(gaugesBefore.unionEuropeenne);
    expect(gaugesAfterCancel.tensionSociale).toBe(gaugesBefore.tensionSociale);
    expect(await feed.chronicleEntries.count()).toBe(chronicleBefore);

    // 3. Confirmer malgré les risques commits and mutates state + chronicle
    await openFreeTextModal(page);
    await ft.input.fill(radicalDraft);
    await ft.submitBtn.click();
    await expect(risk.modal).toBeVisible();
    await risk.confirmBtn.click();
    await expect(risk.modal).toBeHidden();
    await expect(ft.modal).toBeHidden();

    const gaugesAfterConfirm = await readAllGauges(page);
    const mutated =
      gaugesAfterConfirm.unionEuropeenne !== gaugesBefore.unionEuropeenne ||
      gaugesAfterConfirm.tensionSociale !== gaugesBefore.tensionSociale ||
      gaugesAfterConfirm.credibilite !== gaugesBefore.credibilite;
    expect(mutated, 'Confirming radical free-text must mutate at least one target gauge').toBe(
      true,
    );
    expect(await feed.chronicleEntries.count()).toBeGreaterThan(chronicleBefore);

    // 4. Budget-incoherence risk check (Bercy)
    await openFreeTextModal(page);
    await ft.input.fill(
      'Supprimer tous les impôts et la TVA tout en doublant le SMIC à 2500 euros et en triplant les budgets',
    );
    await ft.submitBtn.click();
    await expect(risk.modal).toBeVisible();
    const budgetBadgeVisible = await risk.categoryBadge('BUDGET_INCOHERENCE').isVisible();
    const riskText = await risk.modal.innerText();
    expect(
      budgetBadgeVisible || /budget|bercy|d[ée]ficit|finances/i.test(riskText),
      `Expected Bercy/budget incoherence warning, got "${riskText}"`,
    ).toBe(true);
    await risk.cancelBtn.click();
  });

  test('T1-01.8 [F-40] Connecteur LLM/IA optionnel dans Réglages & repli automatique sur NLP local', async ({
    page,
  }) => {
    // Allow expected browser network error log for the intentionally unreachable loopback endpoint,
    // while strictly enforcing zero uncaught pageError exceptions.
    consoleGuard.detach();
    const fallbackGuard = attachConsoleErrorGuard(page, {
      allowPatterns: [/127\.0\.0\.1:1|ERR_CONNECTION_REFUSED|Failed to fetch|Failed to load resource/i],
    });

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.ONBOARDING,
        difficulty: 'facile',
        installClock: false,
        clearStorage: true,
      });

      await openSettingsModal(page);
      const settings = settingsLocators(page);
      await expect(settings.llmEngineBadge).toContainText(/local/i);
      await expect(settings.llmToggle).toBeVisible();

      if (!(await settings.llmToggle.isChecked())) {
        await settings.llmToggle.click();
      }
      await settings.llmEndpoint.fill('http://127.0.0.1:1/mock-offline-llm');
      if (await settings.llmTimeout.isVisible()) {
        await settings.llmTimeout.fill('1000');
      }
      await closeSettingsModal(page);

      const santeBefore = await readGauge(page, 'sante');
      await openFreeTextModal(page);
      const ft = freeTextModalLocators(page);
      await ft.input.fill("Investir dans l'hôpital public et recruter des soignants");

      await expect
        .poll(async () => await ft.domainPills.count(), { timeout: 5_000 })
        .toBeGreaterThan(0);

      await ft.submitBtn.click();
      const risk = cabinetRiskLocators(page);
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(ft.modal).toBeHidden({ timeout: 6_000 });

      const santeAfter = await readGauge(page, 'sante');
      expect(
        santeAfter,
        'Automatic local NLP fallback should apply positive health policy delta',
      ).toBeGreaterThanOrEqual(santeBefore);
      expect(fallbackGuard.pageErrors).toEqual([]);
    } finally {
      fallbackGuard.assertZeroErrors();
      fallbackGuard.detach();
      consoleGuard = attachConsoleErrorGuard(page);
    }
  });
});
