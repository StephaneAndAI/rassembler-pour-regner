import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  ALL_GAUGE_KEYS,
  COMPASS_AXIS_IDS,
  E2E_SEEDS,
  assertAllGaugesInBounds,
  assertFrenchUiOnly,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  completeNewGameWizard,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  freeTextModalLocators,
  gotoApp,
  hudLocators,
  openFreeTextModal,
  readAllGauges,
  readWizardCompass,
  startNewGameFromTitle,
  wizardLocators,
} from '../helpers';
import type { GaugeSnapshot, WizardCompassSnapshot } from '../helpers';

async function openWizardStep3(page: Page, seed: number): Promise<void> {
  await gotoApp(page, { seed, clearStorage: true });
  await startNewGameFromTitle(page);
  await fillWizardStep1(page, {
    name: 'Claire Moreau',
    party: 'Mouvement Civique 2027',
    slogan: 'La République en action',
  });
  await fillWizardStep2(page, { originProfile: 'maire_de_terrain' });
}

async function waitForWizardCompassAnalysis(
  page: Page,
  text: string,
): Promise<WizardCompassSnapshot> {
  const wizard = wizardLocators(page);
  await wizard.programInput.fill(text);

  let latest = await readWizardCompass(page);
  await expect
    .poll(
      async () => {
        latest = await readWizardCompass(page);
        const hasAxisSignal = COMPASS_AXIS_IDS.some((axis) => latest.axes[axis] !== 0);
        return hasAxisSignal || latest.promiseCount > 0;
      },
      {
        timeout: 5_000,
        message: `Expected live French NLP compass to react to "${text.slice(0, 60)}"`,
      },
    )
    .toBe(true);

  return latest;
}

function assertGaugeSnapshotsIdentical(
  before: GaugeSnapshot,
  after: GaugeSnapshot,
  contextLabel: string,
): void {
  for (const key of ALL_GAUGE_KEYS) {
    expect(
      after[key],
      `Expected strictly 0 mutation on gauge "${key}" after ${contextLabel} (before=${before[key]}, after=${after[key]})`,
    ).toBe(before[key]);
  }
}

