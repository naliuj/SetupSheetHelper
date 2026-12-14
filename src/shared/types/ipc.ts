import type {
  Building,
  EffectiveLayout,
  Mic,
  MicPoolType,
  MicWithStudio,
  OutboardGear,
  OutboardGearWithStudio,
  OutboardPoolType,
  Preamp,
  PreampPoolType,
  PreampWithStudio,
  RoomLayoutFile,
  SetupLayoutOverride,
  Studio
} from './entities'
import type { ChannelPreset, ChannelPresetItemInput, ChannelPresetWithItems } from './channelPreset'
import type { PaletteItem } from './palette'
import type {
  PatchbayCable,
  PatchbayCableDraft,
  PatchbayFile,
  PatchbayWithPoints,
  PickedPatchbayFile,
  SavePatchbayCablesResult
} from './patchbay'
import type { ExportColumnOverrides, SetupColumnKey } from '../constants/setupColumns'
import type { ResolvedTheme, ThemePreference, ThemeStyle, ThemeStyleUpdate } from '../constants/theme'
import type { ContrastPreference, MotionPreference } from '../constants/accessibility'
import type { HapticPattern } from '../constants/haptics'
import type {
  EditorMode,
  ParkedBand,
  Folder,
  FolderScope,
  MarkData,
  RoomLayoutBlock,
  Setup,
  SetupItem,
  SetupItemOutboardSlot,
  SetupKind,
  SetupWithItems,
  TemplateSource
} from './setup'

export const IPC = {
  buildings: {
    list: 'buildings:list'
  },
  studios: {
    listByBuilding: 'studios:listByBuilding',
    listCustom: 'studios:listCustom',
    get: 'studios:get',
    createCustom: 'studios:createCustom',
    createTemporary: 'studios:createTemporary',
    remove: 'studios:remove',
    removeMany: 'studios:removeMany',
    exportToFile: 'studios:exportToFile',
    pickImportFile: 'studios:pickImportFile',
    importStudios: 'studios:importStudios',
    moveToFolder: 'studios:moveToFolder',
    moveManyToFolder: 'studios:moveManyToFolder',
    reorder: 'studios:reorder',
    getDeleteImpact: 'studios:getDeleteImpact',
    saveInventory: 'studios:saveInventory'
  },
  mics: {
    listAvailableForStudio: 'mics:listAvailableForStudio',
    listStudioMics: 'mics:listStudioMics',
    listFacultyReserve: 'mics:listFacultyReserve',
    listPersonalPool: 'mics:listPersonalPool',
    listSetupGear: 'mics:listSetupGear',
    listAll: 'mics:listAll',
    listAllWithStudio: 'mics:listAllWithStudio',
    upsert: 'mics:upsert',
    remove: 'mics:remove'
  },
  outboard: {
    listByStudio: 'outboard:listByStudio',
    listAvailableForStudio: 'outboard:listAvailableForStudio',
    listFacultyReserve: 'outboard:listFacultyReserve',
    listPersonalOutboard: 'outboard:listPersonalOutboard',
    listSetupGear: 'outboard:listSetupGear',
    listAll: 'outboard:listAll',
    listAllWithStudio: 'outboard:listAllWithStudio',
    upsert: 'outboard:upsert',
    remove: 'outboard:remove'
  },
  preamps: {
    listByStudio: 'preamps:listByStudio',
    listAvailableForStudio: 'preamps:listAvailableForStudio',
    listFacultyReservePreamps: 'preamps:listFacultyReservePreamps',
    listPersonalPreamps: 'preamps:listPersonalPreamps',
    listSetupGear: 'preamps:listSetupGear',
    listAll: 'preamps:listAll',
    listAllWithStudio: 'preamps:listAllWithStudio',
    upsert: 'preamps:upsert',
    remove: 'preamps:remove'
  },
  studioLibrary: {
    fetchIndex: 'studioLibrary:fetchIndex',
    fetchPacks: 'studioLibrary:fetchPacks'
  },
  layoutFile: {
    getForStudio: 'layoutFile:getForStudio',
    importForStudio: 'layoutFile:importForStudio',
    pickFile: 'layoutFile:pickFile',
    commitPickedToStudio: 'layoutFile:commitPickedToStudio',
    commitPickedToSetup: 'layoutFile:commitPickedToSetup',
    setBlankForSetup: 'layoutFile:setBlankForSetup',
    getOverrideForSetup: 'layoutFile:getOverrideForSetup',
    clearOverrideForSetup: 'layoutFile:clearOverrideForSetup',
    getEffectiveForSetup: 'layoutFile:getEffectiveForSetup'
  },
  patchbay: {
    getForStudio: 'patchbay:getForStudio',
    getFileForStudio: 'patchbay:getFileForStudio',
    importForStudio: 'patchbay:importForStudio',
    pickFile: 'patchbay:pickFile',
    commitPickedToStudio: 'patchbay:commitPickedToStudio',
    removeForStudio: 'patchbay:removeForStudio',
    cableUsageForStudio: 'patchbay:cableUsageForStudio',
    listCables: 'patchbay:listCables',
    saveCables: 'patchbay:saveCables'
  },
  spreadsheetImport: {
    pick: 'spreadsheetImport:pick',
    saveTemplate: 'spreadsheetImport:saveTemplate'
  },
  presets: {
    list: 'presets:list',
    getWithItems: 'presets:getWithItems',
    create: 'presets:create',
    remove: 'presets:remove',
    removeMany: 'presets:removeMany',
    rename: 'presets:rename',
    moveToFolder: 'presets:moveToFolder',
    reorder: 'presets:reorder'
  },
  presetFolders: {
    list: 'presetFolders:list',
    create: 'presetFolders:create',
    rename: 'presetFolders:rename',
    getDeleteImpact: 'presetFolders:getDeleteImpact',
    deleteRecursive: 'presetFolders:deleteRecursive',
    deletePromoteContents: 'presetFolders:deletePromoteContents'
  },
  setups: {
    list: 'setups:list',
    listByKind: 'setups:listByKind',
    getWithItems: 'setups:getWithItems',
    create: 'setups:create',
    rename: 'setups:rename',
    saveItems: 'setups:saveItems',
    setOutboardColumnCount: 'setups:setOutboardColumnCount',
    setVisibleColumns: 'setups:setVisibleColumns',
    setColumnOrder: 'setups:setColumnOrder',
    setExportColumnOverrides: 'setups:setExportColumnOverrides',
    setParkedBand: 'setups:setParkedBand',
    setLastEditorMode: 'setups:setLastEditorMode',
    remove: 'setups:remove',
    removeMany: 'setups:removeMany',
    exportToFile: 'setups:exportToFile',
    pickImportFile: 'setups:pickImportFile',
    importSetups: 'setups:importSetups',
    instantiateFromTemplate: 'setups:instantiateFromTemplate',
    saveAsTemplate: 'setups:saveAsTemplate',
    duplicate: 'setups:duplicate',
    moveToFolder: 'setups:moveToFolder',
    moveManyToFolder: 'setups:moveManyToFolder',
    reorder: 'setups:reorder'
  },
  settings: {
    get: 'settings:get',
    set: 'settings:set'
  },
  theme: {
    /** Deliberately NOT settings.set — main has to broadcast the change to every window, and the
     *  generic setter gives it no hook to do that from. That omission is why the pop-out Layout
     *  window used to keep the old theme until it was reopened. */
    set: 'theme:set',
    /** Accent, corners and tint — same broadcast as `set`. */
    setStyle: 'theme:setStyle'
  },
  accessibility: {
    /** Not settings.set, for the same reason as theme.set: every window has to agree, and only
     *  main can reach them all. */
    setContrast: 'accessibility:setContrast',
    setMotion: 'accessibility:setMotion',
    /** Also main's job for a second reason: the zoom factor is per-webContents, so only main can
     *  apply it to the pop-out Layout window as well as this one. */
    setUiScale: 'accessibility:setUiScale'
  },
  haptics: {
    getEnabled: 'haptics:getEnabled',
    setEnabled: 'haptics:setEnabled'
  },
  app: {
    getVersion: 'app:getVersion'
  },
  feedback: {
    submit: 'feedback:submit'
  },
  berklee: {
    enable: 'berklee:enable',
    disable: 'berklee:disable',
    resetFacultyReserveMics: 'berklee:resetFacultyReserveMics'
  },
  folders: {
    list: 'folders:list',
    create: 'folders:create',
    rename: 'folders:rename',
    getDeleteImpact: 'folders:getDeleteImpact',
    deleteRecursive: 'folders:deleteRecursive',
    deletePromoteContents: 'folders:deletePromoteContents'
  },
  exportPdf: {
    exportSetup: 'exportPdf:exportSetup',
    exportChangeover: 'exportPdf:exportChangeover'
  },
  exportSpreadsheet: {
    exportSetup: 'exportSpreadsheet:exportSetup'
  },
  roomLayoutBlocks: {
    listBySetup: 'roomLayoutBlocks:listBySetup',
    saveForSetup: 'roomLayoutBlocks:saveForSetup'
  },
  layoutWindow: {
    open: 'layoutWindow:open',
    focus: 'layoutWindow:focus',
    getState: 'layoutWindow:getState',
    requestExportImage: 'layoutWindow:requestExportImage'
  },
  palette: {
    listVisible: 'palette:listVisible',
    listAll: 'palette:listAll',
    createCustom: 'palette:createCustom',
    update: 'palette:update',
    removeCustom: 'palette:removeCustom',
    reorder: 'palette:reorder',
    renameCategory: 'palette:renameCategory',
    deleteCategory: 'palette:deleteCategory',
    resetToDefaults: 'palette:resetToDefaults'
  }
} as const

