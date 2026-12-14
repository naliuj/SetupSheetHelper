import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  useDroppable,
  closestCenter,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { onDragOverTick, useSortableSensors } from '@renderer/hooks/useSortableSensors'
import { ChevronRight, Folder, GripVertical } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Folder as FolderType } from '@shared/types/setup'
import type { FolderDeleteImpact, StudioDeleteImpact } from '@shared/types/ipc'
import { buildFolderTree, flattenFolderTreeForPicker, folderAncestry } from '@renderer/state/folderTree'
import { useEscapeToClose } from '@renderer/hooks/useEscapeToClose'
import { useModalDialog } from '@renderer/hooks/useModalDialog'

export interface ManagedItem {
  kind: string
  id: number
  folderId: number | null
  label: string
  /** Optional Lucide icon shown before the label. */
  icon?: LucideIcon
  /** Label/value pairs listed in the preview column when this item is selected (e.g. a setup's
   *  session date). */
  details?: { label: string; value: string }[]
}

interface Props {
  title: string
  items: ManagedItem[]
  folders: FolderType[]
  onMoveToFolder: (kind: string, id: number, folderId: number | null) => Promise<void>
  /** Moving a multi-item selection (drag or Move to…) moves the WHOLE selection in one call.
   *  Optional: callers with no bulk-move IPC of their own (e.g. presets) can omit it, and the
   *  move falls back to one onMoveToFolder call per item. */
  onBulkMoveToFolder?: (items: ManagedItem[], folderId: number | null) => Promise<void>
  onReorder: (kind: string, folderId: number | null, orderedIds: number[]) => Promise<void>
  onDelete: (kind: string, item: ManagedItem) => Promise<void>
  onBulkDelete: (items: ManagedItem[]) => Promise<void>
  onCreateFolder: (name: string, parentFolderId: number | null) => Promise<void>
  onRenameFolder: (id: number, name: string) => Promise<void>
  onGetFolderDeleteImpact: (id: number) => Promise<FolderDeleteImpact>
  onDeleteFolderRecursive: (id: number) => Promise<void>
  onDeleteFolderPromoteContents: (id: number) => Promise<void>
  /** When provided, the preview column shows an "Edit" button for the selected item that calls
   *  this — the parent renders its own editor. Omitted for callers (studios/setups) that edit
   *  elsewhere. */
  onEditItem?: (item: ManagedItem) => void
  /** When provided, the preview column shows a "Duplicate" button for the selected item — the
   *  parent renders its own copy flow (e.g. Setups' rename-then-copy dialog). */
  onDuplicateItem?: (item: ManagedItem) => void
  /** Lets a parent-owned dialog (e.g. an edit modal layered on top) suppress this modal's own
   *  Escape-to-close while it's open, so Escape only closes the topmost layer. */
  disableEscapeClose?: boolean
  onClose: () => void
}

type FolderDialog =
  | { kind: 'create'; parentId: number | null }
  | { kind: 'rename'; id: number; currentName: string }
  | { kind: 'delete'; id: number; name: string; impact: FolderDeleteImpact }

const itemKey = (item: ManagedItem): string => `${item.kind}-${item.id}`

function parseDndId(dndId: string): { kind: string; id: number } {
  const idx = dndId.indexOf('-')
  return { kind: dndId.slice(0, idx), id: Number(dndId.slice(idx + 1)) }
}

/** Drop target ids: `folder-<id>` is a folder row, `col-<id|root>` is a whole column (dropping on
 *  a column's empty space files the item into the folder that column shows). */
function dropTargetFolderId(overId: string): number | null | undefined {
  if (overId === 'col-root') return null
  if (overId.startsWith('col-')) return Number(overId.slice(4))
  if (overId.startsWith('folder-')) return Number(overId.slice(7))
  return undefined
}

function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** "2 subfolders, 3 studios, and 5 setups" — lists the subfolder count plus each non-zero item
 *  category (studios/setups, or presets), so the confirmation reads naturally for any namespace. */
function describeFolderImpact(impact: FolderDeleteImpact): string {
  const parts: string[] = []
  if (impact.folderCount > 0) parts.push(pluralize(impact.folderCount, 'subfolder'))
  for (const { noun, count } of impact.items) if (count > 0) parts.push(pluralize(count, noun))
  if (parts.length === 0) return 'This folder is empty.'
  const joined =
    parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
  return `This folder contains ${joined}.`
}

