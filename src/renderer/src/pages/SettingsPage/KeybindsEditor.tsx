import { Fragment, useEffect, useRef, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, Keyboard, RotateCcw, Search, X } from 'lucide-react'
import { useKeybindPrefsStore } from '@renderer/state/keybindPrefsStore'
import { useMenuKeyboard } from '@renderer/hooks/useMenuKeyboard'
import {
  KEYBIND_ACTIONS,
  comboHasModifier,
  formatCombo,
  normalizeKeyEvent,
  type KeybindActionDef,
  type KeybindScope
} from '@shared/constants/keybindActions'
import KeyboardMap from './KeyboardMap'

// Taken from the registry in its own order, so a new category always shows (a hand-kept list once
// left Patchbay, and with it Delete Selected Cables, off this page).
const CATEGORIES = [...new Set(KEYBIND_ACTIONS.map((a) => a.category))]

const SCOPE_LABEL: Record<KeybindScope, string> = {
  global: 'Everywhere',
  table: 'Table Mode',
  layout: 'Layout Mode',
  markup: 'Layout Mode, while drawing',
  patchbay: 'Patchbay Mode'
}

const MODIFIER_ERROR = 'This shortcut needs a modifier key (Cmd/Ctrl, Shift, or Alt) to avoid colliding with typing.'
const RECORD_HINT = 'Press the new shortcut. It saves as soon as you press it; Esc cancels.'

type Filter = 'changed' | 'conflicts' | 'notset'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'changed', label: 'Changed' },
  { id: 'conflicts', label: 'Conflicts' },
  { id: 'notset', label: 'Not set' }
]
type SortKey = 'label' | 'combo' | 'scope' | 'source'
const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'label', label: 'Action' },
  { key: 'combo', label: 'Shortcut' },
  { key: 'scope', label: 'Active in' },
  { key: 'source', label: 'Source' }
]

interface Row {
  action: KeybindActionDef
  combo: string
  changed: boolean
  conflicts: KeybindActionDef[]
}

/** The modifiers held so far, as the recorder shows them while waiting for the key itself. */
function heldModifiers(e: React.KeyboardEvent): string {
  const parts = [e.metaKey || e.ctrlKey ? 'CmdOrCtrl' : '', e.shiftKey ? 'Shift' : '', e.altKey ? 'Alt' : '']
  const combo = parts.filter(Boolean).join('+')
  return combo ? formatCombo(combo) : ''
}

function sortValue(row: Row, key: SortKey): string {
  if (key === 'label') return row.action.label
  // Unassigned sorts after every real shortcut.
  if (key === 'combo') return row.combo ? formatCombo(row.combo) : '￿'
  if (key === 'scope') return SCOPE_LABEL[row.action.scope]
  return row.changed ? '0' : '1'
}

/** Settings → Keybinds: every rebindable shortcut in one table, grouped by category. Click a
 *  shortcut (or right-click its row) to record a new one; it saves on the keypress. Arrow-key
 *  nudge and Space-to-pan in Layout Mode stay fixed and are not listed (see keybindActions.ts). */