export interface MicUpsertInput {
  id?: number
  poolType: MicPoolType
  studioId: number | null
  buildingId: number | null
  setupId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  notes: string | null
  quantity?: number
  sortOrder?: number
}

export interface OutboardUpsertInput {
  id?: number
  poolType: OutboardPoolType
  studioId: number | null
  buildingId: number | null
  setupId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  notes: string | null
  quantity?: number
  sortOrder?: number
}

export interface PreampUpsertInput {
  id?: number
  poolType: PreampPoolType
  studioId: number | null
  buildingId: number | null
  setupId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  notes: string | null
  channels?: number
  sortOrder?: number
}

/** One row of the studio editor's gear list. Deliberately narrower than MicUpsertInput: the pool
 *  is always 'studio' and the building/setup ids are always null here, so main fills those in
 *  rather than trusting the renderer to send them correctly for every row. */
export interface StudioGearEntry {
  /** The existing row this edits, or null for a row the user just added. */
  existingId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  quantity: number
}

export interface StudioPreampEntry {
  existingId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  channels: number
}

/** Everything the studio editor's Save button does, as one payload.
 *
 *  It used to issue one IPC call per removal and per gear row — commonly fifty or more, each its
 *  own implicit transaction, deletions first. A UNIQUE(studio_id, name) collision partway through
 *  (two pieces of outboard renamed to the same thing) committed the deletions and roughly a
 *  quarter of the upserts, dropped the rest, and surfaced as nothing more than the page failing
 *  to navigate home. */
export interface SaveStudioInventoryInput {
  /** null creates a new studio. */
  studioId: number | null
  name: string
  folderId: number | null
  removedMicIds: number[]
  removedOutboardIds: number[]
  removedPreampIds: number[]
  /** Array order becomes sort_order. */
  mics: StudioGearEntry[]
  outboard: StudioGearEntry[]
  preamps: StudioPreampEntry[]
}

