import { create } from 'zustand'
import { temporal } from 'zundo'
import type { ParkedBand, SetupItemDraft, SetupItemOutboardSlot, SetupWithItems } from '@shared/types/setup'
import {
  ALL_COLUMN_KEYS,
  parseColumnOrder,
  type ExportColumnOverrides,
  type SetupColumnKey
} from '@shared/constants/setupColumns'
import { useColumnPrefsStore } from './columnPrefsStore'
import { useToastStore } from './toastStore'
import { duplicateRows } from '@shared/utils/pairRows'
import { BAND_DIVIDER, appendBand, bandRanges, dropLoneDivider, hasBands, isBandDivider, moveBand, type BandRange } from '@shared/utils/bands'

/** Why the last save failed. `at` exists so a repeat of the same failure is a NEW value, which
 *  is what lets a retry re-arm rather than sitting idle behind an unchanged state slice. */
export interface SaveError {
  message: string
  at: number
}

export interface UnresolvedGearHint {
  mic?: string
  outboard?: string
  preamp?: string
}

/** A Channel Preset item after its mic/outboard name+manufacturer has been matched against
 *  the current studio's catalogue — unresolvedMicName/unresolvedOutboardName are set when no
 *  match was found, so the new row can carry a visible hint until the user picks a replacement.
 *  micName/outboardName (the raw captured text) are carried through regardless of whether they
 *  resolved, so Quick Setup's plain text fields (which never use micId/outboardId at all) still
 *  get populated with the gear's name. */
export interface ResolvedChannelPresetItem {
  instrumentType: string
  sourceName: string
  micId: number | null
  micName: string | null
  outboardId: number | null
  outboardName: string | null
  preampId: number | null
  preampName: string | null
  channel: number | null
  tieLine: string | null
  cueBox: string | null
  polarityFlip: boolean | null
  notes: string | null
  color: string | null
  pairKey: string | null
  unresolvedMicName?: string
  unresolvedOutboardName?: string
  unresolvedPreampName?: string
}

function newDraftId(): string {
  return crypto.randomUUID()
}

/** The band new rows go into: the active band, else the one the table is showing alone, else the
 *  last band. Clamped, since an undo can leave the active band number past the end. */
function targetBand(state: Pick<SetupState, 'items' | 'activeBand' | 'focusedBand'>): BandRange<SetupItemDraft> {
  const ranges = bandRanges(state.items)
  const pick = state.activeBand ?? state.focusedBand ?? ranges.length - 1
  return ranges[Math.min(pick, ranges.length - 1)]
}

export interface NewItemDefaults {
  sourceName?: string
  micId?: number | null
  channel?: number | null
  notes?: string | null
}

interface SetupState {
  setupId: number | null
  studioId: number | null
  name: string
  sessionDate: string | null
  engineer: string | null
  artist: string | null
  /** Free-text session notes (tuning reference, mic-array spacing, or anything else). */
  sessionNotes: string | null
  /** The first band's divider fields while the sheet is back to one band (see dropLoneDivider). */
  parkedBand: ParkedBand | null
  folderId: number | null
  /** Off by default — students don't have access to faculty reserve gear. The sole gate for
   *  whether this setup can see it, regardless of which studio it belongs to. */
  facultyReserveEnabled: boolean
  items: SetupItemDraft[]
  /** How many "Outboard" columns the table currently shows — every row conceptually has this
   *  many slots (see SetupItemOutboardSlot), though a row may not have filled in every one. */
  outboardColumnCount: number
  /** Which toggleable columns this setup shows. Snapshotted from the global default on new setups;
   *  edited per-setup via the table toolbar's Columns popover. */
  visibleColumns: SetupColumnKey[]
  /** Left-to-right column order, covering every key (hidden ones included) so toggling a column off
   *  and back on doesn't lose its place. Pair with visibleColumns via orderedVisibleColumns(). */
  columnOrder: SetupColumnKey[]
  /** The user's explicit per-column export flips — only deviations from the computed default
   *  (visible in the editor AND used in ≥1 row → exported), so an untouched column keeps
   *  tracking the sheet's data. Shared by the PDF and spreadsheet export dialogs; see
   *  state/exportColumns.ts for the resolve logic. */
  exportColumnOverrides: ExportColumnOverrides
  /** Contiguous row selection (click = single, shift-click = range from the anchor). */
  selectedItemIds: Set<number | string>
  /** The last plain-clicked row — shift-click selects the range between it and the clicked row. */
  selectionAnchorId: number | string | null
  /** Bumped to ask the selection bar's inline numbering input to focus — lets the Cmd/Ctrl+Shift+N
   *  menu item drive the inline control instead of opening a modal. */
  numberingFocusTick: number
  /** Transient (not persisted) — set when a Channel Preset's captured mic/outboard couldn't be
   *  matched in the current studio's catalogue, cleared the moment the user picks a replacement. */
  unresolvedGearHints: Map<number | string, UnresolvedGearHint>
  /** Band numbers folded in the table. View state only: not saved, not undoable. */
  collapsedBands: Set<number>
  /** When set, the table shows only this band. View state only. */
  focusedBand: number | null
  /** The band new rows and loaded presets go into, picked by clicking its bar. Null means the
   *  last band. View state only. */
  activeBand: number | null
  /** Bumped by the Add Band shortcut; the toolbar opens its band menu on the add step. */
  addBandMenuTick: number
  /** Asks the table to scroll a band's divider into view; the tick makes a repeat request fire. */
  bandScrollRequest: { band: number; tick: number } | null
  isDirty: boolean
  isSaving: boolean
  /** The last save failure, or null when the last save succeeded. Carries a timestamp so two
   *  identical consecutive failures are still distinct values — the retry effect in
   *  SetupEditorPane keys off this changing. */
  saveError: SaveError | null

