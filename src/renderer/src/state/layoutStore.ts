import { create } from 'zustand'
import { temporal } from 'zundo'
import type { MarkData, RoomLayoutBlockDraft } from '@shared/types/setup'
import { createSetupStore, useSetupStore, type SaveError } from './setupStore'
import { useToastStore } from './toastStore'
import { fitNoteHeight, measureNoteHeight } from '@renderer/pages/SetupEditor/canvas/noteLayout'
import {
  NOTE_DEFAULT_FONT_SIZE,
  NOTE_DEFAULT_WIDTH,
  NOTE_PRESETS,
  type NotePreset
} from '@shared/constants/layoutNotes'

/** What createLayoutStore's save() needs from its paired setup store — just enough to read the
 *  current setupId at save time. Typed off createSetupStore's own return shape so it always
 *  matches, rather than hand-duplicating the relevant slice of SetupState. */
type SetupStoreApi = ReturnType<typeof createSetupStore>

function newDraftId(): string {
  return crypto.randomUUID()
}

/** Longest a drag/resize is assumed to still be live. Past this, save() treats the gesture as
 *  abandoned (an end callback that never fired) and saves anyway rather than staying latched.
 *  Comfortably longer than any real mouse gesture between two autosave ticks. */
const GESTURE_MAX_MS = 10_000

export const DEFAULT_BLOCK_SIZE = 44
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 4
// A bigger, discrete jump than the per-wheel-tick step in LayoutStage's handleWheel — keyboard/
// menu zoom is a deliberate single action, not a continuous gesture.
const KEYBOARD_ZOOM_STEP = 1.2

/** What it takes to place a block. Only the identity and position are required; size falls back
 *  to DEFAULT_BLOCK_SIZE, and the person name and label color to none/Auto. */
export interface NewBlock {
  label: string
  shape: 'rect' | 'circle'
  color: string
  x: number
  y: number
  width?: number
  height?: number
  personName?: string | null
  labelColor?: string | null
  kind?: 'block' | 'note' | 'mark'
  fontSize?: number | null
  fontBold?: boolean
  markData?: MarkData | null
  /** Select the new block (the default). Markup strokes pass false: selecting each one as it's
   *  drawn would put resize handles on every stroke mid-drawing. */
  select?: boolean
}

/** A mark to add: its bounding box (center, like every block), its drawing, and its rotation —
 *  0 for a new stroke, the original's for a piece the eraser left of a rotated one. */
export interface NewMarkInput {
  box: { x: number; y: number; width: number; height: number }
  markData: MarkData
  rotation?: number
}

/** The fields the block Edit dialog, or a note's format bar, can change. A note's height is never
 *  patched directly: it follows from the text, width and font (see fitNoteHeight). */
export type BlockPatch = Partial<
  Pick<RoomLayoutBlockDraft, 'label' | 'color' | 'personName' | 'labelColor' | 'fontSize' | 'fontBold' | 'markData'>
>

/** A text note being typed on the canvas. `draft` is a working copy that lives outside `blocks`
 *  until the edit is committed, so a whole typing session — text and any format changes made
 *  while typing — lands as ONE undo step, and a brand-new note that is never given any text
 *  leaves no trace in the history at all. `id` is null for a note that doesn't exist yet. */
export interface NoteEdit {
  id: number | string | null
  draft: RoomLayoutBlockDraft
}