export interface PaletteItemCreateInput {
  label: string
  shape: 'rect' | 'circle'
  color: string
  category: string
  labelColor?: string | null
}

export interface PaletteItemUpdateInput {
  label?: string
  shape?: 'rect' | 'circle'
  color?: string
  category?: string
  isHidden?: boolean
  /** null resets to Auto; leave it out to keep the current value. */
  labelColor?: string | null
}

export interface SetupItemInput {
  id: number | string
  instrumentType: string
  sourceName: string
  micId: number | null
  micText: string | null
  phantomPower: boolean
  channel: number | null
  tieLine: string | null
  cueBox: string | null
  outboards: SetupItemOutboardSlot[]
  preampId: number | null
  preampText: string | null
  polarityFlip: boolean
  notes: string | null
  color: string | null
  groupId: string | null
  startTime: string | null
  copyKey: string | null
}

/** What saving a layout hands back. `idMap` records the row id every INSERTED block received,
 *  keyed by the id the renderer sent as a string, so the renderer can carry selection and its
 *  undo history across the save instead of pointing at an id that no longer exists.
 *
 *  That covers two kinds of block. A client-side draft id (a block just placed), and a NUMERIC
 *  id whose row is gone — which is what undoing a delete produces: the block comes back under
 *  its old id, the save re-inserts it, and the row gets a new id. */
export interface SaveLayoutBlocksResult {
  blocks: RoomLayoutBlock[]
  idMap: Record<string, number>
}

export interface RoomLayoutBlockInput {
  id: number | string
  label: string
  shape: 'rect' | 'circle'
  color: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
  personName: string | null
  labelColor: string | null
  kind: 'block' | 'note' | 'mark'
  fontSize: number | null
  fontBold: boolean
  markData: MarkData | null
}

export interface ExportedStudioGear {
  name: string
  manufacturer: string | null
  category: string | null
  quantity: number
}

export interface ExportedPreamp {
  name: string
  manufacturer: string | null
  category: string | null
  channels: number
}

export interface ExportedRoomLayoutFile {
  originalName: string | null
  /** e.g. '.pdf', '.png' — matches node:path extname() output, dot included. */
  extension: string
  pageWidthPt: number | null
  pageHeightPt: number | null
  dataBase64: string
  /** A setup layout whose blocks are stored in the image's pixels rather than page points (see
   *  migration 045). Absent in older files and studio packs, which means false. */
  legacyPixelUnits?: boolean
}

/** A studio's patchbay drawing in a pack. Always a PDF, so unlike ExportedRoomLayoutFile it names
 *  no extension; import checks the payload really is one before writing it. */
export interface ExportedPatchbayFile {
  originalName: string | null
  pageWidthPt: number
  pageHeightPt: number
  dataBase64: string
}

export interface ExportedStudio {
  name: string
  mics: ExportedStudioGear[]
  outboardGear: ExportedStudioGear[]
  preamps: ExportedPreamp[]
  /** Present (possibly null) in exports from v3+; absent entirely in older files — always read as
   *  `studio.roomLayoutFile ?? null` on import. */
  roomLayoutFile: ExportedRoomLayoutFile | null
  /** v4+ only. A file carries v4 only when some studio in it has a drawing, so packs without one
   *  stay readable by apps that predate Patchbay Mode. */
  patchbayFile?: ExportedPatchbayFile | null
}

export interface StudioExportFile {
  version: number
  studios: ExportedStudio[]
}

export interface ExportStudiosResult {
  canceled: boolean
  filePath?: string
}

export interface PickImportFileResult {
  canceled: boolean
  data?: StudioExportFile
  error?: string
}

/** Names the studios that were actually created, so the confirmation can say which ones landed
 *  rather than just how many. */
export interface ImportStudiosResult {
  imported: string[]
}

export interface ExportedSetupItemOutboardSlot {
  slotIndex: number
  outboardName: string | null
  outboardManufacturer: string | null
}

/** Gear FKs (micId/outboardId/preampId) become name/manufacturer pairs — same portability
 *  approach as ChannelPresetItem — since a live catalog id is meaningless outside the
 *  exporting install. Re-resolved by name against the target studio's catalog on import;
 *  unmatched gear is left as plain text rather than auto-created (see importSetups). */
export interface ExportedSetupItem {
  instrumentType: string
  sourceName: string
  micName: string | null
  micManufacturer: string | null
  phantomPower: boolean
  channel: number | null
  /** Free text since some tie lines are labeled ("PB1"). Export files written before this
   *  change hold numbers here — importSetups coerces them to strings. */
  tieLine: string | number | null
  /** Free text since cue assignments can be stereo pairs ("1-2"). Export files written before
   *  this change hold numbers here — importSetups coerces them to strings. */
  cueBox: string | number | null
  outboards: ExportedSetupItemOutboardSlot[]
  preampName: string | null
  preampManufacturer: string | null
  polarityFlip: boolean
  notes: string | null
  color: string | null
  groupId: string | null
  /** Band divider rows only. Absent in files written before bands existed. */
  startTime?: string | null
  /** Absent in files written before bands existed. */
  copyKey?: string | null
}

/** A patch cable in a setup file: PatchbayCable without its row ids. Ends are room pixels on the
 *  drawing it was made on, which ExportedSetup.patchbaySource describes. */
export type ExportedPatchCable = Omit<PatchbayCable, 'id' | 'setupId'>

/** The patchbay drawing a setup's cables were made on, so import can tell when the target studio's
 *  drawing is a different page and the ends may not line up. */
export interface ExportedPatchbaySource {
  originalName: string | null
  pageWidthPt: number
  pageHeightPt: number
}

