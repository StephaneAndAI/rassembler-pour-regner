import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  SPEED_INTERVAL_MS,
  cabinetRiskLocators,
  campaignLocators,
  decisionModalLocators,
  governanceLocators,
  hudLocators,
} from './selectors';
import type { DecisionMode, SpeedLevel } from './selectors';

export interface ClockSnapshot {
  day: number;
  dateISO: string;
  dateLabel: string;
  speed: SpeedLevel;
  isPaused: boolean;
  pauseReason: string | null;
}

export interface ModalInterruptInfo {
  kind: 'decision' | 'election' | 'debate' | 'cabinet_risk' | 'endgame';
  decisionMode?: DecisionMode;
  title?: string;
}

export interface AdvanceDaysOptions {
  speed?: Exclude<SpeedLevel, 0>;
  stopOnModal?: boolean;
  stopOnDecisionModes?: DecisionMode[];
  autoResolveModals?: 'none' | 'first';
  modalHandler?: (page: Page, info: ModalInterruptInfo) => Promise<'continue' | 'stop'>;
  stopWhen?: (page: Page, snapshot: ClockSnapshot) => Promise<boolean>;
  resumeAutoPause?: boolean;
  pauseOnFinish?: boolean;
  maxIterations?: number;
}

export interface AdvanceResult {
  startDay: number;
  endDay: number;
  daysAdvanced: number;
  dateISO: string;
  stoppedReason: 'target_reached' | 'modal_opened' | 'predicate_matched' | 'game_ended';
  handledModals: number;
  lastModal?: ModalInterruptInfo;
}

const MAX_STAGNANT_ITERATIONS = 12;

export async function installDeterministicClock(
  page: Page,
  startTimeISO?: string,
): Promise<void> {
  if (startTimeISO) {
    await page.clock.install({ time: new Date(startTimeISO) });
  } else {
    await page.clock.install();
  }
}

function parseSpeedLevel(raw: string | null): SpeedLevel | null {
  if (raw === '0') return 0;
  if (raw === '1') return 1;
  if (raw === '2') return 2;
  if (raw === '3') return 3;
  if (raw === '4') return 4;
  return null;
}

function parseDecisionMode(raw: string | null): DecisionMode | undefined {
  if (raw === 'free_text' || raw === 'guided' || raw === 'consequence') {
    return raw;
  }
  return undefined;
}

export async function readClockState(page: Page): Promise<ClockSnapshot> {
  const hud = hudLocators(page);
  await expect(hud.date).toBeVisible();

  const [dayAttr, dateISOAttr, dateLabelRaw, speedAttr, pausedAttr] = await Promise.all([
    hud.date.getAttribute('data-day'),
    hud.date.getAttribute('data-date-iso'),
    hud.date.innerText(),
    hud.speedControls.getAttribute('data-speed'),
    hud.speedControls.getAttribute('data-paused'),
  ]);

  const parsedDay = dayAttr !== null ? Number.parseInt(dayAttr, 10) : Number.NaN;
  const day = Number.isFinite(parsedDay) ? parsedDay : 0;
  const dateISO = dateISOAttr?.trim() ?? '';
  const dateLabel = dateLabelRaw.trim();

  let speed: SpeedLevel = parseSpeedLevel(speedAttr) ?? 0;
  if (speedAttr === null) {
    for (const candidate of [0, 1, 2, 3, 4] as const) {
      const pressed = await hud.speedBtn(candidate).getAttribute('aria-pressed');
      if (pressed === 'true') {
        speed = candidate;
        break;
      }
    }
  }

  const isPaused = pausedAttr !== null ? pausedAttr === 'true' : speed === 0;
  const pauseReasonVisible = await hud.pauseReason.isVisible();
  const pauseReason = pauseReasonVisible ? (await hud.pauseReason.innerText()).trim() : null;

  return {
    day,
    dateISO,
    dateLabel,
    speed,
    isPaused,
    pauseReason,
  };
}

export async function setSimulationSpeed(page: Page, speed: SpeedLevel): Promise<void> {
  const hud = hudLocators(page);
  const btn = hud.speedBtn(speed);
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  if (speed === 0) {
    await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');
  } else {
    await expect(hud.speedControls).toHaveAttribute('data-paused', 'false');
    await expect(hud.speedControls).toHaveAttribute('data-speed', String(speed));
  }
}

export async function togglePauseWithKeyboard(page: Page): Promise<void> {
  await page.keyboard.press('Space');
}

export async function setSpeedWithKeyboard(
  page: Page,
  speed: Exclude<SpeedLevel, 0>,
): Promise<void> {
  await page.keyboard.press(String(speed));
}

