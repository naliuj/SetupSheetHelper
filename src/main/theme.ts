import { BrowserWindow, ipcMain, nativeTheme } from 'electron'
import {
  IPC,
  THEME_CHANGED_CHANNEL,
  THEME_SYNC_CHANNEL,
  type ThemeStateMessage
} from '@shared/types/ipc'
import { APP_SETTINGS_KEYS } from '@shared/types/entities'
import {
  parseAccentColor,
  parseCornerStyle,
  parseTintSetting,
  parseThemePreference,
  tintSurfaces,
  type ThemePreference,
  type ResolvedTheme,
  type ThemeStyleUpdate,
  type TintSetting
} from '@shared/constants/theme'
import { getSetting, setSetting } from './db/repositories/settingsRepo'

/** The theme lives in main rather than in each renderer, for three reasons that only became
 *  obvious once "Follow OS" was on the table.
 *
 *  1. Every window has to agree. Each window used to read the setting once at its own startup and
 *     never hear about changes, so toggling the theme left an open pop-out Layout window on the
 *     old one until it was closed and reopened. That needed a main-to-all-windows broadcast
 *     whatever drove it, so putting the OS listener here costs nothing extra.
 *  2. The pre-paint bootstrap (THEME_SYNC_CHANNEL) has to be answerable before any renderer
 *     exists, which rules out asking a renderer's matchMedia.
 *  3. `nativeTheme.themeSource` takes the same three-value union we store, resolves it in one
 *     expression, AND themes Electron's own surfaces — notably the save dialogs both export paths
 *     open. A renderer-side matchMedia would also end up observing OUR override rather than the
 *     OS, since Chromium reports themeSource back through prefers-color-scheme. */

const TINT_KEYS = {
  dark: {
    tint: APP_SETTINGS_KEYS.surfaceTintDark,
    hue: APP_SETTINGS_KEYS.surfaceTintHueDark,
    strength: APP_SETTINGS_KEYS.surfaceTintStrengthDark
  },
  light: {
    tint: APP_SETTINGS_KEYS.surfaceTintLight,
    hue: APP_SETTINGS_KEYS.surfaceTintHueLight,
    strength: APP_SETTINGS_KEYS.surfaceTintStrengthLight
  }
} as const

function storedTint(mode: ResolvedTheme): TintSetting {
  const keys = TINT_KEYS[mode]
  return parseTintSetting(getSetting(keys.tint), getSetting(keys.hue), getSetting(keys.strength))
}

function storedPreference(): ThemePreference {
  return parseThemePreference(getSetting(APP_SETTINGS_KEYS.theme))
}

export function currentThemeState(): ThemeStateMessage {
  return {
    preference: storedPreference(),
    resolved: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
    accent: parseAccentColor(getSetting(APP_SETTINGS_KEYS.accentColor)),
    corners: parseCornerStyle(getSetting(APP_SETTINGS_KEYS.cornerStyle)),
    tints: { dark: storedTint('dark'), light: storedTint('light') }
  }
}

/** For BrowserWindow's `backgroundColor`, which needs a literal at construction time. */
export function themeBackgroundColor(): string {
  const state = currentThemeState()
  return tintSurfaces(state.tints[state.resolved], state.resolved).bg
}

function broadcastTheme(): void {
  const state = currentThemeState()
  const background = tintSurfaces(state.tints[state.resolved], state.resolved).bg
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    // Keeps the color Chromium paints into not-yet-rendered areas (a fast resize, a new pop-out)
    // matching the theme, rather than leaving whatever the window was born with.
    win.setBackgroundColor(background)
    win.webContents.send(THEME_CHANGED_CHANNEL, state)
  }
}

function setThemePreference(preference: ThemePreference): void {
  setSetting(APP_SETTINGS_KEYS.theme, preference)
  nativeTheme.themeSource = preference
  // Explicit, even though assigning themeSource usually fires 'updated' by itself: going from
  // 'dark' to 'system' on a dark Mac changes the PREFERENCE without changing shouldUseDarkColors,
  // so nothing would fire and the Settings picker in other windows would not catch up. A second
  // broadcast is idempotent.
  broadcastTheme()
}

/** Only the keys present are written, each validated, so a renderer can't store garbage. */
function setThemeStyle(style: ThemeStyleUpdate): void {
  if (style.accent !== undefined) setSetting(APP_SETTINGS_KEYS.accentColor, parseAccentColor(style.accent))
  if (style.corners !== undefined) setSetting(APP_SETTINGS_KEYS.cornerStyle, parseCornerStyle(style.corners))
  for (const mode of ['dark', 'light'] as const) {
    const raw = style.tints?.[mode]
    if (!raw) continue
    const tint = parseTintSetting(raw.tint, raw.hue, raw.strength)
    setSetting(TINT_KEYS[mode].tint, tint.tint)
    setSetting(TINT_KEYS[mode].hue, String(tint.hue))
    setSetting(TINT_KEYS[mode].strength, String(tint.strength))
  }
  broadcastTheme()
}

export function initTheme(): void {
  nativeTheme.themeSource = storedPreference()
  nativeTheme.on('updated', broadcastTheme)
}

export function registerThemeHandlers(): void {
  ipcMain.handle(IPC.theme.set, (_e, preference: ThemePreference) =>
    setThemePreference(parseThemePreference(preference))
  )
  ipcMain.handle(IPC.theme.setStyle, (_e, style: ThemeStyleUpdate) => setThemeStyle(style ?? {}))
  // Synchronous on purpose — see THEME_SYNC_CHANNEL. One SQLite read against an already-open
  // handle, once per window, so the renderer can set data-theme before its first paint.
  ipcMain.on(THEME_SYNC_CHANNEL, (event) => {
    event.returnValue = currentThemeState()
  })
}