export interface ExportedSetup {
  name: string
  sessionDate: string | null
  engineer: string | null
  artist: string | null
  facultyReserveEnabled: boolean
  outboardColumnCount: number
  visibleColumns: SetupColumnKey[]
  /** Optional: setups exported before column ordering existed won't have it, and import falls back
   *  to the canonical order via parseColumnOrder. */
  columnOrder?: SetupColumnKey[]
  /** Optional for the same reason as columnOrder: files exported before the export column chips
   *  existed won't carry it, and import simply leaves the setup with no overrides. */
  exportColumnOverrides?: ExportColumnOverrides
  sessionNotes: string | null
  items: ExportedSetupItem[]
  /** This setup's own layout override (rare — most setups use their studio's shared layout and
   *  have no override row at all), not the studio's shared layout file. */
  layoutOverride: ExportedRoomLayoutFile | null
  /** Optional: files exported before Patchbay Mode don't carry cables. Kept on import even when
   *  the target studio has no drawing; they show once one is uploaded. */
  patchCables?: ExportedPatchCable[]
  /** The exporting studio's drawing, or null when it had none. */
  patchbaySource?: ExportedPatchbaySource | null
  /** Optional: files exported before Layout Mode content traveled don't carry it, and the setup
   *  imports with an empty canvas. */
  layoutBlocks?: ExportedLayoutBlock[]
  /** True when the setup used a blank sheet of its own rather than any layout file. */
  layoutBlank?: boolean
}

/** A Layout Mode block, note or mark in a setup file: RoomLayoutBlock without its row ids. */
export type ExportedLayoutBlock = Omit<RoomLayoutBlock, 'id' | 'setupId'>

export interface SetupExportFile {
  version: number
  setups: ExportedSetup[]
}

export interface ExportSetupsResult {
  canceled: boolean
  filePath?: string
}

export interface PickSetupImportFileResult {
  canceled: boolean
  data?: SetupExportFile
  error?: string
}

export interface ChannelPresetCreateInput {
  name: string
  description: string | null
  items: ChannelPresetItemInput[]
  /** Preset-folder to file a NEW preset under (its own namespace, separate from studio/setup
   *  folders). Applies on create only — folder moves go through presets.moveToFolder. Omitted
   *  leaves the preset unfiled. */
  folderId?: number | null
}

/** Which parts a PDF export carries, each independently. Remembered under
 *  APP_SETTINGS_KEYS.defaultPdfExportInclude as a comma list ("sheet,layout,patchbay"); see
 *  parsePdfExportParts for reading it, including the single values it used to hold. */
export interface PdfExportParts {
  sheet: boolean
  layout: boolean
  patchbay: boolean
}

/** A flattened patchbay picture, from renderPatchbayImage in the renderer. The room size travels
 *  with it because the PNG's own pixel size depends on how sharply it was rendered, while the page
 *  it prints on is the drawing's true size (room pixels / PATCHBAY_RENDER_SCALE points). */
export interface PatchbayExportImage {
  dataUrl: string
  roomWidth: number
  roomHeight: number
}

export type PdfExportOrientation = 'portrait' | 'landscape'
export type PdfExportDensity = 'normal' | 'compact'

export interface ExportSetupPdfInput {
  setupId: number
  layoutImageDataUrl: string | null
  parts: PdfExportParts
  /** The patchbay page's picture. Null skips the patchbay page and its cable list, as does
   *  `parts.patchbay` being off. */
  patchbayImage: PatchbayExportImage | null
  /** When true, draw each row's color as a pale background tint on the setup sheet. Off by
   *  default — colored rows can hurt legibility when printed in black and white. Also decides
   *  whether the patchbay cable list prints a color swatch beside each cable. */
  coloredRows: boolean
  /** Page orientation for the setup-sheet table. Landscape gives wide sheets (many outboard
   *  columns) more horizontal room before columns have to shrink/wrap. */
  orientation: PdfExportOrientation
  /** Text density for the setup-sheet table. Compact uses a smaller font + tighter spacing to
   *  fit more rows per page; normal keeps the larger, more legible size. */
  density: PdfExportDensity
  /** The exact columns to print, resolved by the renderer's export chips (in the setup's
   *  column order; 'stereoLink' has no PDF column). When present it wins outright — the
   *  auto-drop of blank columns is skipped, since the chips already showed the user what's empty
   *  and let them decide. Omitted by stale callers, which get the old visibility + auto-drop. */
  includeColumns?: SetupColumnKey[]
  /** For a sheet with bands: one continuous table, or each band starting on a new page.
   *  Absent means continuous. Ignored when the sheet has no band dividers. */
  bandLayout?: BandExportLayout
  /** For a sheet with bands: mark what changed from the band before (bold gray cells with "*",
   *  "+ " on new rows, a "Removed:" line per band). Absent means off. */
  markBandChanges?: boolean
}

/** How a multi-band sheet exports: one continuous table with divider rows, or a page (PDF) or
 *  worksheet (spreadsheet) per band. */
export type BandExportLayout = 'continuous' | 'pagePerBand'

/** The printable changeover list between a band and the one before it. */
export interface ExportChangeoverPdfInput {
  setupId: number
  /** 0-based band number (see bandRanges in shared/utils/bands.ts); must be 1 or more. */
  bandIndex: number
}

export interface ExportSetupPdfResult {
  canceled: boolean
  filePath?: string
}

export interface ExportSetupSpreadsheetInput {
  setupId: number
  /** Flattened room-layout PNG, from captureLayoutImage in the renderer — the same capture the PDF
   *  export uses. Null/absent writes the data sheet alone. */
  layoutImageDataUrl?: string | null
  /** The patchbay picture for a "Patchbay" sheet, from renderPatchbayImage. Null/absent leaves
   *  that sheet out. */
  patchbayImage?: PatchbayExportImage | null
  /** The exact columns to write, resolved by the renderer's export chips (in the setup's
   *  column order; 'outboard' expands to one column per slot). Omitted by stale callers,
   *  which fall back to the setup's own visible columns. */
  includeColumns?: SetupColumnKey[]
  /** See ExportSetupPdfInput.bandLayout; pagePerBand writes one worksheet per band. */
  bandLayout?: BandExportLayout
  /** See ExportSetupPdfInput.markBandChanges. */
  markBandChanges?: boolean
}

