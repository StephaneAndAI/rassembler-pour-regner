import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  E2E_SEEDS,
  MINISTERIAL_POLE_IDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  decisionModalLocators,
  feedLocators,
  governanceLocators,
  mapLocators,
  openGovernanceTab,
  openNewsFeed,
  openParisHub,
  playCampaignToPresidency,
  readClockState,
  readGauge,
} from '../helpers';
import type { MinisterialPoleId } from '../helpers';

async function readNumericAttrOrText(locator: Locator, fallbackAttrs: string[] = []): Promise<number> {
  for (const attr of ['aria-valuenow', ...fallbackAttrs]) {
    const raw = await locator.getAttribute(attr);
    if (raw !== null) {
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  const text = await locator.innerText();
  const match = text.match(/-?\d+(?:[.,]\d+)?/);
  expect(match, `Expected numeric value in element text "${text}"`).not.toBeNull();
  return Number.parseFloat((match?.[0] ?? '0').replace(',', '.'));
}

async function issueRedLineOrderToPole(page: Page, pole: MinisterialPoleId): Promise<void> {
  const gov = governanceLocators(page);
  const risk = cabinetRiskLocators(page);

  await expect(gov.poleOrderBtn(pole)).toBeVisible();
  await gov.poleOrderBtn(pole).click();
  await expect(gov.orderModal).toBeVisible();

  // Prefer an explicit red-line violating order option if listed, otherwise submit a free-text directive.
  const redLineOption = gov.orderModal
    .locator('[data-violates-redline="true"], [data-redline="true"]')
    .first();
  const textInput = gov.orderModal.locator('textarea, input[type="text"]').first();

  if (await redLineOption.isVisible()) {
    await redLineOption.click();
  } else if (await textInput.isVisible()) {
    await textInput.fill(
      'Supprimer toutes les normes écologiques, réautoriser les pesticides interdits et abandonner la transition énergétique.',
    );
    const submitBtn = gov.orderModal
      .getByRole('button', { name: /^(Ordonner|Envoyer|Valider|Appliquer|Soumettre)$/i })
      .first();
    await submitBtn.click();
  } else {
    // Pick the last / most aggressive directive button inside the order modal.
    const directiveButtons = gov.orderModal.locator(
      'button:not([aria-label="Fermer"]):not([data-testid*="close"]):not([data-testid*="cancel"])',
    );
    const count = await directiveButtons.count();
    expect(count, 'Cabinet order modal must offer at least one directive').toBeGreaterThanOrEqual(1);
    await directiveButtons.nth(count - 1).click();
  }

  if (await risk.modal.isVisible()) {
    await risk.confirmBtn.click();
    await expect(risk.modal).toBeHidden();
  }

  if (await gov.orderModal.isVisible()) {
    const confirmInside = gov.orderModal
      .getByRole('button', { name: /^(Confirmer|Ex[ée]cuter|Valider|Fermer)$/i })
      .first();
    if (await confirmInside.isVisible()) {
      await confirmInside.click();
    }
  }
}

async function isPoleVacant(page: Page, pole: MinisterialPoleId): Promise<boolean> {
  const gov = governanceLocators(page);
  const statusEl = gov.poleStatus(pole);
  if (await statusEl.isVisible()) {
    const attr = (await statusEl.getAttribute('data-status')) ?? '';
    const text = await statusEl.innerText();
    if (/vacant|resigned|censured/i.test(attr) || /vacant|d[ée]mission|censur[ée]/i.test(text)) {
      return true;
    }
  }
  const cardText = await gov.poleCard(pole).innerText();
  return /poste\s+vacant|vacant|d[ée]missionn[ée]|censur[ée]/i.test(cardText);
}

test.describe('Tier 3.3 — Lignes Rouges du Cabinet (1 PM + 5 Pôles) & 49.3 → Censure Art. 49.2 → Art. 50', () => {
  test('3.3A — Violation de ligne rouge ministérielle → baisse loyauté → avertissement → fuite satirique → démission volontaire & alerte vacance', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await playCampaignToPresidency(page, {
      seed: E2E_SEEDS.CABINET_REDLINE,
      difficulty: 'moyen',
      originProfile: 'maire_de_terrain',
      clearStorage: true,
    });

    await openParisHub(page, 'matignon');
    const gov = governanceLocators(page);
    if (!(await gov.cabinetPanel.isVisible())) {
      await openGovernanceTab(page, 'cabinet');
    }
    await expect(gov.cabinetPanel).toBeVisible();

    // Assert 1 PM + all 5 ministerial poles render with loyalty meters and red lines.
    for (const pole of MINISTERIAL_POLE_IDS) {
      await expect(gov.poleCard(pole), `Cabinet pole "${pole}" must be rendered`).toBeVisible();
      await expect(gov.poleLoyalty(pole)).toBeVisible();
      const loyaltyVal = await readNumericAttrOrText(gov.poleLoyalty(pole), [
        'data-loyalty',
        'data-value',
      ]);
      expect(loyaltyVal).toBeGreaterThanOrEqual(0);
      expect(loyaltyVal).toBeLessThanOrEqual(100);
      await expect(gov.poleRedlines(pole)).toBeVisible();
    }

    const targetPole: MinisterialPoleId = 'ecologie_energie';
    const loyalty0 = await readNumericAttrOrText(gov.poleLoyalty(targetPole), [
      'data-loyalty',
      'data-value',
    ]);
    const cred0 = await readGauge(page, 'credibilite');

    // Stage 1: Violate the pole's red line → immediate loyalty drop & warning state.
    await issueRedLineOrderToPole(page, targetPole);
    const loyalty1 = await readNumericAttrOrText(gov.poleLoyalty(targetPole), [
      'data-loyalty',
      'data-value',
    ]);
    expect(
      loyalty1,
      'Issuing a red-line violating order must strictly reduce the minister loyalty',
    ).toBeLessThan(loyalty0);

    let sawWarning = false;
    let sawPressLeak = false;
    let resigned = await isPoleVacant(page, targetPole);

    const feed = feedLocators(page);

    for (let attempt = 0; attempt < 8 && !resigned; attempt += 1) {
      const statusText = (await gov.poleStatus(targetPole).isVisible())
        ? `${(await gov.poleStatus(targetPole).getAttribute('data-status')) ?? ''} ${await gov.poleStatus(targetPole).innerText()}`
        : await gov.poleCard(targetPole).innerText();
      const currentLoyalty = await readNumericAttrOrText(gov.poleLoyalty(targetPole), [
        'data-loyalty',
        'data-value',
      ]);

      if (
        /warning|avertissement|protest|fronde|alerte|critique/i.test(statusText) ||
        currentLoyalty < 35
      ) {
        sawWarning = true;
      }

      if (!resigned && (await gov.poleOrderBtn(targetPole).isEnabled())) {
        await issueRedLineOrderToPole(page, targetPole);
      }

      // Advance 2 simulated days so press leaks and resignation triggers process through the daily loop.
      await advanceSimulatedDays(page, 2, {
        speed: 3,
        autoResolveModals: 'first',
        pauseOnFinish: true,
      });

      await openNewsFeed(page);
      const pressAndNews = `${await feed.newsPanel.innerText()}\n${
        (await feed.satiricalCards.count()) > 0
          ? await feed.satiricalCards.first().innerText()
          : ''
      }`;
      if (
        /fuite|fronde|d[ée]saccord|claqu|ministre|cabinet|r[ée]volte|d[ée]mission/i.test(
          pressAndNews,
        )
      ) {
        sawPressLeak = true;
      }

      if (!(await gov.cabinetPanel.isVisible())) {
        await openGovernanceTab(page, 'cabinet');
      }
      resigned = await isPoleVacant(page, targetPole);
    }

    expect(
      sawWarning,
      'Repeated red-line violations must trigger a private warning / critical loyalty state',
    ).toBe(true);
    expect(
      sawPressLeak,
      'Cabinet friction must produce a satirical press leak / news dissent alert',
    ).toBe(true);
    expect(
      resigned,
      'Driving ministerial loyalty below the red-line threshold must trigger voluntary resignation and a vacant pole',
    ).toBe(true);

    // Verify credibility drop, Paris/Cabinet vacancy alert, and Chronicle log.
    const credAfter = await readGauge(page, 'credibilite');
    expect(
      credAfter,
      'Voluntary ministerial resignation must decrease presidential credibilite',
    ).toBeLessThan(cred0);

    const map = mapLocators(page);
    const parisBadgeVisible = await map.scaleBadge('paris').isVisible();
    const cabinetText = await gov.cabinetPanel.innerText();
    expect(
      parisBadgeVisible || /vacant|remplacer|nommer/i.test(cabinetText),
      'Vacancy alert must appear on Paris scale badge or Cabinet panel',
    ).toBe(true);

    await openNewsFeed(page);
    await expect(feed.chroniclePanel).toBeVisible();
    expect(await feed.chroniclePanel.innerText()).toMatch(/d[ée]mission/i);

    // Verify replacement from the centralized pool cleanly fills the vacant pole.
    if (!(await gov.cabinetPanel.isVisible())) {
      await openGovernanceTab(page, 'cabinet');
    }
    await expect(gov.poleReplaceBtn(targetPole)).toBeVisible();
    await gov.poleReplaceBtn(targetPole).click();
    await expect(gov.poolModal).toBeVisible();
    expect(await gov.poolCandidates.count()).toBeGreaterThanOrEqual(1);
    await gov.poolCandidates.first().click();
    await expect(gov.poolModal).toBeHidden();

    expect(
      await isPoleVacant(page, targetPole),
      'Appointing a replacement from the pool must clear the vacancy state',
    ).toBe(false);

    await assertAllGaugesInBounds(page);
    consoleGuard.assertZeroErrors();
  });

  test('3.3B — Art. 49.3 face à une Assemblée fragmentée (577 sièges) → Motion de censure Art. 49.2 (≥ 289) → Démission obligatoire Art. 50', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await playCampaignToPresidency(page, {
      seed: E2E_SEEDS.PARLIAMENT_CENSURE,
      difficulty: 'difficile',
      originProfile: 'outsider_mediatique',
      programText:
        'Rupture institutionnelle et fiscale radicale sans aucun compromis avec les partis parlementaires.',
      confirmCabinetRiskIfTriggered: true,
      clearStorage: true,
    });

    // Open Assemblée nationale hub without dissolving or building a 289+ majority pact.
    await openParisHub(page, 'assemblee');
    const gov = governanceLocators(page);
    if (!(await gov.parliamentPanel.isVisible())) {
      await openGovernanceTab(page, 'parliament');
    }
    await expect(gov.parliamentPanel).toBeVisible();
    await expect(gov.hemicycleSvg).toBeVisible();

    const totalSeats = await readNumericAttrOrText(gov.seatsTotal, ['data-seats', 'data-total']);
    expect(totalSeats, 'Assemblée nationale must display exactly 577 seats').toBe(577);

    const coalitionSeats = await readNumericAttrOrText(gov.coalitionSeats, [
      'data-seats',
      'data-coalition',
    ]);
    expect(
      coalitionSeats,
      'Hostile post-2024 fragmented Assembly must start strictly below the 289-seat absolute majority',
    ).toBeLessThan(289);

    // Open Laws pipeline and select a polarizing bill projected below 289 YES votes.
    await openGovernanceTab(page, 'laws');
    await expect(gov.lawsPanel).toBeVisible();

    if (!(await gov.activeBillCard.isVisible())) {
      const catalogTab = gov.lawsTab('catalog');
      if (await catalogTab.isVisible()) {
        await catalogTab.click();
      }
      const firstDraftBtn = gov.lawsPanel.locator('[data-testid^="law-draft-btn-"]').first();
      await expect(firstDraftBtn).toBeVisible();
      await firstDraftBtn.click();
    }

    await expect(gov.activeBillCard).toBeVisible();
    if (await gov.estimatedYes.isVisible()) {
      const estYes = await readNumericAttrOrText(gov.estimatedYes, ['data-votes', 'data-yes']);
      expect(estYes, 'Polarizing bill must lack an absolute majority (< 289)').toBeLessThan(289);
    }

    const tension0 = await readGauge(page, 'tensionSociale');

    // Invoke Article 49.3 against the hostile Assembly.
    await expect(gov.art493Btn).toBeVisible();
    await expect(gov.art493Btn).toBeEnabled();
    await gov.art493Btn.click();

    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
      await expect(risk.modal).toBeHidden();
    }

    // Immediate 49.3 consequences: tensionSociale spikes & Art. 49.2 motion de censure tabled.
    const tensionAfter493 = await readGauge(page, 'tensionSociale');
    expect(
      tensionAfter493,
      'Invoking Article 49.3 must increase tensionSociale',
    ).toBeGreaterThan(tension0);

    await expect(gov.censureBanner).toBeVisible();

    // Advance 2–7 simulated days for the 48h Art. 49.2 vote → Art. 50 mandatory consequence modal.
    let sawArt50Modal = false;
    const dec = decisionModalLocators(page);

    await advanceSimulatedDays(page, 7, {
      speed: 2,
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') {
          return 'stop';
        }
        if (info.kind === 'cabinet_risk') {
          await cabinetRiskLocators(p).confirmBtn.click();
          return 'continue';
        }
        if (info.kind === 'decision') {
          const text = await decisionModalLocators(p).modal.innerText();
          if (
            info.decisionMode === 'consequence' &&
            /article\s*50|art\.\s*50|censure|d[ée]mission/i.test(text)
          ) {
            sawArt50Modal = true;
            return 'stop';
          }
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
      pauseOnFinish: true,
    });

    expect(
      sawArt50Modal,
      'Hostile 577-seat Assembly adopting Art. 49.2 censure must trigger Art. 50 consequence modal',
    ).toBe(true);

    // Strict F-45 mandatory consequence modal invariants.
    await assertDecisionModeInvariants(page, 'consequence');
    const clockAtArt50 = await readClockState(page);
    expect(clockAtArt50.isPaused, 'Clock must be strictly auto-paused at Art. 50 resignation').toBe(
      true,
    );

    const art50Text = await dec.modal.innerText();
    expect(art50Text, 'Art. 50 modal must explicitly cite Article 50').toMatch(
      /article\s*50|art\.\s*50/i,
    );
    expect(art50Text, 'Art. 50 modal must cite mandatory PM/government resignation').toMatch(
      /d[ée]mission/i,
    );

    // Verify censure vote tally >= 289 / 577 (either in censureTally element or modal copy).
    let censureVotes = 0;
    if (await gov.censureTally.isVisible()) {
      censureVotes = await readNumericAttrOrText(gov.censureTally, ['data-votes', 'data-for']);
    } else {
      const tallyMatch = art50Text.match(/(\d{3})\s*(?:voix|\/\s*577|d[ée]put[ée]s?)/i);
      censureVotes = tallyMatch?.[1] ? Number.parseInt(tallyMatch[1], 10) : 0;
    }
    expect(
      censureVotes,
      `Motion de censure tally must reach >= 289 votes POUR (observed ${censureVotes})`,
    ).toBeGreaterThanOrEqual(289);

    // Click the single mandatory Art. 50 resignation button.
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    // Verify PM seat is now vacant/censured and replacement + Art. 12 Dissolution options are available.
    await openGovernanceTab(page, 'cabinet');
    await expect(gov.cabinetPanel).toBeVisible();
    expect(
      await isPoleVacant(page, 'pm'),
      'Prime Minister pole must be vacant/censured after Art. 50 resignation',
    ).toBe(true);
    await expect(gov.poleReplaceBtn('pm')).toBeVisible();

    await openGovernanceTab(page, 'parliament');
    await expect(gov.dissolveBtn).toBeVisible();

    await assertAllGaugesInBounds(page);
    consoleGuard.assertZeroErrors();
  });
});
