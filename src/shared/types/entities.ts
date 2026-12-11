export interface Building {
  id: number
  name: string
  createdAt: string
}

export interface Studio {
  id: number
  buildingId: number | null
  folderId: number | null
  name: string
  isTemporary: boolean
  sortOrder: number
  createdAt: string
}

export interface RoomLayoutFile {
  id: number
  studioId: number
  filePath: string
  originalName: string | null
  /** PDF-only — the page size in points from pdfjs. Null for image layouts and for PDFs whose
   *  dimensions failed to parse; the live canvas measures its own rendered size regardless. */
  pageWidthPt: number | null
  pageHeightPt: number | null
  importedAt: string
  /** True only for an image layout migration 045 could not measure (missing file, or an SVG with
   *  no absolute size): its room stays in the image's own pixels, as every image layout used to,
   *  because the blocks on it were never rescaled. Everything else — every upload since — gets a
   *  Letter-page room (normalizedLayoutSize). */
  legacyPixelUnits: boolean
}

/** A single setup's own layout override — either a blank sheet or its own imported file, taking
 *  priority over the studio's shared RoomLayoutFile. See effectiveLayoutRepo.ts for resolution. */
export interface SetupLayoutOverride {
  id: number
  setupId: number
  kind: 'blank' | 'file'
  filePath: string | null
  originalName: string | null
  pageWidthPt: number | null
  pageHeightPt: number | null
  importedAt: string
  /** True only for an image layout migration 045 could not measure (missing file, or an SVG with
   *  no absolute size): its room stays in the image's own pixels, as every image layout used to,
   *  because the blocks on it were never rescaled. Everything else — every upload since — gets a
   *  Letter-page room (normalizedLayoutSize). */
  legacyPixelUnits: boolean
}

/** What Layout Mode should actually render for a setup, after resolving the per-setup override
 *  (if any) against the studio's shared layout file. Null means neither exists — gate the user. */
export type EffectiveLayout =
  | { kind: 'blank' }
  | {
      kind: 'file'
      filePath: string
      originalName: string | null
      pageWidthPt: number | null
      pageHeightPt: number | null
      legacyPixelUnits: boolean
    }
  | null

export type MicPoolType = 'studio' | 'building' | 'faculty_reserve' | 'personal' | 'setup'
export type OutboardPoolType = 'studio' | 'building' | 'faculty_reserve' | 'personal' | 'setup'

export interface Mic {
  id: number
  poolType: MicPoolType
  studioId: number | null
  buildingId: number | null
  setupId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  notes: string | null
  quantity: number
  sortOrder: number
}

export interface OutboardGear {
  id: number
  poolType: OutboardPoolType
  studioId: number | null
  buildingId: number | null
  setupId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  notes: string | null
  quantity: number
  sortOrder: number
}

/** Console-less studios' standalone preamps — full 5-pool system matching mics/outboard exactly
 *  (studio locker, session-scoped borrowed gear, building office stock, personal gear, and
 *  Berklee-only faculty reserve). `channels` plays the same role `quantity` plays for
 *  mics/outboard: how many times this exact unit can be picked across a setup's rows before
 *  it's "full". */
export type PreampPoolType = 'studio' | 'building' | 'faculty_reserve' | 'personal' | 'setup'

export interface Preamp {
  id: number
  poolType: PreampPoolType
  studioId: number | null
  buildingId: number | null
  setupId: number | null
  name: string
  manufacturer: string | null
  category: string | null
  notes: string | null
  channels: number
  sortOrder: number
}

/** Used by the "copy gear from other studios" picker so items can be grouped/labeled by origin. */
export interface MicWithStudio extends Mic {
  studioName: string
}

export interface OutboardGearWithStudio extends OutboardGear {
  studioName: string
}

export interface PreampWithStudio extends Preamp {
  studioName: string
}

