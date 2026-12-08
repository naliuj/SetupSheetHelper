import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { byManufacturerThenModel, stripManufacturerPrefix } from '@shared/utils/manufacturerPrefix'
import Icon from '@renderer/components/Icon'
import type { GearSearchGroup } from '@renderer/state/gearSearchGroups'
import { fadeOutOnRemove } from '@renderer/utils/motion'

export interface PickerItem {
  id: number
  name: string
  manufacturer: string | null
}

const CLEAR_KEY = '__clear'
const CUSTOM_KEY = '__custom'

interface MenuNode<T extends PickerItem> {
  key: string
  label: string
  children?: MenuNode<T>[]
  item?: T
}

interface Props<T extends PickerItem> {
  items: T[]
  /** Pooled uses charged to every field other than this one — the "n" in the "n/m in use" badge. */
  usedByOthers: (item: T) => number
  /** Whether picking this item here would exceed its capacity. Defaults to the plain
   *  `usedByOthers >= getQuantity` rule; the outboard/preamp pickers override it because a unit
   *  listed in both catalogs shares one pool (see buildGearUsage in state/usageCounts.ts). */
  isAtCapacity?: (item: T) => boolean
  /** Pre-grouped search rows, one per gear model, collapsing the same unit across pools. When
   *  given, these REPLACE the flat per-row search results — the browse tree is untouched, so
   *  picking from a specific pool's group still takes that pool's unit. See
   *  state/gearSearchGroups.ts. */
  searchGroups?: GearSearchGroup<T>[]
  getQuantity: (item: T) => number
  selectedId: number | null
  onSelect: (id: number | null) => void
  outerGroupBy?: (item: T) => string
  outerGroupOrder?: string[]
  placeholder?: string
  /** When set, shows a "Clear selection" row at the very top of the menu (above every group),
   *  e.g. "No Mic" — lets the user reset the field back to unselected. Omitted entirely when unset. */
  clearLabel?: string
  /** Whether to show the "X/Y in use" badge — only meaningful when picking items into one session. Defaults to true. */
  showUsage?: boolean
  /** Drop the manufacturer prefix from the selected item's name in the collapsed trigger
   *  (e.g. "API 2500 Bus Compressor" shows as "2500 Bus Compressor"). Defaults to false. */
  stripManufacturerInTrigger?: boolean
  /** When set, shows a "Custom…" row right below clearLabel — lets the caller open its own
   *  free-text entry flow, bypassing the catalog entirely. Omitted entirely when unset, same as
   *  clearLabel. */
  onCustom?: () => void
  /** The free-text value backing this field when nothing catalog-based is selected (i.e. the
   *  caller's own *Text field, e.g. item.micText) — shown in the trigger in place of `placeholder`
   *  so a custom entry reads like a real selection instead of a blank field. */
  customValue?: string | null
}

// 280 rather than 220: gear labels here carry a manufacturer and, on a consolidated search
// row, the pools it spans — at the old width the "n/m in use" badge and the hint fought for room
// and the hint ellipsised down to nothing useful.
const MENU_WIDTH = 280
const MENU_MAX_HEIGHT = 320

/** Keys carry spaces and punctuation (manufacturer names); escape every non-id character as _hex_ so
 *  the result is a valid DOM id and two different keys can never collapse to the same one. */
const idPart = (key: string): string => key.replace(/[^A-Za-z0-9-]/g, (c) => `_${c.charCodeAt(0).toString(16)}_`)

/** One submenu per manufacturer, ignoring case so "Shure" and "shure" share one. Sorting first
 *  puts the submenus and their models in order; blank manufacturers sort last, under "Other". */
function groupByManufacturer<T extends PickerItem>(list: T[]): MenuNode<T>[] {
  const buckets = new Map<string, MenuNode<T> & { children: MenuNode<T>[] }>()
  for (const item of [...list].sort(byManufacturerThenModel)) {
    const make = item.manufacturer?.trim() ?? ''
    const id = make.toLowerCase()
    let bucket = buckets.get(id)
    if (!bucket) {
      bucket = { key: `mfr-${id || 'other'}`, label: make || 'Other', children: [] }
      buckets.set(id, bucket)
    }
    bucket.children.push({ key: `item-${item.id}`, label: make ? stripManufacturerPrefix(item.name, make) : item.name, item })
  }
  return [...buckets.values()]
}

