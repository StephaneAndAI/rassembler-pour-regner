import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  advanceSimulatedDays,
  advanceToDate,
  detectVisibleModal,
  installDeterministicClock,
  readClockState,
} from './clock';
import type { ModalInterruptInfo } from './clock';
import {
  closeCodexModal,
  gotoApp,
  openCampaignDrawer,
  setPersonNameMode,
} from './navigation';
import {
  COMPASS_AXIS_IDS,
  FRANCE_METRO_REGION_CODES,
  cabinetRiskLocators,
  campaignLocators,
  decisionModalLocators,
  feedLocators,
  hudLocators,
  titleLocators,
  wizardLocators,
} from './selectors';
import type {
  CompassAxisId,
  DifficultyId,
  OriginProfileId,
  PersonNameMode,
} from './selectors';

export interface CandidateSetupOptions {
  seed?: number;
  name?: string;
  party?: string;
  slogan?: string;
  originProfile?: OriginProfileId;
  presetId?: string;
  programText?: string;
  difficulty?: DifficultyId;
  noRollbackMode?: boolean;
  confirmCabinetRiskIfTriggered?: boolean;
  dismissOnboardingCodex?: boolean;
  installClock?: boolean;
  clearStorage?: boolean;
}

export interface WizardCompassSnapshot {
  axes: Record<CompassAxisId, number>;
  label: string;
  promiseCount: number;
}

export interface PlayCampaignToPresidencyOptions extends CandidateSetupOptions {
  skipWizard?: boolean;
  personNameMode?: PersonNameMode;
  maxCampaignCycles?: number;
}

const DEFAULT_CANDIDATE_NAME = 'Camille Moreau';
const DEFAULT_CANDIDATE_PARTY = 'Cap République';
const DEFAULT_CANDIDATE_SLOGAN = 'Unir pour bâtir 2032';
const DEFAULT_PROGRAM_TEXT =
  "Réindustrialiser la France, défendre l'hôpital public et nos maires ruraux, protéger le pouvoir d'achat sans augmenter la TVA, investir dans le nucléaire et la transition énergétique, et renforcer la souveraineté européenne.";

export async function startNewGameFromTitle(page: Page): Promise<void> {
  const title = titleLocators(page);
  const wizard = wizardLocators(page);
  await expect(title.root).toBeVisible();
  await title.newGameBtn.click();
  await expect(wizard.root).toBeVisible();
}

export async function fillWizardStep1(
  page: Page,
  opts: Pick<CandidateSetupOptions, 'name' | 'party' | 'slogan'>,
): Promise<void> {
  const wizard = wizardLocators(page);
  await expect(wizard.root).toBeVisible();

  await wizard.nameInput.fill(opts.name ?? DEFAULT_CANDIDATE_NAME);
  await wizard.partyInput.fill(opts.party ?? DEFAULT_CANDIDATE_PARTY);
  if (await wizard.sloganInput.isVisible()) {
    await wizard.sloganInput.fill(opts.slogan ?? DEFAULT_CANDIDATE_SLOGAN);
  }

  await wizard.nextBtn.click();
  await expect(wizard.stepIndicator).toHaveAttribute('data-step', '2');
}

export async function fillWizardStep2(
  page: Page,
  opts: Pick<CandidateSetupOptions, 'originProfile' | 'presetId'>,
): Promise<void> {
  const wizard = wizardLocators(page);
  await expect(wizard.stepIndicator).toHaveAttribute('data-step', '2');

  if (opts.presetId) {
    const preset = wizard.presetCard(opts.presetId);
    await expect(preset).toBeVisible();
    await preset.click();
  }

  if (opts.originProfile) {
    const origin = wizard.originCard(opts.originProfile);
    await expect(origin).toBeVisible();
    await origin.click();
    await expect(origin).toHaveAttribute('aria-pressed', 'true');
  }

  await wizard.nextBtn.click();
  await expect(wizard.stepIndicator).toHaveAttribute('data-step', '3');
}

export async function fillWizardStep3(
  page: Page,
  opts: Pick<CandidateSetupOptions, 'programText' | 'difficulty' | 'noRollbackMode'>,
): Promise<void> {
  const wizard = wizardLocators(page);
  await expect(wizard.stepIndicator).toHaveAttribute('data-step', '3');

  const programText = opts.programText ?? DEFAULT_PROGRAM_TEXT;
  await wizard.programInput.fill(programText);

  const difficulty: DifficultyId = opts.difficulty ?? 'facile';
  const diffCard = wizard.difficultyCard(difficulty);
  await expect(diffCard).toBeVisible();
  await diffCard.click();
  await expect(diffCard).toHaveAttribute('aria-pressed', 'true');

  if (opts.noRollbackMode !== undefined && (await wizard.noRollbackToggle.isVisible())) {
    const isChecked = await wizard.noRollbackToggle.isChecked();
    if (isChecked !== opts.noRollbackMode) {
      await wizard.noRollbackToggle.click();
    }
  }
}