export async function detectVisibleModal(page: Page): Promise<ModalInterruptInfo | null> {
  const gov = governanceLocators(page);
  if (await gov.endGameSummary.isVisible()) {
    return { kind: 'endgame' };
  }

  const risk = cabinetRiskLocators(page);
  if (await risk.modal.isVisible()) {
    const message = (await risk.message.isVisible())
      ? (await risk.message.innerText()).trim()
      : undefined;
    return { kind: 'cabinet_risk', title: message };
  }

  const camp = campaignLocators(page);
  if (await camp.electionModal.isVisible()) {
    return { kind: 'election' };
  }

  if (await camp.debateModal.isVisible()) {
    return { kind: 'debate' };
  }

  const dec = decisionModalLocators(page);
  if (await dec.modal.isVisible()) {
    const modeAttr = await dec.modal.getAttribute('data-decision-mode');
    const title = (await dec.title.isVisible())
      ? (await dec.title.innerText()).trim()
      : undefined;
    return {
      kind: 'decision',
      decisionMode: parseDecisionMode(modeAttr),
      title,
    };
  }

  return null;
}

async function autoResolveModalFirstChoice(
  page: Page,
  info: ModalInterruptInfo,
): Promise<void> {
  if (info.kind === 'cabinet_risk') {
    const risk = cabinetRiskLocators(page);
    await risk.cancelBtn.click();
    return;
  }

  if (info.kind === 'election') {
    const camp = campaignLocators(page);
    await camp.electionContinueBtn.click();
    return;
  }

  if (info.kind === 'debate') {
    const camp = campaignLocators(page);
    if (await camp.debateFinishBtn.isVisible()) {
      await camp.debateFinishBtn.click();
      return;
    }
    const firstDebateChoice = camp.debateChoiceButtons.first();
    await expect(firstDebateChoice).toBeVisible();
    await firstDebateChoice.click();
    return;
  }

  if (info.kind === 'decision') {
    const dec = decisionModalLocators(page);
    const firstChoice = dec.choiceByIndex(0);
    await expect(firstChoice).toBeVisible();
    await firstChoice.click();
  }
}

interface SteppingLoopConfig {
  isGoalReached: (snapshot: ClockSnapshot) => boolean;
  goalDescription: string;
  options?: AdvanceDaysOptions;
  defaultMaxIterations: number;
}