function buildMenuTree<T extends PickerItem>(
  items: T[],
  outerGroupBy?: (item: T) => string,
  outerGroupOrder?: string[]
): MenuNode<T>[] {
  if (!outerGroupBy) return groupByManufacturer(items)

  const outerBuckets = new Map<string, T[]>()
  for (const item of items) {
    const key = outerGroupBy(item)
    const arr = outerBuckets.get(key) ?? []
    arr.push(item)
    outerBuckets.set(key, arr)
  }

  const orderedKeys = outerGroupOrder
    ? [
        ...outerGroupOrder.filter((k) => outerBuckets.has(k)),
        ...[...outerBuckets.keys()].filter((k) => !outerGroupOrder.includes(k))
      ]
    : [...outerBuckets.keys()]

  return orderedKeys.map((key) => ({
    key: `grp-${key}`,
    label: key,
    children: groupByManufacturer(outerBuckets.get(key) ?? [])
  }))
}

interface Rect {
  top: number
  left: number
  bottom: number
  right: number
}

function clampPosition(anchor: Rect, mode: 'below' | 'right'): { top: number; left: number } {
  let top = mode === 'below' ? anchor.bottom : anchor.top
  let left = mode === 'below' ? anchor.left : anchor.right

  if (left + MENU_WIDTH > window.innerWidth) {
    left = mode === 'below' ? Math.max(8, anchor.right - MENU_WIDTH) : Math.max(8, anchor.left - MENU_WIDTH)
  }
  if (top + MENU_MAX_HEIGHT > window.innerHeight) {
    top = Math.max(8, window.innerHeight - MENU_MAX_HEIGHT - 8)
  }
  return { top, left }
}

