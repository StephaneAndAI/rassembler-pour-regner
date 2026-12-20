import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  MINISTERIAL_POLE_IDS,
  advanceSimulatedDays,
  advanceToDate,
  assertAllGaugesInBounds,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  decisionModalLocators,
  detectVisibleModal,
  governanceLocators,
  hudLocators,
  openGovernanceTab,
  openParisHub,
  playCampaignToPresidency,
  readAllGauges,
  readClockState,
  selectWorldDossier,
  switchMapScale,
} from '../helpers';
import type { InternationalDossierId, ModalInterruptInfo } from '../helpers';

function parseFirstInt(raw: string): number {
  const match = raw.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : 0;
}

test.describe('Tier 4.2 — Quinquennat présidentiel complet (mai 2027 -> mai 2032 + mode libre)', () => {
  test('4.2 Gouvernance complète sur 5 ans : Assemblée 577, Dissolution Art. 12 + carence 12 mois, Coalition, PM + 5 pôles, Lois, Bercy PLF, Diplomatie et Bilan 2032 -> mode libre', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    // 1. Reach Presidency cleanly through opaque-box campaign
    await playCampaignToPresidency(page, {
      seed: E2E_SEEDS.PRESIDENCY_QUINQUENNAT,
      name: 'Henri Delmas',
      party: 'Union Républicaine',
      originProfile: 'maire_de_terrain',
      difficulty: 'facile',
      programText:
        "Réindustrialiser la France, défendre l'hôpital public, réduire le déficit public sans hausse brutale d'impôts et renforcer la souveraineté européenne.",
    });

    const hud = hudLocators(page);
    const gov = governanceLocators(page);
    const dec = decisionModalLocators(page);
    const risk = cabinetRiskLocators(page);

    await expect(hud.shell).toHaveAttribute('data-phase', 'presidency');

    const resolveConstructiveModal = async (
      p: typeof page,
      info: ModalInterruptInfo,
    ): Promise<'continue' | 'stop'> => {
      if (info.kind === 'endgame') {
        return 'stop';
      }
      if (info.kind === 'cabinet_risk') {
        await cabinetRiskLocators(p).confirmBtn.click();
        return 'continue';
      }
      if (info.kind === 'decision') {
        await decisionModalLocators(p).choiceByIndex(0).click();
      }
      return 'continue';
    };

    // 2. Fragmented 577-seat Assembly -> Art. 12 Dissolution -> 12-month Cooldown -> Coalition Pact
    await openParisHub(page, 'assemblee');
    await openGovernanceTab(page, 'parliament');
    await expect(gov.parliamentPanel).toBeVisible();
    await expect(gov.hemicycleSvg).toBeVisible();

    const seatsTotalText = await gov.seatsTotal.innerText();
    expect(
      parseFirstInt(seatsTotalText),
      "L'Assemblée nationale doit compter exactement 577 députés",
    ).toBe(577);

    const initialCoalitionSeats = parseFirstInt(await gov.coalitionSeats.innerText());
    expect(
      initialCoalitionSeats,
      "L'Assemblée héritée de la XVIIe législature est fragmentée (< 289 sièges)",
    ).toBeLessThan(289);

    // Trigger Article 12 Dissolution
    await expect(gov.dissolveBtn).toBeVisible();
    await expect(gov.dissolveBtn).toBeEnabled();
    await gov.dissolveBtn.click();

    const confirmDissolutionBtn = page
      .getByRole('alertdialog')
      .getByRole('button', { name: /^(Confirmer|Dissoudre)/i });
    if (await confirmDissolutionBtn.isVisible()) {
      await confirmDissolutionBtn.click();
    }
    const postDissolveModal = await detectVisibleModal(page);
    if (postDissolveModal && postDissolveModal.kind !== 'endgame') {
      await resolveConstructiveModal(page, postDissolveModal);
    }

    // Advance through snap legislative elections (~40 days)
    await advanceSimulatedDays(page, 42, {
      speed: 4,
      modalHandler: resolveConstructiveModal,
    });

    // Verify new 577-seat hemicycle and 12-month constitutional Art. 12 cooldown
    await openGovernanceTab(page, 'parliament');
    expect(parseFirstInt(await gov.seatsTotal.innerText())).toBe(577);
    const isDissolveDisabled = await gov.dissolveBtn.isDisabled();
    const isCooldownVisible = await gov.dissolveCooldown.isVisible();
    expect(
      isDissolveDisabled || isCooldownVisible,
      "L'article 12 interdit une nouvelle dissolution pendant 12 mois",
    ).toBe(true);

    // Negotiate a coalition / non-censure pact with an eligible parliamentary group
    const negotiateButtons = gov.parliamentPanel.locator('[data-testid^="parliament-negotiate-"]');
    const negCount = await negotiateButtons.count();
    expect(negCount, 'Des groupes parlementaires doivent être négociables').toBeGreaterThan(0);
    for (let i = 0; i < negCount; i += 1) {
      const btn = negotiateButtons.nth(i);
      if ((await btn.isVisible()) && (await btn.isEnabled())) {
        await btn.click();
        const negModal = await detectVisibleModal(page);
        if (negModal && negModal.kind === 'decision') {
          await dec.choiceByIndex(0).click();
        }
        break;
      }
    }

    // 3. Prime Minister + 5 Ministerial Poles Direction
    await openParisHub(page, 'matignon');
    await openGovernanceTab(page, 'cabinet');
    await expect(gov.cabinetPanel).toBeVisible();

    for (const pole of MINISTERIAL_POLE_IDS) {
      await expect(gov.poleCard(pole)).toBeVisible();
      await expect(gov.poleLoyalty(pole)).toBeVisible();
    }

    // Issue constructive directives to PM and 2 ministerial poles
    for (const pole of ['pm', 'bercy', 'sante_social'] as const) {
      const orderBtn = gov.poleOrderBtn(pole);
      if ((await orderBtn.isVisible()) && (await orderBtn.isEnabled())) {
        await orderBtn.click();
        if (await gov.orderModal.isVisible()) {
          const orderOption = gov.orderModal.getByRole('button').first();
          await orderOption.click();
        }
        const m = await detectVisibleModal(page);
        if (m && m.kind !== 'endgame') {
          await resolveConstructiveModal(page, m);
        }
      }
      const loyaltyText = await gov.poleLoyalty(pole).innerText();
      const loyaltyAttr = await gov.poleLoyalty(pole).getAttribute('aria-valuenow');
      const loyaltyVal =
        loyaltyAttr !== null ? Number.parseFloat(loyaltyAttr) : parseFirstInt(loyaltyText);
      expect(loyaltyVal, `La loyauté du pôle ${pole} doit rester saine`).toBeGreaterThanOrEqual(25);
    }

    // 4. Legislative Pipeline: >= 2 Program/Catalog Laws + 1 Free-Text Law
    await openGovernanceTab(page, 'laws');
    await expect(gov.lawsPanel).toBeVisible();

    let lawsSubmitted = 0;
    for (const sourceTab of ['program', 'catalog'] as const) {
      if (lawsSubmitted >= 2) break;
      const tabBtn = gov.lawsTab(sourceTab);
      if (await tabBtn.isVisible()) {
        await tabBtn.click();
      }

      const draftButtons = gov.lawsPanel.locator('[data-testid^="law-draft-btn-"]');
      const count = await draftButtons.count();
      for (let i = 0; i < count && lawsSubmitted < 2; i += 1) {
        const draftBtn = draftButtons.nth(i);
        if (!(await draftBtn.isVisible()) || !(await draftBtn.isEnabled())) {
          continue;
        }
        await draftBtn.click();
        await expect(gov.activeBillCard).toBeVisible();
        await expect(gov.voteBtn).toBeVisible();
        await gov.voteBtn.click();
        lawsSubmitted += 1;

        await advanceSimulatedDays(page, 6, {
          speed: 4,
          modalHandler: resolveConstructiveModal,
        });
        await openGovernanceTab(page, 'laws');
      }
    }
    expect(
      lawsSubmitted,
      'Au moins 2 lois issues du programme ou du catalogue doivent être portées au vote',
    ).toBeGreaterThanOrEqual(2);

    // Propose 1 Free-Text custom law
    if (await gov.lawsTab('freetext').isVisible()) {
      await gov.lawsTab('freetext').click();
      const lawTextarea = gov.lawsPanel.locator('textarea').first();
      if (await lawTextarea.isVisible()) {
        await lawTextarea.fill(
          "Lancer un plan quinquennal de modernisation des hôpitaux publics et de soutien à l'industrie verte",
        );
        const submitLawBtn = gov.lawsPanel
          .getByRole('button', { name: /(Déposer|Proposer|Soumettre|Valider)/i })
          .first();
        await submitLawBtn.click();
        if (await risk.modal.isVisible()) {
          await risk.confirmBtn.click();
        }
        if ((await gov.voteBtn.isVisible()) && (await gov.voteBtn.isEnabled())) {
          await gov.voteBtn.click();
        }
        await advanceSimulatedDays(page, 5, {
          speed: 4,
          modalHandler: resolveConstructiveModal,
        });
      }
    }

    // Verify Promise Ledger tracks progress
    await openGovernanceTab(page, 'promises');
    await expect(gov.promisesPanel).toBeVisible();
    await expect(gov.promiseFidelity).toBeVisible();
    expect(await gov.promiseRows.count()).toBeGreaterThanOrEqual(1);

    // 5. Bercy Fiscal & Annual PLF Budget
    await openParisHub(page, 'bercy');
    await openGovernanceTab(page, 'bercy');
    await expect(gov.bercyPanel).toBeVisible();
    await expect(gov.deficitPct).toBeVisible();
    if ((await gov.plfBtn.isVisible()) && (await gov.plfBtn.isEnabled())) {
      await gov.plfBtn.click();
    } else if ((await gov.applyFiscalBtn.isVisible()) && (await gov.applyFiscalBtn.isEnabled())) {
      await gov.applyFiscalBtn.click();
    }
    const postBercyModal = await detectVisibleModal(page);
    if (postBercyModal && postBercyModal.kind !== 'endgame') {
      await resolveConstructiveModal(page, postBercyModal);
    }

    // 6. International Governance on World Map (>= 2 Diplomatic Dossiers)
    await switchMapScale(page, 'international');
    const pillarsBefore = await readAllGauges(page);

    const targetDossiers: readonly InternationalDossierId[] = [
      'ue_budget_mercosur',
      'ukraine_defense_ue',
      'climat_cop',
    ];
    let resolvedDossiers = 0;

    for (const dossierId of targetDossiers) {
      if (resolvedDossiers >= 2) break;
      await selectWorldDossier(page, dossierId);
      await openGovernanceTab(page, 'diplomacy');
      const actBtn = gov.dossierActBtn(dossierId);
      if ((await actBtn.isVisible()) && (await actBtn.isEnabled())) {
        await actBtn.click();
        const dipModal = await detectVisibleModal(page);
        if (dipModal && dipModal.kind === 'decision') {
          await dec.choiceByIndex(0).click();
        }
        resolvedDossiers += 1;
      }
    }
    expect(
      resolvedDossiers,
      'Au moins 2 dossiers diplomatiques internationaux doivent être traités',
    ).toBeGreaterThanOrEqual(2);

    const pillarsAfter = await assertAllGaugesInBounds(page);
    const pillarDelta =
      Math.abs(pillarsAfter.unionEuropeenne - pillarsBefore.unionEuropeenne) +
      Math.abs(pillarsAfter.alliancesOccidentales - pillarsBefore.alliancesOccidentales) +
      Math.abs(pillarsAfter.influenceMondiale - pillarsBefore.influenceMondiale);
    const diplomacyPanelText = await gov.diplomacyPanel.innerText();
    expect(
      pillarDelta > 0 || /r[ée]solu|accord|sign[ée]|trait[ée]|engag[ée]/i.test(diplomacyPanelText),
      'La résolution de dossiers diplomatiques doit impacter les piliers internationaux ou le statut des dossiers',
    ).toBe(true);

    // 7. Complete 5-Year Quinquennat (-> May 2032) & Bilan Rank S–F + « Continuer en mode libre »
    const endResult = await advanceToDate(page, '2032-05-20', {
      speed: 4,
      modalHandler: resolveConstructiveModal,
      maxIterations: 2600,
    });

    expect(
      endResult.stoppedReason === 'game_ended' || (await gov.endGameSummary.isVisible()),
      'Le Bilan du Quinquennat 2032 doit apparaître au terme du mandat',
    ).toBe(true);
    await expect(gov.endGameSummary).toBeVisible();

    const rankText = (await gov.endGameRank.innerText()).trim();
    expect(rankText, `Le rang historique doit être compris entre S et F (reçu "${rankText}")`).toMatch(
      /\b[SABCDEF]\b/,
    );
    await expect(gov.endGameOutcome).toBeVisible();
    await expect(gov.endGameTimelineChart).toBeVisible();
    await expect(gov.continueFreeModeBtn).toBeVisible();
    await expect(gov.continueFreeModeBtn).toBeEnabled();

    // Click « Continuer en mode libre » and verify clean continuation past May 2032
    await gov.continueFreeModeBtn.click();
    await expect(gov.endGameSummary).toBeHidden();

    const freeModeStart = await readClockState(page);
    expect(
      freeModeStart.dateISO >= '2032-05-01',
      `Le mode libre doit démarrer à partir de mai 2032 (date: ${freeModeStart.dateISO})`,
    ).toBe(true);

    const freeModeAdvance = await advanceSimulatedDays(page, 6, {
      speed: 4,
      modalHandler: resolveConstructiveModal,
    });
    expect(freeModeAdvance.daysAdvanced).toBeGreaterThanOrEqual(5);
    expect(freeModeAdvance.dateISO > freeModeStart.dateISO).toBe(true);
    await expect(gov.endGameSummary).toBeHidden();

    consoleGuard.assertZeroErrors();
  });
});
