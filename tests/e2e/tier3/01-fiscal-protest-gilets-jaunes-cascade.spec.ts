import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  completeNewGameWizard,
  decisionModalLocators,
  feedLocators,
  freeTextModalLocators,
  governanceLocators,
  mapLocators,
  openFreeTextModal,
  openGovernanceTab,
  openNewsFeed,
  openParisHub,
  playCampaignToPresidency,
  readAllGauges,
  switchMapScale,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

const GILETS_JAUNES_PATTERN =
  /gilets?\s+jaunes?|manifestations?\s+nationales?|ronds?-points?|mobilisation\s+nationale|col[èe]re\s+fiscale/i;
const FISCAL_CAUSE_PATTERN = /imp[ôo]ts?|tva|fiscal|bercy|taxe|pr[ée]l[èe]vement|hausse/i;

async function hasProtestOrGiletsJaunesSignal(page: Page): Promise<boolean> {
  const map = mapLocators(page);
  const feed = feedLocators(page);

  const giletsCount = await map.hazardOverlay('gilets_jaunes').count();
  const protestCount = await map.hazardOverlay('protest').count();
  if (giletsCount > 0 || protestCount > 0) {
    return true;
  }

  if (await feed.newsPanel.isVisible()) {
    const newsText = await feed.newsPanel.innerText();
    if (GILETS_JAUNES_PATTERN.test(newsText)) {
      return true;
    }
  }

  if (await feed.chroniclePanel.isVisible()) {
    const chronicleText = await feed.chroniclePanel.innerText();
    if (GILETS_JAUNES_PATTERN.test(chronicleText)) {
      return true;
    }
  }

  return false;
}

async function resolveWithoutRepealingTax(
  page: Page,
  info: ModalInterruptInfo,
): Promise<'continue' | 'stop'> {
  if (info.kind === 'endgame') {
    return 'stop';
  }

  if (info.kind === 'cabinet_risk') {
    await cabinetRiskLocators(page).confirmBtn.click();
    return 'continue';
  }

  if (info.kind === 'decision') {
    const dec = decisionModalLocators(page);
    const modalText = await dec.modal.innerText();

    // Pick a firm choice that does not immediately cancel/repeal the tax hike.
    const count = await dec.choices.count();
    let selectedIndex = 0;
    for (let i = 0; i < count; i += 1) {
      const choiceText = await dec.choiceByIndex(i).innerText();
      if (!/abroger|annuler\s+la\s+hausse|retirer\s+la\s+taxe|recule/i.test(choiceText)) {
        selectedIndex = i;
        break;
      }
    }
    await dec.choiceByIndex(selectedIndex).click();

    if (GILETS_JAUNES_PATTERN.test(modalText)) {
      return 'stop';
    }
    return 'continue';
  }

  return 'continue';
}