  loadFromSetup(setup: SetupWithItems): void
  setName(name: string): void
  setSessionDate(date: string | null): void
  setEngineer(engineer: string | null): void
  setArtist(artist: string | null): void
  setSessionNotes(notes: string | null): void
  setFacultyReserveEnabled(enabled: boolean): void
  setColumnVisibility(key: SetupColumnKey, visible: boolean): void
  setColumnOrder(order: SetupColumnKey[]): void
  setExportColumnOverrides(overrides: ExportColumnOverrides): void
  resetColumnsToDefault(): void
  addItem(instrumentType: string, defaults?: NewItemDefaults): string
  updateItemFields(id: number | string, patch: Partial<SetupItemDraft>): void
  /** Several rows' patches in one set(), so linking or unlinking a pair is one undo step. */
  updateItemsFields(patches: Map<number | string, Partial<SetupItemDraft>>): void
  setItemsColor(ids: Array<number | string>, color: string | null): void
  updateItemOutboardSlot(
    id: number | string,
    slotIndex: number,
    patch: Partial<Pick<SetupItemOutboardSlot, 'outboardId' | 'outboardText'>>
  ): void
  addOutboardColumn(): Promise<void>
  removeOutboardColumn(): Promise<void>
  removeItem(id: number | string): void
  removeItems(ids: Array<number | string>): void
  duplicateItems(ids: Array<number | string>): void
  reorderItems(orderedIds: Array<number | string>): void
  selectItem(id: number | string | null): void
  selectRangeTo(id: number | string): void
  toggleItem(id: number | string): void
  selectAll(): void
  clearSelection(): void
  applySequentialNumbering(field: 'channel' | 'tieLine' | 'cueBox', start: number): void
  focusNumbering(): void
  clearUnresolvedGearHint(id: number | string, field: 'mic' | 'outboard' | 'preamp'): void
  applyChannelPreset(items: ResolvedChannelPresetItem[]): void
  /** Appends a band at the end: a divider plus a copy of band `source`'s rows, or a blank band
   *  for null. It becomes the active band. Returns the divider id. */
  addBand(source: number | null): number | string
  /** Moves a whole band to another position in the band order. */
  moveBand(from: number, to: number): void
  setActiveBand(band: number | null): void
  requestAddBand(): void
  /** Removes a band: its divider and every row in it (with the usual "Deleted N rows" undo toast). */
  removeBand(dividerId: number | string): void
  /** Removes a divider only, so its rows join the band above (or, for the first band, the sheet
   *  goes back to having no dividers once it is the only band left). */
  removeBandDivider(dividerId: number | string): void
  toggleBandCollapsed(band: number): void
  setFocusedBand(band: number | null): void
  scrollToBand(band: number): void
  save(): Promise<void>
}

/** Builds one independent setup-store instance — its own data, dirty flag, autosave, and zundo
 *  undo stack. Exists as a factory (rather than a single `create()` call at module scope) so
 *  Split View can instantiate a second, fully independent instance for its right-hand pane; see
 *  setupStoreContext.tsx for how components resolve "which instance" without every consumer
 *  needing to be threaded a store prop. The methods below close over `store` (assigned right
 *  after `create()` returns, below) rather than the module singleton `useSetupStore`, so an
 *  instance's own undo/redo history is always the one it drives — not whichever instance
 *  happens to be the singleton. */
