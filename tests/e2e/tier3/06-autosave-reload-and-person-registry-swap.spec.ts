import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  FRANCE_METRO_REGION_CODES,
  MINISTERIAL_POLE_IDS,
  advanceSimulatedDays,
  advanceToDate,
  assertFrenchUiOnly,
  assertNoRealPoliticianNamesVisible,
  assertSnapshotsEqual,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  captureGameSnapshot,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  freeTextModalLocators,
  governanceLocators,
  hudLocators,
  openCampaignDrawer,
  openFreeTextModal,
  openGovernanceTab,
  openNewsFeed,
  openParisHub,
  readAutoSaveBadge,
  readClockState,
  setPersonNameMode,
  setSimulationSpeed,
  switchMapScale,
  titleLocators,
  togglePauseWithKeyboard,
  waitForAutoSaveUpdate,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

async function advanceCampaignToPresidencyAuditingFictionalSafe(
  page: Page,
): Promise<{ auditedElectionModal: boolean; auditedDebateModal: boolean }> {
  let auditedElectionModal = false;
  let auditedDebateModal = false;
  let regionCursor = 0;

  const hud = hudLocators(page);
  const camp = campaignLocators(page);

  const handleModalWithLeakAudit = async (
    p: Page,
    info: ModalInterruptInfo,
  ): Promise<'continue' | 'stop'> => {
    await assertNoRealPoliticianNamesVisible(p);

    if (info.kind === 'endgame') {
      return 'stop';
    }
    if (info.kind === 'cabinet_risk') {
      await cabinetRiskLocators(p).cancelBtn.click();
      return 'continue';
    }
    if (info.kind === 'election') {
      auditedElectionModal = true;
      await expect(campaignLocators(p).electionModal).toBeVisible();
      await assertNoRealPoliticianNamesVisible(p);
      await campaignLocators(p).electionContinueBtn.click();
      return 'continue';
    }
    if (info.kind === 'debate') {
      auditedDebateModal = true;
      const c = campaignLocators(p);
      await expect(c.debateModal).toBeVisible();
      await assertNoRealPoliticianNamesVisible(p);
      for (let round = 0; round < 12; round += 1) {
        if (!(await c.debateModal.isVisible())) {
          break;
        }
        await assertNoRealPoliticianNamesVisible(p);
        if (await c.debateFinishBtn.isVisible()) {
          await c.debateFinishBtn.click();
          break;
        }
        const firstBtn = c.debateChoiceButtons.first();
        if (await firstBtn.isVisible()) {
          await firstBtn.click();
        } else {
          break;
        }
      }
      return 'continue';
    }
    if (info.kind === 'decision') {
      await decisionModalLocators(p).choiceByIndex(0).click();
    }
    return 'continue';
  };

  for (let cycle = 0; cycle < 60; cycle += 1) {
    const phase = await hud.shell.getAttribute('data-phase');
    if (phase === 'presidency') {
      break;
    }
    if (phase === 'ended') {
      throw new Error('Campaign ended prematurely in defeat while auditing fictional_safe mode');
    }

    const activeModal = await detectVisibleModal(page);
    if (activeModal) {
      await handleModalWithLeakAudit(page, activeModal);
      continue;
    }

    const clock = await readClockState(page);
    await openCampaignDrawer(page);

    if (phase === 'campaign' && clock.dateISO < '2027-03-12') {
      const targetBtn = (await camp.mayorsBtn.isEnabled()) ? camp.mayorsBtn : camp.visitBtn;
      if (await targetBtn.isEnabled()) {
        await targetBtn.click();
        if (await camp.visitRegionSelect.isVisible()) {
          const regionCode =
            FRANCE_METRO_REGION_CODES[regionCursor % FRANCE_METRO_REGION_CODES.length];
          if (regionCode) {
            await camp.visitRegionSelect.selectOption(regionCode).catch(() => undefined);
          }
        }
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
        regionCursor += 1;
      }
    } else if (phase === 'campaign' || phase === 'between_rounds') {
      const btn = cycle % 2 === 0 ? camp.tvBtn : camp.radioBtn;
      if (await btn.isEnabled()) {
        await btn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
      }
    }

    const afterActionModal = await detectVisibleModal(page);
    if (afterActionModal) {
      await handleModalWithLeakAudit(page, afterActionModal);
    }

    const commonOpts = {
      speed: 4 as const,
      modalHandler: handleModalWithLeakAudit,
      stopWhen: async (p: Page) => {
        const currentPhase = await hudLocators(p).shell.getAttribute('data-phase');
        return currentPhase === 'presidency' || currentPhase === 'ended';
      },
      pauseOnFinish: true,
    };

    if (clock.dateISO >= '2027-05-02') {
      await advanceToDate(page, '2027-05-16', commonOpts);
    } else {
      await advanceSimulatedDays(page, clock.dateISO < '2027-04-15' ? 5 : 2, commonOpts);
    }
  }

  await expect(hud.shell).toHaveAttribute('data-phase', 'presidency');
  return { auditedElectionModal, auditedDebateModal };
}

