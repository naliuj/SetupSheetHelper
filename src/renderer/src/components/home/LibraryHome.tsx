import { useMemo, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  Clock,
  FileText,
  Folder as FolderIcon,
  Keyboard,
  Layers,
  Plus,
  Search,
  Settings,
  Speaker,
  Zap
} from 'lucide-react'
import type { Folder, Setup } from '@shared/types/setup'
import { localDateString } from '@shared/utils/localDate'
import { useNavigationStore } from '@renderer/state/navigationStore'
import { useSlideIndicator } from '@renderer/hooks/useSlideIndicator'
import type { HomeEntry } from './HomeSection'

/** A sidebar view: a named filter, or a folder id (its subfolders included). */
type View = 'recent' | 'upcoming' | 'all' | 'unfiled' | number

interface Props {
  setups: Setup[]
  setupFolders: Folder[]
  studioLabel: (setup: Setup) => string
  /** Studios and gear lists, Berklee's included (under synthetic negative folder ids). */
  studioEntries: HomeEntry[]
  studioFolders: Folder[]
  /** Studios of the newest setups. */
  recentStudioEntries: HomeEntry[]
  /** The Berklee "studios are loaded" hint, or false. */
  hint: ReactNode
  onOpenSetup: (setup: Setup) => void
  onNewSetup: () => void
  onManageSetups: () => void
  onAddStudio: () => void
  onManageStudios: () => void
  onQuickSetup: () => void
}

/** "Sun, Dec 14", with the year added when it isn't this year. */
function formatSessionDate(date: string | null): string {
  if (!date) return '—'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: y === new Date().getFullYear() ? undefined : 'numeric'
  })
}

/** Folders in tree order with their depth, plus each folder's id set including descendants. */
function useFolderTree(folders: Folder[]): {
  rows: { folder: Folder; depth: number }[]
  within: (folderId: number | null, view: number) => boolean
  path: (folderId: number | null) => string
} {
  return useMemo(() => {
    const rows: { folder: Folder; depth: number }[] = []
    const walk = (parentId: number | null, depth: number): void => {
      for (const folder of folders.filter((f) => f.parentFolderId === parentId)) {
        rows.push({ folder, depth })
        walk(folder.id, depth + 1)
      }
    }
    walk(null, 0)
    const byId = new Map(folders.map((f) => [f.id, f]))
    const within = (folderId: number | null, view: number): boolean => {
      for (let id = folderId; id != null; id = byId.get(id)?.parentFolderId ?? null) {
        if (id === view) return true
      }
      return false
    }
    const path = (folderId: number | null): string => {
      const names: string[] = []
      for (let id = folderId; id != null; id = byId.get(id)?.parentFolderId ?? null) {
        const f = byId.get(id)
        if (!f) break
        names.unshift(f.name)
      }
      return names.join(' · ')
    }
    return { rows, within, path }
  }, [folders])
}

interface NavItem {
  view: View
  label: string
  icon: ReactNode
  count: number
  depth?: number
}