export interface ExportSetupSpreadsheetResult {
  canceled: boolean
  filePath?: string
}

export interface SetupsListFilter {
  studioId?: number
  kind?: SetupKind
  templateSource?: TemplateSource
}

export interface SaveAsTemplateInput {
  setupId: number
  name: string
  folderId: number | null
}

export interface DuplicateSetupInput {
  sourceSetupId: number
  name: string
  sessionDate: string | null
  folderId: number | null
  engineer: string | null
  artist: string | null
  facultyReserveEnabled: boolean
}

/** What deleting a folder's subtree would remove, for the confirmation prompt. `items` lists the
 *  non-folder contents by singular noun ("studio", "setup", "preset") so the same modal can serve
 *  different item namespaces (studios/setups vs preset folders). */
export interface FolderDeleteImpact {
  folderCount: number
  items: { noun: string; count: number }[]
}

/** One row of the companion site's studios/index.json. Mirrors what tools/build-manifest.mjs
 *  publishes; `file` is a path relative to the site origin, never an absolute URL. `gear` is a
 *  lowercased, deduped blob of every manufacturer and model in the pack, so the picker can search
 *  it without downloading anything. */
export interface LibraryStudio {
  id: string
  name: string
  city: string
  note: string
  added: string
  file: string
  bytes: number
  counts: { mics: number; outboard: number; preamps: number }
  roomLayout: boolean
  /** Optional: index entries published before Patchbay Mode don't say either way. */
  patchbay?: boolean
  gear: string
}

/** Library calls never throw across IPC — they resolve to one of these, and the error is a string
 *  already fit to show the user. Matches the shape feedback:submit established. */
export type StudioLibraryIndexResult = { ok: true; studios: LibraryStudio[] } | { ok: false; error: string }

export type StudioLibraryPacksResult = { ok: true; file: StudioExportFile } | { ok: false; error: string }

export interface StudioDeleteImpact {
  setupCount: number
  templateCount: number
}

export type FeedbackCategory = 'Feature Request' | 'Bug Report' | 'Other'

export interface FeedbackSubmission {
  category: FeedbackCategory
  name: string
  email: string
  message: string
}

export interface FeedbackSubmitResult {
  ok: boolean
  error?: string
}

export interface PickedLayoutFile {
  sourcePath: string
  fileName: string
}

/** A spreadsheet chosen for gear import, already decoded to text (see main/spreadsheetImport.ts).
 *  `error` is set, with empty text, when the file was refused. */
export interface PickedSpreadsheet {
  fileName: string
  text: string
  error: string | null
}

export const MENU_CHANNEL = 'menu:action'

export type MenuAction =
  | 'save-as-studio'
  | 'save-setup'
  | 'export-pdf'
  | 'export-spreadsheet'
  | 'toggle-mode'
  | 'mode-table'
  | 'mode-layout'
  | 'mode-patchbay'
  | 'toggle-patchbay-mode'
  | 'add-source'
  | 'select-all'
  | 'delete-selection'
  | 'duplicate-selection'
  | 'sequential-numbering'
  | 'zoom-in'
  | 'zoom-out'
  | 'reset-view'
  | 'open-setup-settings'
  | 'open-settings'
  | 'undo'
  | 'redo'
  | 'show-whats-new'

export interface LayoutWindowState {
  /** The setup currently open in the standalone Layout Mode window, or null if it's closed. The
   *  main window uses this to gray out its own Layout Mode toggle for that one setup — see
   *  layoutWindowStore.ts. */
  openForSetupId: number | null
}

// Push channels for the main <-> standalone-Layout-window relay (main/layoutWindow.ts). Raw
// channel constants rather than IPC.layoutWindow entries, same reasoning as MENU_CHANNEL above:
// these are ipcRenderer.on subscriptions and main-process-initiated sends, not request/response
// invoke calls, so they don't fit the IPC map's invoke-wrapper shape.
export const LAYOUT_WINDOW_STATE_CHANNEL = 'layoutWindow:stateChanged'
export const LAYOUT_WINDOW_EXPORT_REQUEST_CHANNEL = 'layoutWindow:exportImageRequested'
export const LAYOUT_WINDOW_EXPORT_RESULT_CHANNEL = 'layoutWindow:exportImageResult'
/** Quit-time flush, for EVERY window. The layout window's own close handshake below covers only
 *  that window being closed; nothing covered Cmd+Q, which is the common way to leave the app. */
export const APP_FLUSH_REQUEST_CHANNEL = 'app:flushRequested'
export const APP_FLUSH_ACK_CHANNEL = 'app:flushAck'

export interface AppFlushRequest {
  requestId: string
}

export interface AppFlushAck {
  requestId: string
}

export const LAYOUT_WINDOW_FLUSH_REQUEST_CHANNEL = 'layoutWindow:flushRequested'
export const LAYOUT_WINDOW_FLUSH_ACK_CHANNEL = 'layoutWindow:flushAck'

/** Theme changes, pushed to every window — whether the user picked one or the OS switched under a
 *  'system' preference. */
export const THEME_CHANGED_CHANNEL = 'theme:changed'

/** A studio's or setup's room layout changed, pushed to every window so any canvas showing it
 *  redraws (see main/ipc/layoutFileHandlers.ts). */
export const LAYOUT_FILE_CHANGED_CHANNEL = 'layoutFile:changed'

/** A studio's patchbay drawing changed, pushed to every window so Patchbay Mode redraws (see
 *  main/ipc/patchbayHandlers.ts). */
export const PATCHBAY_CHANGED_CHANNEL = 'patchbay:changed'

