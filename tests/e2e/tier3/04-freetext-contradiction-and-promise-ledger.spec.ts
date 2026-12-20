import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  assertAllGaugesInBounds,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  closeCodexModal,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  fillWizardStep3,
  freeTextModalLocators,
  governanceLocators,
  gotoApp,
  hudLocators,
  installDeterministicClock,
  openFreeTextModal,
  openGovernanceTab,
  openNewsFeed,
  readGauge,
  readWizardCompass,
  startNewGameFromTitle,
  wizardLocators,
} from '../helpers';

async function ensurePromiseLedgerVisible(page: Page): Promise<void> {
  const gov = governanceLocators(page);
  if (await gov.promisesPanel.isVisible()) {
    return;
  }
  if (await gov.tabs.isVisible()) {
    await openGovernanceTab(page, 'promises');
    await expect(gov.promisesPanel).toBeVisible();
    return;
  }
  const promisesToggle = page
    .getByRole('tab', { name: /Promesses/i })
    .or(page.getByRole('button', { name: /Promesses/i }))
    .first();
  if (await promisesToggle.isVisible()) {
    await promisesToggle.click();
  }
  await expect(gov.promisesPanel).toBeVisible();
}

async function readPromiseStatuses(page: Page): Promise<string[]> {
  await ensurePromiseLedgerVisible(page);
  const gov = governanceLocators(page);
  const count = await gov.promiseRows.count();
  const statuses: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const row = gov.promiseRows.nth(i);
    const attr = (await row.getAttribute('data-status')) ?? '';
    if (attr) {
      statuses.push(attr.toLowerCase());
    } else {
      statuses.push((await row.innerText()).toLowerCase());
    }
  }
  return statuses;
}