test.describe('Tier 3.6 — Auto-Save Systématique (Post-Décision & Fin de Journée) & Bascule Registre Personnalités', () => {
  test('3.6A — Auto-save post_decision (en pause) ET end_of_day (+1 jour sans décision) → rechargement dur → Reprendre → snapshots identiques', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    // Use live clock so hard page.reload() tests real persistence cleanly without virtual clock resets.
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.AUTOSAVE_RELOAD,
      difficulty: 'moyen',
      originProfile: 'maire_de_terrain',
      name: 'Thomas Renaud',
      party: 'Horizon Civique',
      dismissOnboardingCodex: true,
      clearStorage: true,
      installClock: false,
    });

    const hud = hudLocators(page);
    const title = titleLocators(page);

    // Switch to non-default scale ('paris') and pause simulation.
    await switchMapScale(page, 'paris');
    await setSimulationSpeed(page, 0);

    // ------------------------------------------------------------------
    // Part 1 — post_decision auto-save while simulation clock is paused
    // ------------------------------------------------------------------
    const clockBeforeDecision = await readClockState(page);
    const badgeBeforeDecision = await readAutoSaveBadge(page);

    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    await ft.input.fill(
      "Je m'engage à défendre l'hôpital public et à soutenir les maires ruraux dans toute la France.",
    );
    await ft.submitBtn.click();

    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
      await expect(risk.modal).toBeHidden();
    }
    await expect(ft.modal).toBeHidden();

    const badgePostDecision = await waitForAutoSaveUpdate(
      page,
      badgeBeforeDecision.seq,
      'post_decision',
    );
    expect(badgePostDecision.trigger).toBe('post_decision');
    expect(badgePostDecision.text).toMatch(/Sauvegard[ée]/i);

    const clockAfterDecision = await readClockState(page);
    expect(
      clockAfterDecision.day,
      'post_decision auto-save must occur immediately while still paused on the same day',
    ).toBe(clockBeforeDecision.day);

    const snapPostDecision = await captureGameSnapshot(page);
    expect(snapPostDecision.activeScale).toBe('paris');
    expect(snapPostDecision.phase).toBe('campaign');

    // Hard browser reload → Resume from Title Screen → exact snapshot match.
    await page.reload({ waitUntil: 'networkidle' });
    await expect(title.root).toBeVisible();
    await expect(title.resumeBtn).toBeVisible();
    await expect(title.resumeBtn).toBeEnabled();
    await title.resumeBtn.click();
    await expect(hud.shell).toBeVisible();

    const snapAfterReload1 = await captureGameSnapshot(page);
    assertSnapshotsEqual(snapPostDecision, snapAfterReload1);
    expect(snapAfterReload1.activeScale).toBe('paris');

    // ------------------------------------------------------------------
    // Part 2 — end_of_day auto-save (+1 simulated day, zero player decision)
    // ------------------------------------------------------------------
    await switchMapScale(page, 'international');
    await setSimulationSpeed(page, 0);

    const dayBeforeAdvance = (await readClockState(page)).day;
    const badgeBeforeAdvance = await readAutoSaveBadge(page);

    await setSimulationSpeed(page, 4);
    await expect
      .poll(
        async () => (await readClockState(page)).day,
        {
          timeout: 10_000,
          message: 'Expected simulated clock to advance by at least +1 day for end_of_day auto-save',
        },
      )
      .toBeGreaterThanOrEqual(dayBeforeAdvance + 1);

    // Pause immediately via Spacebar without issuing any decision.
    await togglePauseWithKeyboard(page);
    const clockAfterAdvance = await readClockState(page);
    if (!clockAfterAdvance.isPaused) {
      await setSimulationSpeed(page, 0);
    }

    const badgeEndOfDay = await waitForAutoSaveUpdate(page, badgeBeforeAdvance.seq, 'end_of_day');
    expect(badgeEndOfDay.trigger).toBe('end_of_day');
    expect(badgeEndOfDay.text).toMatch(/Sauvegard[ée]/i);

    const snapEndOfDay = await captureGameSnapshot(page);
    expect(snapEndOfDay.day).toBeGreaterThanOrEqual(dayBeforeAdvance + 1);
    expect(snapEndOfDay.activeScale).toBe('international');

    // Second hard browser reload → Resume → exact snapshot match.
    await page.reload({ waitUntil: 'networkidle' });
    await expect(title.root).toBeVisible();
    await expect(title.resumeBtn).toBeVisible();
    await title.resumeBtn.click();
    await expect(hud.shell).toBeVisible();

    const snapAfterReload2 = await captureGameSnapshot(page);
    assertSnapshotsEqual(snapEndOfDay, snapAfterReload2);
    expect(snapAfterReload2.activeScale).toBe('international');

    consoleGuard.assertZeroErrors();
  });

  test('3.6B — Bascule complète personRegistry real → fictional_safe → real (13 candidats, Presse, Élections/Débat & 24 PM/ministres)', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.REGISTRY_SWAP,
      difficulty: 'facile',
      originProfile: 'maire_de_terrain',
      name: 'Claire Valois',
      party: 'Cap République',
      dismissOnboardingCodex: true,
      clearStorage: true,
      installClock: true,
    });

    const camp = campaignLocators(page);
    const gov = governanceLocators(page);

    // ------------------------------------------------------------------
    // 1. Default 'real' mode in Campaign displays real 2027 candidates
    // ------------------------------------------------------------------
    await expect(camp.pollsPanel).toBeVisible();
    const realCandidateCount = await camp.pollsCandidateRows.count();
    expect(
      realCandidateCount,
      'Polls barometer must display all 13 real 2027 presidential candidates',
    ).toBeGreaterThanOrEqual(13);

    const pollsRealText = await camp.pollsPanel.innerText();
    expect(pollsRealText).toMatch(/Marine Le Pen/i);
    expect(pollsRealText).toMatch(/Jean-Luc M[ée]lenchon/i);
    expect(pollsRealText).toMatch(/[ÉE]douard Philippe|Rapha[ëe]l Glucksmann/i);

    // ------------------------------------------------------------------
    // 2. Switch to 'fictional_safe' and audit all Campaign surfaces
    // ------------------------------------------------------------------
    await setPersonNameMode(page, 'fictional_safe');

    const fictionalCandidateCount = await camp.pollsCandidateRows.count();
    expect(
      fictionalCandidateCount,
      'All 13 candidate slots must remain populated in fictional_safe mode',
    ).toBeGreaterThanOrEqual(13);

    for (let i = 0; i < fictionalCandidateCount; i += 1) {
      const rowText = (await camp.pollsCandidateRows.nth(i).innerText()).trim();
      expect(rowText.length, `Fictional candidate row #${i} must not be empty`).toBeGreaterThan(2);
    }

    await openNewsFeed(page);
    await assertNoRealPoliticianNamesVisible(page);

    await switchMapScale(page, 'national');
    await assertNoRealPoliticianNamesVisible(page);

    await switchMapScale(page, 'paris');
    await assertNoRealPoliticianNamesVisible(page);

    // ------------------------------------------------------------------
    // 3. Play through Round 1, Debate & Round 2 under 'fictional_safe'
    // ------------------------------------------------------------------
    const modalAudit = await advanceCampaignToPresidencyAuditingFictionalSafe(page);
    expect(
      modalAudit.auditedElectionModal,
      'ElectionResultsModal must be audited with zero real-name leaks in fictional_safe mode',
    ).toBe(true);
    expect(
      modalAudit.auditedDebateModal,
      'DebateModal must be audited with zero real-name leaks in fictional_safe mode',
    ).toBe(true);

    // ------------------------------------------------------------------
    // 4. Presidency audit: Cabinet (1 PM + 5 poles) & full 24 PM/Minister pool
    // ------------------------------------------------------------------
    await openParisHub(page, 'matignon');
    if (!(await gov.cabinetPanel.isVisible())) {
      await openGovernanceTab(page, 'cabinet');
    }
    await expect(gov.cabinetPanel).toBeVisible();

    for (const pole of MINISTERIAL_POLE_IDS) {
      await expect(gov.poleCard(pole)).toBeVisible();
    }
    await assertNoRealPoliticianNamesVisible(page);

    // Open PM replacement pool modal and verify zero real names across all pool candidates.
    await gov.poleReplaceBtn('pm').click();
    await expect(gov.poolModal).toBeVisible();
    expect(await gov.poolCandidates.count()).toBeGreaterThanOrEqual(1);
    await assertNoRealPoliticianNamesVisible(page);
    await page.keyboard.press('Escape');
    if (await gov.poolModal.isVisible()) {
      const closePoolBtn = gov.poolModal.getByRole('button', { name: /^(Fermer|Annuler)$/i }).first();
      if (await closePoolBtn.isVisible()) {
        await closePoolBtn.click();
      }
    }
    await expect(gov.poolModal).toBeHidden();

    // Open Bercy ministerial pool modal and verify zero real names there too.
    await gov.poleReplaceBtn('bercy').click();
    await expect(gov.poolModal).toBeVisible();
    expect(await gov.poolCandidates.count()).toBeGreaterThanOrEqual(1);
    await assertNoRealPoliticianNamesVisible(page);
    await page.keyboard.press('Escape');
    if (await gov.poolModal.isVisible()) {
      const closePoolBtn = gov.poolModal.getByRole('button', { name: /^(Fermer|Annuler)$/i }).first();
      if (await closePoolBtn.isVisible()) {
        await closePoolBtn.click();
      }
    }
    await expect(gov.poolModal).toBeHidden();

    await openNewsFeed(page);
    await assertNoRealPoliticianNamesVisible(page);

    // ------------------------------------------------------------------
    // 5. Swap back to 'real' mode and verify immediate restoration
    // ------------------------------------------------------------------
    await setPersonNameMode(page, 'real');

    if (!(await gov.cabinetPanel.isVisible())) {
      await openGovernanceTab(page, 'cabinet');
    }
    await gov.poleReplaceBtn('pm').click();
    await expect(gov.poolModal).toBeVisible();

    const restoredPoolText = await gov.poolModal.innerText();
    expect(
      restoredPoolText,
      'Swapping back to real mode must immediately restore real 2027 PM/Cabinet identities',
    ).toMatch(
      /Lecornu|Bertrand|Castets|Tondelier|Bardella|Attal|Bayrou|Darmanin|Barnier|Cazeneuve|Wauquiez|Ruffin|Bompard|Delga|Vallaud/i,
    );
    expect(restoredPoolText).not.toMatch(/\{\{(person|party):[^}]+\}\}/i);

    await page.keyboard.press('Escape');
    if (await gov.poolModal.isVisible()) {
      const closePoolBtn = gov.poolModal.getByRole('button', { name: /^(Fermer|Annuler)$/i }).first();
      if (await closePoolBtn.isVisible()) {
        await closePoolBtn.click();
      }
    }

    await assertFrenchUiOnly(page);
    consoleGuard.assertZeroErrors();
  });
});
