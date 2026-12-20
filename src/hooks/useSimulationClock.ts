import { useEffect, useRef } from 'react';
import { getSpeedIntervalMs } from '../engine/clock';
import { useGameStore, type GameStoreHook } from '../store/useGameStore';

/**
 * Drives the 5-speed accelerated simulation clock:
 * 0 = Pause, 1 = Lent (5000ms), 2 = Normal (2500ms), 3 = Rapide (1200ms), 4 = Ultra (500ms).
 * Prevents overlapping async day ticks and stops automatically on pause, endgame, blocking
 * decisions, or component unmount.
 */
export function useSimulationClock(storeHook: GameStoreHook = useGameStore): void {
  const screen = storeHook((s) => s.screen);
  const phase = storeHook((s) => s.game.phase);
  const speed = storeHook((s) => s.game.speed);
  const hasBlockingDecision = storeHook((s) =>
    s.game.pendingDecisions.some((d) => d.isBlocking || d.mode === 'consequence'),
  );
  const stepDay = storeHook((s) => s.stepDay);

  const inFlightRef = useRef(false);

  useEffect(() => {
    if (screen !== 'game' || phase === 'setup' || phase === 'ended' || hasBlockingDecision) {
      return;
    }

    const intervalMs = getSpeedIntervalMs(speed);
    if (intervalMs === null) {
      return;
    }

    let cancelled = false;
    const timer = window.setInterval(() => {
      if (cancelled || inFlightRef.current) return;
      inFlightRef.current = true;
      void Promise.resolve(stepDay()).finally(() => {
        inFlightRef.current = false;
      });
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [screen, phase, speed, hasBlockingDecision, stepDay]);
}