export default function ManufacturerPickerDropdown<T extends PickerItem>({
  items,
  usedByOthers,
  isAtCapacity,
  searchGroups,
  getQuantity,
  selectedId,
  onSelect,
  outerGroupBy,
  outerGroupOrder,
  placeholder = '—',
  clearLabel,
  showUsage = true,
  stripManufacturerInTrigger = false,
  onCustom,
  customValue
}: Props<T>): JSX.Element {
  const [open, setOpen] = useState(false)
  const [hoverPath, setHoverPath] = useState<string[]>([])
  // Which level of the tree Up/Down/Enter currently act on — distinct from how many levels
  // are visually cascading open (hoverPath can show a deeper level's items without keyboard
  // nav having "entered" it yet, e.g. after Left backs out of it but it's still showing).
  const [activeDepth, setActiveDepth] = useState(0)
  const [search, setSearch] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  // useId prefix keeps ids unique across the many dropdowns on one page.
  const uid = useId()
  const rowId = (depth: number, key: string): string => `${uid}-${depth}-${idPart(key)}`
  const listId = (depth: number): string => `${uid}-list-${depth}`

  // Every menu panel fades out as it unmounts: a submenu whenever its maker loses the highlight, the
  // top panel only when the whole menu closes. Not when the top panel swaps between the tree and
  // search results, where the old panel would fade on top of its replacement.
  // When the menu opened, so the top panel drops in once: not again when typing swaps the tree for
  // search results (or back) a moment later.
  const openedAtRef = useRef(0)
  useEffect(() => {
    openedAtRef.current = open ? performance.now() : 0
  }, [open])
  const dropClass =
    openedAtRef.current > 0 && performance.now() - openedAtRef.current > 200 ? 'picker-menu' : 'picker-menu picker-menu-drop'

  const fadeOnClose = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const flyout = el.classList.contains('picker-menu-flyout')
    return () => fadeOutOnRemove(el, 'picker-menu-leaving', () => flyout || !containerRef.current?.isConnected)
  }, [])

  const selectedItem = useMemo(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId])

  // The grouped/sorted menu tree is only needed while the menu is open — a closed dropdown
  // renders just its trigger label. Previously this rebuilt (buckets + two sorts per group) on
  // every render of every dropdown in the table, which dominated row re-render cost.
  const tree = useMemo(
    () => (open ? buildMenuTree(items, outerGroupBy, outerGroupOrder) : []),
    [open, items, outerGroupBy, outerGroupOrder]
  )

  const trimmedSearch = search.trim().toLowerCase()
  const searchResults = useMemo(
    () =>
      open && trimmedSearch
        ? items
            .filter(
              (item) =>
                item.name.toLowerCase().includes(trimmedSearch) ||
                (item.manufacturer ?? '').toLowerCase().includes(trimmedSearch)
            )
            .sort(byManufacturerThenModel)
        : null,
    [open, items, trimmedSearch]
  )

  const groupResults = useMemo(
    () =>
      open && trimmedSearch && searchGroups
        ? searchGroups.filter((g) => g.label.toLowerCase().includes(trimmedSearch))
        : null,
    [open, searchGroups, trimmedSearch]
  )

  useEffect(() => {
    if (!open) return

    function handleMouseDown(e: MouseEvent): void {
      const target = e.target as Node
      if (containerRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      close(false)
    }
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') {
        close()
        return
      }
      // Focus goes back to the trigger synchronously; the default Tab then moves on from there.
      if (e.key === 'Tab') {
        close()
        return
      }
      if (searchResults) {
        handleSearchKeyDown(e)
      } else {
        handleTreeKeyDown(e)
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
    // handleKeyDown reads hoverPath/searchResults (derived from search) directly from this
    // closure rather than a ref, so the listener must be re-created whenever they change —
    // otherwise arrow-key presses after the first would act on a stale hoverPath.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hoverPath, activeDepth, search, tree, searchResults, groupResults])

  /** `restoreFocus`: the menu (and its search box) unmounts on close, so a keyboard close would
   *  leave focus on the page body; hand it back to the trigger. Not for a click elsewhere, which
   *  focuses what was clicked. */
  // Arrow keys can walk past the bottom of a long list; keep the highlighted rows in view.
  useEffect(() => {
    if (!open) return
    containerRef.current
      ?.querySelectorAll('.picker-menu-row.hovered')
      .forEach((el) => el.scrollIntoView({ block: 'nearest' }))
  }, [open, hoverPath])

  function close(restoreFocus = true): void {
    if (restoreFocus && containerRef.current?.contains(document.activeElement)) triggerRef.current?.focus()
    setOpen(false)
    setHoverPath([])
    setActiveDepth(0)
    setSearch('')
  }

  const atCapacityFor = (item: T): boolean =>
    isAtCapacity ? isAtCapacity(item) : usedByOthers(item) >= getQuantity(item)

  function handleLeafClick(item: T): void {
    if (atCapacityFor(item)) return
    onSelect(item.id)
    close()
  }

  function setHoverAtDepth(depth: number, key: string): void {
    setHoverPath((prev) => [...prev.slice(0, depth), key])
  }

  // The nodes list keyboard nav is currently cycling through — resolved by walking hoverPath
  // down exactly `depth` steps from the root, independent of how much further hoverPath
  // itself cascades (that's just visual — see activeDepth's comment above).
  function nodesAtDepth(depth: number): MenuNode<T>[] {
    let nodes = tree
    for (let d = 0; d < depth; d++) {
      const found = nodes.find((n) => n.key === hoverPath[d])
      if (!found?.children) return []
      nodes = found.children
    }
    return nodes
  }

  // "No Mic" and "Custom…" sit above the tree's top level, so the arrow keys reach them as rows there.
  const actionRows: MenuNode<T>[] = [
    ...(clearLabel ? [{ key: CLEAR_KEY, label: clearLabel }] : []),
    ...(onCustom ? [{ key: CUSTOM_KEY, label: 'Custom…' }] : [])
  ]

  function hoverActionRow(key: string): void {
    if (hoverPath[0] === key && hoverPath.length === 1) return
    setHoverPath([key])
    setActiveDepth(0)
  }

  function pickClear(): void {
    onSelect(null)
    close()
  }

  function pickCustom(): void {
    close()
    onCustom?.()
  }

  function handleTreeKeyDown(e: KeyboardEvent): void {
    if (!open) return
    const nodes = activeDepth === 0 ? [...actionRows, ...tree] : nodesAtDepth(activeDepth)

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (nodes.length === 0) return
      e.preventDefault()
      const currentIndex = nodes.findIndex((n) => n.key === hoverPath[activeDepth])
      let nextIndex: number
      if (currentIndex === -1) {
        nextIndex = e.key === 'ArrowDown' ? 0 : nodes.length - 1
      } else {
        nextIndex = e.key === 'ArrowDown' ? currentIndex + 1 : currentIndex - 1
        if (nextIndex < 0) nextIndex = nodes.length - 1
        if (nextIndex >= nodes.length) nextIndex = 0
      }
      setHoverAtDepth(activeDepth, nodes[nextIndex].key)
      return
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const currentNode = nodes.find((n) => n.key === hoverPath[activeDepth])
      if (!currentNode) {
        if (nodes.length > 0) setHoverAtDepth(activeDepth, nodes[0].key)
        return
      }
      if (currentNode.children && currentNode.children.length > 0) {
        const firstChild = currentNode.children[0]
        setHoverPath((prev) => [...prev.slice(0, activeDepth + 1), firstChild.key])
        setActiveDepth(activeDepth + 1)
      }
      return
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      if (activeDepth > 0) {
        setHoverPath((prev) => prev.slice(0, activeDepth))
        setActiveDepth(activeDepth - 1)
      }
      return
    }

    if (e.key === 'Enter') {
      const currentNode = nodes.find((n) => n.key === hoverPath[activeDepth])
      if (!currentNode) return
      e.preventDefault()
      if (currentNode.key === CLEAR_KEY) {
        pickClear()
      } else if (currentNode.key === CUSTOM_KEY) {
        pickCustom()
      } else if (currentNode.item) {
        handleLeafClick(currentNode.item)
      } else if (currentNode.children && currentNode.children.length > 0) {
        const firstChild = currentNode.children[0]
        setHoverPath((prev) => [...prev.slice(0, activeDepth + 1), firstChild.key])
        setActiveDepth(activeDepth + 1)
      }
    }
  }

  function handleSearchKeyDown(e: KeyboardEvent): void {
    // Walk the rows actually shown: with searchGroups that is one row per model across pools, not
    // the raw items, or the highlight never lands and Enter picks a row the user can't see.
    const rows = groupResults
      ? groupResults.map((group) => ({
          key: `search-${group.key}`,
          pick: () => {
            if (group.disabled) return
            onSelect(group.pick.id)
            close()
          }
        }))
      : (searchResults ?? []).map((item) => ({ key: `search-${item.id}`, pick: () => handleLeafClick(item) }))
    if (rows.length === 0) return
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Enter') return
    e.preventDefault()

    const keys = rows.map((row) => row.key)
    const currentIndex = keys.indexOf(hoverPath[0])

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      let nextIndex: number
      if (currentIndex === -1) {
        nextIndex = e.key === 'ArrowDown' ? 0 : keys.length - 1
      } else {
        nextIndex = e.key === 'ArrowDown' ? currentIndex + 1 : currentIndex - 1
        if (nextIndex < 0) nextIndex = keys.length - 1
        if (nextIndex >= keys.length) nextIndex = 0
      }
      setHoverPath([keys[nextIndex]])
      return
    }

    rows[currentIndex === -1 ? 0 : currentIndex].pick()
  }

  function renderSearchRow(): React.ReactNode {
    return (
      <input
        key="search"
        type="text"
        className="picker-menu-search"
        placeholder="Search…"
        role="combobox"
        aria-label="Search"
        aria-expanded="true"
        aria-autocomplete="list"
        aria-controls={listId(searchResults ? 0 : activeDepth)}
        aria-activedescendant={
          searchResults
            ? hoverPath[0]
              ? rowId(0, hoverPath[0])
              : undefined
            : hoverPath[activeDepth]
              ? rowId(activeDepth, hoverPath[activeDepth])
              : undefined
        }
        value={search}
        autoFocus
        // Put the caret after a character typed on the closed trigger, so the next keystroke appends.
        onFocus={(e) => e.currentTarget.setSelectionRange(search.length, search.length)}
        // New text means new rows; drop the old highlight so it (and aria-activedescendant) can't point at a row that's gone.
        onChange={(e) => {
          setSearch(e.target.value)
          setHoverPath([])
          setActiveDepth(0)
        }}
        onClick={(e) => e.stopPropagation()}
      />
    )
  }

  function renderItemRow(item: T, key: string, isHighlighted = false): React.ReactNode {
    const used = usedByOthers(item)
    const quantity = getQuantity(item)
    const atCapacity = atCapacityFor(item)
    const isSelected = item.id === selectedId

    return (
      <div
        key={key}
        id={rowId(0, key)}
        role="option"
        aria-selected={isSelected}
        aria-disabled={atCapacity || undefined}
        className={`picker-menu-row ${isHighlighted ? 'hovered' : ''} ${atCapacity ? 'disabled' : ''} ${isSelected ? 'selected' : ''}`}
        onClick={() => {
          if (!atCapacity) handleLeafClick(item)
        }}
      >
        <span title={item.manufacturer ? `${item.name} — ${item.manufacturer}` : item.name}>
          {item.name}
          {item.manufacturer && <span className="picker-menu-row-hint"> — {item.manufacturer}</span>}
        </span>
        {showUsage && quantity > 1 && (
          <span className="picker-menu-row-suffix">
            {used}/{quantity} in use
          </span>
        )}
      </div>
    )
  }

  /** One consolidated row: the model, the pools it spans, and the COMBINED count. Clicking assigns
   *  `group.pick` — a real catalogue row id, so the trigger's own `items.find(selectedId)` lookup
   *  keeps working and nothing downstream sees a synthetic id. */
  function renderGroupRow(group: GearSearchGroup<T>, isHighlighted: boolean): React.ReactNode {
    const isSelected = selectedId != null && group.memberIds.includes(selectedId)
    return (
      <div
        key={`search-${group.key}`}
        id={rowId(0, `search-${group.key}`)}
        role="option"
        aria-selected={isSelected}
        aria-disabled={group.disabled || undefined}
        className={`picker-menu-row ${isHighlighted ? 'hovered' : ''} ${group.disabled ? 'disabled' : ''} ${
          isSelected ? 'selected' : ''
        }`}
        onClick={() => {
          if (group.disabled) return
          onSelect(group.pick.id)
          close()
        }}
      >
        <span title={group.hint ? `${group.label} — ${group.hint}` : group.label}>
          {group.label}
          {group.hint && <span className="picker-menu-row-hint"> — {group.hint}</span>}
        </span>
        {showUsage && group.capacity > 1 && (
          <span className="picker-menu-row-suffix">
            {group.used}/{group.capacity} in use
          </span>
        )}
      </div>
    )
  }

  function renderSearchResults(anchor: Rect): React.ReactNode {
    const rowCount = groupResults ? groupResults.length : searchResults!.length
    const pos = clampPosition(anchor, 'below')
    return (
      <div
        ref={fadeOnClose}
        className={dropClass}
        style={{ position: 'fixed', top: pos.top, left: pos.left, width: MENU_WIDTH, maxHeight: MENU_MAX_HEIGHT }}
      >
        {renderSearchRow()}
        {/* display: contents keeps the rows laid out as direct children of the panel, while the
            listbox stays a sibling of the search input rather than its parent. */}
        <div role="listbox" id={listId(0)} style={{ display: 'contents' }}>
          {rowCount === 0 ? (
            // The live region in the main return announces this; hide the visible copy from readers.
            <div className="picker-menu-row-hint" style={{ padding: '6px 8px' }} aria-hidden="true">
              No matches
            </div>
          ) : groupResults ? (
            groupResults.map((group) => renderGroupRow(group, hoverPath[0] === `search-${group.key}`))
          ) : (
            searchResults!.map((item) => renderItemRow(item, `search-${item.id}`, hoverPath[0] === `search-${item.id}`))
          )}
        </div>
      </div>
    )
  }

  function renderLevel(
    nodes: MenuNode<T>[],
    depth: number,
    anchor: Rect,
    mode: 'below' | 'right',
    label?: string
  ): React.ReactNode {
    const pos = clampPosition(anchor, mode)
    const hoveredKey = hoverPath[depth]

    const levelDiv = (
      <div
        key={`level-${depth}`}
        ref={fadeOnClose}
        className={depth === 0 ? dropClass : 'picker-menu picker-menu-flyout'}
        style={
          {
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            width: MENU_WIDTH,
            maxHeight: MENU_MAX_HEIGHT,
            // A submenu slides out from its parent: from the left normally, from the right when it
            // had to open on the parent's left for lack of room.
            '--flyout-from': pos.left < anchor.left ? '6px' : '-6px'
          } as CSSProperties
        }
      >
        {depth === 0 && renderSearchRow()}
        {/* Rows get their own listbox (display: contents, so layout is unchanged) because level 0's
            search input can't be a child of one. */}
        <div role="listbox" id={listId(depth)} aria-label={label} style={{ display: 'contents' }}>
          {depth === 0 && clearLabel && (
            <div
              id={rowId(0, CLEAR_KEY)}
              role="option"
              aria-selected={selectedId == null}
              className={`picker-menu-row ${hoveredKey === CLEAR_KEY ? 'hovered' : ''} ${selectedId == null ? 'selected' : ''}`}
              onMouseMove={() => hoverActionRow(CLEAR_KEY)}
              onClick={pickClear}
            >
              <span>{clearLabel}</span>
            </div>
          )}
          {depth === 0 && onCustom && (
            <div
              id={rowId(0, CUSTOM_KEY)}
              role="option"
              aria-selected={false}
              className={`picker-menu-row ${hoveredKey === CUSTOM_KEY ? 'hovered' : ''}`}
              onMouseMove={() => hoverActionRow(CUSTOM_KEY)}
              onClick={pickCustom}
            >
              <span>Custom…</span>
            </div>
          )}
          {nodes.map((node) => {
            const isLeaf = !!node.item
            const isHovered = hoveredKey === node.key
            const used = isLeaf ? usedByOthers(node.item!) : 0
            const quantity = isLeaf ? getQuantity(node.item!) : 1
            const atCapacity = isLeaf && atCapacityFor(node.item!)
            const isSelected = isLeaf && node.item!.id === selectedId

            return (
              <div
                key={node.key}
                id={rowId(depth, node.key)}
                role="option"
                aria-selected={isSelected}
                aria-disabled={atCapacity || undefined}
                aria-haspopup={isLeaf ? undefined : 'listbox'}
                aria-expanded={isLeaf ? undefined : isHovered}
                ref={(el) => {
                  if (el) rowRefs.current.set(`${depth}:${node.key}`, el)
                  else rowRefs.current.delete(`${depth}:${node.key}`)
                }}
                className={`picker-menu-row ${isHovered ? 'hovered' : ''} ${atCapacity ? 'disabled' : ''} ${isSelected ? 'selected' : ''}`}
                // Move, not enter: a submenu that opens under a resting pointer would otherwise take the
                // highlight (and the arrow keys' depth) away from the keyboard.
                onMouseMove={() => {
                  if (hoverPath[depth] === node.key && activeDepth === depth) return
                  setHoverAtDepth(depth, node.key)
                  setActiveDepth(depth)
                }}
                onClick={() => {
                  if (isLeaf && !atCapacity) handleLeafClick(node.item!)
                }}
              >
                <span title={node.label}>{node.label}</span>
                {showUsage && isLeaf && quantity > 1 && (
                  <span className="picker-menu-row-suffix">
                    {used}/{quantity} in use
                  </span>
                )}
                {!isLeaf && (
                  <span className="picker-menu-row-caret" aria-hidden="true">
                    ›
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    )

    let nested: React.ReactNode = null
    if (hoveredKey) {
      const hoveredNode = nodes.find((n) => n.key === hoveredKey)
      if (hoveredNode?.children) {
        const rowEl = rowRefs.current.get(`${depth}:${hoveredKey}`)
        const rect = rowEl?.getBoundingClientRect()
        if (rect) {
          nested = renderLevel(hoveredNode.children, depth + 1, rect, 'right', hoveredNode.label)
        }
      }
    }

    return (
      <>
        {levelDiv}
        {nested}
      </>
    )
  }

  // Computed rather than written inline so the same string can be the `title`: the label
  // truncates, and without the tooltip the hidden characters are unrecoverable.
  const triggerLabel = selectedItem
    ? stripManufacturerInTrigger && selectedItem.manufacturer
      ? stripManufacturerPrefix(selectedItem.name, selectedItem.manufacturer)
      : selectedItem.name
    : customValue || placeholder

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (open) {
            close()
          } else {
            setOpen(true)
          }
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            setOpen(true)
            return
          }
          // Type-to-search: a printable key on the closed, focused trigger opens straight into search.
          if (open || e.key.length !== 1 || e.key === ' ' || e.metaKey || e.ctrlKey || e.altKey) return
          e.preventDefault()
          setSearch(e.key)
          setOpen(true)
        }}
      >
        <span className="picker-trigger-label" title={triggerLabel}>
          {triggerLabel}
        </span>
        <Icon
          name="chevron-down"
          size={14}
          className="picker-trigger-chevron"
          style={{ color: 'var(--color-text-dim)', flexShrink: 0 }}
        />
      </button>
      {open &&
        triggerRef.current &&
        createPortal(
          <div ref={containerRef}>
            <div className="visually-hidden" role="status">
              {searchResults && (groupResults ? groupResults.length : searchResults.length) === 0 ? 'No matches' : ''}
            </div>
            {searchResults
              ? renderSearchResults(triggerRef.current.getBoundingClientRect())
              : renderLevel(tree, 0, triggerRef.current.getBoundingClientRect(), 'below')}
          </div>,
          document.body
        )}
    </>
  )
}