/** The one SYNCHRONOUS channel in the app (ipcRenderer.sendSync). index.html's CSP is
 *  `script-src 'self'`, so the usual inline bootstrap script that sets data-theme before first
 *  paint is unavailable, and an async invoke cannot resolve in time — a light-mode user would get
 *  a dark frame. Preload reads this once, synchronously, and main.tsx applies it before
 *  createRoot. */
export const THEME_SYNC_CHANNEL = 'theme:getSync'

export interface ThemeStateMessage extends ThemeStyle {
  preference: ThemePreference
  /** What data-theme should be set to — 'system' already resolved against the OS. */
  resolved: ResolvedTheme
}

/** Accessibility preference changes, pushed to every window — same reasoning as
 *  THEME_CHANGED_CHANNEL: a pop-out Layout window that read the setting once at its own startup
 *  would sit on the old value until it was reopened. */
export const ACCESSIBILITY_CHANGED_CHANNEL = 'accessibility:changed'

/** Synchronous, like THEME_SYNC_CHANNEL and for the same reason: `data-contrast` has to be on
 *  <html> before the first paint, or a user who asked for increased contrast gets one frame of
 *  faint borders on every launch. See that channel's comment for why no async read will do. */
export const ACCESSIBILITY_SYNC_CHANNEL = 'accessibility:getSync'

/** Fire-and-forget (ipcRenderer.send), not invoke: a haptic belongs to the moment it is triggered
 *  in, and nothing waits on it. Main throttles and gates it — see main/haptics.ts. */
export const HAPTICS_PERFORM_CHANNEL = 'haptics:perform'

export interface AccessibilityStateMessage {
  /** The PREFERENCE, not a resolved value: unlike theme, 'system' is resolved by CSS
   *  (`@media (prefers-contrast: more)`) rather than by main, so there is nothing to resolve here.
   *  That keeps the OS side reactive with no listener and no Electron API whose macOS support
   *  varies. `data-contrast` is set to this string verbatim. */
  contrast: ContrastPreference
  /** Also the preference verbatim, for the same reason: global.css resolves 'system' through
   *  `@media (prefers-reduced-motion: reduce)`. Lands on <html> as `data-motion`. */
  motion: MotionPreference
  /** The Chromium zoom factor main has applied to every window. Carried here only so the Settings
   *  picker can show it — the renderer never applies it itself. */
  uiScale: number
}

export interface LayoutWindowExportRequest {
  requestId: string
  pixelRatio: number
  monochrome: boolean
}

export interface LayoutWindowExportResult {
  requestId: string
  /** Null when the stage wasn't ready to render (e.g. the window is mid-close). */
  dataUrl: string | null
}

export interface LayoutWindowFlushRequest {
  requestId: string
}

export interface LayoutWindowFlushAck {
  requestId: string
}