/** The shared Library frame: sidebar of views, then a header row and a column-headed list. */
function LibraryPane({
  label,
  sections,
  active,
  onSelect,
  footer,
  title,
  search,
  onSearch,
  controls,
  columns,
  rowClass,
  empty,
  children
}: {
  label: string
  sections: { heading: string; items: NavItem[] }[]
  active: View
  onSelect: (view: View) => void
  footer: ReactNode
  title: string
  search: string
  onSearch: (value: string) => void
  controls: ReactNode
  columns: string[]
  rowClass: string
  empty: string | null
  children: ReactNode
}): JSX.Element {
  return (
    <>
      <aside className="library-sidebar" aria-label={label}>
        {sections.map((section) => (
          <div key={section.heading} className="library-sidebar-section">
            <div className="library-sidebar-heading">{section.heading}</div>
            {section.items.map((item) => (
              <button
                key={String(item.view)}
                className="library-nav"
                aria-pressed={active === item.view}
                onClick={() => onSelect(item.view)}
                style={item.depth ? { paddingLeft: 10 + item.depth * 16 } : undefined}
              >
                {item.icon}
                <span className="library-nav-label">{item.label}</span>
                <span className="library-nav-count">{item.count}</span>
              </button>
            ))}
          </div>
        ))}
        <div className="library-sidebar-footer">{footer}</div>
      </aside>

      <main className="library-main">
        <div className="library-head">
          <h2>{title}</h2>
          <div className="spacer" />
          <label className="library-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              aria-label={`Search ${label.toLowerCase()}`}
              placeholder={`Search ${label.toLowerCase()}`}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
            />
          </label>
          {controls}
        </div>
        <div className={`library-cols ${rowClass}`} aria-hidden="true">
          {columns.map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </div>
        <div className="library-list">{empty ? <p className="library-empty">{empty}</p> : children}</div>
      </main>
    </>
  )
}

/** The Library home page: an app rail, then the Setups or Studios pane, each a folder sidebar and
 *  a searchable list. Data, handlers and modals stay in Home.tsx, shared with the Classic page. */
export default function LibraryHome(props: Props): JSX.Element {
  const goToSettings = useNavigationStore((s) => s.goToSettings)
  const [tab, setTab] = useState<'setups' | 'studios'>('setups')
  const tabSwitch = useSlideIndicator<HTMLDivElement>(':scope > .rail-btn[aria-pressed="true"]')

  return (
    <div className="library-shell">
      <nav className="editor-rail" aria-label="App">
        <div ref={tabSwitch.groupRef} className="editor-rail-modes slide-group" role="group" aria-label="Home view">
          <button className="rail-btn" aria-pressed={tab === 'setups'} onClick={() => setTab('setups')}>
            <FileText size={18} aria-hidden="true" />
            Setups
          </button>
          <button className="rail-btn" aria-pressed={tab === 'studios'} onClick={() => setTab('studios')}>
            <Speaker size={18} aria-hidden="true" />
            Studios
          </button>
          {tabSwitch.indicator}
        </div>
        <div className="editor-rail-spacer" />
        <button className="rail-btn" onClick={() => goToSettings('keybinds')} title="Keyboard shortcuts">
          <Keyboard size={18} aria-hidden="true" />
          Shortcuts
        </button>
        <button className="rail-btn" onClick={() => goToSettings()}>
          <Settings size={18} aria-hidden="true" />
          Settings
        </button>
      </nav>

      <div className="library-body">
        {props.hint}
        <div className="library-panes">{tab === 'setups' ? <SetupsPane {...props} /> : <StudiosPane {...props} />}</div>
      </div>
    </div>
  )
}

const folderIcon = <FolderIcon size={15} aria-hidden="true" />

function SetupsPane({ setups, setupFolders, studioLabel, onOpenSetup, onNewSetup, onManageSetups }: Props): JSX.Element {
  const [view, setView] = useState<View>('recent')
  const [sort, setSort] = useState<'date' | 'name' | 'edited'>('edited')
  const [query, setQuery] = useState('')
  const tree = useFolderTree(setupFolders)
  const today = localDateString()

  // A folder deleted through Manage setups drops the view back to Recent.
  const active: View = typeof view === 'number' && !setupFolders.some((f) => f.id === view) ? 'recent' : view
  const inView = (s: Setup, v: View): boolean =>
    v === 'upcoming'
      ? s.sessionDate != null && s.sessionDate >= today
      : v === 'unfiled'
        ? s.folderId == null
        : typeof v === 'number'
          ? tree.within(s.folderId, v)
          : true
  const count = (v: View): number => setups.filter((s) => inView(s, v)).length

  const q = query.trim().toLowerCase()
  const visible = setups
    .filter((s) => inView(s, active))
    .filter((s) => !q || [s.name, studioLabel(s), s.engineer ?? '', s.artist ?? ''].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'edited') return b.updatedAt.localeCompare(a.updatedAt)
      // Dateless setups last; Upcoming reads soonest first, everything else newest first.
      if (!a.sessionDate || !b.sessionDate) return a.sessionDate ? -1 : b.sessionDate ? 1 : 0
      const byDate = a.sessionDate.localeCompare(b.sessionDate)
      return active === 'upcoming' ? byDate : -byDate
    })

  const empty =
    visible.length > 0
      ? null
      : setups.length === 0
        ? 'No setups yet. Start one with New setup.'
        : q
          ? 'No setups match.'
          : typeof active === 'number'
            ? 'No setups in this folder yet.'
            : active === 'upcoming'
              ? 'No setups with a session date from today on.'
              : 'No setups here.'

  return (
    <LibraryPane
      label="Setups"
      sections={[
        {
          heading: 'Setups',
          items: [
            { view: 'recent', label: 'Recent', icon: <Clock size={15} aria-hidden="true" />, count: count('recent') },
            { view: 'upcoming', label: 'Upcoming', icon: <CalendarDays size={15} aria-hidden="true" />, count: count('upcoming') }
          ]
        },
        {
          heading: 'Folders',
          items: [
            ...tree.rows.map(({ folder, depth }) => ({
              view: folder.id,
              label: folder.name,
              icon: folderIcon,
              count: count(folder.id),
              depth
            })),
            { view: 'unfiled', label: 'Unfiled', icon: <FileText size={15} aria-hidden="true" />, count: count('unfiled') }
          ]
        }
      ]}
      active={active}
      onSelect={(v) => {
        setView(v)
        if (v === 'upcoming') setSort('date')
      }}
      footer={
        <button className="btn small" onClick={onManageSetups}>
          Manage setups
        </button>
      }
      title={
        active === 'recent'
          ? 'Recent'
          : active === 'upcoming'
            ? 'Upcoming'
            : active === 'unfiled'
              ? 'Unfiled'
              : (setupFolders.find((f) => f.id === active)?.name ?? '')
      }
      search={query}
      onSearch={setQuery}
      controls={
        <>
          <select aria-label="Sort setups" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="edited">Last edited</option>
            <option value="date">Session date</option>
            <option value="name">Name</option>
          </select>
          <button className="btn primary inline-icon-text" onClick={onNewSetup}>
            <Plus size={15} aria-hidden="true" />
            New setup
          </button>
        </>
      }
      columns={['Name', 'Studio', 'Session', 'Engineer', 'Artist']}
      rowClass="library-setup-cols"
      empty={empty}
    >
      {visible.map((s) => (
        <button key={s.id} className="library-row library-setup-cols" onClick={() => onOpenSetup(s)}>
          <span className="library-row-name">
            <FileText size={15} aria-hidden="true" />
            {s.name}
          </span>
          <span>{studioLabel(s) || '—'}</span>
          <span>{formatSessionDate(s.sessionDate)}</span>
          <span>{s.engineer || '—'}</span>
          <span>{s.artist || '—'}</span>
        </button>
      ))}
    </LibraryPane>
  )
}