export function createSetupStore() {
  // Bumped by every load, so a save that straddles one knows its results belong to the old setup.
  let loadSeq = 0
  // The save currently running, so a second save() waits for it instead of racing it (two
  // concurrent first saves each created a setup).
  let inFlight: Promise<void> | null = null
  const store = create<SetupState>()(
  temporal(
    (set, get) => ({
      setupId: null,
  studioId: null,
  name: 'Untitled Setup',
  sessionDate: null,
  engineer: null,
  artist: null,
  sessionNotes: null,
  parkedBand: null,
  folderId: null,
  facultyReserveEnabled: false,
  items: [],
  outboardColumnCount: 1,
  visibleColumns: [...ALL_COLUMN_KEYS],
  columnOrder: [...ALL_COLUMN_KEYS],
  exportColumnOverrides: {},
  selectedItemIds: new Set<number | string>(),
  selectionAnchorId: null,
  numberingFocusTick: 0,
  unresolvedGearHints: new Map(),
  collapsedBands: new Set<number>(),
  focusedBand: null,
  activeBand: null,
  addBandMenuTick: 0,
  bandScrollRequest: null,
  isDirty: false,
  isSaving: false,
  saveError: null,

  loadFromSetup: (setup) => {
    loadSeq++
    set({
      setupId: setup.id,
      studioId: setup.studioId,
      name: setup.name,
      sessionDate: setup.sessionDate,
      engineer: setup.engineer,
      artist: setup.artist,
      sessionNotes: setup.sessionNotes,
      parkedBand: setup.parkedBand,
      folderId: setup.folderId,
      facultyReserveEnabled: setup.facultyReserveEnabled,
      items: setup.items,
      outboardColumnCount: setup.outboardColumnCount,
      visibleColumns: setup.visibleColumns,
      columnOrder: setup.columnOrder,
      exportColumnOverrides: setup.exportColumnOverrides,
      selectedItemIds: new Set(),
      selectionAnchorId: null,
      unresolvedGearHints: new Map(),
      collapsedBands: new Set(),
      focusedBand: null,
      activeBand: null,
      bandScrollRequest: null,
      isDirty: false
    })
    store.temporal.getState().clear()
  },

  setName: (name) => set({ name, isDirty: true }),
  setSessionDate: (sessionDate) => set({ sessionDate, isDirty: true }),
  setEngineer: (engineer) => set({ engineer, isDirty: true }),
  setArtist: (artist) => set({ artist, isDirty: true }),
  setSessionNotes: (sessionNotes) => set({ sessionNotes, isDirty: true }),
  setFacultyReserveEnabled: (facultyReserveEnabled) => set({ facultyReserveEnabled, isDirty: true }),

  // Column visibility is per-setup. Persist immediately when the setup already exists (mirrors
  // setOutboardColumnCount); for a still-unsaved setup it rides along in save()'s create path.
  setColumnVisibility: (key, visible) => {
    const next = ALL_COLUMN_KEYS.filter((k) => (k === key ? visible : get().visibleColumns.includes(k)))
    set({ visibleColumns: next, isDirty: true })
    const { setupId } = get()
    if (setupId) void window.api.setups.setVisibleColumns(setupId, next)
  },

  // Order is stored per-setup alongside visibility, and covers every key (hidden included) so a
  // column re-shown later lands back where the user dragged it. Same write-through as above.
  setColumnOrder: (order) => {
    const next = parseColumnOrder(JSON.stringify(order))
    set({ columnOrder: next, isDirty: true })
    const { setupId } = get()
    if (setupId) void window.api.setups.setColumnOrder(setupId, next)
  },

  // Which columns land on an export, remembered per setup. Same write-through shape as the two
  // above (and re-asserted in save()). Deliberately does NOT set isDirty: flipping an export chip
  // isn't an edit to the sheet, and shouldn't make a just-saved setup look unsaved.
  setExportColumnOverrides: (overrides) => {
    set({ exportColumnOverrides: overrides })
    const { setupId } = get()
    if (setupId) void window.api.setups.setExportColumnOverrides(setupId, overrides)
  },

  resetColumnsToDefault: () => {
    const prefs = useColumnPrefsStore.getState()
    const next = [...prefs.defaultVisibleColumns]
    const nextOrder = [...prefs.defaultColumnOrder]
    set({ visibleColumns: next, columnOrder: nextOrder, isDirty: true })
    const { setupId } = get()
    if (setupId) {
      void window.api.setups.setVisibleColumns(setupId, next)
      void window.api.setups.setColumnOrder(setupId, nextOrder)
    }
  },

  addItem: (instrumentType, defaults = {}) => {
    const id = newDraftId()
    const draft: SetupItemDraft = {
      id,
      instrumentType,
      sourceName: defaults.sourceName ?? '',
      micId: defaults.micId ?? null,
      micText: null,
      phantomPower: false,
      channel: defaults.channel ?? null,
      tieLine: null,
      cueBox: null,
      outboards: [],
      preampId: null,
      preampText: null,
      polarityFlip: false,
      notes: defaults.notes ?? null,
      color: null,
      groupId: null,
      startTime: null,
      copyKey: null
    }
    // Deliberately doesn't select the new row — auto-selecting made the SelectionActionBar pop
    // up on every add even though the user hadn't selected anything themselves.
    set((state) => {
      const band = targetBand(state)
      const at = band.end
      const collapsedBands = new Set(state.collapsedBands)
      collapsedBands.delete(band.index)
      return {
        items: [...state.items.slice(0, at), draft, ...state.items.slice(at)],
        collapsedBands,
        isDirty: true
      }
    })
    return id
  },

  updateItemFields: (id, patch) =>
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      isDirty: true
    })),

  updateItemsFields: (patches) =>
    set((state) => ({
      items: state.items.map((item) => {
        const patch = patches.get(item.id)
        return patch ? { ...item, ...patch } : item
      }),
      isDirty: true
    })),

  // Applies (or clears, with null) a row tint to every listed item at once — drives the
  // selection bar's Color control. Goes through the same zundo-tracked set() so it's undoable.
  setItemsColor: (ids, color) =>
    set((state) => {
      const idSet = new Set(ids)
      return {
        items: state.items.map((item) => (idSet.has(item.id) ? { ...item, color } : item)),
        isDirty: true
      }
    }),

  updateItemOutboardSlot: (id, slotIndex, patch) =>
    set((state) => ({
      items: state.items.map((item) => {
        if (item.id !== id) return item
        const existing = item.outboards.find((s) => s.slotIndex === slotIndex)
        const nextSlot: SetupItemOutboardSlot = {
          slotIndex,
          outboardId: existing?.outboardId ?? null,
          outboardText: existing?.outboardText ?? null,
          ...patch
        }
        const outboards = existing
          ? item.outboards.map((s) => (s.slotIndex === slotIndex ? nextSlot : s))
          : [...item.outboards, nextSlot]
        return { ...item, outboards }
      }),
      isDirty: true
    })),

  // Increments the sheet-wide outboard column count and persists it immediately (not deferred
  // to the next full save) — but a brand-new, never-saved setup has no id to persist against
  // yet, so the increment only lives in local state here; save()'s "create new setup" branch
  // pushes it at creation time in that case.
  addOutboardColumn: async () => {
    const state = get()
    const nextCount = state.outboardColumnCount + 1
    set({ outboardColumnCount: nextCount })
    if (state.setupId) {
      await window.api.setups.setOutboardColumnCount(state.setupId, nextCount)
    }
  },

  // Only ever removes the last (highest-index) column, clearing that slot's data from every
  // item at the same time — avoids leaving orphaned slot data that could silently reappear if a
  // column is added again later. Same immediate-persist-the-count/defer-the-rest split as
  // addOutboardColumn; the cleared item data flows through the normal isDirty -> save() path.
  removeOutboardColumn: async () => {
    const state = get()
    if (state.outboardColumnCount <= 1) return
    const removedIndex = state.outboardColumnCount - 1
    const nextCount = removedIndex
    set({
      outboardColumnCount: nextCount,
      items: state.items.map((item) => ({
        ...item,
        outboards: item.outboards.filter((s) => s.slotIndex !== removedIndex)
      })),
      isDirty: true
    })
    if (state.setupId) {
      await window.api.setups.setOutboardColumnCount(state.setupId, nextCount)
    }
  },

  removeItem: (id) => get().removeItems([id]),

  removeItems: (ids) => {
    const removing = new Set(ids)
    const { items: remaining, parked } = dropLoneDivider(get().items.filter((item) => !removing.has(item.id)))
    // The dropped divider is the first row left; the undo toast brings it back with the rest.
    if (parked) removing.add(get().items.find((item) => !removing.has(item.id))!.id)
    const removedAt = get().items.flatMap((item, index) => (removing.has(item.id) ? [{ item, index }] : []))
    set((state) => {
      const selectedItemIds = new Set([...state.selectedItemIds].filter((id) => !removing.has(id)))
      return {
        items: remaining,
        ...(parked ? { parkedBand: parked, collapsedBands: new Set<number>(), focusedBand: null, activeBand: null } : {}),
        selectedItemIds,
        selectionAnchorId:
          state.selectionAnchorId != null && removing.has(state.selectionAnchorId) ? null : state.selectionAnchorId,
        isDirty: true
      }
    })
    if (ids.length > 0) {
      useToastStore
        .getState()
        .show(`Deleted ${ids.length} row${ids.length === 1 ? '' : 's'}`, () =>
          // Re-inserts exactly the rows this delete removed rather than calling temporal.undo(),
          // which undoes whatever the LAST edit was if anything changed since. A normal set, so it
          // is one undoable step and marks the sheet dirty. Rows already back (via Cmd+Z) are skipped.
          set((state) => {
            // rowKey too: a draft row brought back by Cmd+Z may since have been saved under a new id.
            const present = new Set(state.items.flatMap((item) => [item.id, item.rowKey]))
            const missing = removedAt.filter(({ item }) => !present.has(item.id))
            if (missing.length === 0) return {}
            const items = [...state.items]
            for (const { item, index } of missing) items.splice(Math.min(index, items.length), 0, item)
            return { items, isDirty: true }
          })
        )
    }
  },

  // Duplicates every listed row, mirroring layoutStore's duplicateBlocks, and selects the copies.
  // See duplicateRows for where copies land and how pair links carry over.
  duplicateItems: (ids) =>
    set((state) => {
      const { items, copyIds } = duplicateRows(
        state.items,
        ids,
        // A fresh rowKey (none) — sharing the original's would give two rows the same React key.
        // No copyKey either: a Cmd+D copy is a new row in its band, not a later band's match.
        ({ rowKey: _rowKey, ...item }, groupId) => ({ ...item, id: newDraftId(), groupId, copyKey: null }),
        () => crypto.randomUUID()
      )
      return { items, selectedItemIds: new Set(copyIds), isDirty: true }
    }),

  selectItem: (id) =>
    set({ selectedItemIds: id != null ? new Set([id]) : new Set(), selectionAnchorId: id }),

  selectAll: () =>
    set((state) => ({
      selectedItemIds: new Set(state.items.filter((item) => !isBandDivider(item)).map((item) => item.id)),
      selectionAnchorId: null
    })),

  clearSelection: () => set({ selectedItemIds: new Set(), selectionAnchorId: null }),

  // Ctrl/cmd-click: adds/removes exactly one row from the selection without disturbing the
  // rest, enabling non-contiguous selections alongside shift-click's contiguous ranges.
  toggleItem: (id) =>
    set((state) => {
      const next = new Set(state.selectedItemIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return { selectedItemIds: next, selectionAnchorId: id }
    }),

  reorderItems: (orderedIds) =>
    set((state) => {
      const byId = new Map(state.items.map((item) => [item.id, item]))
      const items = orderedIds.map((id) => byId.get(id)).filter((item): item is SetupItemDraft => item != null)
      return { items, isDirty: true }
    }),

  // Shift-click range selection: selects everything between the anchor (last plain-clicked
  // row) and the given row, inclusive, in visual order (items array order IS row order).
  selectRangeTo: (id) => {
    const state = get()
    const anchorId = state.selectionAnchorId
    if (anchorId == null) {
      state.selectItem(id)
      return
    }
    const anchorIndex = state.items.findIndex((item) => item.id === anchorId)
    const targetIndex = state.items.findIndex((item) => item.id === id)
    if (anchorIndex === -1 || targetIndex === -1) {
      state.selectItem(id)
      return
    }
    const [from, to] = anchorIndex <= targetIndex ? [anchorIndex, targetIndex] : [targetIndex, anchorIndex]
    set({
      selectedItemIds: new Set(
        state.items
          .slice(from, to + 1)
          .filter((item) => !isBandDivider(item))
          .map((item) => item.id)
      )
    })
  },

  // Fills the chosen field sequentially (start, start+1, ...) down the selected rows in
  // visual order — or every row when nothing is selected (fast whole-sheet numbering). Each band
  // starts again from `start`: bands play one after another, so they reuse the same channels.
  // Divider rows are never numbered.
  applySequentialNumbering: (field, start) =>
    set((state) => {
      const targetAll = state.selectedItemIds.size === 0
      let next = Math.max(1, start)
      return {
        items: state.items.map((item) => {
          if (isBandDivider(item)) {
            next = Math.max(1, start)
            return item
          }
          if (!targetAll && !state.selectedItemIds.has(item.id)) return item
          const value = next++
          // Cue box and tie line are free-text fields ("1-2", "PB1"), so numbering writes strings.
          return field === 'channel' ? { ...item, channel: value } : { ...item, [field]: String(value) }
        }),
        isDirty: true
      }
    }),

  focusNumbering: () => set((state) => ({ numberingFocusTick: state.numberingFocusTick + 1 })),

  clearUnresolvedGearHint: (id, field) =>
    set((state) => {
      const existing = state.unresolvedGearHints.get(id)
      if (!existing) return {}
      const next = new Map(state.unresolvedGearHints)
      const { [field]: _removed, ...rest } = existing
      if (Object.keys(rest).length === 0) next.delete(id)
      else next.set(id, rest)
      return { unresolvedGearHints: next }
    }),

  // Appends the preset's rows to the current setup (doesn't replace existing ones). Any row
  // whose mic/outboard couldn't be matched in this studio's catalogue still gets added — just
  // unassigned, with a hint recorded so the table can flag it for the user to fix in place.
  applyChannelPreset: (presetItems) =>
    set((state) => {
      const newItems: SetupItemDraft[] = []
      const hints = new Map(state.unresolvedGearHints)
      // A fresh groupId per saved pair, so appended pairs never join a group already on the sheet.
      const groupIds = new Map<string, string>()
      for (const item of presetItems) {
        const id = newDraftId()
        let groupId: string | null = null
        if (item.pairKey != null) {
          groupId = groupIds.get(item.pairKey) ?? newDraftId()
          groupIds.set(item.pairKey, groupId)
        }
        newItems.push({
          id,
          instrumentType: item.instrumentType,
          sourceName: item.sourceName,
          micId: item.micId,
          micText: item.micName,
          phantomPower: false,
          channel: item.channel != null ? Math.max(1, item.channel) : null,
          tieLine: item.tieLine,
          cueBox: item.cueBox,
          // Channel Presets stay single-outboard (a reusable "typical chain," not a multi-slot
          // capture) — the preset's one outboard value always lands in slot 0.
          outboards:
            item.outboardId != null || item.outboardName
              ? [{ slotIndex: 0, outboardId: item.outboardId, outboardText: item.outboardName }]
              : [],
          preampId: item.preampId,
          preampText: item.preampName,
          polarityFlip: item.polarityFlip ?? false,
          notes: item.notes,
          color: item.color ?? null,
          groupId,
          startTime: null,
          copyKey: null
        })
        if (item.unresolvedMicName || item.unresolvedOutboardName || item.unresolvedPreampName) {
          hints.set(id, {
            mic: item.unresolvedMicName,
            outboard: item.unresolvedOutboardName,
            preamp: item.unresolvedPreampName
          })
        }
      }
      const at = targetBand(state).end
      return {
        items: [...state.items.slice(0, at), ...newItems, ...state.items.slice(at)],
        unresolvedGearHints: hints,
        isDirty: true
      }
    }),

  addBand: (source) => {
    const parked = hasBands(get().items) ? null : get().parkedBand
    const makeDivider = (name: string): SetupItemDraft => ({
      id: newDraftId(),
      instrumentType: BAND_DIVIDER,
      sourceName: name,
      micId: null,
      micText: null,
      phantomPower: false,
      channel: null,
      tieLine: null,
      cueBox: null,
      outboards: [],
      preampId: null,
      preampText: null,
      polarityFlip: false,
      notes: null,
      color: null,
      groupId: null,
      startTime: null,
      copyKey: null,
      // appendBand makes the "Band 1" divider first, so only it picks up the parked band.
      ...(name === 'Band 1' && parked ? parked : {})
    })
    const { items, dividerId } = appendBand(
      get().items,
      source,
      makeDivider,
      // A fresh id and no rowKey, as duplicateItems does; outboard slots copied, not shared.
      ({ rowKey: _rowKey, ...item }, groupId, copyKey) => ({
        ...item,
        id: newDraftId(),
        groupId,
        copyKey,
        outboards: item.outboards.map((slot) => ({ ...slot }))
      }),
      () => crypto.randomUUID()
    )
    const last = bandRanges(items).length - 1
    set({
      items,
      parkedBand: parked ? null : get().parkedBand,
      isDirty: true,
      selectedItemIds: new Set(),
      selectionAnchorId: null,
      focusedBand: null,
      activeBand: last
    })
    get().scrollToBand(last)
    return dividerId
  },

  moveBand: (from, to) => {
    const state = get()
    const items = moveBand(state.items, from, to)
    if (items === state.items) return
    // The active band follows its own move; the others between shift by one.
    const follow = (band: number | null): number | null => {
      if (band == null) return null
      if (band === from) return to
      if (from < band && band <= to) return band - 1
      if (to <= band && band < from) return band + 1
      return band
    }
    set({
      items,
      isDirty: true,
      collapsedBands: new Set(),
      focusedBand: follow(state.focusedBand),
      activeBand: follow(state.activeBand)
    })
  },

  setActiveBand: (activeBand) => set({ activeBand }),

  requestAddBand: () => set((state) => ({ addBandMenuTick: state.addBandMenuTick + 1 })),

  removeBand: (dividerId) => {
    const state = get()
    const range = bandRanges(state.items).find((r) => r.divider?.id === dividerId)
    if (!range) return
    // Band numbers below this one shift up; simplest to unfold everything rather than guess.
    set({ collapsedBands: new Set(), focusedBand: null, activeBand: null })
    state.removeItems([dividerId, ...state.items.slice(range.start, range.end).map((item) => item.id)])
  },

  removeBandDivider: (dividerId) =>
    set((state) => {
      const { items, parked } = dropLoneDivider(state.items.filter((item) => item.id !== dividerId))
      // "Remove divider" on a one-band sheet parks the divider it removes.
      const parkedBand = parked ?? dropLoneDivider(state.items).parked ?? state.parkedBand
      return { items, parkedBand, isDirty: true, collapsedBands: new Set(), focusedBand: null, activeBand: null }
    }),

  toggleBandCollapsed: (band) =>
    set((state) => {
      const next = new Set(state.collapsedBands)
      if (next.has(band)) next.delete(band)
      else next.add(band)
      return { collapsedBands: next }
    }),

  // Showing only one band also makes it the band you're adding to.
  setFocusedBand: (focusedBand) =>
    set((state) => ({ focusedBand, activeBand: focusedBand ?? state.activeBand })),

  scrollToBand: (band) =>
    set((state) => ({ bandScrollRequest: { band, tick: (state.bandScrollRequest?.tick ?? 0) + 1 } })),

  save: async () => {
    // A save that starts while another runs waits for it, then only goes ahead if there's still
    // something unsaved — the first save may well have written everything.
    while (inFlight) {
      await inFlight
      if (!get().isDirty) return
    }
    const run = (async () => {
    const state = get()
    // Setups are created in the main process before the editor opens, so there's always an id.
    const setupId = state.setupId
    if (!state.studioId || !setupId) return
    const seq = loadSeq
    set({ isSaving: true })
    try {
      await window.api.setups.rename(
        setupId,
        state.name,
        state.sessionDate,
        state.engineer,
        state.artist,
        state.facultyReserveEnabled,
        state.sessionNotes
      )

      // Columns are re-asserted on EVERY save, read fresh via get() rather than from the
      // pre-await snapshot. Two failure modes this closes: (1) the Columns popover's own
      // write-throughs are fire-and-forget, so a single dropped IPC would silently resurrect a
      // hidden column on reopen; (2) undo/redo of a column change skips the write-through.
      // The outboard column count too: undo/redo restores it without going through its action's
      // write-through, so undoing "remove outboard column" otherwise never reached the database.
      // Once a different setup has loaded, the store holds ITS values, so fall back to the snapshot.
      const live = (): SetupState => (seq === loadSeq ? get() : state)
      await window.api.setups.setOutboardColumnCount(setupId, live().outboardColumnCount)
      await window.api.setups.setVisibleColumns(setupId, live().visibleColumns)
      await window.api.setups.setColumnOrder(setupId, live().columnOrder)
      await window.api.setups.setExportColumnOverrides(setupId, live().exportColumnOverrides)
      await window.api.setups.setParkedBand(setupId, state.parkedBand)

      const itemsBeforeSave = state.items
      const saved = await window.api.setups.saveItems(
        setupId,
        itemsBeforeSave.map(({ rowKey: _rowKey, ...item }) => item)
      )

      // The user opened another setup while this was in flight. Everything above was written
      // against the setup it started on; none of it belongs in the store now.
      if (seq !== loadSeq) {
        set({ isSaving: false })
        return
      }

      // saveItems assigns each row's sort_order from its array index and returns rows
      // ordered by sort_order, so saved[i] is itemsBeforeSave[i] with its real DB id.
      // To avoid a full-table re-render one second after every commit, rows keep their
      // current object identity — the DB row's content is exactly what we just sent, so
      // there's nothing new to adopt except ids: rows that were new (string draft id)
      // swap in their DB-assigned id, everything else is untouched. Pending
      // unresolvedGearHints keyed by a draft id are remapped the same way.
      // Keyed on the id we SENT, mapped to the id we got back, for every row whose id changed —
      // not just rows that went in with a draft (string) id. A numeric id can change too: the
      // repo re-INSERTs any row whose id is no longer in the table, which is exactly what an undo
      // of a committed delete produces. Missing those left the store holding a dead id forever,
      // so every later save re-inserted the row and deleted the previous copy — an endless churn
      // that reset created_at each second and invalidated any id held elsewhere.
      const newIdByOldId = new Map<number | string, number>()
      itemsBeforeSave.forEach((oldItem, index) => {
        const savedItem = saved[index]
        if (savedItem && savedItem.id !== oldItem.id) newIdByOldId.set(oldItem.id, savedItem.id)
      })
      // A row leaving its draft id keeps that draft id as its rowKey, its React key, so the swap
      // doesn't remount it and drop whatever is being typed into it. (A numeric id that changes
      // still remounts: a stale number could collide with a live row's key.)
      const remapItems = (items: SetupItemDraft[]): SetupItemDraft[] =>
        items.map((item) => {
          const newId = newIdByOldId.get(item.id)
          if (newId == null) return item
          return typeof item.id === 'string'
            ? { ...item, id: newId, rowKey: item.rowKey ?? item.id }
            : { ...item, id: newId }
        })

      // Read the store fresh: the user may have kept editing during the awaited IPC call,
      // and those edits must not be clobbered by the pre-save snapshot.
      const currentItems = get().items
      const currentHints = get().unresolvedGearHints
      let nextItems = currentItems
      let nextHints = currentHints
      if (newIdByOldId.size > 0) {
        // One lookup per row against its ORIGINAL id, so a swap that reuses an id another row
        // just vacated cannot cascade.
        nextItems = remapItems(currentItems)
        nextHints = new Map<number | string, UnresolvedGearHint>()
        currentHints.forEach((hint, id) => {
          nextHints.set(newIdByOldId.get(id) ?? id, hint)
        })
      }

      // Only the pre-await snapshot reached the database. Anything the user changed while those
      // IPC calls were in flight is still unwritten, so clearing isDirty here would strand it:
      // the autosave effect keys off isDirty and would clear its armed timer without ever saving
      // those edits, while the toolbar cheerfully reported "Saved". Compare exactly the fields
      // that were sent from the snapshot.
      const after = get()
      const changedDuringSave =
        after.items !== itemsBeforeSave ||
        after.name !== state.name ||
        after.sessionDate !== state.sessionDate ||
        after.engineer !== state.engineer ||
        after.artist !== state.artist ||
        after.facultyReserveEnabled !== state.facultyReserveEnabled ||
        after.sessionNotes !== state.sessionNotes ||
        after.parkedBand !== state.parkedBand ||
        // Undo/redo can change it without a write-through, so a change after it was sent above
        // still needs another save.
        after.outboardColumnCount !== state.outboardColumnCount

      // A save must never create an undo step (see layoutStore.save): rewrite the id swap into
      // every snapshot, so undoing past this save can't bring back a draft id that would be
      // inserted all over again, and pause tracking so the swap itself isn't recorded.
      const temporal = store.temporal
      if (newIdByOldId.size > 0) {
        const remapSnapshot = (snap: Partial<SetupState>): Partial<SetupState> =>
          snap.items ? { ...snap, items: remapItems(snap.items) } : snap
        temporal.setState((t) => ({
          pastStates: t.pastStates.map(remapSnapshot),
          futureStates: t.futureStates.map(remapSnapshot)
        }))
      }
      temporal.getState().pause()
      try {
        set({
          setupId,
          items: nextItems,
          unresolvedGearHints: nextHints,
          isDirty: changedDuringSave,
          isSaving: false,
          saveError: null
        })
      } finally {
        temporal.getState().resume()
      }
    } catch (err) {
      // Deliberately does NOT rethrow. Every caller is fire-and-forget — the debounced autosave,
      // the unmount flush — so throwing only ever produced an unhandled rejection nobody saw.
      // isDirty stays set, so the work is still pending, and saveError drives both the toolbar's
      // message and the retry. A failure belonging to a setup that's since been replaced isn't
      // this one's error.
      set(
        seq === loadSeq
          ? { isSaving: false, saveError: { message: err instanceof Error ? err.message : String(err), at: Date.now() } }
          : { isSaving: false }
      )
    }
    })()
    inFlight = run
    try {
      await run
    } finally {
      if (inFlight === run) inFlight = null
    }
  }
    }),
    {
      partialize: (state) => ({
        items: state.items,
        outboardColumnCount: state.outboardColumnCount,
        name: state.name,
        sessionDate: state.sessionDate,
        engineer: state.engineer,
        artist: state.artist,
        sessionNotes: state.sessionNotes,
        parkedBand: state.parkedBand,
        facultyReserveEnabled: state.facultyReserveEnabled
      }),
      // Without an equality check zundo snapshots on EVERY set() — selection clicks,
      // numbering-focus ticks, and hint updates would fill the undo stack with entries
      // identical to the present state (Cmd+Z "does nothing" and real edits get evicted).
      // All partialized slices are immutably replaced, so reference compares are exact.
      equality: (past, current) =>
        past.items === current.items &&
        past.outboardColumnCount === current.outboardColumnCount &&
        past.name === current.name &&
        past.sessionDate === current.sessionDate &&
        past.engineer === current.engineer &&
        past.artist === current.artist &&
        past.sessionNotes === current.sessionNotes &&
        past.parkedBand === current.parkedBand &&
        past.facultyReserveEnabled === current.facultyReserveEnabled,
      limit: 100
    }
  )
  )
  return store
}

/** The app-wide default instance — every existing single-setup call site keeps using this
 *  unchanged. Split View's second pane gets its own separate `createSetupStore()` instance
 *  instead (see setupStoreContext.tsx); this singleton remains pane A's store. */
export const useSetupStore = createSetupStore()
