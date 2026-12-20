import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export type HapticImpactLevel = 'light' | 'medium' | 'heavy';
export type HapticNotificationLevel = 'success' | 'warning' | 'error';

export interface NativeHapticsLike {
  impact(options: { style: ImpactStyle }): Promise<void>;
  notification(options: { type: NotificationType }): Promise<void>;
  selectionChanged(): Promise<void>;
}

export interface NativeStatusBarLike {
  setOverlaysWebView(options: { overlay: boolean }): Promise<void>;
  setStyle(options: { style: Style }): Promise<void>;
  setBackgroundColor(options: { color: string }): Promise<void>;
}

export interface NativeBridgeDeps {
  isNative?: () => boolean;
  haptics?: NativeHapticsLike;
  statusBar?: NativeStatusBarLike;
  initialEnabled?: boolean;
}

export interface NativeBridge {
  isNative(): boolean;
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  impact(level?: HapticImpactLevel): Promise<void>;
  notify(level?: HapticNotificationLevel): Promise<void>;
  selectionTick(): Promise<void>;
  configureDarkStatusBar(): Promise<void>;
}

export function isNativePlatform(): boolean {
  try {
    return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function createNativeBridge(deps?: NativeBridgeDeps): NativeBridge {
  const checkNative = deps?.isNative ?? isNativePlatform;
  const hapticsApi: NativeHapticsLike = deps?.haptics ?? Haptics;
  const statusBarApi: NativeStatusBarLike = deps?.statusBar ?? StatusBar;

  let enabled = deps?.initialEnabled ?? true;

  return {
    isNative(): boolean {
      try {
        return checkNative();
      } catch {
        return false;
      }
    },

    isEnabled(): boolean {
      return enabled;
    },

    setEnabled(next: boolean): void {
      enabled = next;
    },

    async impact(level: HapticImpactLevel = 'light'): Promise<void> {
      if (!enabled || !this.isNative()) return;
      const style =
        level === 'heavy'
          ? ImpactStyle.Heavy
          : level === 'medium'
            ? ImpactStyle.Medium
            : ImpactStyle.Light;
      try {
        await hapticsApi.impact({ style });
      } catch {
        // Ignore platform haptics failures on unsupported devices
      }
    },

    async notify(level: HapticNotificationLevel = 'success'): Promise<void> {
      if (!enabled || !this.isNative()) return;
      const type =
        level === 'error'
          ? NotificationType.Error
          : level === 'warning'
            ? NotificationType.Warning
            : NotificationType.Success;
      try {
        await hapticsApi.notification({ type });
      } catch {
        // Ignore platform haptics failures on unsupported devices
      }
    },

    async selectionTick(): Promise<void> {
      if (!enabled || !this.isNative()) return;
      try {
        await hapticsApi.selectionChanged();
      } catch {
        // Ignore platform haptics failures
      }
    },

    async configureDarkStatusBar(): Promise<void> {
      if (!this.isNative()) return;

      // 3 independent try/catch blocks for Android 15+ edge-to-edge / StatusBar API resilience
      try {
        await statusBarApi.setOverlaysWebView({ overlay: false });
      } catch {
        // Android 15+ may ignore overlay toggling; continue with remaining calls
      }

      try {
        await statusBarApi.setStyle({ style: Style.Dark });
      } catch {
        // Continue gracefully if style call is unsupported
      }

      try {
        await statusBarApi.setBackgroundColor({ color: '#090D16' });
      } catch {
        // Android 15+ deprecates setBackgroundColor; never crash startup
      }
    },
  };
}

export const nativeBridge: NativeBridge = createNativeBridge();