export const APP_SETTINGS_KEYS = {
  defaultEngineerName: 'default_engineer_name',
  /** 'continuous' | 'pagePerBand'. Remembered band layout from the PDF and spreadsheet export
   *  dialogs, shown only for a sheet with bands. Absent → continuous. */
  bandExportLayout: 'band_export_layout',
  /** '1' | '0'. Whether exports of a sheet with bands mark what changed from the band before.
   *  Absent → on. */
  markBandChanges: 'mark_band_changes',
  showBandChanges: 'show_band_changes',
  /** Remembered parts of the PDF export, as a comma list ("sheet,layout,patchbay"). Read through
   *  parsePdfExportParts, which also understands the 'both' | 'sheet' | 'layout' it used to hold. */
  defaultPdfExportInclude: 'default_pdf_export_include',
  /** '1' | '0'. Remembered "Colored rows" choice from the Export Options modal — a general
   *  preference, not something to re-toggle on every export. Absent → off. */
  defaultPdfExportColoredRows: 'default_pdf_export_colored_rows',
  /** '1' | '0'. Remembered "Room layout" choice from the spreadsheet export modal. Absent → OFF,
   *  so the existing two-keystroke export produces the same file it always did for anyone who
   *  never touches the toggle. */
  defaultSpreadsheetExportLayout: 'default_spreadsheet_export_layout',
  /** '1' | '0'. Remembered "Patchbay" choice from the spreadsheet export modal. Absent → off, for
   *  the same reason as defaultSpreadsheetExportLayout. */
  defaultSpreadsheetExportPatchbay: 'default_spreadsheet_export_patchbay',
  /** ThemePreference: 'light' | 'dark' | 'system'. Absent → 'system', but migration 039 writes an
   *  explicit 'dark' into every database that predates it, so absence only ever means "fresh
   *  profile" — see parseThemePreference. */
  theme: 'theme',
  /** AccentColor ('blue' …). Absent/garbage → 'blue'. See parseAccentColor. */
  accentColor: 'accent_color',
  /** CornerStyle: 'sharp' | 'soft' | 'round'. Absent/garbage → 'soft'. */
  cornerStyle: 'corner_style',
  /** SurfaceTint: 'neutral' | 'warm' | 'cool' | 'custom', one per mode. Absent/garbage → 'neutral'. */
  surfaceTintDark: 'surface_tint_dark',
  surfaceTintLight: 'surface_tint_light',
  /** Integer string 0-359, the custom tint's hue, per mode. Absent/garbage → 220. See parseTintHue. */
  surfaceTintHueDark: 'surface_tint_hue_dark',
  surfaceTintHueLight: 'surface_tint_hue_light',
  /** Integer string 0-100, the custom tint's strength, per mode. Absent/garbage → 60. */
  surfaceTintStrengthDark: 'surface_tint_strength_dark',
  surfaceTintStrengthLight: 'surface_tint_strength_light',
  berkleeFeaturesEnabled: 'berklee_features_enabled',
  /** '1' | '0'. Set to '1' when the first-run prompt pre-loads Berklee, so the home screen shows a
   *  one-time "Berklee studios are loaded" hint; '0' once dismissed or a setup is created. */
  berkleeHomeHintPending: 'berklee_home_hint_pending',
  /** JSON array of SetupColumnKey — the columns a newly created setup starts with. Absent → all. */
  defaultVisibleColumns: 'default_visible_columns',
  /** JSON array of SetupColumnKey (all of them, hidden included) — the left-to-right column order a
   *  newly created setup starts with. Absent → canonical order. */
  defaultColumnOrder: 'default_column_order',
  /** PdfGridStyle: 'none' | 'full' | 'rows' | 'outer'. Absent/garbage → 'full'. */
  pdfGridStyle: 'pdf_grid_style',
  /** '1' | '0'. Absent → off. */
  pdfZebraStripes: 'pdf_zebra_stripes',
  /** '1' | '0'. Absent → off. */
  pdfHeaderShaded: 'pdf_header_shaded',
  /** Hex string '#rrggbb', or absent/blank → no accent tint anywhere in the export. */
  pdfAccentColor: 'pdf_accent_color',
  /** PdfDateFormat: 'us' | 'us-long' | 'iso' | 'eu'. Absent/garbage → 'us'. */
  pdfDateFormat: 'pdf_date_format',
  /** JSON object { [keybindActionId]: comboString } — only entries that differ from
   *  KEYBIND_ACTIONS' defaults are stored. Absent/garbage → {} (every action at its default). */
  keybindOverrides: 'keybind_overrides',
  /** HomeLayout: 'blocks' | 'tree' | 'twoPane' | 'miller' — home screen presentation. Absent/garbage → 'blocks'. */
  homeLayout: 'home_layout',
  /** EditorToolbarLayout: 'rail' | 'header' — how the Setup Editor lays out its toolbar. Absent/garbage → 'rail'. */
  editorToolbarLayout: 'editor_toolbar_layout',
  /** Last app version (from app.getVersion()) the user has seen the "What's New" changelog for.
   *  Absent → fresh install; the current version is recorded silently without showing the modal. */
  lastSeenVersion: 'last_seen_version',
  /** JSON {x, y, width, height} for the main window. Read/written entirely main-process-side (see
   *  windowBounds.ts) — never through the renderer settings IPC. Absent → today's fixed 1400x900. */
  mainWindowBounds: 'main_window_bounds',
  /** Same shape as mainWindowBounds, for the standalone Layout Mode window (see layoutWindow.ts). */
  layoutWindowBounds: 'layout_window_bounds',
  /** Number string, 0-1 — the left pane's share of Split View's width (see SplitDivider.tsx).
   *  Absent/unparsable/out-of-clamp-range → 0.5. */
  splitViewRatio: 'split_view_ratio',
  /** ContrastPreference: 'system' | 'more' | 'standard' — how strongly UI boundaries are drawn.
   *  Absent/garbage → 'system'. See parseContrastPreference; no backfill needed, since there is no
   *  older default to preserve. */
  contrastPreference: 'contrast_preference',
  /** MotionPreference: 'system' | 'reduce' | 'full'. Absent/garbage → 'system'. See
   *  parseMotionPreference. */
  motionPreference: 'motion_preference',
  /** Number string — a Chromium zoom factor, one of UI_SCALES' steps (0.8 … 2).
   *  Absent/unparsable → '1'; anything off-step snaps to the nearest. See parseUiScale. */
  uiScale: 'ui_scale',
  /** '1' | '0' — trackpad haptic feedback on snaps and detents (see main/haptics.ts). Absent → on. */
  trackpadHaptics: 'trackpad_haptics',
  /** '1' | '0' — Layout Mode's Snap checkbox: whether drags snap to other blocks. Absent → on. */
  layoutSnapping: 'layout_snapping',
  /** JSON { tool, color, size } — the markup toolbar's last choices. Absent/garbage → pen, red, medium. */
  markupPrefs: 'markup_prefs',
  /** JSON { color, sag, plugStyle } — Patchbay Mode's last cable choices and plug style.
   *  Absent/garbage → red, 0.35, rings. */
  patchbayPrefs: 'patchbay_prefs',
  /** JSON array of { id, name, markdown }: saved session notes templates, in name order.
   *  Absent/garbage → none. See sessionNoteTemplatesStore. */
  sessionNoteTemplates: 'session_note_templates'
} as const
