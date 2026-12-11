import { Folder } from 'lucide-react'
import { folderAncestry } from '@renderer/state/folderTree'
import { KIND_LABEL, type HomeEntry, type HomeLayoutViewProps } from './HomeSection'

/** The original card-grid home layout: folders as tiles you drill into, items as cards. Preserves
 *  the studio card's title + "Edit inventory" two-button structure. */
export default function BlocksLayout({
  folders,
  entries,
  selectedFolderId,
  onSelectFolder,
  emptyMessage
}: HomeLayoutViewProps): JSX.Element {
  const childFolders = folders.filter((f) => f.parentFolderId === selectedFolderId)
  const entriesHere = entries.filter((e) => e.folderId === selectedFolderId)
  const ancestry = selectedFolderId != null ? folderAncestry(folders, selectedFolderId) : []
  const atTopLevel = selectedFolderId === null
  const showEmpty = childFolders.length === 0 && entriesHere.length === 0

  return (
    <>
      {!atTopLevel && (
        <div className="nav-crumbs">
          <button onClick={() => onSelectFolder(null)}>Top</button>
          {ancestry.map((folder, i) => (
            <span key={folder.id}>
              {' / '}
              {i === ancestry.length - 1 ? (
                folder.name
              ) : (
                <button onClick={() => onSelectFolder(folder.id)}>{folder.name}</button>
              )}
            </span>
          ))}
        </div>
      )}
      {showEmpty ? (
        <div className="empty-state">{emptyMessage ?? 'Nothing here yet.'}</div>
      ) : (
        <div className="list-grid home-entry-grid">
          {childFolders.map((folder) => {
            const count =
              folders.filter((f) => f.parentFolderId === folder.id).length +
              entries.filter((e) => e.folderId === folder.id).length
            return (
              <button key={folder.id} className="card clickable home-folder" onClick={() => onSelectFolder(folder.id)}>
                <span className="home-card">
                  <span className="kind-badge" aria-hidden="true">
                    <Folder size={18} />
                  </span>
                  <span className="home-card-text">
                    <span className="kind-label">Folder</span>
                    <span className="card-title">{folder.name}</span>
                    <span className="card-sub">{count === 1 ? '1 item' : `${count} items`}</span>
                  </span>
                </span>
              </button>
            )
          })}
          {entriesHere.map((entry) => (
            <EntryCard key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </>
  )
}

function EntryCard({ entry }: { entry: HomeEntry }): JSX.Element {
  const typeLabel = KIND_LABEL[entry.kind]
  // The type label already says "Studio" / "Gear list", so a meta that only repeats it is dropped.
  const meta = entry.meta && entry.meta.toLowerCase() !== typeLabel.toLowerCase() ? entry.meta : undefined
  const body = (
    <span className="home-card">
      <span className="kind-badge" aria-hidden="true">
        {entry.icon && <entry.icon size={18} />}
      </span>
      <span className="home-card-text">
        <span className="kind-label">{typeLabel}</span>
        <span className="card-title">{entry.label}</span>
        {meta && <span className="card-sub">{meta}</span>}
      </span>
    </span>
  )
  // Entries with a secondary action (studios → "Edit inventory") need the title as an inner button
  // inside a plain card so the two actions don't nest; simpler entries are a single clickable card.
  if (entry.secondaryAction) {
    return (
      <div className={`card clickable kind-${entry.kind}`}>
        <button
          style={{ background: 'none', border: 'none', color: 'inherit', textAlign: 'left', padding: 0, width: '100%' }}
          onClick={entry.onActivate}
        >
          {body}
        </button>
        <button className="btn small" style={{ marginTop: 8 }} onClick={entry.secondaryAction.onClick}>
          {entry.secondaryAction.label}
        </button>
      </div>
    )
  }
  return (
    <button className={`card clickable kind-${entry.kind}`} onClick={entry.onActivate}>
      {body}
    </button>
  )
}