test.describe('Tier 3.4 — Contradiction en Saisie Libre & Registre des Promesses', () => {
  test('3.4A — Programme anti-impôts/social → contradiction mi-partie → Alerte Cabinet → annulation (0 mutation) → maintien → Promesse Trahie + crédibilité en baisse + Presse satirique & Chronique', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.PROMISE_CONTRADICTION, clearStorage: true });
    await startNewGameFromTitle(page);

    await fillWizardStep1(page, {
      name: 'Hélène Marchand',
      party: 'Union Sociale Républicaine',
      slogan: 'Tenir parole, protéger la France',
    });
    await fillWizardStep2(page, {
      originProfile: 'maire_de_terrain',
    });
    await fillWizardStep3(page, {
      programText:
        "Je m'engage à ne jamais augmenter la TVA ni les impôts des ménages, à protéger les aides sociales et à renforcer l'hôpital public.",
      difficulty: 'moyen',
    });

    // Verify live 5-axis compass & extracted program promises in the Wizard.
    const wizard = wizardLocators(page);
    await expect(wizard.promisesList).toBeVisible();
    const compass = await readWizardCompass(page);
    expect(
      compass.promiseCount,
      'Wizard NLP must extract at least 2 concrete promises from the anti-tax/social program',
    ).toBeGreaterThanOrEqual(2);

    const anyAxisNonZero = Object.values(compass.axes).some((val) => val !== 0);
    expect(anyAxisNonZero, 'Live 5-axis compass must shift from neutral on explicit program text').toBe(
      true,
    );

    const extractedPromisesText = await wizard.promisesList.innerText();
    expect(extractedPromisesText).toMatch(/tva|imp[ôo]ts?|fiscal|aides?\s+sociales?|h[ôo]pital|sant[ée]/i);

    // Launch into Campaign phase.
    await wizard.launchBtn.click();
    const risk = cabinetRiskLocators(page);
    const hud = hudLocators(page);
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(hud.shell).toBeVisible();
    await expect(hud.date).toBeVisible();

    const feed = feedLocators(page);
    if (await feed.codexModal.isVisible()) {
      await closeCodexModal(page);
    }

    // 1. Baseline Promise Ledger & Gauges verification.
    const initialStatuses = await readPromiseStatuses(page);
    expect(
      initialStatuses.length,
      'Promise Ledger must track the promises declared in the Wizard',
    ).toBeGreaterThanOrEqual(2);
    expect(
      initialStatuses.every((s) => !s.includes('trahie')),
      `No promise should be marked Trahie at game start (got: ${initialStatuses.join(', ')})`,
    ).toBe(true);
    expect(
      initialStatuses.some((s) => s.includes('en_attente') || s.includes('en attente') || s.includes('en_cours') || s.includes('en cours')),
      'Initial promises must start in En attente / En cours status',
    ).toBe(true);

    const cred0 = await readGauge(page, 'credibilite');
    const pop0 = await readGauge(page, 'popularite');

    // 2. Contradictory mid-game free-text → Cabinet Risk Warning → Cancel (strict zero mutation).
    const contradictionPrompt = 'augmenter la TVA à 25% et supprimer les aides sociales';
    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    await ft.input.fill(contradictionPrompt);
    await ft.submitBtn.click();

    await expect(risk.modal).toBeVisible();
    const hasPromiseContradictionBadge = await risk
      .categoryBadge('PROMISE_CONTRADICTION')
      .isVisible();
    const riskText = await risk.modal.innerText();
    expect(
      hasPromiseContradictionBadge || /contradiction|promesse|programme|trah/i.test(riskText),
      'Cabinet Risk Gate must explicitly flag PROMISE_CONTRADICTION against the declared program',
    ).toBe(true);

    // Cancel without overriding and assert zero mutation on gauges & promises.
    await risk.cancelBtn.click();
    await expect(risk.modal).toBeHidden();
    if (await ft.modal.isVisible()) {
      await ft.closeBtn.click();
      await expect(ft.modal).toBeHidden();
    }

    expect(
      await readGauge(page, 'credibilite'),
      'Cancelling the Cabinet Risk Warning must leave credibilite strictly unchanged',
    ).toBe(cred0);
    expect(
      await readGauge(page, 'popularite'),
      'Cancelling the Cabinet Risk Warning must leave popularite strictly unchanged',
    ).toBe(pop0);

    const statusesAfterCancel = await readPromiseStatuses(page);
    expect(
      statusesAfterCancel.every((s) => !s.includes('trahie')),
      'Cancelling the Cabinet Risk Warning must not mark any promise as Trahie',
    ).toBe(true);

    // 3. Re-submit the exact same contradiction and confirm override.
    await openFreeTextModal(page);
    await ft.input.fill(contradictionPrompt);
    await ft.submitBtn.click();

    await expect(risk.modal).toBeVisible();
    await risk.confirmBtn.click();
    await expect(risk.modal).toBeHidden();
    await expect(ft.modal).toBeHidden();

    // 4. Verify all 4 simultaneous systemic consequences.
    // (a) Promise Ledger marks at least one fiscal/social promise as Trahie.
    const statusesAfterOverride = await readPromiseStatuses(page);
    expect(
      statusesAfterOverride.some((s) => s.includes('trahie')),
      `Overriding a contradictory statement must mark at least one promise as Trahie (got: ${statusesAfterOverride.join(', ')})`,
    ).toBe(true);

    // (b) Credibility and popularity drop strictly.
    const gaugesAfterOverride = await assertAllGaugesInBounds(page);
    expect(
      gaugesAfterOverride.credibilite,
      'Betraying a core program promise must strictly decrease credibilite',
    ).toBeLessThan(cred0);
    expect(
      gaugesAfterOverride.popularite,
      'Announcing 25% TVA + cutting social benefits must strictly decrease popularite',
    ).toBeLessThan(pop0);

    // (c) Le Volatile Déchaîné publishes a reactive satirical front page.
    await openNewsFeed(page);
    await expect(feed.satiricalCards.first()).toBeVisible();
    const masthead = await feed.satiricalMastheads.first().innerText();
    expect(masthead).toMatch(/Le Volatile D[ée]cha[îi]n[ée]/i);
    const satiricalBody = await feed.satiricalCards.first().innerText();
    expect(satiricalBody.trim().length).toBeGreaterThan(10);

    // (d) Chronicle records the contradictory statement and its fallout.
    await expect(feed.chroniclePanel).toBeVisible();
    const chronicleText = await feed.chroniclePanel.innerText();
    expect(
      chronicleText,
      'Chronicle must log the contradictory TVA / social benefits announcement',
    ).toMatch(/tva|aides?\s+sociales?|promesse|trahi|cr[ée]dibilit[ée]|imp[ôo]t/i);

    consoleGuard.assertZeroErrors();
  });
});
