/** The user's appearance preference (Settings → Theme), stored as a single app-setting string.
 *  Distinct from the RESOLVED theme: 'system' is a preference, never something the DOM sees —
 *  main resolves it against the OS and every window keys `data-theme` off the concrete value. */
export type ThemePreference = 'light' | 'dark' | 'system'

/** What `data-theme` is actually set to, and what global.css keys off. */
export type ResolvedTheme = 'light' | 'dark'

export const THEME_PREFERENCES: { id: ThemePreference; label: string; description: string }[] = [
  { id: 'light', label: 'Light', description: 'Always light, whatever the system is set to.' },
  { id: 'dark', label: 'Dark', description: 'Always dark, whatever the system is set to.' },
  { id: 'system', label: 'Follow OS', description: 'Match the system appearance, and switch with it.' }
]

const THEME_PREFERENCE_IDS = THEME_PREFERENCES.map((t) => t.id)

/** Coerce a stored/unknown value to a valid preference.
 *
 *  Absent falls back to 'system' — but note that this default only ever reaches a FRESH profile.
 *  Absence used to mean dark (the old store's initial value), so migration 039 writes an explicit
 *  'dark' into every database that existed before this release. Without that backfill this default
 *  would silently re-theme every existing user who never opened Settings. */
export function parseThemePreference(value: string | null | undefined): ThemePreference {
  return THEME_PREFERENCE_IDS.includes(value as ThemePreference) ? (value as ThemePreference) : 'system'
}

/** Accent color presets (Settings → Theme). Presets only, no free-form picker: each one is tuned
 *  per theme in global.css (`[data-accent]`) so its text and the text on it clear 4.5:1 — see
 *  scripts/check_theme_contrast.mjs. */
export type AccentColor = 'blue' | 'purple' | 'teal' | 'green' | 'orange' | 'pink'

/** `swatch` is only drawn in Settings (the dots and look thumbnails): keep it in step with
 *  global.css. `hue` is the tint-pad column "Match accent color" picks (see TINT_PAD_COLUMNS). */
export const ACCENT_COLORS: { id: AccentColor; label: string; swatch: Record<ResolvedTheme, string>; hue: number }[] = [
  { id: 'blue', label: 'Blue', swatch: { dark: '#3d9bff', light: '#1a5fc4' }, hue: 217 },
  { id: 'purple', label: 'Purple', swatch: { dark: '#a78bfa', light: '#6a3fcf' }, hue: 271 },
  { id: 'teal', label: 'Teal', swatch: { dark: '#2ec4b6', light: '#0a6b62' }, hue: 173 },
  { id: 'green', label: 'Green', swatch: { dark: '#4cc26a', light: '#1d6e33' }, hue: 142 },
  { id: 'orange', label: 'Orange', swatch: { dark: '#ff9a3d', light: '#a34a06' }, hue: 25 },
  { id: 'pink', label: 'Pink', swatch: { dark: '#f472b6', light: '#b02a6f' }, hue: 330 }
]

/** Corner roundness: drives --radius, --radius-lg and --radius-btn in global.css. */
export type CornerStyle = 'sharp' | 'soft' | 'round'

export const CORNER_STYLES: { id: CornerStyle; label: string; description: string }[] = [
  { id: 'sharp', label: 'Sharp', description: 'Nearly square corners on buttons, panels and dialogs.' },
  { id: 'soft', label: 'Soft', description: 'Gently rounded corners. The default.' },
  { id: 'round', label: 'Round', description: 'Generously rounded corners on buttons, panels and dialogs.' }
]

/** Surface tint: shifts the page, panel and control grays toward a color. Light and dark each
 *  keep their own (see ThemeStyle). */
export type SurfaceTint = 'neutral' | 'warm' | 'cool' | 'custom'

