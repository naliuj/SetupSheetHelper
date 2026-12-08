import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import Icon from '@renderer/components/Icon'
import { useMenuKeyboard } from '@renderer/hooks/useMenuKeyboard'
import { fadeOutOnRemove } from '@renderer/utils/motion'

export interface PickerOption<V extends string> {
  value: V
  label: string
}

/** A short, fixed list of choices in the gear pickers' style (bordered trigger with a chevron, a
 *  menu that drops in, the soft row highlight) in place of a native <select>. The gear picker
 *  itself is built around makers, search and "in use" counts, which a two-option list doesn't
 *  need. Keyboard: the app's menu-button pattern (useMenuKeyboard), plus Up/Down to open. */
export default function PickerSelect<V extends string>({
  value,
  options,
  onChange,
  label,
  className,
  style
}: {
  value: V
  options: PickerOption<V>[]
  onChange: (value: V) => void
  /** What the choice is (e.g. "Shape"): the menu's name, and read before the value on the trigger. */
  label: string
  className?: string
  style?: CSSProperties
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const menu = useMenuKeyboard(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent): void {
      if (!menu.ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, menu.ref])

  const menuMount = useCallback((el: HTMLDivElement | null) => {
    if (el) return () => fadeOutOnRemove(el, 'picker-menu-leaving')
  }, [])

  const current = options.find((o) => o.value === value)

  return (
    <div
      ref={menu.ref}
      onKeyDown={menu.onKeyDown}
      onBlur={menu.onBlur}
      className={className}
      style={{ position: 'relative', ...style }}
    >
      <button
        type="button"
        className="picker-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? 'none'}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        <span className="picker-trigger-label">{current?.label ?? '—'}</span>
        <Icon
          name="chevron-down"
          size={14}
          className="picker-trigger-chevron"
          style={{ color: 'var(--color-text-dim)', flexShrink: 0 }}
        />
      </button>
      {open && (
        <div
          ref={menuMount}
          className="picker-menu picker-menu-drop"
          role="menu"
          aria-label={label}
          style={{ position: 'absolute', top: '100%', left: 0, marginTop: 4, minWidth: '100%', zIndex: 20 }}
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="menuitemradio"
              aria-checked={o.value === value}
              className={o.value === value ? 'picker-menu-row selected' : 'picker-menu-row'}
              onClick={() => {
                onChange(o.value)
                setOpen(false)
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
