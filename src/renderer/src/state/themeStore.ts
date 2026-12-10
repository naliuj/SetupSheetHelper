import { create } from 'zustand'
import {
  DEFAULT_TINT_HUE,
  DEFAULT_TINT_STRENGTH,
  type ResolvedTheme,
  type ThemePreference,
  type ThemeStyle,
  type ThemeStyleUpdate
} from '@shared/constants/theme'
import type { ThemeStateMessage } from '@shared/types/ipc'

const DEFAULT_TINT = { tint: 'neutral', hue: DEFAULT_TINT_HUE, strength: DEFAULT_TINT_STRENGTH } as const

/** Writes the attributes global.css keys off, using the active mode's tint. Shared by main.tsx's
 *  pre-paint bootstrap, the broadcast listener in useThemeSync and the optimistic setStyle below. */
export function applyThemeToDocument(state: Pick<ThemeStateMessage, 'resolved' | keyof ThemeStyle>): void {
  const root = document.documentElement
  const tint = state.tints[state.resolved]
  root.dataset.theme = state.resolved
  root.dataset.accent = state.accent
  root.dataset.corners = state.corners
  root.dataset.tint = tint.tint
  // Read only by global.css's [data-tint='custom'] blocks.
  root.style.setProperty('--tint-hue', String(tint.hue))
  root.style.setProperty('--tint-sat', String(tint.strength / 100))
}

interface ThemeState extends ThemeStyle {
  /** What the user picked — 'system' included. */
  preference: ThemePreference
  /** What data-theme is set to, with 'system' already resolved against the OS by main. */
  resolved: ResolvedTheme
  setPreference(preference: ThemePreference): void
  setStyle(style: ThemeStyleUpdate): void
}

/** These initial values are never rendered: main.tsx overwrites them synchronously, before
 *  createRoot, from the preload bootstrap. They exist only so the type is satisfied. */
export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'system',
  resolved: 'dark',
  accent: 'blue',
  corners: 'soft',
  tints: { dark: DEFAULT_TINT, light: DEFAULT_TINT },
  setPreference: (preference) => {
    // Optimistic, so Settings responds instantly. Main's broadcast arrives a tick later carrying
    // the authoritative `resolved` (which this cannot know for 'system') and reconciles both this
    // window and every other one.
    set({ preference })
    void window.api.theme.set(preference)
  },
  setStyle: (style) => {
    // Optimistic, DOM first, for the reason useThemeSync gives; main's broadcast reconciles.
    const current = get()
    const next = { ...current, ...style, tints: { ...current.tints, ...style.tints } }
    applyThemeToDocument(next)
    set({ accent: next.accent, corners: next.corners, tints: next.tints })
    void window.api.theme.setStyle(style)
  }
}))