export const SURFACE_TINTS: { id: SurfaceTint; label: string; description: string }[] = [
  { id: 'neutral', label: 'Neutral', description: 'Plain grays. The default.' },
  { id: 'warm', label: 'Warm', description: 'Grays with a hint of beige.' },
  { id: 'cool', label: 'Cool', description: 'Grays with a hint of blue.' },
  { id: 'custom', label: 'Custom', description: 'Pick a color and strength on the pad.' }
]

/** The custom-tint pad's grid: one column per color family of the app's swatch palette (its base
 *  shade's hue, from COLOR_SWATCHES, minus Slate, which Neutral and Cool already cover), rows are
 *  strengths, strongest at the top. */
export const TINT_PAD_COLUMNS: { name: string; hue: number }[] = [
  { name: 'Red', hue: 0 },
  { name: 'Orange', hue: 25 },
  { name: 'Amber', hue: 38 },
  { name: 'Green', hue: 142 },
  { name: 'Teal', hue: 173 },
  { name: 'Blue', hue: 217 },
  { name: 'Indigo', hue: 239 },
  { name: 'Purple', hue: 271 },
  { name: 'Pink', hue: 330 }
]
export const TINT_PAD_HUES = TINT_PAD_COLUMNS.map((c) => c.hue)
export const TINT_PAD_STRENGTHS = [100, 80, 60, 40, 20]

/** The custom tint's color family, in degrees around the color wheel. 217, Blue, is closest to Neutral's own blue-gray. */
export const DEFAULT_TINT_HUE = 217
/** The custom tint's strength, 0-100. Lightness never changes with it, so every value stays readable. */
export const DEFAULT_TINT_STRENGTH = 60

/** One mode's surface tint. Hue and strength only matter when `tint` is 'custom'. */
export interface TintSetting {
  tint: SurfaceTint
  hue: number
  strength: number
}

/** The style choices together, as stored and broadcast alongside the theme preference. Light and
 *  dark each keep their own tint, so a look can be tuned for daytime and night separately and
 *  Follow OS switches between them. Accent and corners are shared: accents are already tuned per
 *  mode in global.css. */
export interface ThemeStyle {
  accent: AccentColor
  corners: CornerStyle
  tints: Record<ResolvedTheme, TintSetting>
}

/** What a renderer sends to change the style: only the parts that changed. */
export interface ThemeStyleUpdate {
  accent?: AccentColor
  corners?: CornerStyle
  tints?: Partial<Record<ResolvedTheme, TintSetting>>
}

function parseOption<T extends string>(options: { id: T }[], value: string | null | undefined, fallback: T): T {
  return options.some((o) => o.id === value) ? (value as T) : fallback
}

const tintOf = (tint: SurfaceTint, hue = DEFAULT_TINT_HUE, strength = DEFAULT_TINT_STRENGTH): TintSetting => ({
  tint,
  hue,
  strength
})

/** One-click combinations on Settings → Theme, each with a dark and a light half. Light halves
 *  lean on stronger custom tints, because the light palette keeps its surfaces near white and the
 *  Warm and Cool presets barely show there. */
export const THEME_LOOKS: { id: string; name: string; description: string; style: ThemeStyle }[] = [
  {
    id: 'default',
    name: 'Default',
    description: 'Blue on plain grays.',
    style: { accent: 'blue', corners: 'soft', tints: { dark: tintOf('neutral'), light: tintOf('neutral') } }
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Orange on warm charcoal at night, warm paper by day.',
    style: { accent: 'orange', corners: 'soft', tints: { dark: tintOf('warm'), light: tintOf('custom', 38, 80) } }
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Teal on deep blue at night, pale sky by day.',
    style: { accent: 'teal', corners: 'round', tints: { dark: tintOf('cool'), light: tintOf('custom', 217, 80) } }
  },
  {
    id: 'lavender',
    name: 'Lavender',
    description: 'Purple on a violet tint.',
    style: { accent: 'purple', corners: 'round', tints: { dark: tintOf('custom', 271, 60), light: tintOf('custom', 271, 80) } }
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Green on a green tint, square corners.',
    style: { accent: 'green', corners: 'sharp', tints: { dark: tintOf('custom', 142, 60), light: tintOf('custom', 142, 60) } }
  },
  {
    id: 'rose',
    name: 'Rose',
    description: 'Pink on a rose tint.',
    style: { accent: 'pink', corners: 'soft', tints: { dark: tintOf('custom', 330, 60), light: tintOf('custom', 330, 80) } }
  }
]

