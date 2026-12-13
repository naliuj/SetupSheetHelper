import type { ExportColumnOverrides, SetupColumnKey } from '../constants/setupColumns'

export type SetupKind = 'setup' | 'template'
export type TemplateSource = 'berklee' | 'custom'
/** Table vs. Layout mode in the Setup Editor. */
export type EditorMode = 'table' | 'layout' | 'patchbay'

/** Which entity a `folders` row organizes. Studio folders and setup folders are independent
 *  namespaces — a folder created in one never appears in the other. (Channel presets have their
 *  own separate `preset_folders` table and are not part of this scope.) */
export type FolderScope = 'studio' | 'setup'

export interface Folder {
  id: number
  name: string
  parentFolderId: number | null
  createdAt: string
  /** Set for studio/setup folders (the `folders` table). Absent for preset folders, which live in
   *  the separate `preset_folders` table and carry no scope. */
  scope?: FolderScope
}

/** A folder plus its direct children, recursively — for tree UIs (Manage modal, folder pickers). */
export interface FolderTreeNode extends Folder {
  children: FolderTreeNode[]
}

/** One "Outboard" column's value for a row — a setup can have any number of these columns
 *  (see Setup.outboardColumnCount), and a given row may simply not have a slot yet for an
 *  index beyond what it's filled in (absent, not necessarily null-valued). */
export interface SetupItemOutboardSlot {
  slotIndex: number
  outboardId: number | null
  outboardText: string | null
}

export interface SetupItem {
  id: number
  setupId: number
  instrumentType: string
  sourceName: string
  micId: number | null
  micText: string | null
  phantomPower: boolean
  channel: number | null
  /** Free text: usually a number, but some patch bays label theirs ("PB1"). Legacy rows hold
   *  integers in the DB — coerced to strings at the repo mapRow layer (see setupItemsRepo). */
  tieLine: string | null
  /** Free text, not a number: a cue is often a stereo pair summed on the console ("1-2"), or any
   *  other label the engineer uses. Legacy rows hold integers in the DB — coerced to strings at
   *  the repo mapRow layer (see setupItemsRepo). */
  cueBox: string | null
  outboards: SetupItemOutboardSlot[]
  preampId: number | null
  preampText: string | null
  polarityFlip: boolean
  notes: string | null
  /** Optional row tint (hex from the fixed swatch palette), for visually grouping rows. */
  color: string | null
  /** Client-generated id shared by every row in a mic group (e.g. a stereo pair or array).
   *  Null means this row isn't linked to any others. No separate role/label field — use Notes
   *  for that; this only drives the bracket visual and the mic auto-fill convenience on link. */
  groupId: string | null
  /** Free text ("7:00 pm") on a band divider row (instrumentType BAND_DIVIDER); null elsewhere. */
  startTime: string | null
  /** Shared by a row and every copy "Add band" made of it, so a later band's row knows which
   *  earlier row it matches. Null on rows added fresh. See shared/utils/bands.ts. */
  copyKey: string | null
}

/** Layout Mode's canvas blocks — a purely spatial "where does everyone stand" visualization,
 *  entirely independent of SetupItem/Table Mode. label/shape/color are inline per block (no
 *  shared catalog lookup), copied in at creation time from a palette drag or the one-off
 *  custom-block prompt. */
export interface RoomLayoutBlock {
  id: number
  setupId: number
  label: string
  shape: 'rect' | 'circle'
  color: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
  /** Optional musician/player name, so the canvas can double as a seating chart. Blank for
   *  ordinary gear blocks — purely additive, doesn't change rendering unless set. */
  personName: string | null
  /** The label's text color. null = Auto: black or white, chosen from the fill. See
   *  resolveLabelColor in swatches.ts. On a note, the note's text color (resolveNoteTextColor). */
  labelColor: string | null
  /** 'note' = a free-typed text note: `label` is its text, `color` its fill (NOTE_NO_FILL for
   *  plain text on the plan), and it always has shape 'rect'. Rendered by LayoutNote, not
   *  LayoutBlockIcon. 'mark' = drawing-tablet markup: everything about it is in `markData`, and
   *  it's rendered by LayoutMark. */
  kind: 'block' | 'note' | 'mark'
  /** A note's font size in room pixels. null on blocks, whose labels shrink to fit instead. */
  fontSize: number | null
  /** Whether a note's text is bold. Always false on blocks, whose labels are always bold. */
  fontBold: boolean
  /** A mark's drawing. null on blocks and notes. */
  markData: MarkData | null
}

