import { useEffect, useState } from 'react'
import { useThemeStore } from '@renderer/state/themeStore'

function readCssVar(property: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(property).trim()
}

/** The resolved value of a CSS custom property, re-read whenever the theme changes.
 *
 *  For Konva. It paints to a canvas, so every color it draws has to be a literal string — `var()`
 *  is not available to it at all. That is how the marquee rectangle ended up hardcoded to a steel
 *  blue that was neither theme's accent, and stayed that way through a whole theme being added.
 *  Reading the token keeps the canvas on the same value as the DOM instead of a near-match that
 *  drifts.
 *
 *  Safe against effect ordering because useThemeSync writes the data attributes in its IPC callback
 *  rather than in an effect — see the comment there. */
export function useThemeColor(property: string): string {
  const resolved = useThemeStore((s) => s.resolved)
  // Accent and tint change the resolved colors too, without changing `resolved`.
  const accent = useThemeStore((s) => s.accent)
  const tints = useThemeStore((s) => s.tints)
  const [value, setValue] = useState(() => readCssVar(property))

  useEffect(() => {
    setValue(readCssVar(property))
  }, [property, resolved, accent, tints])

  return value
}