async function assertFullFiscalProtestCascadeSurfaces(page: Page): Promise<void> {
  const map = mapLocators(page);
  const feed = feedLocators(page);

  // 1. National France SVG map must show active Gilets Jaunes / protest hazard overlay.
  await switchMapScale(page, 'national');
  const unrestLens = map.lensBtn('unrest');
  if (await unrestLens.isVisible()) {
    await unrestLens.click();
  }

  const protestOverlay = map
    .hazardOverlay('gilets_jaunes')
    .or(map.hazardOverlay('protest'));
  await expect(protestOverlay.first()).toBeVisible();
  expect(
    await protestOverlay.count(),
    'France SVG map must render at least one Gilets Jaunes / protest hazard marker',
  ).toBeGreaterThanOrEqual(1);

  const box = await protestOverlay.first().boundingBox();
  expect(box, 'Protest hazard marker must have a rendered SVG bounding box').not.toBeNull();
  expect(box?.width ?? 0).toBeGreaterThan(0);
  expect(box?.height ?? 0).toBeGreaterThan(0);

  // 2. Satirical Press ("Le Volatile Déchaîné") must publish a reactive front page.
  await openNewsFeed(page);
  await expect(feed.satiricalCards.first()).toBeVisible();
  const mastheadText = await feed.satiricalMastheads.first().innerText();
  expect(mastheadText).toMatch(/Le Volatile D[ée]cha[îi]n[ée]/i);

  const satiricalCount = await feed.satiricalCards.count();
  let matchingHeadlineFound = false;
  for (let i = 0; i < satiricalCount; i += 1) {
    const cardText = await feed.satiricalCards.nth(i).innerText();
    if (GILETS_JAUNES_PATTERN.test(cardText) || FISCAL_CAUSE_PATTERN.test(cardText)) {
      matchingHeadlineFound = true;
      break;
    }
  }
  expect(
    matchingHeadlineFound,
    'Le Volatile Déchaîné must reference the fiscal anger, tax hike, or Gilets Jaunes',
  ).toBe(true);

  // 3. Causal Chronicle must trace the protest/Gilets Jaunes back to the tax decision.
  await expect(feed.chroniclePanel).toBeVisible();
  const chronicleText = await feed.chroniclePanel.innerText();
  expect(
    chronicleText,
    'Chronicle must record the national protests / Gilets Jaunes cascade',
  ).toMatch(GILETS_JAUNES_PATTERN);

  const causedByCount = await feed.chronicleCausedBy.count();
  let causalAttributionFound = false;
  for (let i = 0; i < causedByCount; i += 1) {
    const attrText = await feed.chronicleCausedBy.nth(i).innerText();
    if (/D[ée]clench[ée] par/i.test(attrText) && FISCAL_CAUSE_PATTERN.test(attrText)) {
      causalAttributionFound = true;
      break;
    }
  }

  if (!causalAttributionFound) {
    const entriesCount = await feed.chronicleEntries.count();
    for (let i = 0; i < entriesCount; i += 1) {
      const entryText = await feed.chronicleEntries.nth(i).innerText();
      if (/D[ée]clench[ée] par/i.test(entryText) && FISCAL_CAUSE_PATTERN.test(entryText)) {
        causalAttributionFound = true;
        break;
      }
    }
  }

  expect(
    causalAttributionFound,
    'Chronicle must display a "Déclenché par..." causal attribution linking back to the tax hike',
  ).toBe(true);
}