export default function KeybindsEditor(): JSX.Element {
  const overrides = useKeybindPrefsStore((s) => s.overrides)
  const resolve = useKeybindPrefsStore((s) => s.resolve)
  const setBinding = useKeybindPrefsStore((s) => s.setBinding)
  const resetBinding = useKeybindPrefsStore((s) => s.resetBinding)
  const resetAll = useKeybindPrefsStore((s) => s.resetAll)
  const conflictsFor = useKeybindPrefsStore((s) => s.conflictsFor)

  const [query, setQuery] = useState('')
  const [keyQuery, setKeyQuery] = useState<string | null>(null)
  const [keySearching, setKeySearching] = useState(false)
  const [filter, setFilter] = useState<Filter | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null)
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [held, setHeld] = useState('')
  const [captureError, setCaptureError] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [mapOpen, setMapOpen] = useState(false)

  const menuOpener = useRef<HTMLElement | null>(null)
  const refocusRow = useRef<string | null>(null)
  const keySearchButton = useRef<HTMLButtonElement>(null)
  const mapAnchor = useRef<HTMLDivElement>(null)
  const mapButton = useRef<HTMLButtonElement>(null)

  const closeMenu = (): void => setMenu(null)
  const menuKeyboard = useMenuKeyboard(menu != null, closeMenu, menu?.id)

  // A mouse press anywhere else closes the context menu or the map popover, like any other popup.
  useEffect(() => {
    if (!menu && !mapOpen) return
    function onDown(e: MouseEvent): void {
      const target = e.target as Node
      if (menu && !menuKeyboard.ref.current?.contains(target)) setMenu(null)
      if (mapOpen && !mapAnchor.current?.contains(target)) setMapOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menu, mapOpen, menuKeyboard.ref])

  // When recording ends on purpose (saved, cancelled, removed), focus goes back to that row's
  // shortcut button rather than dropping to <body> with the recorder that just unmounted.
  useEffect(() => {
    if (recordingId || !refocusRow.current) return
    document.querySelector<HTMLElement>(`#keybind-row-${refocusRow.current} .keybind-combo-btn`)?.focus()
    refocusRow.current = null
  }, [recordingId])

  const rows: Row[] = KEYBIND_ACTIONS.map((action) => {
    const combo = resolve(action.id)
    const override = overrides[action.id]
    return { action, combo, changed: override != null && override !== action.defaultCombo, conflicts: conflictsFor(action.id) }
  })
  const counts: Record<Filter, number> = {
    changed: rows.filter((r) => r.changed).length,
    conflicts: rows.filter((r) => r.conflicts.length > 0).length,
    notset: rows.filter((r) => !r.combo).length
  }
  const q = query.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (!q || [r.action.label, r.action.category, SCOPE_LABEL[r.action.scope]].some((s) => s.toLowerCase().includes(q))) &&
      (keyQuery == null || r.combo === keyQuery) &&
      (filter !== 'changed' || r.changed) &&
      (filter !== 'conflicts' || r.conflicts.length > 0) &&
      (filter !== 'notset' || !r.combo)
  )
  if (sort) shown.sort((a, b) => sort.dir * sortValue(a, sort.key).localeCompare(sortValue(b, sort.key)))
  const groups = CATEGORIES.map((c) => [c, shown.filter((r) => r.action.category === c)] as const).filter(([, list]) => list.length > 0)
  const narrowed = q !== '' || keyQuery != null || filter != null

  function cycleSort(key: SortKey): void {
    if (sort?.key !== key) setSort({ key, dir: 1 })
    else if (sort.dir === 1) setSort({ key, dir: -1 })
    else setSort(null)
  }

  function startRecording(id: string): void {
    setCaptureError(null)
    setHeld('')
    setRecordingId(id)
  }

  function stopRecording(refocus: boolean): void {
    if (refocus) refocusRow.current = recordingId
    setRecordingId(null)
    setHeld('')
    setCaptureError(null)
  }

  function removeShortcut(action: KeybindActionDef): void {
    // An action with no default is already "Not set" once its override is gone.
    if (action.defaultCombo) void setBinding(action.id, '')
    else void resetBinding(action.id)
  }

  function handleCaptureKeyDown(action: KeybindActionDef, e: React.KeyboardEvent): void {
    // A plain Tab moves on to "Remove shortcut", so the keyboard can reach it.
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') {
      stopRecording(true)
      return
    }
    const combo = normalizeKeyEvent(e.nativeEvent)
    if (!combo) {
      setHeld(heldModifiers(e)) // only a modifier so far: show it and keep waiting
      return
    }
    if (!comboHasModifier(combo) && !action.allowBareKey) {
      setHeld('')
      setCaptureError(MODIFIER_ERROR)
      return
    }
    if (combo === action.defaultCombo) void resetBinding(action.id)
    else void setBinding(action.id, combo)
    stopRecording(true)
  }

  function handleKeySearchKeyDown(e: React.KeyboardEvent): void {
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') {
      setKeySearching(false)
      setHeld('')
      focusKeySearchSlot()
      return
    }
    const combo = normalizeKeyEvent(e.nativeEvent)
    if (!combo) {
      setHeld(heldModifiers(e))
      return
    }
    setKeyQuery(combo)
    setKeySearching(false)
    setHeld('')
    focusKeySearchSlot()
  }

  // The recorder, the key-search button and the shortcut chip take turns in one spot, sharing
  // keySearchButton; wait a frame so the one replacing the recorder is mounted.
  function focusKeySearchSlot(): void {
    requestAnimationFrame(() => keySearchButton.current?.focus())
  }

  function openMenu(id: string, x: number, y: number, opener: HTMLElement | null): void {
    menuOpener.current = opener
    setMenu({
      id,
      x: Math.max(8, Math.min(x, window.innerWidth - 240)),
      y: Math.max(8, Math.min(y, window.innerHeight - 190))
    })
  }

  // Runs a menu choice, then puts focus back on the row the menu came from.
  function choose(fn: () => void): void {
    setMenu(null)
    fn()
    menuOpener.current?.focus()
  }

  const menuRow = menu ? rows.find((r) => r.action.id === menu.id) : undefined

  function renderRow({ action, combo, changed, conflicts }: Row): JSX.Element {
    const recording = recordingId === action.id
    const hintId = `keybind-hint-${action.id}`
    const shortcutText = combo ? formatCombo(combo) : 'Not set'
    const defaultText = formatCombo(action.defaultCombo)
    // Focus moving between the recorder and its "Remove shortcut" button keeps recording.
    const keepsRecording = (to: EventTarget | null): boolean => (to as HTMLElement | null)?.dataset?.recordingFor === action.id
    return (
      <Fragment key={action.id}>
        <tr
          id={`keybind-row-${action.id}`}
          className={recording ? 'keybind-recording' : undefined}
          onContextMenu={(e) => {
            e.preventDefault()
            openMenu(action.id, e.clientX, e.clientY, e.currentTarget.querySelector<HTMLElement>('.keybind-combo-btn'))
          }}
        >
          <th scope="row" className="keybind-action">
            <span>{action.label}</span>
            {conflicts.length > 0 && (
              <span className="keybind-conflict">
                <AlertTriangle size={13} aria-hidden="true" />
                Also used by {conflicts.map((c) => c.label).join(', ')}
              </span>
            )}
          </th>
          <td>
            {recording ? (
              <input
                autoFocus
                readOnly
                className={`keybind-recorder${captureError ? ' invalid' : ''}`}
                data-recording-for={action.id}
                value={held ? `${held}…` : captureError ? 'Try again' : 'Type shortcut'}
                aria-label={`New shortcut for ${action.label}`}
                aria-describedby={hintId}
                aria-invalid={captureError ? true : undefined}
                onKeyDown={(e) => handleCaptureKeyDown(action, e)}
                onKeyUp={(e) => setHeld(heldModifiers(e))}
                onBlur={(e) => !keepsRecording(e.relatedTarget) && stopRecording(false)}
              />
            ) : (
              <button
                type="button"
                className="keybind-combo-btn"
                aria-label={`${action.label}: ${shortcutText}${conflicts.length ? ', conflicts with another shortcut' : ''}. Change shortcut`}
                onClick={() => startRecording(action.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
                  e.preventDefault()
                  const r = e.currentTarget.getBoundingClientRect()
                  openMenu(action.id, r.left, r.bottom + 4, e.currentTarget)
                }}
              >
                {combo ? <kbd className="keybind-combo">{shortcutText}</kbd> : <span className="keybind-notset">Not set</span>}
                {conflicts.length > 0 && <AlertTriangle size={14} className="keybind-warn-icon" aria-hidden="true" />}
              </button>
            )}
          </td>
          <td className="keybind-dim">{SCOPE_LABEL[action.scope]}</td>
          <td>{changed ? <span className="keybind-changed">Changed</span> : <span className="keybind-dim">Default</span>}</td>
          <td className="keybind-reset-cell">
            {changed && (
              <button
                type="button"
                className="keybind-icon-btn"
                title={`Reset to ${defaultText}`}
                aria-label={`Reset ${action.label} to ${defaultText}`}
                onClick={(e) => {
                  void resetBinding(action.id)
                  // The button goes away with the change; keep focus on this row.
                  e.currentTarget.closest('tr')?.querySelector<HTMLElement>('.keybind-combo-btn')?.focus()
                }}
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
            )}
          </td>
        </tr>
        {recording && (
          <tr className="keybind-recording keybind-hint-row">
            <td colSpan={5}>
              <div className="keybind-hint">
                <span id={hintId} className={captureError ? 'keybind-error' : undefined} role={captureError ? 'alert' : undefined}>
                  {captureError ?? RECORD_HINT}
                </span>
                {combo && (
                  <button
                    type="button"
                    className="keybind-link"
                    data-recording-for={action.id}
                    onClick={() => {
                      removeShortcut(action)
                      stopRecording(true)
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== 'Escape') return
                      e.preventDefault()
                      e.stopPropagation()
                      stopRecording(true)
                    }}
                    onBlur={(e) => !keepsRecording(e.relatedTarget) && stopRecording(false)}
                  >
                    Remove shortcut
                  </button>
                )}
              </div>
            </td>
          </tr>
        )}
      </Fragment>
    )
  }

  return (
    <div>
      <p className="card-sub" style={{ marginTop: 0 }}>
        Click a shortcut, or right-click its row, to change it. Changes save right away.
      </p>

      <div className="keybind-toolbar">
        <label className="keybind-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search actions"
            aria-label="Search actions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {keySearching ? (
          <input
            autoFocus
            readOnly
            className="keybind-recorder"
            value={held ? `${held}…` : 'Press keys…'}
            aria-label="Search by shortcut. Press the keys, or Escape to cancel"
            onKeyDown={handleKeySearchKeyDown}
            onKeyUp={(e) => setHeld(heldModifiers(e))}
            onBlur={() => {
              setKeySearching(false)
              setHeld('')
            }}
          />
        ) : keyQuery != null ? (
          <button
            ref={keySearchButton}
            type="button"
            className="btn small keybind-keyquery"
            aria-label={`Showing shortcut ${formatCombo(keyQuery)}. Clear`}
            onClick={() => {
              setKeyQuery(null)
              focusKeySearchSlot()
            }}
          >
            <kbd className="keybind-combo">{formatCombo(keyQuery)}</kbd>
            <X size={13} aria-hidden="true" />
          </button>
        ) : (
          <button
            ref={keySearchButton}
            type="button"
            className="btn small"
            title="Search by pressing keys"
            aria-label="Search by pressing keys"
            onClick={() => setKeySearching(true)}
          >
            <Keyboard size={14} aria-hidden="true" />
          </button>
        )}

        <div className="keybind-filters" role="group" aria-label="Show only">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`keybind-chip${filter === id ? ' on' : ''}`}
              aria-pressed={filter === id}
              onClick={() => setFilter(filter === id ? null : id)}
            >
              {id === 'conflicts' && counts.conflicts > 0 && <AlertTriangle size={12} className="keybind-warn-icon" aria-hidden="true" />}
              {label}
              <span className="keybind-chip-count">{counts[id]}</span>
            </button>
          ))}
        </div>

        <span style={{ flex: 1 }} />

        <div
          ref={mapAnchor}
          className="keybind-map-anchor"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !mapOpen) return
            e.preventDefault()
            e.stopPropagation()
            setMapOpen(false)
            mapButton.current?.focus()
          }}
        >
          <button
            ref={mapButton}
            type="button"
            className={`btn small${mapOpen ? ' keybind-pressed' : ''}`}
            aria-expanded={mapOpen}
            aria-controls="keybind-map-popover"
            onClick={() => setMapOpen(!mapOpen)}
          >
            <Keyboard size={14} aria-hidden="true" />
            Keyboard map
          </button>
          {mapOpen && (
            <div id="keybind-map-popover" className="keybind-map-popover" role="dialog" aria-label="Keyboard map">
              <KeyboardMap
                onSelectAction={(id) => {
                  setQuery('')
                  setFilter(null)
                  setKeyQuery(resolve(id))
                }}
              />
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn small"
          disabled={Object.keys(overrides).length === 0}
          onClick={() => resetAll()}
        >
          Reset all to defaults
        </button>
      </div>

      <p className="visually-hidden" aria-live="polite">
        {narrowed ? `${shown.length} of ${rows.length} shortcuts shown` : ''}
      </p>

      <table className="keybind-table">
        <caption className="visually-hidden">Keyboard shortcuts</caption>
        <thead>
          <tr>
            {COLUMNS.map(({ key, label }) => (
              <th
                key={key}
                scope="col"
                aria-sort={sort?.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
              >
                <button type="button" className="keybind-sort" onClick={() => cycleSort(key)}>
                  {label}
                  {sort?.key === key &&
                    (sort.dir === 1 ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
                </button>
              </th>
            ))}
            <th scope="col">
              <span className="visually-hidden">Reset</span>
            </th>
          </tr>
        </thead>
        {groups.map(([category, list]) => (
          <tbody key={category}>
            <tr className="keybind-group">
              <th colSpan={5} scope="rowgroup">
                {category}
                <span className="keybind-chip-count">{list.length}</span>
              </th>
            </tr>
            {list.map(renderRow)}
          </tbody>
        ))}
        {groups.length === 0 && (
          <tbody>
            <tr>
              <td colSpan={5} className="keybind-dim keybind-empty">
                No shortcuts match.
              </td>
            </tr>
          </tbody>
        )}
      </table>

      {menu && menuRow && (
        <div
          {...menuKeyboard}
          onKeyDown={(e) => {
            if (e.key === 'Escape') menuOpener.current?.focus()
            menuKeyboard.onKeyDown(e)
          }}
          style={{ position: 'fixed', left: menu.x, top: menu.y, zIndex: 1000 }}
        >
          <div className="picker-menu" role="menu" aria-label={`${menuRow.action.label} shortcut`} style={{ minWidth: 220 }}>
            <button
              type="button"
              className="picker-menu-row"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                startRecording(menuRow.action.id)
              }}
            >
              Change Shortcut…
            </button>
            <button
              type="button"
              className="picker-menu-row"
              role="menuitem"
              disabled={!menuRow.combo}
              onClick={() => choose(() => removeShortcut(menuRow.action))}
            >
              Remove Shortcut
            </button>
            <button
              type="button"
              className="picker-menu-row"
              role="menuitem"
              disabled={!menuRow.changed}
              onClick={() => choose(() => void resetBinding(menuRow.action.id))}
            >
              Reset to {formatCombo(menuRow.action.defaultCombo)}
            </button>
            <div className="keybind-menu-sep" role="separator" />
            <button
              type="button"
              className="picker-menu-row"
              role="menuitem"
              disabled={!menuRow.combo}
              onClick={() =>
                choose(() => {
                  setQuery('')
                  setFilter(null)
                  setKeyQuery(menuRow.combo)
                })
              }
            >
              Show Same Shortcut
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
