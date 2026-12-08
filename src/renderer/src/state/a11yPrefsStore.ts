import { create } from 'zustand'
import { DEFAULT_UI_SCALE, type ContrastPreference, type MotionPreference } from '@shared/constants/accessibility'

interface A11yPrefsState {
  contrast: ContrastPreference
  motion: MotionPreference
  /** Main applies this to every window's webContents; this copy exists so the Settings picker can
   *  show it. Nothing in the renderer acts on it. */
  uiScale: number
  setContrast(preference: ContrastPreference): void
  setMotion(preference: MotionPreference): void
  setUiScale(factor: number): void
}

/** Accessibility preferences, mirroring themeStore: main owns the value, this is the window's copy.
 *
 *  These initial values are never rendered — main.tsx overwrites them synchronously, before
 *  createRoot, from the preload bootstrap. They exist only so the type is satisfied. */
export const useA11yPrefsStore = create<A11yPrefsState>((set) => ({
  contrast: 'system',
  motion: 'system',
  uiScale: DEFAULT_UI_SCALE,
  setContrast: (contrast) => {
    // Optimistic, so Settings responds instantly; main's broadcast arrives a tick later and
    // reconciles this window and every other one.
    set({ contrast })
    void window.api.accessibility.setContrast(contrast)
  },
  setMotion: (motion) => {
    // Set here too, not only on main's broadcast, so Settings itself reacts on the same click.
    document.documentElement.dataset.motion = motion
    set({ motion })
    void window.api.accessibility.setMotion(motion)
  },
  setUiScale: (uiScale) => {
    set({ uiScale })
    void window.api.accessibility.setUiScale(uiScale)
  }
}))
