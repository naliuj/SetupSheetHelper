import { useEffect, useState } from 'react'
import { useA11yPrefsStore } from '@renderer/state/a11yPrefsStore'
import {
  CONTRAST_PREFERENCES,
  MOTION_PREFERENCES,
  UI_SCALES,
  type ContrastPreference
} from '@shared/constants/accessibility'
import { formatCombo } from '@shared/constants/keybindActions'

/** Settings → Accessibility.
 *
 *  The button-group markup follows the Theme and Home Layout pickers, with one addition: the group
 *  is a real `role="group"` labelled by its own heading. A bare <label> before a row of buttons
 *  labels nothing — there is no single input for it to point at — so a screen reader would announce
 *  three unexplained buttons. That matters more here than anywhere else in Settings. */
export default function AccessibilityEditor(): JSX.Element {
  const contrast = useA11yPrefsStore((s) => s.contrast)
  const setContrast = useA11yPrefsStore((s) => s.setContrast)
  const motion = useA11yPrefsStore((s) => s.motion)
  const setMotion = useA11yPrefsStore((s) => s.setMotion)
  const uiScale = useA11yPrefsStore((s) => s.uiScale)
  const setUiScale = useA11yPrefsStore((s) => s.setUiScale)
  // null until main answers, so the checkbox doesn't flash the wrong state for a frame.
  const [hapticsOn, setHapticsOn] = useState<boolean | null>(null)

  useEffect(() => {
    if (!window.api.haptics.supported) return
    let cancelled = false
    window.api.haptics.getEnabled().then((on) => {
      if (!cancelled) setHapticsOn(on)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function toggleHaptics(on: boolean): void {
    setHapticsOn(on)
    void window.api.haptics.setEnabled(on)
  }

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <label htmlFor="ui-scale" style={{ display: 'block', marginBottom: 4 }}>
          Interface size
        </label>
        <select
          id="ui-scale"
          value={String(uiScale)}
          onChange={(e) => setUiScale(Number(e.target.value))}
          style={{ width: 260 }}
        >
          {UI_SCALES.map((s) => (
            <option key={s.factor} value={String(s.factor)}>
              {s.label}
            </option>
          ))}
        </select>
        <p className="card-sub" style={{ marginTop: 4 }}>
          Scales everything — text, controls, the setup sheet and the room layout — in this window
          and the pop-out Layout window. Also on View → Zoom In / Zoom Out, or{' '}
          {formatCombo('CmdOrCtrl+=')} and {formatCombo('CmdOrCtrl+-')}. Layout Mode&apos;s own zoom
          is a separate control, on {formatCombo('CmdOrCtrl+Shift+=')} and{' '}
          {formatCombo('CmdOrCtrl+Shift+-')}.
        </p>
      </div>

      <div style={{ marginBottom: 20 }}>
        <div id="contrast-label" style={{ marginBottom: 6 }}>
          Border contrast
        </div>
        <div className="inline-form" style={{ marginTop: 0 }} role="group" aria-labelledby="contrast-label">
          {CONTRAST_PREFERENCES.map((c) => (
            <button
              key={c.id}
              className={contrast === c.id ? 'btn primary' : 'btn'}
              aria-pressed={contrast === c.id}
              onClick={() => setContrast(c.id as ContrastPreference)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <p className="card-sub" style={{ marginTop: 4 }}>
          {CONTRAST_PREFERENCES.find((c) => c.id === contrast)?.description}
        </p>
        <p className="card-sub" style={{ marginTop: 4 }}>
          Affects the lines around table cells, panels and controls — not text, which already meets
          the contrast standard in both themes. Most noticeable on a long setup sheet, where the
          cell grid is what tells the columns apart.
        </p>
      </div>

      <div style={{ marginBottom: 20 }}>
        <div id="motion-label" style={{ marginBottom: 6 }}>
          Motion
        </div>
        <div className="inline-form" style={{ marginTop: 0 }} role="group" aria-labelledby="motion-label">
          {MOTION_PREFERENCES.map((m) => (
            <button
              key={m.id}
              className={motion === m.id ? 'btn primary' : 'btn'}
              aria-pressed={motion === m.id}
              onClick={() => setMotion(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="card-sub" style={{ marginTop: 4 }}>
          {MOTION_PREFERENCES.find((m) => m.id === motion)?.description}
        </p>
        <p className="card-sub" style={{ marginTop: 4 }}>
          Covers button presses, dialogs and toasts opening, switches, checkboxes, the editor&apos;s
          view switcher and rows being added or removed.
        </p>
      </div>

      {window.api.haptics.supported && hapticsOn != null && (
        <div style={{ marginBottom: 20 }}>
          <label className="inline-icon-text" style={{ gap: 8 }}>
            <input type="checkbox" checked={hapticsOn} onChange={(e) => toggleHaptics(e.target.checked)} />
            Trackpad haptics
          </label>
          <p className="card-sub" style={{ marginTop: 4 }}>
            Feel a tap on the trackpad when things snap into place — a block lining up with another
            in Layout Mode, a rotation landing on 90°, a row passing a slot as you drag it, or the
            zoom reaching 100%. Needs a Force Touch trackpad, and follows the Force Click and haptic
            feedback setting in System Settings → Trackpad.
          </p>
        </div>
      )}
    </div>
  )
}