function StudiosPane({
  studioEntries,
  studioFolders,
  recentStudioEntries,
  onAddStudio,
  onManageStudios,
  onQuickSetup
}: Props): JSX.Element {
  const [view, setView] = useState<View>('all')
  const [sort, setSort] = useState<'order' | 'name'>('order')
  const [query, setQuery] = useState('')
  const tree = useFolderTree(studioFolders)

  const active: View = typeof view === 'number' && !studioFolders.some((f) => f.id === view) ? 'all' : view
  const recentIds = new Set(recentStudioEntries.map((e) => e.id))
  const inView = (e: HomeEntry, v: View): boolean =>
    v === 'recent'
      ? recentIds.has(e.id)
      : v === 'unfiled'
        ? e.folderId == null
        : typeof v === 'number'
          ? tree.within(e.folderId, v)
          : true
  const count = (v: View): number => studioEntries.filter((e) => inView(e, v)).length

  const q = query.trim().toLowerCase()
  const base = active === 'recent' ? recentStudioEntries : studioEntries.filter((e) => inView(e, active))
  const visible = base
    .filter((e) => !q || [e.label, tree.path(e.folderId)].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'name' ? a.label.localeCompare(b.label) : 0))

  const empty =
    visible.length > 0
      ? null
      : studioEntries.length === 0
        ? 'No studios yet. Add your rooms and gear once, and every new setup starts pre-filled.'
        : q
          ? 'No studios match.'
          : active === 'recent'
            ? 'Studios you make setups in show up here.'
            : typeof active === 'number'
              ? 'No studios in this folder yet.'
              : 'No studios here.'

  return (
    <LibraryPane
      label="Studios"
      sections={[
        {
          heading: 'Studios',
          items: [
            { view: 'recent', label: 'Recent', icon: <Clock size={15} aria-hidden="true" />, count: recentStudioEntries.length },
            { view: 'all', label: 'All studios', icon: <Layers size={15} aria-hidden="true" />, count: count('all') }
          ]
        },
        {
          heading: 'Folders',
          items: [
            ...tree.rows.map(({ folder, depth }) => ({
              view: folder.id,
              label: folder.name,
              icon: folderIcon,
              count: count(folder.id),
              depth
            })),
            { view: 'unfiled', label: 'Unfiled', icon: <Speaker size={15} aria-hidden="true" />, count: count('unfiled') }
          ]
        }
      ]}
      active={active}
      onSelect={setView}
      footer={
        <button className="btn small" onClick={onManageStudios}>
          Manage studios
        </button>
      }
      title={
        active === 'recent'
          ? 'Recent'
          : active === 'all'
            ? 'All studios'
            : active === 'unfiled'
              ? 'Unfiled'
              : typeof active === 'number' ? tree.path(active) : ''
      }
      search={query}
      onSearch={setQuery}
      controls={
        <>
          <select aria-label="Sort studios" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="order">Your order</option>
            <option value="name">Name</option>
          </select>
          <button className="btn inline-icon-text" onClick={onQuickSetup} title="Start an empty sheet with no studio">
            <Zap size={15} aria-hidden="true" />
            Quick setup
          </button>
          <button className="btn primary inline-icon-text" onClick={onAddStudio}>
            <Plus size={15} aria-hidden="true" />
            Add studio
          </button>
        </>
      }
      columns={['Name', 'Type', 'Folder', '']}
      rowClass="library-studio-cols"
      empty={empty}
    >
      {visible.map((e) => {
        const Icon = e.icon ?? Speaker
        return (
          <div key={e.id} className="library-row-wrap library-studio-cols">
            <button
              className="library-row library-studio-main"
              onClick={e.onActivate}
              title={e.kind === 'template' ? 'Start a new setup from this gear list' : 'Start a new setup in this studio'}
            >
              <span className="library-row-name">
                <Icon size={15} aria-hidden="true" />
                {e.label}
              </span>
              <span>{e.meta ?? ''}</span>
              <span>{tree.path(e.folderId) || '—'}</span>
            </button>
            {e.secondaryAction ? (
              <button className="btn small" onClick={e.secondaryAction.onClick}>
                {e.secondaryAction.label}
              </button>
            ) : (
              <span />
            )}
          </div>
        )
      })}
    </LibraryPane>
  )
}