export type MarkTool = 'pen' | 'highlighter' | 'line' | 'arrow' | 'ellipse' | 'rect'

/** One piece of Layout Mode markup. Coordinates are room pixels relative to the mark block's
 *  top-left corner, so moving the block moves the mark without touching them. */
export interface MarkData {
  tool: MarkTool
  color: string
  /** Pen and line width in room pixels (the highlighter's is fixed wider — see markGeometry). */
  size: number
  /** pen/highlighter: flat [x, y, pressure, x, y, pressure, …], pressure 0-1.
   *  line/arrow: [x1, y1, x2, y2]. ellipse/rect: empty — they fill the block's own box. */
  points: number[]
}

export interface Setup {
  id: number
  studioId: number
  name: string
  sessionDate: string | null
  engineer: string | null
  artist: string | null
  kind: SetupKind
  templateSource: TemplateSource | null
  folderId: number | null
  sortOrder: number
  createdAt: string
  updatedAt: string
  /** Off by default — students don't have access to faculty reserve gear. The sole gate for
   *  whether this setup can see it, regardless of which studio it belongs to. */
  facultyReserveEnabled: boolean
  /** How many "Outboard" columns this setup's table currently has — every row conceptually has
   *  this many slots (see SetupItemOutboardSlot), though a given row may not have filled in
   *  every one yet. Defaults to 1; "+ Add Outboard Column" increments it. */
  /** Which mode (table/layout) this setup was last viewed in — restored when the setup is
   *  reopened, independent of any other setup's mode. New setups start at 'table'. */
  lastEditorMode: EditorMode
  outboardColumnCount: number
  /** Which toggleable columns this setup shows (see SetupColumnKey). Snapshotted from the global
   *  default when the setup is created, then owned by the setup. Always resolved to a concrete
   *  list on read — a null DB value (pre-feature setups) means every column is shown. */
  visibleColumns: SetupColumnKey[]
  /** The order this setup's columns render in, left to right. Covers EVERY column key, including
   *  currently-hidden ones, so hiding a column and re-showing it later returns it to where the user
   *  put it. Render order is `columnOrder.filter(k => visibleColumns.includes(k))` — use
   *  orderedVisibleColumns() rather than doing it by hand. Null DB value → canonical order. */
  columnOrder: SetupColumnKey[]
  /** Per-column export flips (see ExportColumnOverrides) — deviations from the "visible and
   *  used → exported" default, shared by the PDF and spreadsheet exports. Always resolved to a
   *  concrete (possibly empty) map on read. */
  exportColumnOverrides: ExportColumnOverrides
  /** Free-text session notes (tuning reference, mic-array spacing, or anything else) — deliberately
   *  unstructured. Null/blank means nothing to show in Setup Settings or on the PDF export. */
  sessionNotes: string | null
  /** The last band's divider fields, kept when the sheet drops back to one band so adding a
   *  second band restores them. Null when nothing is parked. */
  parkedBand: ParkedBand | null
}

export type ParkedBand = Pick<SetupItem, 'sourceName' | 'startTime' | 'notes' | 'color'>

export interface SetupWithItems extends Setup {
  items: SetupItem[]
}

/** Renderer-side working copy of a SetupItem. Unsaved items carry a client-generated string id. */
export interface SetupItemDraft extends Omit<SetupItem, 'id' | 'setupId'> {
  id: number | string
  /** Renderer-only React key: the draft id a row was created under, kept after the first save swaps
   *  in its DB id so the row isn't remounted mid-edit. Never sent to main. */
  rowKey?: string
}

/** Renderer-side working copy of a RoomLayoutBlock. Unsaved blocks carry a client-generated
 *  string id. */
export interface RoomLayoutBlockDraft extends Omit<RoomLayoutBlock, 'id' | 'setupId'> {
  id: number | string
}