test.describe('Tier 3.1 — Cascade Fiscale → Manifestations & Retour des Gilets Jaunes', () => {
  test('3.1A — Hausse d’impôts via Bercy → couplage jauges → Gilets Jaunes sur carte France, Presse satirique & Chronique causale', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await playCampaignToPresidency(page, {
      seed: E2E_SEEDS.FISCAL_CASCADE,
      difficulty: 'moyen',
      originProfile: 'maire_de_terrain',
      clearStorage: true,
    });

    const baseline = await readAllGauges(page);

    // Open Bercy via the Paris hub map and apply a substantial tax hike.
    await openParisHub(page, 'bercy');
    const gov = governanceLocators(page);
    if (!(await gov.bercyPanel.isVisible())) {
      await openGovernanceTab(page, 'bercy');
    }
    await expect(gov.bercyPanel).toBeVisible();

    await expect(gov.taxRaiseBtn).toBeVisible();
    for (let clicks = 0; clicks < 3; clicks += 1) {
      if (await gov.taxRaiseBtn.isEnabled()) {
        await gov.taxRaiseBtn.click();
      }
    }

    if ((await gov.applyFiscalBtn.isVisible()) && (await gov.applyFiscalBtn.isEnabled())) {
      await gov.applyFiscalBtn.click();
    }

    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
      await expect(risk.modal).toBeHidden();
    }

    // Immediate hard-invariant coupling: financesPubliques+, popularite-, tensionSociale++
    const afterTax = await assertAllGaugesInBounds(page);
    expect(
      afterTax.financesPubliques,
      'Bercy tax hike must improve financesPubliques',
    ).toBeGreaterThan(baseline.financesPubliques);
    expect(
      afterTax.popularite,
      'Bercy tax hike must decrease popularite',
    ).toBeLessThan(baseline.popularite);
    expect(
      afterTax.tensionSociale,
      'Bercy tax hike must increase tensionSociale',
    ).toBeGreaterThan(baseline.tensionSociale);

    // Advance simulated days until delayed nationwide protests / Retour des Gilets Jaunes trigger.
    await advanceSimulatedDays(page, 60, {
      speed: 4,
      stopWhen: hasProtestOrGiletsJaunesSignal,
      modalHandler: resolveWithoutRepealingTax,
      pauseOnFinish: true,
    });

    await assertAllGaugesInBounds(page);
    await assertFullFiscalProtestCascadeSurfaces(page);
    consoleGuard.assertZeroErrors();
  });

  test('3.1B — Hausse d’impôts en saisie libre → Alerte Cabinet → confirmation → même cascade complète', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.FISCAL_FREETEXT,
      difficulty: 'moyen',
      originProfile: 'ex_ministre',
      programText:
        "Assurer la stabilité budgétaire, soutenir l'industrie nationale et moderniser les services publics.",
      dismissOnboardingCodex: true,
      clearStorage: true,
    });

    const baseline = await readAllGauges(page);

    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    const startMs = Date.now();
    await ft.input.fill('augmenter fortement les impôts et passer la TVA à 25%');
    await expect(ft.preview).toBeVisible();
    const uiLatencyMs = Date.now() - startMs;

    expect(uiLatencyMs, 'Free-text NLP preview should render promptly (< 500ms UI round-trip)').toBeLessThan(
      500,
    );

    if (await ft.latencyBadge.isVisible()) {
      const latencyText = await ft.latencyBadge.innerText();
      const match = latencyText.match(/(\d+(?:[.,]\d+)?)\s*ms/i);
      if (match?.[1]) {
        const parsedMs = Number.parseFloat(match[1].replace(',', '.'));
        expect(parsedMs, 'Local French NLP latency badge must be < 10 ms').toBeLessThan(10);
      }
    }

    const previewText = await ft.preview.innerText();
    expect(previewText, 'NLP preview must identify fiscal/tax domain').toMatch(
      /fiscalit[ée]|imp[ôo]ts?|tva|budget/i,
    );

    // Submit and verify Cabinet Risk Gate intercepts before applying.
    await ft.submitBtn.click();
    const risk = cabinetRiskLocators(page);
    await expect(risk.modal).toBeVisible();
    const riskContent = await risk.modal.innerText();
    expect(riskContent, 'Cabinet warning must warn about severe social/fiscal risk').toMatch(
      /[êe]tes-vous|alerte|risque|tension|gilets|manifestation|imp[ôo]t|fiscal/i,
    );

    await risk.confirmBtn.click();
    await expect(risk.modal).toBeHidden();
    await expect(ft.modal).toBeHidden();

    // Immediate hard-invariant coupling after free-text tax hike override.
    const afterTax = await assertAllGaugesInBounds(page);
    expect(
      afterTax.financesPubliques,
      'Free-text tax hike must improve financesPubliques',
    ).toBeGreaterThan(baseline.financesPubliques);
    expect(
      afterTax.popularite,
      'Free-text tax hike must reduce popularite',
    ).toBeLessThan(baseline.popularite);
    expect(
      afterTax.tensionSociale,
      'Free-text tax hike must raise tensionSociale',
    ).toBeGreaterThan(baseline.tensionSociale);

    // Advance simulated days until delayed cascade hits France map, press, and Chronicle.
    await advanceSimulatedDays(page, 60, {
      speed: 4,
      stopWhen: hasProtestOrGiletsJaunesSignal,
      modalHandler: resolveWithoutRepealingTax,
      pauseOnFinish: true,
    });

    await assertAllGaugesInBounds(page);
    await assertFullFiscalProtestCascadeSurfaces(page);
    consoleGuard.assertZeroErrors();
  });
});
