import type { CSSProperties } from 'react'
import { Pencil } from 'lucide-react'
import type { HomeEntry } from './HomeSection'

/** A compact one-line entry row shared by the tree, two-pane, and columns layouts: icon + label,
 *  an optional right-aligned meta (date / "Studio"), and an optional hover action (e.g. a studio's
 *  "Edit inventory"). */
export default function EntryRow({
  entry,
  style,
  selected
}: {
  entry: HomeEntry
  style?: CSSProperties
  selected?: boolean
}): JSX.Element {
  return (
    <div className={`home-row kind-${entry.kind}${selected ? ' selected' : ''}`} style={style}>
      <button type="button" className="home-row-main" onClick={entry.onActivate}>
        {entry.icon && (
          <span className="kind-badge small" aria-hidden="true">
            <entry.icon size={14} />
          </span>
        )}
        <span className="home-row-label" title={entry.label}>{entry.label}</span>
        {entry.meta && <span className="home-row-meta">{entry.meta}</span>}
      </button>
      {entry.secondaryAction && (
        <button
          type="button"
          className="home-row-action"
          title={entry.secondaryAction.label}
          aria-label={entry.secondaryAction.label}
          onClick={entry.secondaryAction.onClick}
        >
          <Pencil size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