export async function readWizardCompass(page: Page): Promise<WizardCompassSnapshot> {
  const wizard = wizardLocators(page);
  await expect(wizard.compass).toBeVisible();

  const axes: Record<CompassAxisId, number> = {
    economie: 0,
    social: 0,
    ecologie: 0,
    europe: 0,
    autorite: 0,
  };

  for (const axis of COMPASS_AXIS_IDS) {
    const el = wizard.compassAxis(axis);
    const raw =
      (await el.getAttribute('aria-valuenow')) ?? (await el.getAttribute('data-value')) ?? '0';
    const parsed = Number.parseFloat(raw);
    axes[axis] = Number.isFinite(parsed) ? parsed : 0;
  }

  const label = (await wizard.compassLabel.isVisible())
    ? (await wizard.compassLabel.innerText()).trim()
    : '';
  const promiseCount = await wizard.promiseItems.count();

  return { axes, label, promiseCount };
}

export async function completeNewGameWizard(
  page: Page,
  options?: CandidateSetupOptions,
): Promise<void> {
  const installClock = options?.installClock ?? true;
  if (installClock) {
    await installDeterministicClock(page);
  }

  await gotoApp(page, {
    seed: options?.seed,
    clearStorage: options?.clearStorage,
  });

  await startNewGameFromTitle(page);
  await fillWizardStep1(page, {
    name: options?.name,
    party: options?.party,
    slogan: options?.slogan,
  });
  await fillWizardStep2(page, {
    originProfile: options?.originProfile,
    presetId: options?.presetId,
  });
  await fillWizardStep3(page, {
    programText: options?.programText,
    difficulty: options?.difficulty,
    noRollbackMode: options?.noRollbackMode,
  });

  const wizard = wizardLocators(page);
  await wizard.launchBtn.click();

  const risk = cabinetRiskLocators(page);
  const hud = hudLocators(page);

  // If the declared free-text program triggers a Cabinet risk gate, handle it cleanly.
  if (options?.confirmCabinetRiskIfTriggered !== false) {
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
  }

  await expect(hud.shell).toBeVisible();
  await expect(hud.date).toBeVisible();

  if (options?.dismissOnboardingCodex) {
    const feed = feedLocators(page);
    if (await feed.codexModal.isVisible()) {
      await closeCodexModal(page);
    }
  }
}

async function readParrainagesProgress(
  page: Page,
): Promise<{ total: number; depts: number; validated: boolean }> {
  const camp = campaignLocators(page);
  if (!(await camp.parrainagesTracker.isVisible())) {
    return { total: 0, depts: 0, validated: false };
  }

  const [totalAttr, deptsAttr, validatedAttr] = await Promise.all([
    camp.parrainagesTracker.getAttribute('data-total'),
    camp.parrainagesTracker.getAttribute('data-depts'),
    camp.parrainagesTracker.getAttribute('data-validated'),
  ]);

  const totalFromTotalEl =
    totalAttr ?? (await camp.parrainagesTotal.getAttribute('data-total'));
  const deptsFromDeptsEl =
    deptsAttr ?? (await camp.parrainagesDepts.getAttribute('data-depts'));

  const total = Number.parseInt(totalFromTotalEl ?? '0', 10);
  const depts = Number.parseInt(deptsFromDeptsEl ?? '0', 10);

  return {
    total: Number.isFinite(total) ? total : 0,
    depts: Number.isFinite(depts) ? depts : 0,
    validated: validatedAttr === 'true' || (total >= 500 && depts >= 30),
  };
}

async function handleCampaignModal(page: Page, info: ModalInterruptInfo): Promise<'continue' | 'stop'> {
  if (info.kind === 'endgame') {
    return 'stop';
  }

  if (info.kind === 'cabinet_risk') {
    await cabinetRiskLocators(page).cancelBtn.click();
    return 'continue';
  }

  if (info.kind === 'election') {
    const camp = campaignLocators(page);
    await expect(camp.electionContinueBtn).toBeVisible();
    await camp.electionContinueBtn.click();
    return 'continue';
  }

  if (info.kind === 'debate') {
    const camp = campaignLocators(page);
    for (let roundStep = 0; roundStep < 12; roundStep += 1) {
      if (!(await camp.debateModal.isVisible())) {
        break;
      }
      if (await camp.debateFinishBtn.isVisible()) {
        await camp.debateFinishBtn.click();
        break;
      }
      const firstChoice = camp.debateChoiceButtons.first();
      if (await firstChoice.isVisible()) {
        await firstChoice.click();
      } else {
        break;
      }
    }
    return 'continue';
  }

  if (info.kind === 'decision') {
    const dec = decisionModalLocators(page);
    await expect(dec.choiceByIndex(0)).toBeVisible();
    await dec.choiceByIndex(0).click();
  }

  return 'continue';
}