interface LayoutState {
  blocks: RoomLayoutBlockDraft[]
  selectedBlockIds: Set<number | string>
  zoomScale: number
  panX: number
  panY: number
  isDirty: boolean
  isSaving: boolean
  /** The last save failure, or null when the last save succeeded. Carries a timestamp so two
   *  identical consecutive failures are still distinct values — the retry effect in
   *  SetupEditorPane keys off this changing. */
  saveError: SaveError | null
  /** When the in-progress drag/resize started, or null when there is none. save() is a no-op for
   *  as long as it is set: saving replaces the block list with the rows the database hands back,
   *  which remounts a freshly placed block under its new id and kills whatever gesture the user
   *  has on it. Every gesture ends with a store write, and that write re-arms autosave, so
   *  nothing is lost by waiting.
   *
   *  A timestamp rather than a boolean because this gate is the only thing standing between a
   *  dirty layout and the database. Konva's end callback is not guaranteed to run — the pane can
   *  unmount mid-drag, or a handler above it can throw — and a stuck `true` silently disabled
   *  EVERY subsequent save for the life of the store: autosave, the unmount flush, Split View's
   *  close, and the popped-out window's close handshake all call this same save(). Expiring the
   *  gesture bounds that failure to GESTURE_MAX_MS instead of forever. */
  gestureStartedAt: number | null
  beginGesture(): void
  endGesture(): void
  /** Bumped to make LayoutBackground re-fetch the effective layout when studioId/setupId (the
   *  effect's other deps) haven't changed. */
  layoutBackgroundVersion: number
  /** Set by the stage when this setup has no layout at all: the upload card covers the canvas, so
   *  the blocks under it are hidden and must not be selected, added to or drawn on blind. */
  layoutMissing: boolean
  setLayoutMissing(missing: boolean): void
  /** The note being typed, or null. See NoteEdit. */
  noteEdit: NoteEdit | null
  /** Set when something outside the stage — the palette's note buttons, the Add Text Note keybind —
   *  asks for a new note. Only LayoutStage knows where the middle of the view is, so it watches
   *  this and places the note; `seq` makes two requests for the same preset distinct values. */
  noteRequest: { preset: NotePreset; seq: number } | null
  /** Markup mode (drawing on the plan) is on. View state — never saved, never in undo history.
   *  In the store rather than LayoutStage so the Toggle Markup keybind can reach it. */
  markupOn: boolean
  /** Marks hidden from view — and so from exports, which capture what's on screen. */
  markupHidden: boolean
  setMarkupOn(on: boolean): void
  setMarkupHidden(hidden: boolean): void

  loadForSetup(setupId: number | null): Promise<void>
  addBlock(block: NewBlock): string
  updateBlockTransform(
    id: number | string,
    patch: Partial<Pick<RoomLayoutBlockDraft, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'markData'>>
  ): void
  /** Adds a finished markup stroke or shape — one undo step, not selected. */
  addMark(mark: NewMarkInput): void
  /** Applies one eraser pass: the marks it removed or split, and the pieces left over, in ONE
   *  state change, so the whole pass is one undo step however many strokes it crossed. */
  applyErase(removeIds: (number | string)[], add: NewMarkInput[]): void
  /** Applies every edit from the block's Edit dialog in ONE state change, so one Edit is one
   *  Undo step. The dialog used to call a rename and a recolor separately, which cost two. */
  updateBlock(id: number | string, patch: BlockPatch): void
  duplicateBlocks(ids: (number | string)[]): void
  removeBlocks(ids: (number | string)[]): void
  moveBlocksBy(ids: (number | string)[], dx: number, dy: number): void
  selectBlock(id: number | string | null): void
  toggleBlock(id: number | string): void
  selectBlocksInRect(ids: (number | string)[]): void
  selectAllBlocks(): void
  setZoomPan(zoomScale: number, panX: number, panY: number): void
  zoomIn(): void
  zoomOut(): void
  resetView(): void
  save(): Promise<void>
  bumpLayoutBackgroundVersion(): void
  requestNewNote(preset: NotePreset): void
  /** Opens the editor on a new, empty note centered at `at` (room pixels). */
  startNewNote(preset: NotePreset, at: { x: number; y: number }): void
  /** Opens the editor on an existing note. */
  startNoteEdit(id: number | string): void
  setNoteEditText(text: string): void
  patchNoteEdit(patch: BlockPatch): void
  /** Ends the edit and writes it to `blocks` as one undo step. A note left blank is removed (or,
   *  if it was new, never created). Safe to call when nothing is being edited — exports and
   *  flushes call it unconditionally so a half-typed note is never left out. */
  commitNoteEdit(): void
}

/** Builds one independent layout-store instance, paired to a specific setup-store instance.
 *  Layout Mode's store is fully independent of setupStore/Table Mode (no shared items, no
 *  shared fields) EXCEPT one deliberate coupling point: save() reads the paired setup store's
 *  setupId directly at save time (rather than duplicating it here), so a brand-new setup's
 *  first-ever placed block always has a valid setup id to save against without explicit
 *  cross-store wiring at every call site. `setupStoreApi` is that pairing — passed in rather
 *  than importing the singleton, so Split View's second pane can wire its own layout-store
 *  instance to its own setup-store instance instead of both panes fighting over one.
 *
 *  Selection is a Set (multi-select), following Table Mode's setupStore.selectedItemIds
 *  pattern. zoomScale/panX/panY are purely transient view state — layered on top of
 *  LayoutStage.tsx's own fit-to-container calc, never persisted to the DB, reset whenever a
 *  different setup loads. */