/** "3 setups and 1 template", skipping whichever count is zero. The studio delete dialogs used to
 *  interpolate both nouns unconditionally, so deleting a studio with no templates announced it was
 *  deleting "0 templates". Returns null when nothing else goes with the studio. */
function describeStudioImpact(impact: StudioDeleteImpact): string | null {
  const parts: string[] = []
  if (impact.setupCount > 0) parts.push(pluralize(impact.setupCount, 'setup'))
  if (impact.templateCount > 0) parts.push(pluralize(impact.templateCount, 'template'))
  return parts.length === 0 ? null : parts.join(' and ')
}

const kindHeading = (kind: string): string => `${kind.charAt(0).toUpperCase() + kind.slice(1)}s`

/** One column of the column view. The whole column is a drop target for the folder it shows. */
function Column({
  dropId,
  label,
  children
}: {
  dropId: string
  label: string
  children: ReactNode
}): JSX.Element {
  const { isOver, setNodeRef } = useDroppable({ id: dropId })
  return (
    <div ref={setNodeRef} className={`manage-column${isOver ? ' drop-target' : ''}`} role="group" aria-label={label}>
      {children}
    </div>
  )
}

/** A folder row: clicking opens it in the next column; dropping an item on it files the item there. */
function FolderColumnRow({
  folder,
  open,
  onOpen
}: {
  folder: FolderType
  open: boolean
  onOpen: () => void
}): JSX.Element {
  const { isOver, setNodeRef } = useDroppable({ id: `folder-${folder.id}` })
  return (
    <div ref={setNodeRef} className={`folder-tree-row${open ? ' selected' : ''}${isOver ? ' drop-target' : ''}`}>
      <button type="button" className="home-selectable manage-column-select" aria-pressed={open} onClick={onOpen}>
        <Folder className="home-icon" size={15} aria-hidden="true" />
        <span className="folder-tree-name" title={folder.name}>
          {folder.name}
        </span>
        <ChevronRight className="miller-folder-caret" size={15} aria-hidden="true" />
      </button>
    </div>
  )
}

function SortableItemRow({
  item,
  selected,
  onSelect
}: {
  item: ManagedItem
  selected: boolean
  onSelect: (e: MouseEvent) => void
}): JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: itemKey(item) })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1
  }
  return (
    <div ref={setNodeRef} style={style} className={`manage-column-item${selected ? ' selected' : ''}`}>
      <span className="drag-handle" {...attributes} {...listeners} aria-label={`Drag ${item.label}`}>
        <GripVertical size={14} aria-hidden="true" />
      </span>
      <button type="button" className="home-selectable manage-column-select" aria-pressed={selected} onClick={onSelect}>
        {item.icon && <item.icon size={15} className="home-icon" aria-hidden="true" />}
        <span className="folder-tree-name" title={item.label}>
          {item.label}
        </span>
      </button>
    </div>
  )
}

/** pointerWithin for the mouse, closestCenter for the keyboard.
 *
 *  pointerWithin is the right detector here: "is the cursor inside this folder row" is exactly the
 *  question a drag-to-folder asks. A folder row sits inside its column, which is a drop target too,
 *  so when the pointer is over both, the row (or an item row, for reordering) wins over the column.
 *  pointerWithin is pointer-only by construction: a keyboard drag has no cursor, so it falls back to
 *  closestCenter, which works off rectangles. */
const pointerOrKeyboardCollisions: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args)
  if (pointerCollisions.length === 0) return closestCenter(args)
  const specific = pointerCollisions.filter((c) => !String(c.id).startsWith('col-'))
  return specific.length > 0 ? specific : pointerCollisions
}

