import { useId, useMemo, useState } from 'react'
import { useKeybindPrefsStore } from '@renderer/state/keybindPrefsStore'
import { KEYBIND_ACTIONS, formatCombo, type KeybindActionDef } from '@shared/constants/keybindActions'

type Mod = 'CmdOrCtrl' | 'Shift' | 'Alt'
const MODS: Mod[] = ['CmdOrCtrl', 'Shift', 'Alt']

/** token = the key name normalizeKeyEvent stores; mod = a modifier toggle; inert = drawn only. */
interface KeyDef {
  token?: string
  label?: string
  w?: number
  mod?: Mod
  modName?: string
  pushRight?: boolean
}

const chars = (s: string): KeyDef[] => s.split('').map((token) => ({ token }))
const inert = (label: string, w: number): KeyDef => ({ label, w })

// ⌃ maps to CmdOrCtrl like ⌘: the dispatcher treats them the same (normalizeKeyEvent).
const ROWS: KeyDef[][] = [
  [{ token: 'Escape', w: 1.5 }, { token: 'Delete', w: 1.5, pushRight: true }],
  [...chars('`1234567890-='), { token: 'Backspace', w: 2 }],
  [inert('tab', 1.5), ...chars('QWERTYUIOP[]\\')],
  [inert('caps', 1.75), ...chars("ASDFGHJKL;'"), inert('return', 2.25)],
  [
    { mod: 'Shift', label: '⇧', modName: 'Shift', w: 2.25 },
    ...chars('ZXCVBNM,./'),
    { mod: 'Shift', label: '⇧', modName: 'Shift', w: 2.75 }
  ],
  [
    inert('fn', 1),
    { mod: 'CmdOrCtrl', label: '⌃', modName: 'Control (same as Command)' },
    { mod: 'Alt', label: '⌥', modName: 'Option' },
    { mod: 'CmdOrCtrl', label: '⌘', modName: 'Command', w: 1.25 },
    { token: 'Space', label: '', w: 5 },
    { mod: 'CmdOrCtrl', label: '⌘', modName: 'Command', w: 1.25 },
    { mod: 'Alt', label: '⌥', modName: 'Option' },
    { token: 'ArrowLeft' },
    { token: 'ArrowUp' },
    { token: 'ArrowDown' },
    { token: 'ArrowRight' }
  ]
]

const KEY_TOKENS = new Set(ROWS.flat().flatMap((k) => (k.token ? [k.token] : [])))

// A live ⇧ recording stores the shifted character (⇧= is "+"), so map it back to its key.
const SHIFTED: Record<string, string> = {
  '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9',
  ')': '0', _: '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/'
}

/** On-screen Mac keyboard for Settings → Keybinds' map popover: highlights the keys bound under the chosen
 *  modifiers (exact match, so no modifiers on shows bare-key shortcuts). */
export default function KeyboardMap({ onSelectAction }: { onSelectAction?: (id: string) => void }): JSX.Element {
  const overrides = useKeybindPrefsStore((s) => s.overrides)
  const resolve = useKeybindPrefsStore((s) => s.resolve)
  const [mods, setMods] = useState<Set<Mod>>(new Set())
  const [active, setActive] = useState<string | null>(null)
  const titleId = useId()

  const { byKey, unplaced } = useMemo(() => {
    const want = MODS.filter((m) => mods.has(m)).join('+')
    const byKey = new Map<string, KeybindActionDef[]>()
    const unplaced: string[] = []
    for (const action of KEYBIND_ACTIONS) {
      const combo = resolve(action.id)
      if (!combo) continue
      const parts = combo.split('+')
      const raw = parts[parts.length - 1] || '+' // "CmdOrCtrl++" splits to a trailing ''
      const token = SHIFTED[raw] ?? raw
      if (!KEY_TOKENS.has(token)) {
        unplaced.push(`${formatCombo(combo)} (${action.label})`)
        continue
      }
      if (MODS.filter((m) => parts.includes(m)).join('+') !== want) continue
      byKey.set(token, [...(byKey.get(token) ?? []), action])
    }
    return { byKey, unplaced }
    // overrides is what changes on a rebind; resolve reads it through get().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrides, mods, resolve])

  function describe(token: string): string {
    const combo = formatCombo([...MODS.filter((m) => mods.has(m)), token].join('+'))
    const actions = byKey.get(token) ?? []
    return `${combo}: ${actions.map((a) => `${a.label} (${a.category})`).join(', ')}`
  }

  function toggle(mod: Mod): void {
    const next = new Set(mods)
    if (next.has(mod)) next.delete(mod)
    else next.add(mod)
    setMods(next)
    setActive(null)
  }

  function renderKey(k: KeyDef, i: number): JSX.Element {
    const style: React.CSSProperties = { width: `calc(${k.w ?? 1} * var(--kbd-u))` }
    if (k.pushRight) style.marginLeft = 'auto'
    if (k.mod) {
      const on = mods.has(k.mod)
      return (
        <button
          key={i}
          type="button"
          className={`kbd-key kbd-mod${on ? ' on' : ''}`}
          style={style}
          aria-pressed={on}
          aria-label={k.modName}
          onClick={() => toggle(k.mod!)}
        >
          {k.label}
        </button>
      )
    }
    const label = k.label ?? (k.token ? formatCombo(k.token) : '')
    const actions = k.token ? byKey.get(k.token) : undefined
    if (!k.token || !actions) {
      return (
        <div key={i} className={`kbd-key${k.token ? '' : ' kbd-inert'}`} style={style} aria-hidden="true">
          {label}
        </div>
      )
    }
    const token = k.token
    const desc = describe(token)
    return (
      <button
        key={i}
        type="button"
        className="kbd-key kbd-bound"
        style={style}
        title={desc}
        aria-label={desc}
        onMouseEnter={() => setActive(token)}
        onMouseLeave={() => setActive(null)}
        onFocus={() => setActive(token)}
        onBlur={() => setActive(null)}
        onClick={() => onSelectAction?.(actions[0].id)}
      >
        {label}
      </button>
    )
  }

  return (
    <div role="group" aria-labelledby={titleId} style={{ marginBottom: 0 }}>
      <div id={titleId} className="section-title" style={{ marginTop: 0 }}>
        Keyboard map
      </div>
      <div className="kbd-map">
        {ROWS.map((row, r) => (
          <div key={r} className="kbd-row">
            {row.map(renderKey)}
          </div>
        ))}
      </div>
      <p className="card-sub">
        {active && byKey.has(active) ? describe(active) : 'Turn on ⌘, ⇧ or ⌥ to see shortcuts that use them. Click a key to search for it.'}
      </p>
      {/* Toggling a modifier swaps which keys are buttons; say how many shortcuts the map now shows. */}
      <p className="visually-hidden" aria-live="polite">
        {[...byKey.values()].reduce((n, a) => n + a.length, 0)} shortcuts shown
      </p>
      {unplaced.length > 0 && <p className="card-sub">Not shown on the map: {unplaced.join(', ')}</p>}
    </div>
  )
}