function sameTint(a: TintSetting, b: TintSetting): boolean {
  return a.tint === b.tint && (a.tint !== 'custom' || (a.hue === b.hue && a.strength === b.strength))
}

/** The look `style` matches in full (both modes' tints), if any. */
export function matchingLook(style: ThemeStyle): (typeof THEME_LOOKS)[number] | undefined {
  return THEME_LOOKS.find(
    ({ style: l }) =>
      l.accent === style.accent &&
      l.corners === style.corners &&
      sameTint(l.tints.dark, style.tints.dark) &&
      sameTint(l.tints.light, style.tints.light)
  )
}

/** Absent or unrecognized values fall back to today's look, so no backfill migration is needed. */
export const parseAccentColor = (v: string | null | undefined): AccentColor => parseOption(ACCENT_COLORS, v, 'blue')
export const parseCornerStyle = (v: string | null | undefined): CornerStyle => parseOption(CORNER_STYLES, v, 'soft')
export const parseSurfaceTint = (v: string | null | undefined): SurfaceTint => parseOption(SURFACE_TINTS, v, 'neutral')

function parseIntInRange(value: string | null | undefined, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value))
  return value != null && value !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export const parseTintHue = (v: string | null | undefined): number => parseIntInRange(v, 0, 359, DEFAULT_TINT_HUE)
export const parseTintStrength = (v: string | null | undefined): number =>
  parseIntInRange(v, 0, 100, DEFAULT_TINT_STRENGTH)

export function parseTintSetting(tint: unknown, hue: unknown, strength: unknown): TintSetting {
  const str = (v: unknown): string | null => (v == null ? null : String(v))
  return { tint: parseSurfaceTint(str(tint)), hue: parseTintHue(str(hue)), strength: parseTintStrength(str(strength)) }
}

/** h in degrees, s and l 0-1 → #rrggbb (the CSS Color 4 hsl-to-rgb formula). */
function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number): string => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

const TINT_SURFACES: Record<Exclude<SurfaceTint, 'custom'>, Record<ResolvedTheme, [string, string]>> = {
  neutral: { dark: ['#14161a', '#1c1f25'], light: ['#e4e9f0', '#ffffff'] },
  warm: { dark: ['#1a1714', '#221f1b'], light: ['#ebe6de', '#fffdfa'] },
  cool: { dark: ['#11161e', '#18202b'], light: ['#dde6f2', '#fcfdff'] }
}

/** --color-bg and --color-surface for a tint, for the places that can't read CSS: main's window
 *  background (BrowserWindow needs a literal) and the look thumbnails in Settings. Keep in sync
 *  with the [data-tint] blocks in src/renderer/src/styles/global.css; the custom formula is
 *  theirs too. Hex out, because Electron's color parser is pickier than CSS. */
export function tintSurfaces(setting: TintSetting, theme: ResolvedTheme): { bg: string; surface: string } {
  if (setting.tint !== 'custom') {
    const [bg, surface] = TINT_SURFACES[setting.tint][theme]
    return { bg, surface }
  }
  const k = setting.strength / 100
  const hsl = (sat: number, light: number): string => hslToHex(setting.hue, (sat * k) / 100, light / 100)
  return theme === 'dark'
    ? { bg: hsl(26, 9), surface: hsl(28, 12.7) }
    : { bg: hsl(45, 91.8), surface: hsl(100, 99.6) }
}
