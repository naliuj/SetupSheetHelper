import { useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { useThemeStore } from '@renderer/state/themeStore'
import {
  ACCENT_COLORS,
  CORNER_STYLES,
  matchingLook,
  SURFACE_TINTS,
  THEME_LOOKS,
  TINT_PAD_COLUMNS,
  TINT_PAD_HUES,
  TINT_PAD_STRENGTHS,
  tintSurfaces,
  type CornerStyle,
  type TintSetting
} from '@shared/constants/theme'

/** Only for the look thumbnails, which are pictures: the real radii are global.css's. */
const THUMB_RADIUS: Record<CornerStyle, number> = { sharp: 2, soft: 6, round: 10 }

/** A pad cell's own color: the hue at a strength you can see. The tint it applies is far subtler,
 *  since the surfaces keep their lightness. Cells are drawn like SwatchGrid's (the row and block
 *  color picker) so the app's two color grids look like one family. */
function padCellColor(hue: number, strength: number): string {
  return `hsl(${hue} ${strength * 0.55}% ${42 + (100 - strength) * 0.08}%)`
}

/** Settings → Theme, under Appearance: one-click looks, then a Customize section for accent,
 *  surface tint (with the custom tint pad) and corners. The tint controls edit the mode on screen;
 *  the other mode keeps its own. */
export default function ThemeStyleEditor(): JSX.Element {
  const resolved = useThemeStore((s) => s.resolved)
  const accent = useThemeStore((s) => s.accent)
  const corners = useThemeStore((s) => s.corners)
  const tints = useThemeStore((s) => s.tints)
  const setStyle = useThemeStore((s) => s.setStyle)
  const padRef = useRef<HTMLDivElement>(null)

  const current = tints[resolved]
  const setTint = (change: Partial<TintSetting>): void =>
    setStyle({ tints: { [resolved]: { ...current, ...change } } })

  const look = matchingLook({ accent, corners, tints })
  const accentHue = ACCENT_COLORS.find((a) => a.id === accent)?.hue ?? current.hue
  const accentMatched = current.tint === 'custom' && current.hue === accentHue

  // The pad is one Tab stop: the current cell (or the first) takes focus, and arrow keys move
  // through the grid, picking as they go, like a radio group.
  const hueIndex = TINT_PAD_HUES.indexOf(current.hue)
  const strengthIndex = TINT_PAD_STRENGTHS.indexOf(current.strength)
  const onGrid = hueIndex >= 0 && strengthIndex >= 0

  function onPadKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!step) return
    e.preventDefault()
    const col = Math.min(TINT_PAD_HUES.length - 1, Math.max(0, (onGrid ? hueIndex : 0) + step[0]))
    const row = Math.min(TINT_PAD_STRENGTHS.length - 1, Math.max(0, (onGrid ? strengthIndex : 0) + step[1]))
    setTint({ hue: TINT_PAD_HUES[col], strength: TINT_PAD_STRENGTHS[row] })
    padRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${row}-${col}"]`)?.focus()
  }

  // Where the selection ring sits on the pad, so it can glide between cells rather than jump.
  const padStyle = {
    gridTemplateColumns: `repeat(${TINT_PAD_COLUMNS.length}, 20px)`,
    ...(onGrid && { '--pad-col': hueIndex, '--pad-row': strengthIndex })
  } as CSSProperties

  return (
    <div style={{ marginTop: 20 }}>
      <div id="look-label" style={{ marginBottom: 6 }}>
        Look
      </div>
      <div className="look-grid" role="group" aria-labelledby="look-label">
        {THEME_LOOKS.map((l) => {
          const { bg, surface } = tintSurfaces(l.style.tints[resolved], resolved)
          const radius = THUMB_RADIUS[l.style.corners]
          const swatch = ACCENT_COLORS.find((a) => a.id === l.style.accent)?.swatch[resolved]
          return (
            <button key={l.id} className="look-card" aria-pressed={look?.id === l.id} onClick={() => setStyle(l.style)}>
              <span className="look-thumb" aria-hidden="true" style={{ background: bg, borderRadius: radius }}>
                <span className="look-thumb-rail" style={{ background: surface, borderRadius: radius / 2 }} />
                <span className="look-thumb-panel" style={{ background: surface, borderRadius: radius / 2 }}>
                  <span className="look-thumb-btn" style={{ background: swatch, borderRadius: radius / 2 }} />
                </span>
              </span>
              <span className="look-name">{l.name}</span>
              <span className="card-sub">{l.description}</span>
            </button>
          )
        })}
      </div>
      <p className="card-sub" style={{ marginTop: 6 }}>
        Each look has a light and a dark version, and Follow OS switches between them.
      </p>

      <details className="theme-customize">
        <summary>
          Customize <span className="card-sub">{look ? look.name : 'Your own look'}</span>
        </summary>

        <div className="palette-pane-in">
          <div id="accent-label" style={{ marginTop: 14, marginBottom: 6 }}>
            Accent color
          </div>
          <div className="inline-form" style={{ marginTop: 0, gap: 6 }} role="group" aria-labelledby="accent-label">
            {ACCENT_COLORS.map((a) => (
              <button
                key={a.id}
                className="accent-chip swatch-btn"
                aria-label={a.label}
                title={a.label}
                aria-pressed={accent === a.id}
                style={{ background: a.swatch[resolved] }}
                onClick={() => setStyle({ accent: a.id })}
              />
            ))}
          </div>

          <div id="tint-label" style={{ marginTop: 18, marginBottom: 6 }}>
            Surface tint · {resolved === 'dark' ? 'Dark' : 'Light'} mode
          </div>
          <div className="inline-form" style={{ marginTop: 0 }} role="group" aria-labelledby="tint-label">
            {SURFACE_TINTS.map((t) => (
              <button
                key={t.id}
                className={current.tint === t.id ? 'btn primary' : 'btn'}
                aria-pressed={current.tint === t.id}
                onClick={() => setTint({ tint: t.id })}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="card-sub" style={{ marginTop: 4 }}>
            {SURFACE_TINTS.find((t) => t.id === current.tint)?.description} Light and dark mode each keep
            their own tint; switch Appearance above to edit the other.
          </p>

          {current.tint === 'custom' && (
            <div className="palette-pane-in" style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', marginBottom: 6 }}>
                <span id="tint-pad-label">Color and strength</span>
                <span className="card-sub">
                  {TINT_PAD_COLUMNS.find((c) => c.hue === current.hue)?.name ?? `${current.hue}°`} ·{' '}
                  {current.strength}%
                </span>
              </div>
              <div
                ref={padRef}
                className="tint-pad"
                role="group"
                aria-labelledby="tint-pad-label"
                aria-describedby="tint-pad-help"
                onKeyDown={onPadKeyDown}
                style={padStyle}
              >
                {TINT_PAD_STRENGTHS.map((st, row) =>
                  TINT_PAD_COLUMNS.map(({ name, hue: h }, col) => {
                    const pressed = current.hue === h && current.strength === st
                    const tabbable = onGrid ? pressed : row === 0 && col === 0
                    return (
                      <button
                        key={`${row}-${col}`}
                        className="swatch-btn"
                        data-cell={`${row}-${col}`}
                        title={`${name} · ${st}%`}
                        aria-label={`${name}, ${st}% strength`}
                        aria-pressed={pressed}
                        tabIndex={tabbable ? 0 : -1}
                        style={{ background: padCellColor(h, st) }}
                        onClick={() => setTint({ hue: h, strength: st })}
                      />
                    )
                  })
                )}
                {onGrid && <span className="tint-pad-ring" aria-hidden="true" />}
              </div>
              <p id="tint-pad-help" className="card-sub" style={{ marginTop: 4 }}>
                Left to right picks the color, top to bottom the strength. Arrow keys move around the pad.
              </p>
              <button
                className={accentMatched ? 'btn primary' : 'btn'}
                aria-pressed={accentMatched}
                style={{ marginTop: 6 }}
                onClick={() => setTint({ hue: accentHue })}
              >
                Match accent color
              </button>
            </div>
          )}

          <div id="corners-label" style={{ marginTop: 18, marginBottom: 6 }}>
            Corners
          </div>
          <div className="inline-form" style={{ marginTop: 0 }} role="group" aria-labelledby="corners-label">
            {CORNER_STYLES.map((c) => (
              <button
                key={c.id}
                className={corners === c.id ? 'btn primary' : 'btn'}
                aria-pressed={corners === c.id}
                onClick={() => setStyle({ corners: c.id })}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p className="card-sub" style={{ marginTop: 4 }}>
            {CORNER_STYLES.find((c) => c.id === corners)?.description}
          </p>
        </div>
      </details>
    </div>
  )
}