export function createLayoutStore(setupStoreApi: SetupStoreApi) {
  const store = create<LayoutState>()(
  temporal(
    (set, get) => ({
      blocks: [],
      selectedBlockIds: new Set<number | string>(),
      zoomScale: 1,
      panX: 0,
      panY: 0,
      isDirty: false,
      isSaving: false,
      saveError: null,
      gestureStartedAt: null,
      beginGesture: () => set({ gestureStartedAt: Date.now() }),
      endGesture: () => set({ gestureStartedAt: null }),
      layoutBackgroundVersion: 0,
      layoutMissing: false,
      setLayoutMissing: (missing) =>
        set(missing ? { layoutMissing: true, selectedBlockIds: new Set(), markupOn: false } : { layoutMissing: false }),
      noteEdit: null,
      noteRequest: null,
      markupOn: false,
      markupHidden: false,
      // Turning markup on shows the marks — drawing onto a hidden layer would look like nothing
      // happened.
      // The guards against layoutMissing below cover every caller (keybinds, menus, both windows).
      setMarkupOn: (on) => {
        if (on && get().layoutMissing) return
        set(on ? { markupOn: true, markupHidden: false } : { markupOn: false })
      },
      setMarkupHidden: (hidden) => set({ markupHidden: hidden }),

      // Cleared again AFTER each set: zundo records the pre-set state on every set(), so clearing
      // only beforehand left the previous setup's layout as an undo step.
      loadForSetup: async (setupId) => {
        store.temporal.getState().clear()
        if (!setupId) {
          set({ blocks: [], selectedBlockIds: new Set(), zoomScale: 1, panX: 0, panY: 0, isDirty: false, noteEdit: null })
          store.temporal.getState().clear()
          return
        }
        const blocks = await window.api.roomLayoutBlocks.listBySetup(setupId)
        set({ blocks, selectedBlockIds: new Set(), zoomScale: 1, panX: 0, panY: 0, isDirty: false, noteEdit: null })
        store.temporal.getState().clear()
      },

      addBlock: ({ label, shape, color, x, y, width, height, personName, labelColor, kind, fontSize, fontBold, markData, select = true }) => {
        const id = newDraftId()
        const maxZ = get().blocks.reduce((max, b) => Math.max(max, b.zIndex), 0)
        const draft: RoomLayoutBlockDraft = {
          id,
          label,
          shape,
          color,
          x,
          y,
          width: width ?? DEFAULT_BLOCK_SIZE,
          height: height ?? DEFAULT_BLOCK_SIZE,
          rotation: 0,
          zIndex: maxZ + 1,
          personName: personName ?? null,
          labelColor: labelColor ?? null,
          kind: kind ?? 'block',
          fontSize: fontSize ?? null,
          fontBold: fontBold ?? false,
          markData: markData ?? null
        }
        set({
          blocks: [...get().blocks, fitNoteHeight(draft)],
          isDirty: true,
          ...(select ? { selectedBlockIds: new Set([id]) } : {})
        })
        return id
      },

      // Both refit a note's height: a new width rewraps its text, and a new font resizes it.
      updateBlockTransform: (id, patch) =>
        set((state) => ({
          blocks: state.blocks.map((b) => (b.id === id ? fitNoteHeight({ ...b, ...patch }) : b)),
          isDirty: true
        })),

      updateBlock: (id, patch) =>
        set((state) => ({
          blocks: state.blocks.map((b) => (b.id === id ? fitNoteHeight({ ...b, ...patch }) : b)),
          isDirty: true
        })),

      // Duplicates every listed block together (e.g. the whole current selection on Cmd+D),
      // offsetting all by the same delta and selecting the new copies as the new selection.
      duplicateBlocks: (ids) =>
        set((state) => {
          const idSet = new Set(ids)
          const originals = state.blocks.filter((b) => idSet.has(b.id))
          if (originals.length === 0) return {}
          let maxZ = state.blocks.reduce((max, b) => Math.max(max, b.zIndex), 0)
          const duplicates: RoomLayoutBlockDraft[] = originals.map((original) => {
            maxZ += 1
            return { ...original, id: newDraftId(), x: original.x + 20, y: original.y + 20, zIndex: maxZ }
          })
          return {
            blocks: [...state.blocks, ...duplicates],
            isDirty: true,
            selectedBlockIds: new Set(duplicates.map((d) => d.id))
          }
        }),

      removeBlocks: (ids) => {
        const idSet = new Set(ids)
        const removedAt = get().blocks.flatMap((block, index) => (idSet.has(block.id) ? [{ block, index }] : []))
        const removed = removedAt.map(({ block }) => block)
        const kinds = new Set(removed.map((b) => b.kind))
        const noun = kinds.size !== 1 ? 'item' : kinds.has('note') ? 'note' : kinds.has('mark') ? 'mark' : 'block'
        set((state) => {
          const idSet = new Set(ids)
          const selectedBlockIds = new Set([...state.selectedBlockIds].filter((id) => !idSet.has(id)))
          return {
            blocks: state.blocks.filter((b) => !idSet.has(b.id)),
            selectedBlockIds,
            isDirty: true
          }
        })
        if (ids.length > 0) {
          useToastStore
            .getState()
            .show(`Deleted ${ids.length} ${noun}${ids.length === 1 ? '' : 's'}`, () =>
              // Puts back exactly what this delete removed, as one normal undoable (and dirtying)
              // step — temporal.undo() would undo the latest edit instead if anything changed since.
              // Blocks already back (via Cmd+Z) are skipped.
              set((state) => {
                const present = new Set(state.blocks.map((b) => b.id))
                const missing = removedAt.filter(({ block }) => !present.has(block.id))
                if (missing.length === 0) return {}
                const blocks = [...state.blocks]
                for (const { block, index } of missing) blocks.splice(Math.min(index, blocks.length), 0, block)
                return { blocks, isDirty: true }
              })
            )
        }
      },

      // Shifts every listed block by the same (dx, dy) — used for group-drag: dragging one
      // block that's part of a larger selection moves every other selected block along with it
      // by the same delta. Only the actively-dragged block goes through its own Konva
      // dragBoundFunc clamp (LayoutBlockIcon.tsx); other group members shift unclamped, so a
      // block dragged hard against the room boundary could carry the rest slightly past it —
      // an accepted simplification rather than full group-bounding-box clamping.
      moveBlocksBy: (ids, dx, dy) =>
        set((state) => {
          const idSet = new Set(ids)
          return {
            blocks: state.blocks.map((b) => (idSet.has(b.id) ? { ...b, x: b.x + dx, y: b.y + dy } : b)),
            isDirty: true
          }
        }),

      selectBlock: (id) => {
        if (id != null && get().layoutMissing) return
        set({ selectedBlockIds: id != null ? new Set([id]) : new Set() })
      },

      toggleBlock: (id) =>
        set((state) => {
          const next = new Set(state.selectedBlockIds)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return { selectedBlockIds: next }
        }),

      selectBlocksInRect: (ids) => set({ selectedBlockIds: new Set(ids) }),

      selectAllBlocks: () => {
        if (get().layoutMissing) return
        set((state) => ({ selectedBlockIds: new Set(state.blocks.map((b) => b.id)) }))
      },

      setZoomPan: (zoomScale, panX, panY) =>
        set({ zoomScale: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomScale)), panX, panY }),

      // Scales in place (pan unchanged) — keyboard/menu zoom has no cursor position to anchor to,
      // unlike handleWheel's cursor-centered zoom in LayoutStage.tsx.
      zoomIn: () =>
        set((state) => ({ zoomScale: Math.min(MAX_ZOOM, state.zoomScale * KEYBOARD_ZOOM_STEP) })),

      zoomOut: () =>
        set((state) => ({ zoomScale: Math.max(MIN_ZOOM, state.zoomScale / KEYBOARD_ZOOM_STEP) })),

      resetView: () => set({ zoomScale: 1, panX: 0, panY: 0 }),

      save: async () => {
        const setupId = setupStoreApi.getState().setupId
        if (!setupId) return
        // Leave isDirty set: the write that ends the gesture changes `blocks`, which re-arms the
        // autosave timer, so this save is deferred rather than dropped. A gesture older than
        // GESTURE_MAX_MS is treated as abandoned — see gestureStartedAt — and cleared here so the
        // save below proceeds rather than the store staying permanently unsaveable.
        const gestureStartedAt = get().gestureStartedAt
        if (gestureStartedAt != null) {
          if (Date.now() - gestureStartedAt < GESTURE_MAX_MS) return
          set({ gestureStartedAt: null })
        }
        const state = get()
        set({ isSaving: true })
        try {
          const { idMap } = await window.api.roomLayoutBlocks.saveForSetup(
            setupId,
            state.blocks.map((b) => ({ ...b }))
          )
          // A save must never create an undo step.
          //
          // It used to adopt the database's copy of the blocks wholesale, which is a NEW array on
          // every save, and undo history dedupes on `past.blocks === current.blocks`. So each
          // autosave recorded a step of its own: after any pause longer than the one-second
          // autosave, the first Cmd+Z silently undid the save instead of the edit. It could never
          // get further either, because undo marks the layout dirty, which saves, which records
          // another step. The "Deleted N blocks" toast's Undo fell into the same hole: autosave
          // always lands before the toast is clicked, so it undid the save, not the delete.
          //
          // So keep the live array. It already holds exactly what was written, plus anything
          // changed while the IPC was in flight, which must not be clobbered either. The one
          // thing a save can change is ids — a placed block's draft id, or a block that came back
          // through Undo after its row was deleted — and those are swapped in place.
          const remapId = <T extends number | string>(id: T): T | number => idMap[String(id)] ?? id
          const hasRemap = Object.keys(idMap).length > 0
          const remapBlocks = (blocks: RoomLayoutBlockDraft[]): RoomLayoutBlockDraft[] =>
            blocks.map((b) => (idMap[String(b.id)] != null ? { ...b, id: idMap[String(b.id)] } : b))

          const currentBlocks = get().blocks
          const changedDuringSave = currentBlocks !== state.blocks
          const nextBlocks = hasRemap ? remapBlocks(currentBlocks) : currentBlocks

          // A just-dropped block is selected under its draft id. Saving replaces it with the row's
          // numeric id, and leaving the selection pointing at the draft left its Transformer
          // attached to a Konva node that no longer existed: the block looked deselected while
          // stale resize handles kept painting, and a resize begun in that window bailed out
          // before resetting the node's scale. Re-key the selection so it survives the save, and
          // drop anything that no longer resolves to a block at all.
          const nextIds = new Set<number | string>(nextBlocks.map((b) => b.id))
          const selectedBlockIds = new Set<number | string>()
          for (const id of get().selectedBlockIds) {
            const mapped = remapId(id)
            if (nextIds.has(mapped)) selectedBlockIds.add(mapped)
          }

          const temporal = store.temporal
          if (hasRemap) {
            // Rewrite the same swap into every snapshot, past and future. Otherwise undoing to a
            // point before the save restores the old id for a block that is now a saved row, and
            // the next save inserts it all over again under yet another id.
            const remapSnapshot = (snap: Partial<LayoutState>): Partial<LayoutState> =>
              snap.blocks ? { ...snap, blocks: remapBlocks(snap.blocks) } : snap
            temporal.setState((t) => ({
              pastStates: t.pastStates.map(remapSnapshot),
              futureStates: t.futureStates.map(remapSnapshot)
            }))
          }
          // Paused so the id swap itself is not recorded as a step.
          temporal.getState().pause()
          try {
            set({
              blocks: nextBlocks,
              selectedBlockIds,
              isDirty: changedDuringSave,
              isSaving: false,
              saveError: null
            })
          } finally {
            temporal.getState().resume()
          }
        } catch (err) {
          // See setupStore.save() — never rethrows, for the same reason.
          set({
            isSaving: false,
            saveError: { message: err instanceof Error ? err.message : String(err), at: Date.now() }
          })
        }
      },

      bumpLayoutBackgroundVersion: () => set((state) => ({ layoutBackgroundVersion: state.layoutBackgroundVersion + 1 })),

      addMark: ({ box, markData }) => {
        get().addBlock({
          kind: 'mark',
          label: '',
          shape: 'rect',
          color: markData.color,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          markData,
          select: false
        })
      },

      applyErase: (removeIds, add) => {
        if (removeIds.length === 0 && add.length === 0) return
        const gone = new Set(removeIds)
        const kept = get().blocks.filter((b) => !gone.has(b.id))
        let maxZ = kept.reduce((max, b) => Math.max(max, b.zIndex), 0)
        const pieces: RoomLayoutBlockDraft[] = add.map((m) => {
          maxZ += 1
          return {
            id: newDraftId(),
            label: '',
            shape: 'rect',
            color: m.markData.color,
            x: m.box.x,
            y: m.box.y,
            width: m.box.width,
            height: m.box.height,
            rotation: m.rotation ?? 0,
            zIndex: maxZ,
            personName: null,
            labelColor: null,
            kind: 'mark',
            fontSize: null,
            fontBold: false,
            markData: m.markData
          }
        })
        set((state) => ({
          blocks: [...kept, ...pieces],
          selectedBlockIds: new Set([...state.selectedBlockIds].filter((id) => !gone.has(id))),
          isDirty: true
        }))
      },

      requestNewNote: (preset) => {
        if (get().layoutMissing) return
        set((state) => ({ noteRequest: { preset, seq: (state.noteRequest?.seq ?? 0) + 1 } }))
      },

      startNewNote: (preset, at) => {
        get().commitNoteEdit()
        const fontSize = NOTE_DEFAULT_FONT_SIZE
        const draft: RoomLayoutBlockDraft = {
          id: newDraftId(),
          label: '',
          shape: 'rect',
          color: NOTE_PRESETS[preset].color,
          x: at.x,
          y: at.y,
          width: NOTE_DEFAULT_WIDTH,
          height: measureNoteHeight('', NOTE_DEFAULT_WIDTH, fontSize, false),
          rotation: 0,
          zIndex: 0,
          personName: null,
          labelColor: null,
          kind: 'note',
          fontSize,
          fontBold: false,
          markData: null
        }
        set({ noteEdit: { id: null, draft }, selectedBlockIds: new Set() })
      },

      startNoteEdit: (id) => {
        if (get().noteEdit?.id === id) return
        get().commitNoteEdit()
        const block = get().blocks.find((b) => b.id === id)
        if (!block || block.kind !== 'note') return
        set({ noteEdit: { id, draft: { ...block } }, selectedBlockIds: new Set([id]) })
      },

      setNoteEditText: (text) =>
        set((state) => (state.noteEdit ? { noteEdit: { ...state.noteEdit, draft: { ...state.noteEdit.draft, label: text } } } : {})),

      patchNoteEdit: (patch) =>
        set((state) => (state.noteEdit ? { noteEdit: { ...state.noteEdit, draft: { ...state.noteEdit.draft, ...patch } } } : {})),

      commitNoteEdit: () => {
        const edit = get().noteEdit
        if (!edit) return
        // Cleared on its own first. noteEdit is outside the undo history, so this records no
        // step, and the one write to `blocks` below is the whole edit's single step.
        set({ noteEdit: null })
        // Trailing blank lines and spaces are almost always a stray Enter, and would pad the note.
        const label = edit.draft.label.replace(/\s+$/, '')
        const { color, labelColor, fontSize, fontBold } = edit.draft

        if (edit.id == null) {
          if (!label.trim()) return
          const maxZ = get().blocks.reduce((max, b) => Math.max(max, b.zIndex), 0)
          const note = fitNoteHeight({ ...edit.draft, label, zIndex: maxZ + 1 })
          set({ blocks: [...get().blocks, note], selectedBlockIds: new Set([note.id]), isDirty: true })
          return
        }

        const current = get().blocks.find((b) => b.id === edit.id)
        if (!current) return
        if (!label.trim()) {
          get().removeBlocks([current.id])
          return
        }
        const unchanged =
          current.label === label &&
          current.color === color &&
          current.labelColor === labelColor &&
          current.fontSize === fontSize &&
          current.fontBold === fontBold
        if (unchanged) return
        get().updateBlock(current.id, { label, color, labelColor, fontSize, fontBold })
      }
    }),
    {
      partialize: (state) => ({ blocks: state.blocks }),
      // Without an equality check zundo snapshots on EVERY set() — panning/zooming
      // (setZoomPan per mousemove/wheel tick) and selection changes would flush all 100
      // real undo entries in one gesture. Blocks are immutably replaced on every real
      // edit, so a reference compare is exact.
      equality: (past, current) => past.blocks === current.blocks,
      limit: 100
    }
  )
  )
  return store
}

/** The app-wide default instance, paired to the default setupStore singleton — every existing
 *  single-setup call site keeps using this unchanged. Split View's second pane gets its own
 *  separate `createLayoutStore(...)` instance, paired to that pane's own setup store, instead
 *  (see layoutStoreContext.tsx); this singleton remains pane A's store. */
export const useLayoutStore = createLayoutStore(useSetupStore)