export default function ManageItemsModal({
  title,
  items,
  folders,
  onMoveToFolder,
  onBulkMoveToFolder,
  onReorder,
  onDelete,
  onBulkDelete,
  onCreateFolder,
  onRenameFolder,
  onGetFolderDeleteImpact,
  onDeleteFolderRecursive,
  onDeleteFolderPromoteContents,
  onEditItem,
  onDuplicateItem,
  disableEscapeClose,
  onClose
}: Props): JSX.Element {
  /** The open folders, one per column after the first: path[k] is the folder opened in column k. */
  const [path, setPath] = useState<number[]>([])
  const [folderQuery, setFolderQuery] = useState('')
  const [activeDndId, setActiveDndId] = useState<string | null>(null)
  const [folderDialog, setFolderDialog] = useState<FolderDialog | null>(null)
  /** Why "Move contents up" failed, shown in the delete dialog until it closes or is retried. */
  const [moveUpError, setMoveUpError] = useState<string | null>(null)
  useEffect(() => setMoveUpError(null), [folderDialog])
  const [dialogName, setDialogName] = useState('')
  const [itemDialog, setItemDialog] = useState<{
    item: ManagedItem
    studioImpact: { setupCount: number; templateCount: number } | null
  } | null>(null)
  /** Selected item keys. A selection always lives in one folder (selectionFolderId). */
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectionFolderId, setSelectionFolderId] = useState<number | null>(null)
  const [anchorKey, setAnchorKey] = useState<string | null>(null)
  const [bulkDeleteDialog, setBulkDeleteDialog] = useState<{
    items: ManagedItem[]
    studioImpact: { setupCount: number; templateCount: number }
  } | null>(null)
  const [moveDialog, setMoveDialog] = useState<{ items: ManagedItem[]; target: number | null | undefined } | null>(null)
  const [previewImpact, setPreviewImpact] = useState<StudioDeleteImpact | null>(null)
  const columnsRef = useRef<HTMLDivElement>(null)
  const newFolderButton = useRef<HTMLButtonElement>(null)

  // For actions that remove the button that was used (Deselect all, a confirmed delete or move):
  // focus goes to the toolbar instead of falling out of the dialog. A frame later, so it runs after
  // a closing dialog's own focus restore finds its opener gone.
  function refocusToolbar(): void {
    requestAnimationFrame(() => newFolderButton.current?.focus())
  }

  // A folder deleted (or emptied out by "Move contents up") closes its column and every one after it.
  const cut = path.findIndex((id) => !folders.some((f) => f.id === id))
  const openPath = cut === -1 ? path : path.slice(0, cut)
  const selectedItems = items.filter((item) => selectedIds.has(itemKey(item)))
  const single = selectedItems.length === 1 ? selectedItems[0] : null
  const openFolder =
    selectedItems.length === 0 && openPath.length > 0 ? folders.find((f) => f.id === openPath[openPath.length - 1]) : undefined
  // The folder whose contents "Select all" acts on: the selection's folder, else the last open one.
  const currentFolderId = selectedItems.length > 0 ? selectionFolderId : (openPath[openPath.length - 1] ?? null)
  const itemsHere = items.filter((item) => item.folderId === currentFolderId)

  // Escape closes whichever layer is on top: a dialog if one's open, else clears an active
  // selection, else closes the modal — never two layers from a single keypress. (The dialogs are
  // mutually exclusive; only one is ever open at a time.)
  const anyDialogOpen = folderDialog !== null || itemDialog !== null || bulkDeleteDialog !== null || moveDialog !== null
  const hasSelection = selectedItems.length > 0
  useEscapeToClose(onClose, !anyDialogOpen && !hasSelection && !disableEscapeClose)
  useEscapeToClose(() => setSelectedIds(new Set()), !anyDialogOpen && hasSelection)
  useEscapeToClose(() => setFolderDialog(null), folderDialog !== null)
  useEscapeToClose(() => setItemDialog(null), itemDialog !== null)
  useEscapeToClose(() => setBulkDeleteDialog(null), bulkDeleteDialog !== null)
  useEscapeToClose(() => setMoveDialog(null), moveDialog !== null)

  // Opening a folder scrolls the new column into view, like Finder.
  useEffect(() => {
    const el = columnsRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [openPath.length])

  // The preview column warns what deleting a studio takes with it before Delete is clicked.
  const previewStudioId = single?.kind === 'studio' ? single.id : null
  useEffect(() => {
    setPreviewImpact(null)
    if (previewStudioId === null) return
    let cancelled = false
    window.api.studios.getDeleteImpact(previewStudioId).then((impact) => {
      if (!cancelled) setPreviewImpact(impact)
    })
    return () => {
      cancelled = true
    }
  }, [previewStudioId, items])

  function clearSelection(): void {
    setSelectedIds(new Set())
    setAnchorKey(null)
  }

  function openFolderAt(columnIndex: number, folderId: number): void {
    setPath([...openPath.slice(0, columnIndex), folderId])
    clearSelection()
  }

  /** Click selects one item; Cmd/Ctrl-click toggles and Shift-click extends, within one folder. */
  function selectItem(item: ManagedItem, columnIndex: number, columnItems: ManagedItem[], e: MouseEvent): void {
    const key = itemKey(item)
    setPath(openPath.slice(0, columnIndex))
    const sameFolder = selectedItems.length > 0 && selectionFolderId === item.folderId
    if ((e.metaKey || e.ctrlKey) && sameFolder) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      })
      setAnchorKey(key)
    } else if (e.shiftKey && sameFolder && anchorKey) {
      const keys = columnItems.map(itemKey)
      const [from, to] = [keys.indexOf(anchorKey), keys.indexOf(key)].sort((a, b) => a - b)
      setSelectedIds(new Set(from === -1 ? [key] : keys.slice(from, to + 1)))
    } else {
      setSelectedIds(new Set([key]))
      setAnchorKey(key)
    }
    setSelectionFolderId(item.folderId)
  }

  function selectAllHere(): void {
    setSelectedIds(new Set(itemsHere.map(itemKey)))
    setSelectionFolderId(currentFolderId)
  }

  const sensors = useSortableSensors()
  const showFolderSearch = folders.length > 5
  const folderQ = folderQuery.trim().toLowerCase()
  const searchMatches = folderQ
    ? flattenFolderTreeForPicker(buildFolderTree(folders)).filter((o) => o.folder.name.toLowerCase().includes(folderQ))
    : []
  const activeItem = activeDndId ? items.find((i) => itemKey(i) === activeDndId) : null
  // Dragging any row that's part of a multi-item selection carries the whole selection along —
  // this only kicks in above 1 so dragging a lone selected row still shows that item's own label.
  const isDraggingSelection = activeDndId != null && selectedItems.length > 1 && selectedIds.has(activeDndId)

  async function moveItems(moving: ManagedItem[], targetFolderId: number | null): Promise<void> {
    if (moving.length > 1 && onBulkMoveToFolder) await onBulkMoveToFolder(moving, targetFolderId)
    else await Promise.all(moving.map((item) => onMoveToFolder(item.kind, item.id, targetFolderId)))
  }

  function handleDragStart(event: DragStartEvent): void {
    setActiveDndId(String(event.active.id))
  }

  async function handleDragEnd(event: DragEndEvent): Promise<void> {
    setActiveDndId(null)
    const { active, over } = event
    if (!over) return
    const dragged = items.find((i) => itemKey(i) === String(active.id))
    if (!dragged) return
    const overId = String(over.id)

    // Dropped on a folder, a column, or an item in some other folder: file it there.
    const overItem = items.find((i) => itemKey(i) === overId)
    const target = overItem ? overItem.folderId : dropTargetFolderId(overId)
    if (target !== undefined && target !== dragged.folderId) {
      // Only a group move once there's actually a group (>1) and the dragged row is in it.
      if (selectedItems.length > 1 && selectedIds.has(itemKey(dragged))) {
        await moveItems(selectedItems, target)
        clearSelection()
      } else {
        await onMoveToFolder(dragged.kind, dragged.id, target)
      }
      return
    }

    if (!overItem || overItem === dragged || overItem.kind !== dragged.kind) return
    const groupItems = items.filter((i) => i.kind === dragged.kind && i.folderId === dragged.folderId)
    const oldIndex = groupItems.indexOf(dragged)
    const newIndex = groupItems.indexOf(overItem)
    if (oldIndex === -1 || newIndex === -1) return
    const reordered = arrayMove(groupItems, oldIndex, newIndex)
    await onReorder(dragged.kind, dragged.folderId, reordered.map((i) => i.id))
  }

  async function handleDeleteClick(id: number): Promise<void> {
    const folder = folders.find((f) => f.id === id)
    if (!folder) return
    const impact = await onGetFolderDeleteImpact(id)
    setFolderDialog({ kind: 'delete', id, name: folder.name, impact })
  }

  async function handleItemDelete(item: ManagedItem): Promise<void> {
    const studioImpact = item.kind === 'studio' ? await window.api.studios.getDeleteImpact(item.id) : null
    setItemDialog({ item, studioImpact })
  }

  async function confirmItemDelete(): Promise<void> {
    if (!itemDialog) return
    await onDelete(itemDialog.item.kind, itemDialog.item)
    clearSelection()
    setItemDialog(null)
    refocusToolbar()
  }

  async function handleBulkDeleteClick(): Promise<void> {
    if (selectedItems.length === 0) return
    const studioIds = selectedItems.filter((item) => item.kind === 'studio').map((item) => item.id)
    const impacts = await Promise.all(studioIds.map((id) => window.api.studios.getDeleteImpact(id)))
    const studioImpact = impacts.reduce(
      (sum, impact) => ({
        setupCount: sum.setupCount + impact.setupCount,
        templateCount: sum.templateCount + impact.templateCount
      }),
      { setupCount: 0, templateCount: 0 }
    )
    setBulkDeleteDialog({ items: selectedItems, studioImpact })
  }

  async function confirmBulkDelete(): Promise<void> {
    if (!bulkDeleteDialog) return
    await onBulkDelete(bulkDeleteDialog.items)
    clearSelection()
    setBulkDeleteDialog(null)
    refocusToolbar()
  }

  async function confirmMove(): Promise<void> {
    if (!moveDialog || moveDialog.target === undefined) return
    await moveItems(moveDialog.items, moveDialog.target)
    clearSelection()
    setMoveDialog(null)
    refocusToolbar()
  }

  function openCreateDialog(parentId: number | null): void {
    setDialogName('')
    setFolderDialog({ kind: 'create', parentId })
  }

  function openRenameDialog(id: number, currentName: string): void {
    setDialogName(currentName)
    setFolderDialog({ kind: 'rename', id, currentName })
  }

  async function submitFolderDialog(): Promise<void> {
    if (!folderDialog) return
    if (folderDialog.kind === 'create') {
      if (!dialogName.trim()) return
      await onCreateFolder(dialogName.trim(), folderDialog.parentId)
    } else if (folderDialog.kind === 'rename') {
      if (!dialogName.trim()) return
      await onRenameFolder(folderDialog.id, dialogName.trim())
    }
    setFolderDialog(null)
  }

  async function handleDeleteEverything(): Promise<void> {
    if (folderDialog?.kind !== 'delete') return
    await onDeleteFolderRecursive(folderDialog.id)
    setFolderDialog(null)
    refocusToolbar()
  }

  async function handleMoveContentsUp(): Promise<void> {
    if (folderDialog?.kind !== 'delete') return
    setMoveUpError(null)
    try {
      await onDeleteFolderPromoteContents(folderDialog.id)
    } catch (err) {
      // The move rolled back, so nothing changed. A name clash is the one cause a user can fix.
      setMoveUpError(
        err instanceof Error && /UNIQUE/i.test(err.message)
          ? 'A folder inside has the same name as one where its contents would go. Rename one of them and try again.'
          : 'Couldn’t move the contents up. Nothing was changed.'
      )
      return
    }
    setFolderDialog(null)
    refocusToolbar()
  }

  function folderPathLabel(folderId: number | null): string {
    return folderId === null ? 'No folder' : folderAncestry(folders, folderId).map((f) => f.name).join(' › ')
  }

  // One per dialog, all unconditional (hooks cannot be called conditionally) with the condition
  // passed as `active` — these nested dialogs come and go while this component stays mounted, so
  // the focus effect has to key off the dialog appearing, not off this component mounting.
  const dialog = useModalDialog(title)
  const folderNameDialog = useModalDialog(
    folderDialog?.kind === 'rename' ? 'Rename Folder' : 'New Folder',
    !!folderDialog && (folderDialog.kind === 'create' || folderDialog.kind === 'rename')
  )
  const folderDeleteDialog = useModalDialog(
    folderDialog?.kind === 'delete' ? `Delete "${folderDialog.name}"?` : 'Delete folder?',
    folderDialog?.kind === 'delete'
  )
  const itemDeleteDialog = useModalDialog(
    itemDialog ? `Delete "${itemDialog.item.label}"?` : 'Delete item?',
    !!itemDialog
  )
  const bulkDeleteDialogProps = useModalDialog(
    bulkDeleteDialog ? `Delete ${pluralize(bulkDeleteDialog.items.length, 'item')}?` : 'Delete items?',
    !!bulkDeleteDialog
  )
  const moveTitle = moveDialog
    ? moveDialog.items.length === 1
      ? `Move "${moveDialog.items[0].label}" to`
      : `Move ${moveDialog.items.length} items to`
    : 'Move to'
  const moveDialogProps = useModalDialog(moveTitle, !!moveDialog)

  function renderColumn(parentId: number | null, columnIndex: number): JSX.Element {
    const childFolders = folders.filter((f) => f.parentFolderId === parentId).sort((a, b) => a.name.localeCompare(b.name))
    const columnItems = items.filter((item) => item.folderId === parentId)
    const kinds = [...new Set(columnItems.map((item) => item.kind))]
    const orderedItems = kinds.flatMap((kind) => columnItems.filter((i) => i.kind === kind))
    const parent = parentId === null ? null : folders.find((f) => f.id === parentId)
    return (
      <Column key={parentId ?? 'root'} dropId={`col-${parentId ?? 'root'}`} label={parent ? parent.name : 'Top level'}>
        {childFolders.map((folder) => (
          <FolderColumnRow
            key={folder.id}
            folder={folder}
            open={openPath[columnIndex] === folder.id}
            onOpen={() => openFolderAt(columnIndex, folder.id)}
          />
        ))}
        {kinds.map((kind) => {
          const groupItems = columnItems.filter((i) => i.kind === kind)
          return (
            <div key={kind}>
              {(kinds.length > 1 || childFolders.length > 0) && (
                <div className="manage-kind-heading">{kindHeading(kind)}</div>
              )}
              <SortableContext items={groupItems.map(itemKey)} strategy={verticalListSortingStrategy}>
                {groupItems.map((item) => (
                  <SortableItemRow
                    key={itemKey(item)}
                    item={item}
                    selected={selectedIds.has(itemKey(item))}
                    onSelect={(e) => selectItem(item, columnIndex, orderedItems, e)}
                  />
                ))}
              </SortableContext>
            </div>
          )
        })}
        {childFolders.length === 0 && columnItems.length === 0 && (
          <div className="empty-state" style={{ padding: 10, fontSize: 12 }}>
            Empty
          </div>
        )}
      </Column>
    )
  }

  function renderPreview(): JSX.Element {
    if (single) {
      const studioImpactText = previewImpact && describeStudioImpact(previewImpact)
      return (
        <>
          <div className="manage-preview-head">
            <span className={`kind-badge kind-${single.kind}`} aria-hidden="true">
              {single.icon ? <single.icon size={20} /> : null}
            </span>
            <h3 className="manage-preview-title">{single.label}</h3>
            <span className={`kind-label kind-${single.kind}`}>{single.kind}</span>
          </div>
          <dl className="manage-preview-details">
            <dt>Folder</dt>
            <dd>{folderPathLabel(single.folderId)}</dd>
            {single.details?.map((d) => (
              <div key={d.label} style={{ display: 'contents' }}>
                <dt>{d.label}</dt>
                <dd>{d.value}</dd>
              </div>
            ))}
          </dl>
          {studioImpactText && (
            <p className="card-sub" style={{ margin: 0 }}>
              Deleting this studio also deletes its {studioImpactText}.
            </p>
          )}
          <div className="manage-preview-actions">
            {onEditItem && (
              <button className="btn small" onClick={() => onEditItem(single)}>
                Edit
              </button>
            )}
            {onDuplicateItem && (
              <button className="btn small" onClick={() => onDuplicateItem(single)}>
                Duplicate…
              </button>
            )}
            <button className="btn small" onClick={() => setMoveDialog({ items: [single], target: undefined })}>
              Move to…
            </button>
            <button className="btn small danger" onClick={() => handleItemDelete(single)}>
              Delete…
            </button>
          </div>
        </>
      )
    }
    if (selectedItems.length > 1) {
      return (
        <>
          <div className="manage-preview-head">
            <h3 className="manage-preview-title">{selectedItems.length} items selected</h3>
            <span className="card-sub">Drag any selected row onto a folder to move them all</span>
          </div>
          <div className="manage-preview-actions">
            <button className="btn small" onClick={() => setMoveDialog({ items: selectedItems, target: undefined })}>
              Move to…
            </button>
            <button className="btn small danger" onClick={handleBulkDeleteClick}>
              Delete {selectedItems.length}…
            </button>
          </div>
        </>
      )
    }
    if (openFolder) {
      const subfolderCount = folders.filter((f) => f.parentFolderId === openFolder.id).length
      const itemCount = items.filter((item) => item.folderId === openFolder.id).length
      return (
        <>
          <div className="manage-preview-head">
            <span className="kind-badge" aria-hidden="true">
              <Folder size={20} />
            </span>
            <h3 className="manage-preview-title">{openFolder.name}</h3>
            <span className="card-sub">
              {pluralize(subfolderCount, 'subfolder')}, {pluralize(itemCount, 'item')}
            </span>
          </div>
          <div className="manage-preview-actions">
            <button className="btn small" onClick={() => openCreateDialog(openFolder.id)}>
              New subfolder…
            </button>
            <button className="btn small" onClick={() => openRenameDialog(openFolder.id, openFolder.name)}>
              Rename…
            </button>
            <button className="btn small danger" onClick={() => handleDeleteClick(openFolder.id)}>
              Delete folder…
            </button>
          </div>
        </>
      )
    }
    return <div className="empty-state">Select a folder or item to see it here.</div>
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal manage-modal" {...dialog} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>{title}</h2>
        <div className="manage-toolbar">
          <button
            ref={newFolderButton}
            className="btn small"
            onClick={() => openCreateDialog(openPath[openPath.length - 1] ?? null)}
          >
            + New folder
          </button>
          {itemsHere.length > 0 && (
            <button className="btn small" onClick={selectAllHere}>
              Select all
            </button>
          )}
          {hasSelection && (
            <button
              className="btn small"
              onClick={() => {
                clearSelection()
                refocusToolbar()
              }}
            >
              Deselect all
            </button>
          )}
          <span style={{ flex: 1 }} />
          {showFolderSearch && (
            <input
              className="manage-folder-search"
              placeholder="Search folders"
              value={folderQuery}
              onChange={(e) => setFolderQuery(e.target.value)}
              aria-label="Search folders"
            />
          )}
        </div>
        <DndContext
          sensors={sensors}
          collisionDetection={pointerOrKeyboardCollisions}
          onDragStart={handleDragStart}
          onDragOver={onDragOverTick}
          onDragEnd={handleDragEnd}
        >
          <div className="manage-columns" ref={columnsRef}>
            {folderQ ? (
              <div className="manage-column" role="group" aria-label="Matching folders">
                {searchMatches.length > 0 ? (
                  searchMatches.map(({ folder }) => (
                    <FolderColumnRow
                      key={folder.id}
                      folder={folder}
                      open={false}
                      onOpen={() => {
                        setPath(folderAncestry(folders, folder.id).map((f) => f.id))
                        clearSelection()
                        setFolderQuery('')
                      }}
                    />
                  ))
                ) : (
                  <div className="folder-picker-empty">No folders match “{folderQuery}”.</div>
                )}
              </div>
            ) : (
              [null, ...openPath].map((parentId, columnIndex) => renderColumn(parentId, columnIndex))
            )}
            <div className="manage-preview" aria-live="polite">
              {renderPreview()}
            </div>
          </div>
          <DragOverlay>
            {activeItem ? (
              <div className="manage-item-row">
                {isDraggingSelection ? pluralize(selectedItems.length, 'item') : activeItem.label}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        <div className="manage-pathbar">
          <button type="button" className="link-button" onClick={() => { setPath([]); clearSelection() }}>
            {title.replace(/^Manage /, '').replace(/^./, (c) => c.toUpperCase())}
          </button>
          {openPath.map((id, i) => (
            <span key={id} className="manage-pathbar-part">
              <ChevronRight size={12} aria-hidden="true" />
              <button type="button" className="link-button" onClick={() => { setPath(openPath.slice(0, i + 1)); clearSelection() }}>
                {folders.find((f) => f.id === id)?.name}
              </button>
            </span>
          ))}
          {single && (
            <span className="manage-pathbar-part">
              <ChevronRight size={12} aria-hidden="true" />
              {single.label}
            </span>
          )}
          <span style={{ flex: 1 }} />
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>

      {folderDialog && (folderDialog.kind === 'create' || folderDialog.kind === 'rename') && (
        <div className="modal-overlay" onClick={() => setFolderDialog(null)}>
          <div className="modal" {...folderNameDialog} onClick={(e) => e.stopPropagation()} style={{ width: 360 }}>
            <h2 style={{ marginTop: 0 }}>{folderDialog.kind === 'create' ? 'New Folder' : 'Rename Folder'}</h2>
            {folderDialog.kind === 'create' && (
              <p className="card-sub" style={{ marginTop: 0 }}>
                Inside: {folderPathLabel(folderDialog.parentId)}
              </p>
            )}
            <div className="inline-form" style={{ marginTop: 0 }}>
              <input
                value={dialogName}
                onChange={(e) => setDialogName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitFolderDialog()}
                autoFocus
              />
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setFolderDialog(null)}>
                Cancel
              </button>
              <button className="btn primary" onClick={submitFolderDialog} disabled={!dialogName.trim()}>
                {folderDialog.kind === 'create' ? 'Create' : 'Rename'}
              </button>
            </div>
          </div>
        </div>
      )}

      {folderDialog && folderDialog.kind === 'delete' && (
        <div className="modal-overlay" onClick={() => setFolderDialog(null)}>
          <div className="modal" {...folderDeleteDialog} onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <h2 style={{ marginTop: 0 }}>Delete "{folderDialog.name}"?</h2>
            <p className="card-sub">{describeFolderImpact(folderDialog.impact)}</p>
            {moveUpError && (
              <p role="alert" style={{ color: 'var(--color-danger)' }}>
                {moveUpError}
              </p>
            )}
            <div className="modal-actions" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => setFolderDialog(null)}>
                Cancel
              </button>
              <button className="btn" onClick={handleMoveContentsUp}>
                Move contents up
              </button>
              <button className="btn danger" onClick={handleDeleteEverything}>
                Delete everything
              </button>
            </div>
          </div>
        </div>
      )}

      {itemDialog && (
        <div className="modal-overlay" onClick={() => setItemDialog(null)}>
          <div className="modal" {...itemDeleteDialog} onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <h2 style={{ marginTop: 0 }}>Delete "{itemDialog.item.label}"?</h2>
            <p className="card-sub">
              {itemDialog.studioImpact && describeStudioImpact(itemDialog.studioImpact)
                ? `This also deletes ${describeStudioImpact(itemDialog.studioImpact)} in this studio. This can't be undone.`
                : "This can't be undone."}
            </p>
            <div className="modal-actions">
              <button className="btn" onClick={() => setItemDialog(null)}>
                Cancel
              </button>
              <button className="btn danger" onClick={confirmItemDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkDeleteDialog && (
        <div className="modal-overlay" onClick={() => setBulkDeleteDialog(null)}>
          <div className="modal" {...bulkDeleteDialogProps} onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <h2 style={{ marginTop: 0 }}>Delete {pluralize(bulkDeleteDialog.items.length, 'item')}?</h2>
            <p className="card-sub">
              {describeStudioImpact(bulkDeleteDialog.studioImpact)
                ? `This also deletes ${describeStudioImpact(
                    bulkDeleteDialog.studioImpact
                  )} across the selected studios. This can't be undone.`
                : "This can't be undone."}
            </p>
            <div className="modal-actions">
              <button className="btn" onClick={() => setBulkDeleteDialog(null)}>
                Cancel
              </button>
              <button className="btn danger" onClick={confirmBulkDelete}>
                Delete {bulkDeleteDialog.items.length}
              </button>
            </div>
          </div>
        </div>
      )}

      {moveDialog && (
        <div className="modal-overlay" onClick={() => setMoveDialog(null)}>
          <div className="modal" {...moveDialogProps} onClick={(e) => e.stopPropagation()} style={{ width: 380 }}>
            <h2 style={{ marginTop: 0 }}>{moveTitle}</h2>
            <div className="folder-picker">
              <div className="folder-picker-list">
                {[{ folder: null, depth: 0 }, ...flattenFolderTreeForPicker(buildFolderTree(folders))].map(({ folder, depth }) => {
                  const id = folder ? folder.id : null
                  const current = moveDialog.items.every((item) => item.folderId === id)
                  return (
                    <div
                      key={id ?? 'none'}
                      className={`folder-picker-row${moveDialog.target === id ? ' selected' : ''}`}
                      style={{ paddingLeft: 10 + depth * 16 }}
                    >
                      <button
                        type="button"
                        className={`folder-picker-select tree-label${folder ? '' : ' folder-picker-none'}`}
                        aria-pressed={moveDialog.target === id}
                        disabled={current}
                        onClick={() => setMoveDialog({ ...moveDialog, target: id })}
                      >
                        {folder && <Folder className="home-icon" size={15} aria-hidden="true" />}
                        <span className="folder-tree-name">
                          {folder ? folder.name : 'No folder'}
                          {current ? ' (current)' : ''}
                        </span>
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setMoveDialog(null)}>
                Cancel
              </button>
              <button className="btn primary" onClick={confirmMove} disabled={moveDialog.target === undefined}>
                Move
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