async function performCampaignAction(
  page: Page,
  action: 'mayors' | 'visit' | 'tv' | 'radio',
  regionIndex: number,
): Promise<boolean> {
  await openCampaignDrawer(page);
  const camp = campaignLocators(page);

  const actionBtn =
    action === 'mayors'
      ? camp.mayorsBtn
      : action === 'visit'
        ? camp.visitBtn
        : action === 'tv'
          ? camp.tvBtn
          : camp.radioBtn;

  if (!(await actionBtn.isVisible()) || !(await actionBtn.isEnabled())) {
    return false;
  }

  await actionBtn.click();

  if (action === 'visit' && (await camp.visitRegionSelect.isVisible())) {
    const targetRegion =
      FRANCE_METRO_REGION_CODES[regionIndex % FRANCE_METRO_REGION_CODES.length];
    if (targetRegion) {
      await camp.visitRegionSelect.selectOption(targetRegion).catch(() => undefined);
    }
  }

  if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
    await camp.actionSubmitBtn.click();
  }

  // Resolve any immediate modal triggered by the action (e.g., TV Q&A or regional encounter).
  const modal = await detectVisibleModal(page);
  if (modal && modal.kind !== 'endgame') {
    await handleCampaignModal(page, modal);
  }

  return true;
}

export async function playCampaignToPresidency(
  page: Page,
  options?: PlayCampaignToPresidencyOptions,
): Promise<void> {
  if (!options?.skipWizard) {
    await completeNewGameWizard(page, {
      ...options,
      originProfile: options?.originProfile ?? 'maire_de_terrain',
      difficulty: options?.difficulty ?? 'facile',
      dismissOnboardingCodex: true,
    });
  } else {
    const feed = feedLocators(page);
    if (await feed.codexModal.isVisible()) {
      await closeCodexModal(page);
    }
  }

  if (options?.personNameMode) {
    await setPersonNameMode(page, options.personNameMode);
  }

  const hud = hudLocators(page);
  const maxCycles = options?.maxCampaignCycles ?? 60;
  let regionCursor = 0;

  for (let cycle = 0; cycle < maxCycles; cycle += 1) {
    const phase = await hud.shell.getAttribute('data-phase');
    if (phase === 'presidency') {
      await expect(hud.shell).toHaveAttribute('data-phase', 'presidency');
      return;
    }

    if (phase === 'ended') {
      const clock = await readClockState(page);
      throw new Error(
        `playCampaignToPresidency ended prematurely in defeat (phase="ended") on ${clock.dateISO} (day ${clock.day}).`,
      );
    }

    const activeModal = await detectVisibleModal(page);
    if (activeModal) {
      if (activeModal.kind === 'endgame') {
        const clock = await readClockState(page);
        throw new Error(
          `playCampaignToPresidency reached EndGameSummary before Presidency on ${clock.dateISO} (day ${clock.day}).`,
        );
      }
      await handleCampaignModal(page, activeModal);
      continue;
    }

    const clock = await readClockState(page);

    if (phase === 'campaign' && clock.dateISO < '2027-03-12') {
      const parrainages = await readParrainagesProgress(page);
      if (!parrainages.validated) {
        const acted = await performCampaignAction(page, 'mayors', regionCursor);
        if (!acted) {
          await performCampaignAction(page, 'visit', regionCursor);
        }
        regionCursor += 1;
      } else {
        await performCampaignAction(page, cycle % 2 === 0 ? 'tv' : 'radio', regionCursor);
        regionCursor += 1;
      }
    } else if (phase === 'campaign' || phase === 'between_rounds') {
      const mediaAction = cycle % 3 === 0 ? 'tv' : cycle % 3 === 1 ? 'visit' : 'radio';
      await performCampaignAction(page, mediaAction, regionCursor);
      regionCursor += 1;
    }

    const commonOptions = {
      speed: 4 as const,
      autoResolveModals: 'first' as const,
      modalHandler: handleCampaignModal,
      stopWhen: async (p: Page) => {
        const currentPhase = await hudLocators(p).shell.getAttribute('data-phase');
        return currentPhase === 'presidency' || currentPhase === 'ended';
      },
      pauseOnFinish: true,
    };

    const result =
      clock.dateISO >= '2027-05-02'
        ? await advanceToDate(page, '2027-05-16', commonOptions)
        : await advanceSimulatedDays(page, clock.dateISO < '2027-04-15' ? 5 : 2, commonOptions);

    if (result.stoppedReason === 'game_ended') {
      throw new Error(
        `playCampaignToPresidency hit EndGameSummary on ${result.dateISO} (day ${result.endDay}).`,
      );
    }
  }

  await expect(hud.shell).toHaveAttribute('data-phase', 'presidency');
}