/** Renderer-facing API surface, exposed on window.api via contextBridge. */
export interface RendererApi {
  buildings: {
    list(): Promise<Building[]>
  }
  studios: {
    listByBuilding(buildingId: number): Promise<Studio[]>
    listCustom(): Promise<Studio[]>
    get(id: number): Promise<Studio | null>
    createCustom(name: string, folderId: number | null): Promise<Studio>
    createTemporary(): Promise<Studio>
    remove(id: number): Promise<void>
    removeMany(ids: number[]): Promise<void>
    exportToFile(studioIds: number[]): Promise<ExportStudiosResult>
    pickImportFile(): Promise<PickImportFileResult>
    importStudios(studios: ExportedStudio[]): Promise<ImportStudiosResult>
    moveToFolder(id: number, folderId: number | null): Promise<void>
    moveManyToFolder(ids: number[], folderId: number | null): Promise<void>
    reorder(ids: number[]): Promise<void>
    getDeleteImpact(id: number): Promise<StudioDeleteImpact>
    /** Saves the studio editor's whole inventory in ONE transaction. See
     *  SaveStudioInventoryInput for why this is a single call rather than the N the editor used
     *  to make. */
    saveInventory(input: SaveStudioInventoryInput): Promise<Studio>
  }
  mics: {
    listAvailableForStudio(
      studioId: number,
      setupId?: number | null,
      facultyReserveEnabledForSetup?: boolean
    ): Promise<Mic[]>
    listStudioMics(studioId: number): Promise<Mic[]>
    listFacultyReserve(): Promise<Mic[]>
    listPersonalPool(): Promise<Mic[]>
    listSetupGear(setupId: number): Promise<Mic[]>
    listAll(): Promise<Mic[]>
    listAllWithStudio(): Promise<MicWithStudio[]>
    upsert(input: MicUpsertInput): Promise<Mic>
    remove(id: number): Promise<void>
  }
  outboard: {
    listByStudio(studioId: number): Promise<OutboardGear[]>
    listAvailableForStudio(
      studioId: number,
      setupId?: number | null,
      facultyReserveEnabledForSetup?: boolean
    ): Promise<OutboardGear[]>
    listFacultyReserve(): Promise<OutboardGear[]>
    listPersonalOutboard(): Promise<OutboardGear[]>
    listSetupGear(setupId: number): Promise<OutboardGear[]>
    listAll(): Promise<OutboardGear[]>
    listAllWithStudio(): Promise<OutboardGearWithStudio[]>
    upsert(input: OutboardUpsertInput): Promise<OutboardGear>
    remove(id: number): Promise<void>
  }
  preamps: {
    listByStudio(studioId: number): Promise<Preamp[]>
    listAvailableForStudio(
      studioId: number,
      setupId?: number | null,
      facultyReserveEnabledForSetup?: boolean
    ): Promise<Preamp[]>
    listFacultyReservePreamps(): Promise<Preamp[]>
    listPersonalPreamps(): Promise<Preamp[]>
    listSetupGear(setupId: number): Promise<Preamp[]>
    listAll(): Promise<Preamp[]>
    listAllWithStudio(): Promise<PreampWithStudio[]>
    upsert(input: PreampUpsertInput): Promise<Preamp>
    remove(id: number): Promise<void>
  }
  studioLibrary: {
    /** Downloadable studios published on the companion site. */
    fetchIndex(): Promise<StudioLibraryIndexResult>
    /** Downloads the named packs and flattens them into one importable file. */
    fetchPacks(files: string[]): Promise<StudioLibraryPacksResult>
  }
  layoutFile: {
    getForStudio(studioId: number): Promise<RoomLayoutFile | null>
    importForStudio(studioId: number): Promise<RoomLayoutFile | null>
    pickFile(): Promise<PickedLayoutFile | null>
    commitPickedToStudio(studioId: number, sourcePath: string): Promise<RoomLayoutFile>
    commitPickedToSetup(setupId: number, sourcePath: string): Promise<SetupLayoutOverride>
    setBlankForSetup(setupId: number): Promise<SetupLayoutOverride>
    /** The setup's own layout (its file or blank sheet), or null when it uses the studio's. */
    getOverrideForSetup(setupId: number): Promise<SetupLayoutOverride | null>
    /** Drops the setup's own layout, so it goes back to the studio's. */
    clearOverrideForSetup(setupId: number): Promise<void>
    getEffectiveForSetup(setupId: number | null, studioId: number): Promise<EffectiveLayout>
    /** Fires whenever any studio's or setup's layout changes. Returns an unsubscribe function. */
    onChanged(callback: () => void): () => void
  }
  patchbay: {
    /** The studio's patchbay drawing and the jacks found on it, or null when it has none. */
    getForStudio(studioId: number): Promise<PatchbayWithPoints | null>
    /** The drawing alone, without detecting its jacks — for the Studio Setup card. */
    getFileForStudio(studioId: number): Promise<PatchbayFile | null>
    importForStudio(studioId: number): Promise<PatchbayFile | null>
    pickFile(): Promise<PickedPatchbayFile | null>
    commitPickedToStudio(studioId: number, sourcePath: string): Promise<PatchbayFile>
    /** Deletes the studio's drawing. Its setups' cables are kept, hidden until one is uploaded again. */
    removeForStudio(studioId: number): Promise<void>
    /** How many cables the studio's setups have drawn, and in how many setups. */
    cableUsageForStudio(studioId: number): Promise<{ setups: number; cables: number }>
    listCables(setupId: number): Promise<PatchbayCable[]>
    saveCables(setupId: number, cables: PatchbayCableDraft[]): Promise<SavePatchbayCablesResult>
    /** Fires whenever any studio's patchbay drawing changes. Returns an unsubscribe function. */
    onChanged(callback: () => void): () => void
  }
  spreadsheetImport: {
    pick(): Promise<PickedSpreadsheet | null>
    /** False when the save dialog was canceled. */
    saveTemplate(): Promise<boolean>
  }
  presets: {
    list(): Promise<ChannelPreset[]>
    getWithItems(id: number): Promise<ChannelPresetWithItems | null>
    create(input: ChannelPresetCreateInput): Promise<ChannelPreset>
    remove(id: number): Promise<void>
    removeMany(ids: number[]): Promise<void>
    rename(id: number, name: string, description: string | null): Promise<ChannelPreset>
    moveToFolder(id: number, folderId: number | null): Promise<void>
    reorder(ids: number[]): Promise<void>
  }
  presetFolders: {
    list(): Promise<Folder[]>
    create(name: string, parentFolderId: number | null): Promise<Folder>
    rename(id: number, name: string): Promise<void>
    getDeleteImpact(id: number): Promise<FolderDeleteImpact>
    deleteRecursive(id: number): Promise<void>
    deletePromoteContents(id: number): Promise<void>
  }
  setups: {
    list(studioId?: number): Promise<Setup[]>
    listByKind(filter: SetupsListFilter): Promise<Setup[]>
    getWithItems(id: number): Promise<SetupWithItems | null>
    create(
      studioId: number,
      name: string,
      sessionDate: string | null,
      folderId: number | null,
      engineer: string | null,
      artist: string | null,
      facultyReserveEnabled: boolean,
      sessionNotes?: string | null
    ): Promise<Setup>
    rename(
      id: number,
      name: string,
      sessionDate: string | null,
      engineer: string | null,
      artist: string | null,
      facultyReserveEnabled: boolean,
      sessionNotes: string | null
    ): Promise<void>
    saveItems(setupId: number, items: SetupItemInput[]): Promise<SetupItem[]>
    setOutboardColumnCount(setupId: number, count: number): Promise<void>
    setVisibleColumns(setupId: number, columns: SetupColumnKey[]): Promise<void>
    setColumnOrder(setupId: number, order: SetupColumnKey[]): Promise<void>
    setExportColumnOverrides(setupId: number, overrides: ExportColumnOverrides): Promise<void>
    setParkedBand(setupId: number, parked: ParkedBand | null): Promise<void>
    setLastEditorMode(id: number, mode: EditorMode): Promise<void>
    remove(id: number): Promise<void>
    removeMany(ids: number[]): Promise<void>
    exportToFile(setupIds: number[]): Promise<ExportSetupsResult>
    pickImportFile(): Promise<PickSetupImportFileResult>
    importSetups(setups: ExportedSetup[], targetStudioId: number): Promise<void>
    instantiateFromTemplate(templateId: number): Promise<Setup>
    saveAsTemplate(input: SaveAsTemplateInput): Promise<Setup>
    duplicate(input: DuplicateSetupInput): Promise<Setup>
    moveToFolder(id: number, folderId: number | null): Promise<void>
    moveManyToFolder(ids: number[], folderId: number | null): Promise<void>
    reorder(ids: number[]): Promise<void>
  }
  settings: {
    get(key: string): Promise<string | null>
    set(key: string, value: string): Promise<void>
  }
  theme: {
    /** SYNCHRONOUS, uniquely in this API. Read once at module scope in main.tsx so `data-theme` is
     *  on <html> before React paints — see THEME_SYNC_CHANNEL for why nothing async will do. */
    getSync(): ThemeStateMessage
    set(preference: ThemePreference): Promise<void>
    setStyle(style: ThemeStyleUpdate): Promise<void>
    /** Fires when the user changes the preference in ANY window, and when the OS appearance
     *  changes under a 'system' preference. Returns an unsubscribe. */
    onChanged(callback: (state: ThemeStateMessage) => void): () => void
  }
  accessibility: {
    /** SYNCHRONOUS, like theme.getSync and for the same pre-paint reason. */
    getSync(): AccessibilityStateMessage
    setContrast(preference: ContrastPreference): Promise<void>
    setMotion(preference: MotionPreference): Promise<void>
    setUiScale(factor: number): Promise<void>
    /** Fires when the user changes a preference in ANY window. Returns an unsubscribe. */
    onChanged(callback: (state: AccessibilityStateMessage) => void): () => void
  }
  haptics: {
    /** True on macOS, the only platform with trackpad haptics — whether the Settings toggle shows. */
    supported: boolean
    perform(pattern: HapticPattern): void
    getEnabled(): Promise<boolean>
    setEnabled(on: boolean): Promise<void>
  }
  app: {
    getVersion(): Promise<string>
    /** Main asks, just before quitting, for any unsaved editor state to be written. Returns an
     *  unsubscribe. The handler MUST ack, success or failure, or the quit waits out its timeout. */
    onFlushRequested(callback: (request: AppFlushRequest) => void): () => void
    sendFlushAck(ack: AppFlushAck): void
  }
  feedback: {
    submit(input: FeedbackSubmission): Promise<FeedbackSubmitResult>
  }
  berklee: {
    enable(): Promise<void>
    disable(): Promise<void>
    /** "Factory reset" for the Faculty Reserve mics editor — wipes and re-seeds faculty-reserve
     *  mics from the Berklee fixture. Outboard/preamps are untouched (no fixture data for them). */
    resetFacultyReserveMics(): Promise<void>
  }
  folders: {
    list(scope: FolderScope): Promise<Folder[]>
    create(name: string, parentFolderId: number | null, scope: FolderScope): Promise<Folder>
    rename(id: number, name: string): Promise<void>
    getDeleteImpact(id: number): Promise<FolderDeleteImpact>
    deleteRecursive(id: number): Promise<void>
    deletePromoteContents(id: number): Promise<void>
  }
  exportPdf: {
    exportSetup(input: ExportSetupPdfInput): Promise<ExportSetupPdfResult>
    exportChangeover(input: ExportChangeoverPdfInput): Promise<ExportSetupPdfResult>
  }
  exportSpreadsheet: {
    exportSetup(input: ExportSetupSpreadsheetInput): Promise<ExportSetupSpreadsheetResult>
  }
  menu: {
    /** Subscribes to native File-menu actions. Returns an unsubscribe function. */
    onAction(callback: (action: MenuAction) => void): () => void
  }
  roomLayoutBlocks: {
    listBySetup(setupId: number): Promise<RoomLayoutBlock[]>
    saveForSetup(setupId: number, blocks: RoomLayoutBlockInput[]): Promise<SaveLayoutBlocksResult>
  }
  /** The standalone Layout Mode window — see main/layoutWindow.ts. `open`/`focus`/`getState` and
   *  `requestExportImage` are called from the MAIN window; the four `on*` subscriptions are only
   *  ever wired up inside the standalone window itself (LayoutWindowApp.tsx). Both live on the
   *  same api object since preload is one shared bundle — each window just uses the half it needs. */
  layoutWindow: {
    /** Opens the standalone window for this setup, or focuses + retargets it if one is already
     *  open. Resolves once the window exists (not once it's finished loading). */
    open(setupId: number, studioId: number): Promise<void>
    focus(): Promise<void>
    getState(): Promise<LayoutWindowState>
    /** Main-window side of the export relay: asks the standalone window (if one is open for
     *  `setupId`) to render its current canvas and return the PNG data URL. Resolves null if no
     *  window is open for that setup, or if it doesn't respond within the relay's timeout. */
    requestExportImage(setupId: number, pixelRatio: number, monochrome: boolean): Promise<string | null>
    /** Standalone-window side: pushed whenever openForSetupId changes (open/retarget/close). */
    onStateChanged(callback: (state: LayoutWindowState) => void): () => void
    onExportImageRequested(callback: (request: LayoutWindowExportRequest) => void): () => void
    onFlushRequested(callback: (request: LayoutWindowFlushRequest) => void): () => void
    /** Standalone-window side: replies to an export-image request with the rendered PNG (or null
     *  if the stage wasn't ready). Fire-and-forget — main correlates by requestId. */
    sendExportImageResult(result: LayoutWindowExportResult): void
    /** Standalone-window side: acks a flush-before-close request once autosave has settled. */
    sendFlushAck(ack: LayoutWindowFlushAck): void
  }
  palette: {
    listVisible(): Promise<PaletteItem[]>
    listAll(): Promise<PaletteItem[]>
    createCustom(input: PaletteItemCreateInput): Promise<PaletteItem>
    update(id: number, patch: PaletteItemUpdateInput): Promise<PaletteItem>
    removeCustom(id: number): Promise<void>
    reorder(ids: number[]): Promise<void>
    /** Rewrites the category on every item currently in `oldName` (renaming onto an existing
     *  category name merges the two groups). */
    renameCategory(oldName: string, newName: string): Promise<void>
    /** Removes a whole category: hard-deletes its custom items, soft-hides its built-in items
     *  (recoverable from the editor's Hidden list). */
    deleteCategory(category: string): Promise<void>
    /** Discards every customization and re-seeds the shipped palette. Returns the fresh list. */
    resetToDefaults(): Promise<PaletteItem[]>
  }
}