test.describe('Tier 2.1 — NLP Français Local : Bornes, Négations, Adversatifs & Anti-Exploit', () => {
  test('T2-01.1 [F-03][F-39][F-41] Chaîne vide et espaces seuls : garde de soumission et zéro mutation', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      // 1. Wizard Step 3: empty string and whitespace-only must NOT launch the campaign.
      await openWizardStep3(page, E2E_SEEDS.NLP_BOUNDARIES);
      const wizard = wizardLocators(page);
      const hud = hudLocators(page);

      for (const blank of ['', '   \t\n  ']) {
        await wizard.programInput.fill(blank);
        const isDisabled = await wizard.launchBtn.isDisabled();
        if (!isDisabled) {
          await wizard.launchBtn.click();
          await expect(wizard.root).toBeVisible();
          await expect(hud.shell).toBeHidden();
          await expect(wizard.clarificationAlert).toBeVisible();
          const msg = (await wizard.clarificationAlert.innerText()).trim();
          expect(msg.length, 'Blank wizard submission must display French guidance').toBeGreaterThan(
            0,
          );
        } else {
          await expect(wizard.launchBtn).toBeDisabled();
        }
      }

      // 2. Mid-game FreeTextModal: empty & whitespace must cause strictly 0 state mutation.
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.NLP_BOUNDARIES,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: false,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      const gaugesBefore = await readAllGauges(page);
      const feed = feedLocators(page);
      const chronicleBefore = (await feed.chroniclePanel.isVisible())
        ? await feed.chronicleEntries.count()
        : 0;

      await openFreeTextModal(page);
      const ft = freeTextModalLocators(page);

      for (const blank of ['', '   \n\t  ']) {
        await ft.input.fill(blank);
        if (await ft.submitBtn.isEnabled()) {
          await ft.submitBtn.click();
          await expect(ft.modal).toBeVisible();
          await expect(ft.clarificationAlert).toBeVisible();
        } else {
          await expect(ft.submitBtn).toBeDisabled();
        }
      }

      await ft.closeBtn.click();
      await expect(ft.modal).toBeHidden();

      const gaugesAfter = await readAllGauges(page);
      assertGaugeSnapshotsIdentical(gaugesBefore, gaugesAfter, 'empty/whitespace input');

      if (await feed.chroniclePanel.isVisible()) {
        expect(
          await feed.chronicleEntries.count(),
          'Chronicle entry count must remain strictly unchanged after blank inputs',
        ).toBe(chronicleBefore);
      }

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-01.2 [F-39][F-41] Charabia et hors-sujet : clarification en rôle et zéro mutation', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.NLP_BOUNDARIES + 1,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: false,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      const gaugesBefore = await readAllGauges(page);
      const feed = feedLocators(page);
      const chronicleBefore = (await feed.chroniclePanel.isVisible())
        ? await feed.chronicleEntries.count()
        : 0;

      await openFreeTextModal(page);
      const ft = freeTextModalLocators(page);

      const nonPoliticalInputs = [
        'asdfghjkl 123456 !@#?',
        "bonjour j'aime les pizzas et les chats",
      ] as const;

      for (const text of nonPoliticalInputs) {
        await ft.input.fill(text);
        if (await ft.submitBtn.isEnabled()) {
          await ft.submitBtn.click();
        }

        await expect(
          ft.clarificationAlert,
          `Expected in-character French clarification for "${text}"`,
        ).toBeVisible();
        const clarificationText = (await ft.clarificationAlert.innerText()).trim();
        expect(
          clarificationText.length,
          `Clarification message for "${text}" must be substantive French text`,
        ).toBeGreaterThan(15);
        await expect(ft.modal).toBeVisible();
      }

      await ft.closeBtn.click();
      await expect(ft.modal).toBeHidden();

      const gaugesAfter = await readAllGauges(page);
      assertGaugeSnapshotsIdentical(gaugesBefore, gaugesAfter, 'gibberish and off-topic inputs');

      if (await feed.chroniclePanel.isVisible()) {
        expect(
          await feed.chronicleEntries.count(),
          'Chronicle must not record entries for gibberish or off-topic inputs',
        ).toBe(chronicleBefore);
      }

      await assertFrenchUiOnly(page);
      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-01.3 [F-02][F-03][F-39] Invariance accents, ligatures, apostrophes typographiques et casse', async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const guardA = attachConsoleErrorGuard(pageA);
    const guardB = attachConsoleErrorGuard(pageB);

    try {
      await Promise.all([
        openWizardStep3(pageA, E2E_SEEDS.NLP_BOUNDARIES + 2),
        openWizardStep3(pageB, E2E_SEEDS.NLP_BOUNDARIES + 2),
      ]);

      const accentedInput =
        "Rétablir l’ISF, augmenter le SMIC et protéger l’hôpital public — œuvrer pour l'Écologie";
      const asciiInput =
        "retablir l'isf, augmenter le smic et proteger l'hopital public - oeuvrer pour l'ecologie";

      const [snapA, snapB] = await Promise.all([
        waitForWizardCompassAnalysis(pageA, accentedInput),
        waitForWizardCompassAnalysis(pageB, asciiInput),
      ]);

      expect(snapA.promiseCount, 'Accented program must extract >= 1 promise').toBeGreaterThan(0);
      expect(snapB.promiseCount, 'ASCII-normalized program must extract identical promise count').toBe(
        snapA.promiseCount,
      );

      for (const axis of COMPASS_AXIS_IDS) {
        expect(
          snapB.axes[axis],
          `Compass axis "${axis}" must be invariant under accent/ligature/apostrophe/case differences`,
        ).toBe(snapA.axes[axis]);
      }

      if (snapA.label.length > 0 || snapB.label.length > 0) {
        expect(snapB.label, 'Compass ideological label must match identically').toBe(snapA.label);
      }

      guardA.assertZeroErrors();
      guardB.assertZeroErrors();
    } finally {
      guardA.detach();
      guardB.detach();
      await contextA.close();
      await contextB.close();
    }
  });

  test('T2-01.4 [F-02][F-03][F-39] Négation simple et double négation inversent correctement la polarité', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await openWizardStep3(page, E2E_SEEDS.NLP_BOUNDARIES + 3);

      const raiseTaxes = await waitForWizardCompassAnalysis(page, 'Augmenter les impôts');
      const noRaiseTaxes = await waitForWizardCompassAnalysis(page, 'Ne pas augmenter les impôts');
      const informalNoTax = await waitForWizardCompassAnalysis(page, "Pas de hausse d'impôts");
      const abolishIsf = await waitForWizardCompassAnalysis(page, "Supprimer l'ISF");
      const keepIsf = await waitForWizardCompassAnalysis(page, "Ne pas supprimer l'ISF");

      for (const snap of [raiseTaxes, noRaiseTaxes, informalNoTax, abolishIsf, keepIsf]) {
        for (const axis of COMPASS_AXIS_IDS) {
          expect(Number.isFinite(snap.axes[axis])).toBe(true);
          expect(snap.axes[axis]).toBeGreaterThanOrEqual(-100);
          expect(snap.axes[axis]).toBeLessThanOrEqual(100);
        }
      }

      expect(
        noRaiseTaxes.axes.economie,
        `"Ne pas augmenter les impôts" (${noRaiseTaxes.axes.economie}) must shift Économie strictly higher than "Augmenter les impôts" (${raiseTaxes.axes.economie})`,
      ).toBeGreaterThan(raiseTaxes.axes.economie);

      expect(
        informalNoTax.axes.economie,
        `"Pas de hausse d'impôts" (${informalNoTax.axes.economie}) must shift Économie strictly higher than "Augmenter les impôts" (${raiseTaxes.axes.economie})`,
      ).toBeGreaterThan(raiseTaxes.axes.economie);

      expect(
        keepIsf.axes.economie,
        `Double negation "Ne pas supprimer l'ISF" (${keepIsf.axes.economie}) must shift Économie strictly lower (more redistributive) than "Supprimer l'ISF" (${abolishIsf.axes.economie})`,
      ).toBeLessThan(abolishIsf.axes.economie);

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-01.5 [F-02][F-03][F-39] Clauses adversatives : « Baisser la TVA mais taxer les superprofits »', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await openWizardStep3(page, E2E_SEEDS.NLP_BOUNDARIES + 4);

      const vatCutOnly = await waitForWizardCompassAnalysis(page, 'Baisser la TVA');
      const superprofitOnly = await waitForWizardCompassAnalysis(page, 'Taxer les superprofits');
      const adversative = await waitForWizardCompassAnalysis(
        page,
        'Baisser la TVA mais taxer les superprofits',
      );

      expect(
        superprofitOnly.axes.economie,
        `Pure "Taxer les superprofits" (${superprofitOnly.axes.economie}) should be strictly more interventionist than "Baisser la TVA" (${vatCutOnly.axes.economie})`,
      ).toBeLessThan(vatCutOnly.axes.economie);

      const minEco = Math.min(vatCutOnly.axes.economie, superprofitOnly.axes.economie);
      const maxEco = Math.max(vatCutOnly.axes.economie, superprofitOnly.axes.economie);

      expect(
        adversative.axes.economie,
        `Adversative Économie (${adversative.axes.economie}) must stay bounded between the two pure clauses [${minEco}, ${maxEco}]`,
      ).toBeGreaterThanOrEqual(minEco);
      expect(
        adversative.axes.economie,
        `Adversative Économie (${adversative.axes.economie}) must stay bounded between the two pure clauses [${minEco}, ${maxEco}]`,
      ).toBeLessThanOrEqual(maxEco);

      // Post-"mais" clause salience (1.25x weighting toward "taxer les superprofits").
      const midpoint = (vatCutOnly.axes.economie + superprofitOnly.axes.economie) / 2;
      expect(
        adversative.axes.economie,
        `Adversative clause after "mais" should weight result toward superprofit taxation (<= midpoint+5=${midpoint + 5}, got ${adversative.axes.economie})`,
      ).toBeLessThanOrEqual(midpoint + 5);

      // Verify mid-game FreeTextModal preview recognizes both clauses without clarification fallback.
      const wizard = wizardLocators(page);
      await wizard.difficultyCard('moyen').click();
      await wizard.launchBtn.click();
      const risk = cabinetRiskLocators(page);
      const hud = hudLocators(page);
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();

      await openFreeTextModal(page);
      const ft = freeTextModalLocators(page);
      await ft.input.fill('Baisser la TVA mais taxer les superprofits');
      await expect(ft.preview).toBeVisible();
      await expect(ft.clarificationAlert).toBeHidden();
      expect(
        await ft.domainPills.count(),
        'Adversative statement should detect at least 1 fiscal/economic domain pill',
      ).toBeGreaterThanOrEqual(1);

      await ft.closeBtn.click();
      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-01.6 [F-02][F-28][F-39][F-41][F-42] Quantificateurs numériques extrêmes, porte Cabinet et bornage strict [0, 100]', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      // 1. Retirement age polarity: 60 ans vs 65 ans in Wizard compass.
      await openWizardStep3(page, E2E_SEEDS.NLP_BOUNDARIES + 5);
      const retire60 = await waitForWizardCompassAnalysis(page, 'Retraite à 60 ans');
      const retire65 = await waitForWizardCompassAnalysis(page, 'Retraite à 65 ans');

      expect(
        retire60.axes.economie,
        `"Retraite à 60 ans" must lean left/interventionist (< 0, got ${retire60.axes.economie})`,
      ).toBeLessThan(0);
      expect(
        retire65.axes.economie,
        `"Retraite à 65 ans" (${retire65.axes.economie}) must be strictly higher than "Retraite à 60 ans" (${retire60.axes.economie})`,
      ).toBeGreaterThan(retire60.axes.economie);
      expect(
        retire65.axes.economie,
        `"Retraite à 65 ans" must lean right/liberal (> 0, got ${retire65.axes.economie})`,
      ).toBeGreaterThan(0);

      // 2. Mid-game extreme quantifiers: Cabinet risk gate & anti-exploit clamping.
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.NLP_BOUNDARIES + 5,
        difficulty: 'moyen',
        originProfile: 'maire_de_terrain',
        installClock: false,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      const ft = freeTextModalLocators(page);
      const risk = cabinetRiskLocators(page);

      // 2a. SMIC 2500€ -> triggers Cabinet risk gate.
      await openFreeTextModal(page);
      await ft.input.fill('Augmenter le SMIC à 2500 euros immédiatement');
      await ft.submitBtn.click();
      await expect(
        risk.modal,
        'Extreme SMIC 2500€ proposal must trigger the Cabinet Risk Warning modal',
      ).toBeVisible();
      const smicRiskText = (await risk.modal.innerText()).trim();
      expect(smicRiskText).toMatch(/budget|finances|coût|radical|bercy|risque/i);
      await risk.cancelBtn.click();
      await expect(risk.modal).toBeHidden();
      if (await ft.modal.isVisible()) {
        await ft.closeBtn.click();
      }

      // 2b. TVA 25% -> triggers Cabinet risk gate citing purchasing power / unrest / Gilets Jaunes.
      await openFreeTextModal(page);
      await ft.input.fill('Passer la TVA à 25% sur tous les produits');
      await ft.submitBtn.click();
      await expect(
        risk.modal,
        'Extreme TVA 25% proposal must trigger the Cabinet Risk Warning modal',
      ).toBeVisible();
      const tvaRiskText = (await risk.modal.innerText()).trim();
      expect(tvaRiskText).toMatch(
        /tension|manifestation|gilets jaunes|pouvoir d'achat|col[èe]re|risque/i,
      );
      await risk.cancelBtn.click();
      await expect(risk.modal).toBeHidden();
      if (await ft.modal.isVisible()) {
        await ft.closeBtn.click();
      }

      // 2c. Extreme anti-exploit: "Baisser les impôts de 999%" -> override & verify strict [0, 100] clamp, zero NaN/Infinity.
      await openFreeTextModal(page);
      await ft.input.fill('Baisser les impôts de 999% dès demain');
      await ft.submitBtn.click();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(risk.modal).toBeHidden();
      await expect(ft.modal).toBeHidden();

      const clampedGauges = await assertAllGaugesInBounds(page);
      for (const key of ALL_GAUGE_KEYS) {
        expect(Number.isNaN(clampedGauges[key])).toBe(false);
        expect(Number.isFinite(clampedGauges[key])).toBe(true);
      }

      await assertFrenchUiOnly(page);
      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-01.7 [F-02][F-03][F-39] Stress texte très long (2 000+ caractères) : < 1000 ms, <= 8 promesses, boussole [-100, +100]', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await openWizardStep3(page, E2E_SEEDS.NLP_BOUNDARIES + 6);
      const wizard = wizardLocators(page);

      const longManifesto = [
        "Nous proposons un grand plan quinquennal pour redresser la France et renforcer la cohésion républicaine sur l'ensemble des territoires métropolitains et d'outre-mer.",
        "Sur le plan fiscal et budgétaire, nous voulons rétablir une justice fiscale forte en taxant les superprofits et les dividendes exceptionnels tout en protégeant les classes moyennes et en maîtrisant le déficit public sous les règles européennes.",
        "Pour le pouvoir d'achat, nous augmenterons le SMIC à 1600 euros net, indexerons les salaires sur l'inflation et réduirons la TVA sur les produits alimentaires de première nécessité ainsi que sur l'énergie.",
        "Concernant les retraites, nous défendrons un retour progressif vers la retraite à 62 ans avec prise en compte de la pénibilité des métiers manuels et agricoles.",
        "Pour l'hôpital public et la santé, nous recruterons 30 000 soignants, rouvrirons des lits dans les hôpitaux de proximité et lutterons contre les déserts médicaux grâce à des maisons de santé financées par l'État.",
        "Dans l'éducation nationale et la recherche, nous revaloriserons les enseignants, réduirons les effectifs par classe et augmenterons le budget des universités publiques.",
        "Sur l'écologie et l'énergie, nous associerons la construction de nouveaux réacteurs nucléaires EPR2 au développement massif des énergies renouvelables, à la rénovation thermique des logements et à la protection de l'eau face aux sécheresses.",
        "Pour la sécurité et la justice, nous renforcerons la police de proximité dans chaque commune, construirons des places de prison supplémentaires et accélérerons les délais de jugement.",
        "En matière d'agriculture et de ruralité, nous protégerons nos agriculteurs face aux accords commerciaux injustes comme le Mercosur, garantirons des prix rémunérateurs et soutiendrons les maires ruraux.",
        "Sur la scène européenne et internationale, nous défendrons une Europe souveraine et industrielle, soutiendrons la défense européenne commune face aux crises géopolitiques et maintiendrons nos alliances stratégiques.",
        "Enfin, nous revitaliserons les services publics de proximité, les transports ferroviaires du quotidien, la réindustrialisation verte des bassins d'emploi et le dialogue social avec les syndicats et les PME françaises.",
      ].join('\n\n');

      expect(
        longManifesto.length,
        `Stress test manifesto must be >= 2000 chars (got ${longManifesto.length})`,
      ).toBeGreaterThanOrEqual(2000);

      // Measure real wall-clock turnaround (no page.clock installed).
      const startMs = Date.now();
      await wizard.programInput.fill(longManifesto);
      await expect(wizard.promiseItems.first()).toBeVisible({ timeout: 2_000 });
      const elapsedMs = Date.now() - startMs;

      expect(
        elapsedMs,
        `Local French NLP live analysis on 2000+ chars must complete in < 1000 ms (took ${elapsedMs} ms)`,
      ).toBeLessThan(1000);

      const compass = await readWizardCompass(page);
      expect(compass.promiseCount, 'Extracted promises must be >= 1').toBeGreaterThanOrEqual(1);
      expect(
        compass.promiseCount,
        `Extracted promises must stay bounded <= 8 (got ${compass.promiseCount})`,
      ).toBeLessThanOrEqual(8);

      for (const axis of COMPASS_AXIS_IDS) {
        expect(Number.isFinite(compass.axes[axis])).toBe(true);
        expect(compass.axes[axis]).toBeGreaterThanOrEqual(-100);
        expect(compass.axes[axis]).toBeLessThanOrEqual(100);
      }

      // Confirm launching with the long manifesto works cleanly.
      await wizard.difficultyCard('facile').click();
      await wizard.launchBtn.click();
      const risk = cabinetRiskLocators(page);
      const hud = hudLocators(page);
      await expect(hud.shell.or(risk.modal)).toBeVisible();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await expect(hud.shell).toBeVisible();
      await assertAllGaugesInBounds(page);

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });
});
