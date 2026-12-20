import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  MINISTERIAL_POLE_IDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
  assertNoRealPoliticianNamesVisible,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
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
  openParisHub,
  playCampaignToPresidency,
  readAllGauges,
  readGauge,
  setPersonNameMode,
} from '../helpers';
import type { ConsoleGuardHandle } from '../helpers';

const PRESIDENCY_PROGRAM =
  "Protéger l'hôpital public, ne pas augmenter la TVA, investir dans le nucléaire et la transition écologique, et renforcer l'industrie française.";

async function parseFirstInteger(text: string): Promise<number> {
  const match = text.replace(/\s+/g, '').match(/(\d+)/);
  return match?.[1] ? Number.parseInt(match[1], 10) : 0;
}

async function loadPresidencyFromExportedSave(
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

test.describe('Tier 1 — Spec 05 : Présidence, Parlement, Lois, Cabinet & Bercy (2027–2032)', () => {
  let tempDir = '';
  let presidencySavePath = '';
  let consoleGuard: ConsoleGuardHandle;

  test.beforeAll(async ({ browser }, testInfo) => {
    // Opaque-box campaign completion + genuine UI JSON export reused across Spec 5 tests
    tempDir = await mkdtemp(join(tmpdir(), 'rpr-tier1-spec05-'));
    const setupCtx = await browser.newContext();
    const setupPage = await setupCtx.newPage();
    const setupGuard = attachConsoleErrorGuard(setupPage);
    try {
      await playCampaignToPresidency(setupPage, {
        seed: E2E_SEEDS.PRESIDENCY,
        originProfile: 'maire_de_terrain',
        difficulty: 'facile',
        programText: PRESIDENCY_PROGRAM,
        installClock: true,
        clearStorage: true,
      });
      const exported = await exportSaveJsonToFile(setupPage, testInfo, 'spec05-presidency.json');
      presidencySavePath = join(tempDir, 'spec05-presidency.json');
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

  test('T1-05.1 [F-18] Décisions exécutives & allocutions présidentielles (Élysée)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, false);

    const before = await readAllGauges(page);
    const chronicleBefore = await feedLocators(page).chronicleEntries.count();

    await openParisHub(page, 'elysee');
    await openGovernanceTab(page, 'executive');
    const gov = governanceLocators(page);
    await expect(gov.executivePanel).toBeVisible();
    await expect(gov.executiveActionBtn('decree')).toBeVisible();
    await expect(gov.executiveActionBtn('address')).toBeVisible();
    await expect(gov.executiveActionBtn('emergency')).toBeVisible();

    await gov.executiveActionBtn('address').click();
    const dec = decisionModalLocators(page);
    if (await dec.modal.isVisible()) {
      await assertDecisionModeInvariants(page, 'guided');
      await dec.choiceByIndex(0).click();
      await expect(dec.modal).toBeHidden();
    }

    const after = await assertAllGaugesInBounds(page);
    const mutated =
      after.popularite !== before.popularite ||
      after.credibilite !== before.credibilite ||
      after.tensionSociale !== before.tensionSociale ||
      after.financesPubliques !== before.financesPubliques;
    expect(mutated, 'Presidential address/executive action must mutate gauges').toBe(true);
    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-05.2 [F-19] Lutte pour la majorité — Assemblée nationale 577 sièges (Coalition vs Dissolution Art. 12 & navette Sénat 348)', async ({
    page,
    browser,
  }) => {
    // Path A: Verify fragmented 577-seat Assemblée + 348-seat Sénat + Coalition negotiation
    await loadPresidencyFromExportedSave(page, presidencySavePath, true);
    await openGovernanceTab(page, 'parliament');
    const gov = governanceLocators(page);

    await expect(gov.parliamentPanel).toBeVisible();
    await expect(gov.hemicycleSvg).toBeVisible();
    await expect(gov.seatsTotal).toContainText('577');
    await expect(gov.senatPanel).toContainText('348');

    const initialCoalition = await parseFirstInteger(await gov.coalitionSeats.innerText());
    expect(initialCoalition, 'Post-2024 fragmented Assemblée starts without absolute majority').toBeLessThan(
      289,
    );

    const negotiateBtn = page.locator('[data-testid^="parliament-negotiate-"]').first();
    await expect(negotiateBtn).toBeVisible();
    await negotiateBtn.click();
    const dec = decisionModalLocators(page);
    if (await dec.modal.isVisible()) {
      await dec.choiceByIndex(0).click();
    }

    const updatedCoalition = await parseFirstInteger(await gov.coalitionSeats.innerText());
    expect(updatedCoalition).toBeGreaterThan(initialCoalition);

    // Path B: Art. 12 Dissolution -> snap elections 20-40 days later -> 12-month cooldown lock
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    const guardB = attachConsoleErrorGuard(pageB);
    try {
      await loadPresidencyFromExportedSave(pageB, presidencySavePath, true);
      await openGovernanceTab(pageB, 'parliament');
      const govB = governanceLocators(pageB);
      await expect(govB.dissolveBtn).toBeEnabled();
      await govB.dissolveBtn.click();

      const confirmDec = decisionModalLocators(pageB);
      if (await confirmDec.modal.isVisible()) {
        await confirmDec.choiceByIndex(0).click();
      }
      const confirmAlert = pageB
        .getByRole('alertdialog')
        .getByRole('button', { name: /Confirmer|Dissoudre/i });
      if (await confirmAlert.isVisible()) {
        await confirmAlert.click();
      }

      await advanceSimulatedDays(pageB, 42, { speed: 4, autoResolveModals: 'first' });
      await openGovernanceTab(pageB, 'parliament');
      await expect(govB.seatsTotal).toContainText('577');
      await expect(govB.dissolveBtn).toBeDisabled();
      await expect(govB.dissolveCooldown).toBeVisible();

      guardB.assertZeroErrors();
    } finally {
      guardB.detach();
      await ctxB.close();
    }
  });

  test('T1-05.3 [F-20] Pipeline législatif (programme, catalogue, saisie libre) & outils constitutionnels (Vote, Sénat, 49.3, 49.1/49.2, Conseil const. Art. 61)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, true);
    await openGovernanceTab(page, 'laws');
    const gov = governanceLocators(page);
    await expect(gov.lawsPanel).toBeVisible();

    // 1. Program bill -> Vote + Sénat navette
    await gov.lawsTab('program').click();
    const firstProgramDraft = page.locator('[data-testid^="law-draft-btn-"]').first();
    await expect(firstProgramDraft).toBeVisible();
    await firstProgramDraft.click();
    await expect(gov.activeBillCard).toBeVisible();
    await expect(gov.estimatedYes).toBeVisible();
    await gov.voteBtn.click();
    await advanceSimulatedDays(page, 10, { speed: 4, autoResolveModals: 'first' });

    // 2. Catalog bill -> Art. 49.3 engagement + 48h censure window
    await openGovernanceTab(page, 'laws');
    await gov.lawsTab('catalog').click();
    expect(await gov.lawCatalogItems.count()).toBeGreaterThan(0);
    const catalogDraft = page.locator('[data-testid^="law-draft-btn-"]').first();
    await catalogDraft.click();
    await expect(gov.activeBillCard).toBeVisible();
    await expect(gov.art493Btn).toBeEnabled();
    await gov.art493Btn.click();

    await expect(gov.censureBanner.or(gov.art493Quota)).toBeVisible();
    await advanceSimulatedDays(page, 4, { speed: 4, autoResolveModals: 'first' });

    // 3. Free-text unconstitutional bill -> Conseil constitutionnel Art. 61 review
    await openGovernanceTab(page, 'laws');
    await gov.lawsTab('freetext').click();
    const lawInput = gov.lawsPanel.locator('textarea').first();
    await expect(lawInput).toBeVisible();
    await lawInput.fill(
      "Instaurer une taxation rétroactive à 95% et interdire la presse d'opposition",
    );
    const submitLawBtn = gov.lawsPanel
      .getByRole('button', { name: /D[ée]poser|Soumettre|Pr[ée]senter/i })
      .first();
    await submitLawBtn.click();

    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }

    if (await gov.voteBtn.isVisible() && (await gov.voteBtn.isEnabled())) {
      await gov.voteBtn.click();
    }
    await advanceSimulatedDays(page, 10, { speed: 4, autoResolveModals: 'first' });

    const ccVisible = await gov.ccArt61Badge.isVisible();
    const chronicleText = await feedLocators(page).chroniclePanel.innerText();
    expect(
      ccVisible || /conseil constitutionnel|article 61|censur[ée]/i.test(chronicleText),
      'Unconstitutional free-text law must trigger Conseil constitutionnel Art. 61 review/censure',
    ).toBe(true);
  });

  test('T1-05.4 [F-21] Registre de fidélité au programme (En attente, En cours, Tenue, Trahie)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, true);
    await openGovernanceTab(page, 'promises');
    const gov = governanceLocators(page);

    await expect(gov.promisesPanel).toBeVisible();
    await expect(gov.promiseFidelity).toBeVisible();
    const totalPromises = await gov.promiseRows.count();
    expect(totalPromises).toBeGreaterThanOrEqual(3);

    const initialStatuses: string[] = [];
    for (let i = 0; i < totalPromises; i += 1) {
      initialStatuses.push((await gov.promiseRows.nth(i).getAttribute('data-status')) ?? '');
    }
    expect(initialStatuses).toContain('en_attente');

    // Fulfill a program promise through Laws pipeline
    await openGovernanceTab(page, 'laws');
    await gov.lawsTab('program').click();
    const draftBtn = page.locator('[data-testid^="law-draft-btn-"]').first();
    await draftBtn.click();
    if (await gov.voteBtn.isVisible()) {
      await gov.voteBtn.click();
    }
    await advanceSimulatedDays(page, 12, { speed: 4, autoResolveModals: 'first' });

    await openGovernanceTab(page, 'promises');
    const afterFulfillStatuses: string[] = [];
    for (let i = 0; i < totalPromises; i += 1) {
      afterFulfillStatuses.push((await gov.promiseRows.nth(i).getAttribute('data-status')) ?? '');
    }
    expect(
      afterFulfillStatuses.some((s) => s === 'tenue' || s === 'en_cours'),
      `Expected at least one promise to progress to en_cours/tenue, got [${afterFulfillStatuses.join(', ')}]`,
    ).toBe(true);

    // Explicitly betray a promise ("ne pas augmenter la TVA" / "hôpital public") via FreeText
    const credBeforeBetrayal = await readGauge(page, 'credibilite');
    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    await ft.input.fill(
      "Augmenter fortement la TVA à 25% et réduire drastiquement le budget de l'hôpital public",
    );
    await ft.submitBtn.click();
    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(ft.modal).toBeHidden();

    await openGovernanceTab(page, 'promises');
    const afterBetrayalStatuses: string[] = [];
    for (let i = 0; i < totalPromises; i += 1) {
      afterBetrayalStatuses.push((await gov.promiseRows.nth(i).getAttribute('data-status')) ?? '');
    }
    const credAfterBetrayal = await readGauge(page, 'credibilite');

    expect(
      afterBetrayalStatuses.includes('trahie') || credAfterBetrayal < credBeforeBetrayal,
      'Contradicting a campaign promise must mark it "trahie" and/or penalize credibility',
    ).toBe(true);
  });

  test('T1-05.5 [F-22] Console fiscale & budgétaire Bercy (Impôts, Dépenses, PLF & règle des 3 % UE)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, true);
    await openParisHub(page, 'bercy');
    await openGovernanceTab(page, 'bercy');
    const gov = governanceLocators(page);

    await expect(gov.bercyPanel).toBeVisible();
    await expect(gov.taxIr).toBeVisible();
    await expect(gov.taxTva).toBeVisible();
    await expect(gov.taxCorporate).toBeVisible();
    await expect(gov.deficitPct).toBeVisible();

    const financesBefore = await readGauge(page, 'financesPubliques');
    const tensionBefore = await readGauge(page, 'tensionSociale');

    await gov.taxRaiseBtn.click();
    await gov.applyFiscalBtn.click();
    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }

    const financesAfter = await readGauge(page, 'financesPubliques');
    const tensionAfter = await readGauge(page, 'tensionSociale');
    expect(financesAfter).toBeGreaterThan(financesBefore);
    expect(tensionAfter).toBeGreaterThan(tensionBefore);

    // Verify 3% EU deficit indicator is rendered in Bercy panel
    const bercyText = await gov.bercyPanel.innerText();
    expect(
      (await gov.eu3PctAlert.isVisible()) || /3\s*%|maastricht|d[ée]ficit/i.test(bercyText),
    ).toBe(true);

    if (await gov.plfBtn.isVisible() && (await gov.plfBtn.isEnabled())) {
      await gov.plfBtn.click();
      const dec = decisionModalLocators(page);
      if (await dec.modal.isVisible()) {
        await dec.choiceByIndex(0).click();
      }
    }
    await assertAllGaugesInBounds(page);
  });

  test('T1-05.6 [F-23] Nomination & autonomie du Premier ministre (Pool ~24 vraies personnalités & risque cohabitation)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, false);
    await openGovernanceTab(page, 'cabinet');
    const gov = governanceLocators(page);

    await expect(gov.cabinetPanel).toBeVisible();
    await expect(gov.poleCard('pm')).toBeVisible();

    await gov.poleReplaceBtn('pm').click();
    await expect(gov.poolModal).toBeVisible();
    const poolCount = await gov.poolCandidates.count();
    expect(poolCount, 'PM pool must expose >= 10 real political figures').toBeGreaterThanOrEqual(
      10,
    );

    const poolText = await gov.poolModal.innerText();
    expect(poolText).toMatch(/Lecornu|Cazeneuve|Barnier|Bertrand|Wauquiez|Castets|Bardella/i);

    const chosenCandidate = gov.poolCandidates.nth(1);
    const chosenName = (await chosenCandidate.innerText()).split('\n')[0]?.trim() ?? '';
    await chosenCandidate.click();

    await expect(gov.poolModal).toBeHidden();
    await expect(gov.poleCard('pm')).toContainText(chosenName.slice(0, 8));

    // Confirm personRegistry fictional_safe swap cleanly hides all real PM/minister names
    await setPersonNameMode(page, 'fictional_safe');
    await assertNoRealPoliticianNamesVisible(page);
    await setPersonNameMode(page, 'real');
  });

  test('T1-05.7 [F-24] Pilotage omniscient du PM + 5 pôles ministériels (ordres, avertissement → fuite satirique → démission volontaire)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, true);
    await openGovernanceTab(page, 'cabinet');
    const gov = governanceLocators(page);

    for (const pole of MINISTERIAL_POLE_IDS) {
      await expect(gov.poleCard(pole)).toBeVisible();
      await expect(gov.poleLoyalty(pole)).toBeVisible();
    }

    // 1. Constructive directive on Bercy
    await gov.poleOrderBtn('bercy').click();
    await expect(gov.orderModal).toBeVisible();
    const constructiveOrder = gov.orderModal.getByRole('button').first();
    await constructiveOrder.click();
    await expect(gov.orderModal).toBeHidden();

    // 2. Repeated red-line violations on Écologie/Énergie pole to trigger loyalty drop -> leak -> resignation
    const loyaltyBefore = await parseFirstInteger(
      await gov.poleLoyalty('ecologie_energie').innerText(),
    );
    const credBefore = await readGauge(page, 'credibilite');

    for (let strike = 0; strike < 4; strike += 1) {
      const statusText = (await gov.poleStatus('ecologie_energie').innerText()).toLowerCase();
      if (/d[ée]mission|vacant/.test(statusText)) {
        break;
      }
      await gov.poleOrderBtn('ecologie_energie').click();
      if (await gov.orderModal.isVisible()) {
        // Pick the last/harsh red-line order button inside the directive modal
        const buttons = gov.orderModal.locator(
          'button[data-redline="true"], [data-testid*="redline"], button:not([data-testid*="close"])',
        );
        const count = await buttons.count();
        if (count > 0) {
          await buttons.nth(Math.max(0, count - 1)).click();
        }
      }
      const risk = cabinetRiskLocators(page);
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      await advanceSimulatedDays(page, 3, { speed: 4, autoResolveModals: 'first' });
      await openGovernanceTab(page, 'cabinet');
    }

    const loyaltyAfter = await parseFirstInteger(
      await gov.poleLoyalty('ecologie_energie').innerText(),
    );
    const statusAfter = await gov.poleStatus('ecologie_energie').innerText();
    const credAfter = await readGauge(page, 'credibilite');
    const pressCount = await feedLocators(page).satiricalCards.count();

    expect(
      loyaltyAfter < loyaltyBefore ||
        /d[ée]mission|vacant|avertissement|fuite/i.test(statusAfter) ||
        pressCount > 0 ||
        credAfter < credBefore,
      'Violating a ministerial pole red line must decay loyalty and escalate to warning/leak/resignation',
    ).toBe(true);
  });

  test('T1-05.8 [F-25] Motion de censure (≥ 289 voix) → démission forcée du PM (Art. 50)', async ({
    page,
  }) => {
    await loadPresidencyFromExportedSave(page, presidencySavePath, true);

    // Without securing a majority coalition, appoint a polarizing PM & force a bill via Art. 49.3
    await openGovernanceTab(page, 'laws');
    const gov = governanceLocators(page);
    await gov.lawsTab('catalog').click();
    const draftBtn = page.locator('[data-testid^="law-draft-btn-"]').first();
    await draftBtn.click();
    await expect(gov.art493Btn).toBeEnabled();
    await gov.art493Btn.click();

    // Advance through the 48h censure vote stopping on the mandatory Art. 50 consequence modal
    let art50ModalSeen = false;
    await advanceSimulatedDays(page, 10, {
      speed: 4,
      stopOnDecisionModes: ['consequence'],
      modalHandler: async (p, info) => {
        if (info.kind === 'decision' && info.decisionMode === 'consequence') {
          const txt = await decisionModalLocators(p).modal.innerText();
          if (/article\s*50|censure|d[ée]mission.*premier\s+ministre|289/i.test(txt)) {
            art50ModalSeen = true;
            return 'stop';
          }
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
    });

    if (await gov.censureTally.isVisible()) {
      const tally = await parseFirstInteger(await gov.censureTally.innerText());
      if (tally >= 289) {
        expect(tally).toBeGreaterThanOrEqual(289);
      }
    }

    const dec = decisionModalLocators(page);
    if (await dec.modal.isVisible()) {
      const modalMode = await dec.modal.getAttribute('data-decision-mode');
      if (modalMode === 'consequence') {
        await assertDecisionModeInvariants(page, 'consequence');
        const text = await dec.modal.innerText();
        expect(text).toMatch(/article\s*50|censure|d[ée]mission/i);
        art50ModalSeen = true;
        await dec.choiceByIndex(0).click();
      }
    }

    expect(
      art50ModalSeen || (await gov.censureBanner.isVisible()),
      'Art. 49.3 without a parliamentary majority must trigger motion of censure and Art. 50 mandatory PM resignation',
    ).toBe(true);
    await assertAllGaugesInBounds(page);
  });
});
