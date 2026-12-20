import { useEffect } from 'react';
import type { SimulationSpeed } from '../engine/types';
import { useGameStore, type GameStoreHook } from '../store/useGameStore';

function isEditableElement(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  const role = el.getAttribute('role');
  if (role === 'textbox' || role === 'searchbox' || role === 'combobox') return true;
  return false;
}

function isInteractiveControl(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  const role = el.getAttribute('role');
  if (role === 'button' || role === 'link' || role === 'tab' || role === 'switch' || role === 'menuitem') {
    return true;
  }
  return false;
}

function resolveSpeedDigit(event: KeyboardEvent): Exclude<SimulationSpeed, 0> | null {
  // Works identically on QWERTY and AZERTY keyboards (Digit1..4, Numpad1..4, or direct key '1'..'4')
  if (event.key === '1' || event.code === 'Digit1' || event.code === 'Numpad1') return 1;
  if (event.key === '2' || event.code === 'Digit2' || event.code === 'Numpad2') return 2;
  if (event.key === '3' || event.code === 'Digit3' || event.code === 'Numpad3') return 3;
  if (event.key === '4' || event.code === 'Digit4' || event.code === 'Numpad4') return 4;
  return null;
}

/**
 * Global keyboard shortcuts for Desktop Command Center:
 * - Space: toggle pause/play (shielded on editable inputs & interactive buttons)
 * - 1..4 (QWERTY + AZERTY): set simulation speed 1..4 (shielded on editable inputs)
 * - Escape: close dismissible modals only (never closes blocking consequence dialogs)
 */
export function useKeyboardShortcuts(storeHook: GameStoreHook = useGameStore): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const state = storeHook.getState();

      if (event.key === 'Escape') {
        if (
          state.isSettingsOpen ||
          state.isSaveModalOpen ||
          state.isCodexOpen ||
          state.isCreditsOpen ||
          state.isTabletDrawerOpen
        ) {
          event.preventDefault();
          state.closeAllDismissibleModals();
        }
        return;
      }

      // Strict focus shield: never intercept typing inside free-text or form fields
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      if (state.screen !== 'game') {
        return;
      }

      // Do not manipulate simulation speed while a dismissible modal is open
      if (
        state.isSettingsOpen ||
        state.isSaveModalOpen ||
        state.isCodexOpen ||
        state.isCreditsOpen
      ) {
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        if (isInteractiveControl(event.target) || isInteractiveControl(document.activeElement)) {
          return;
        }
        event.preventDefault();
        state.togglePause();
        return;
      }

      const digitSpeed = resolveSpeedDigit(event);
      if (digitSpeed !== null) {
        event.preventDefault();
        state.setSpeed(digitSpeed);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [storeHook]);
}