async function runBoundedSteppingLoop(
  page: Page,
  config: SteppingLoopConfig,
): Promise<AdvanceResult> {
  const options = config.options ?? {};
  const speed: Exclude<SpeedLevel, 0> = options.speed ?? 4;
  const autoResolveModals = options.autoResolveModals ?? 'none';
  const stopOnModal =
    options.stopOnModal ??
    (autoResolveModals === 'first' || options.modalHandler !== undefined ? false : true);
  const resumeAutoPause = options.resumeAutoPause ?? true;
  const pauseOnFinish = options.pauseOnFinish ?? true;
  const maxIterations = options.maxIterations ?? config.defaultMaxIterations;
  const stepMs = SPEED_INTERVAL_MS[speed] + 80;

  const initial = await readClockState(page);
  let current = initial;
  let handledModals = 0;
  let lastModal: ModalInterruptInfo | undefined;
  let stagnantIterations = 0;
  let totalIterations = 0;

  const hud = hudLocators(page);

  try {
    if (config.isGoalReached(current)) {
      return {
        startDay: initial.day,
        endDay: current.day,
        daysAdvanced: 0,
        dateISO: current.dateISO,
        stoppedReason: 'target_reached',
        handledModals: 0,
      };
    }

    const initialModal = await detectVisibleModal(page);
    if (!initialModal) {
      await setSimulationSpeed(page, speed);
    }

    while (!config.isGoalReached(current)) {
      totalIterations += 1;
      if (totalIterations > maxIterations) {
        throw new Error(
          `Simulation clock exceeded maxIterations (${maxIterations}) while waiting for ${config.goalDescription}. ` +
            `Current day=${current.day}, dateISO=${current.dateISO}, paused=${String(current.isPaused)}, ` +
            `pauseReason=${current.pauseReason ?? 'none'}, handledModals=${handledModals}.`,
        );
      }

      if (options.stopWhen && (await options.stopWhen(page, current))) {
        return {
          startDay: initial.day,
          endDay: current.day,
          daysAdvanced: current.day - initial.day,
          dateISO: current.dateISO,
          stoppedReason: 'predicate_matched',
          handledModals,
          lastModal,
        };
      }

      const visibleModal = await detectVisibleModal(page);
      if (visibleModal) {
        lastModal = visibleModal;

        if (visibleModal.kind === 'endgame') {
          return {
            startDay: initial.day,
            endDay: current.day,
            daysAdvanced: current.day - initial.day,
            dateISO: current.dateISO,
            stoppedReason: 'game_ended',
            handledModals,
            lastModal,
          };
        }

        const shouldStopForDecisionMode =
          visibleModal.kind === 'decision' &&
          visibleModal.decisionMode !== undefined &&
          options.stopOnDecisionModes?.includes(visibleModal.decisionMode) === true;

        if (stopOnModal || shouldStopForDecisionMode) {
          return {
            startDay: initial.day,
            endDay: current.day,
            daysAdvanced: current.day - initial.day,
            dateISO: current.dateISO,
            stoppedReason: 'modal_opened',
            handledModals,
            lastModal,
          };
        }

        if (options.modalHandler) {
          const directive = await options.modalHandler(page, visibleModal);
          if (directive === 'stop') {
            return {
              startDay: initial.day,
              endDay: current.day,
              daysAdvanced: current.day - initial.day,
              dateISO: current.dateISO,
              stoppedReason: 'modal_opened',
              handledModals,
              lastModal,
            };
          }
          handledModals += 1;
          stagnantIterations = 0;
        } else if (autoResolveModals === 'first') {
          await autoResolveModalFirstChoice(page, visibleModal);
          handledModals += 1;
          stagnantIterations = 0;
        } else {
          return {
            startDay: initial.day,
            endDay: current.day,
            daysAdvanced: current.day - initial.day,
            dateISO: current.dateISO,
            stoppedReason: 'modal_opened',
            handledModals,
            lastModal,
          };
        }

        await page.clock.runFor(50);
        current = await readClockState(page);
        continue;
      }

      if (current.isPaused) {
        if (resumeAutoPause) {
          await setSimulationSpeed(page, speed);
        } else {
          throw new Error(
            `Simulation clock auto-paused with resumeAutoPause=false while waiting for ${config.goalDescription}. ` +
              `day=${current.day}, dateISO=${current.dateISO}, pauseReason=${current.pauseReason ?? 'none'}.`,
          );
        }
      }

      const dayBefore = current.day;
      const dateBefore = current.dateISO;

      await page.clock.runFor(stepMs);
      current = await readClockState(page);

      if (current.day > dayBefore || current.dateISO !== dateBefore) {
        stagnantIterations = 0;
      } else {
        stagnantIterations += 1;
        if (stagnantIterations >= MAX_STAGNANT_ITERATIONS) {
          const modalNow = await detectVisibleModal(page);
          throw new Error(
            `Simulation clock stalled for ${stagnantIterations} consecutive iterations while waiting for ${config.goalDescription}. ` +
              `day=${current.day}, dateISO=${current.dateISO}, paused=${String(current.isPaused)}, ` +
              `pauseReason=${current.pauseReason ?? 'none'}, visibleModal=${modalNow ? modalNow.kind : 'none'}.`,
          );
        }
      }
    }

    return {
      startDay: initial.day,
      endDay: current.day,
      daysAdvanced: current.day - initial.day,
      dateISO: current.dateISO,
      stoppedReason: 'target_reached',
      handledModals,
      lastModal,
    };
  } finally {
    try {
      if (pauseOnFinish) {
        const blockingModal = await detectVisibleModal(page);
        if (!blockingModal && (await hud.speedControls.isVisible())) {
          const pausedAttr = await hud.speedControls.getAttribute('data-paused');
          if (pausedAttr !== 'true') {
            await hud.speedBtn(0).click();
          }
        }
      }
    } finally {
      await page.clock.resume();
    }
  }
}

export async function advanceSimulatedDays(
  page: Page,
  targetDays: number,
  options?: AdvanceDaysOptions,
): Promise<AdvanceResult> {
  if (!Number.isInteger(targetDays) || targetDays < 0) {
    throw new Error(`advanceSimulatedDays requires a non-negative integer, got ${targetDays}`);
  }
  const baseline = await readClockState(page);
  const targetDay = baseline.day + targetDays;

  return runBoundedSteppingLoop(page, {
    isGoalReached: (snapshot) => snapshot.day >= targetDay,
    goalDescription: `${targetDays} simulated days (day ${targetDay})`,
    options,
    defaultMaxIterations: Math.max(targetDays * 6, 60),
  });
}

function estimateDaysBetweenIsoDates(fromISO: string, toISO: string): number {
  const fromMs = Date.parse(fromISO);
  const toMs = Date.parse(toISO);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return 180;
  }
  const diffDays = Math.ceil((toMs - fromMs) / 86_400_000);
  return Math.max(diffDays, 1);
}

export async function advanceToDate(
  page: Page,
  targetDateISO: string,
  options?: AdvanceDaysOptions,
): Promise<AdvanceResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDateISO)) {
    throw new Error(
      `advanceToDate requires an ISO date string YYYY-MM-DD, received "${targetDateISO}"`,
    );
  }
  const baseline = await readClockState(page);
  const estimatedDays = estimateDaysBetweenIsoDates(baseline.dateISO, targetDateISO);

  return runBoundedSteppingLoop(page, {
    isGoalReached: (snapshot) => snapshot.dateISO !== '' && snapshot.dateISO >= targetDateISO,
    goalDescription: `date ${targetDateISO}`,
    options,
    defaultMaxIterations: Math.max(estimatedDays * 6, 80),
  });
}
