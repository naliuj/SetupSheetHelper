import { useEffect, useRef, useState, type ReactNode } from 'react'
import type Konva from 'konva'
import {
  Cable,
  CalendarDays,
  Check,
  Download,
  ExternalLink,
  FileText,
  Home,
  Keyboard,
  LayoutDashboard,
  Mic,
  Settings,
  SlidersHorizontal,
  Table2,
  User
} from 'lucide-react'
import SessionNotesModal from './SessionNotesModal'
import { sessionNotesEditorRef } from './NotesEditor'
import { APP_SETTINGS_KEYS } from '@shared/types/entities'
import type { BandExportLayout, MenuAction, PatchbayExportImage, PdfExportParts } from '@shared/types/ipc'
import { parsePdfExportParts, serializePdfExportParts } from '@shared/constants/pdfLayout'
import { usePdfLayoutPrefsStore } from '@renderer/state/pdfLayoutPrefsStore'
import {
  KEYBIND_ACTIONS,
  MARKUP_TOOL_KEYBINDS,
  formatCombo,
  markupToolActionId,
  normalizeKeyEvent
} from '@shared/constants/keybindActions'
import { useSetupStoreApi, useSetupStoreState } from '@renderer/state/setupStoreContext'
import { useLayoutStoreApi, useLayoutStoreState } from '@renderer/state/layoutStoreContext'
import { usePatchbayStoreApi, usePatchbayStoreState } from '@renderer/state/patchbayStoreContext'
import { useToastStore } from '@renderer/state/toastStore'
import { useKeybindPrefsStore } from '@renderer/state/keybindPrefsStore'
import { useMarkupPrefsStore } from '@renderer/state/markupPrefsStore'
import { useSnapPrefsStore } from '@renderer/state/snapPrefsStore'
import { useNavigationStore, type EditorMode } from '@renderer/state/navigationStore'
import { useLayoutWindowStore } from '@renderer/state/layoutWindowStore'
import { blurActiveElement } from '@renderer/state/flushRegistry'
import Icon from '@renderer/components/Icon'
import SaveAsTemplateModal from './SaveAsTemplateModal'
import ExportOptionsModal, { type ExportOptions } from './ExportOptionsModal'
import { captureLayoutImage, type LayoutCaptureResult } from './captureLayoutImage'
import SpreadsheetExportModal from './SpreadsheetExportModal'
import { renderPatchbayImage, type PatchbayImageResult } from './patchbay/renderPatchbayImage'
import type { SetupColumnKey } from '@shared/constants/setupColumns'
import { nextModeWithContent } from '@shared/utils/nextModeWithContent'
import OpenAlongsideModal from './OpenAlongsideModal'
import { useBufferedField } from './table/useBufferedField'
import { GENERIC_INSTRUMENT_TYPE } from './table/tableConstants'
import { useSlideIndicator } from '@renderer/hooks/useSlideIndicator'
import { useMenuKeyboard } from '@renderer/hooks/useMenuKeyboard'
import { useEditorToolbarStore } from '@renderer/state/editorToolbarStore'

/** Layout-scope keybinds that also drive Patchbay Mode's canvas. */
const PATCHBAY_VIEW_ACTIONS = new Set(['zoom-in', 'zoom-out', 'reset-view'])

interface Props {
  stageRef: React.RefObject<Konva.Stage | null>
  mode: EditorMode
  onToggleMode: (mode: EditorMode) => void
  onOpenSettings: () => void
  /** True while this exact setup's layout is open in the standalone Layout Mode window — see
   *  layoutWindowStore.ts. Grays out the local Layout Mode toggle (there's nothing to switch to
   *  locally) and changes what the pop-out button does (focus the existing window vs. open one). */
  layoutPoppedOut: boolean
  /** False when this toolbar belongs to Split View's inactive pane — gates the two dispatch
   *  effects below (native menu clicks, keydown) so undo/redo/delete/duplicate/etc. only ever
   *  affect whichever pane the user last interacted with. Defaults to true so every caller
   *  outside Split View is unaffected. */
  paneActive?: boolean
  /** The mode's content, laid out to the right of the rail and under the top bar. */
  children?: ReactNode
}

export default function SetupToolbar({
  stageRef,
  mode,
  onToggleMode,
  onOpenSettings,
  layoutPoppedOut,
  paneActive = true,
  children
}: Props): JSX.Element {
  const headerLayout = useEditorToolbarStore((s) => s.layout) === 'header'
  const modeSwitch = useSlideIndicator<HTMLDivElement>(
    headerLayout ? ':scope > .mode-tab[aria-pressed="true"]' : ':scope > .rail-btn[aria-pressed="true"]'
  )
  const setupStoreApi = useSetupStoreApi()
  const layoutStoreApi = useLayoutStoreApi()
  const patchbayStoreApi = usePatchbayStoreApi()
  const setupId = useSetupStoreState((s) => s.setupId)
  const studioId = useSetupStoreState((s) => s.studioId)
  const name = useSetupStoreState((s) => s.name)
  const sessionDate = useSetupStoreState((s) => s.sessionDate)
  const engineer = useSetupStoreState((s) => s.engineer)
  const artist = useSetupStoreState((s) => s.artist)
  const sessionNotes = useSetupStoreState((s) => s.sessionNotes)
  const setName = useSetupStoreState((s) => s.setName)
  const setSessionDate = useSetupStoreState((s) => s.setSessionDate)
  const setEngineer = useSetupStoreState((s) => s.setEngineer)
  const setArtist = useSetupStoreState((s) => s.setArtist)
  const setSessionNotes = useSetupStoreState((s) => s.setSessionNotes)
  const save = useSetupStoreState((s) => s.save)
  const isDirty = useSetupStoreState((s) => s.isDirty)
  const isSaving = useSetupStoreState((s) => s.isSaving)
  const saveError = useSetupStoreState((s) => s.saveError)
  const layoutSaveError = useLayoutStoreState((s) => s.saveError)
  const patchbaySaveError = usePatchbayStoreState((s) => s.saveError)
  const anySaveError = saveError ?? layoutSaveError ?? patchbaySaveError
  const addItem = useSetupStoreState((s) => s.addItem)
  const selectedItemIds = useSetupStoreState((s) => s.selectedItemIds)
  const removeItems = useSetupStoreState((s) => s.removeItems)
  const duplicateItems = useSetupStoreState((s) => s.duplicateItems)
  const clearSelection = useSetupStoreState((s) => s.clearSelection)
  const focusNumbering = useSetupStoreState((s) => s.focusNumbering)
  const selectedBlockIds = useLayoutStoreState((s) => s.selectedBlockIds)
  const removeBlocks = useLayoutStoreState((s) => s.removeBlocks)
  const duplicateBlocks = useLayoutStoreState((s) => s.duplicateBlocks)
  const selectBlock = useLayoutStoreState((s) => s.selectBlock)

  const [exporting, setExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState<string | null>(null)
  const [templateModalOpen, setTemplateModalOpen] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [spreadsheetModalOpen, setSpreadsheetModalOpen] = useState(false)
  const [defaultExportParts, setDefaultExportParts] = useState<PdfExportParts>(() => parsePdfExportParts(null))
  const [defaultExportColoredRows, setDefaultExportColoredRows] = useState(false)
  const [exportHasLayout, setExportHasLayout] = useState(false)
  const [exportHasPatchbay, setExportHasPatchbay] = useState(false)
  // Remembered "Room layout" choice for the SPREADSHEET export specifically. Defaults off, so the
  // existing Cmd+Shift+E -> Enter flow produces byte-identical output for anyone who never touches
  // the toggle; the choice is then remembered, matching defaultPdfExportColoredRows.
  const [defaultSpreadsheetLayout, setDefaultSpreadsheetLayout] = useState(false)
  const [defaultSpreadsheetPatchbay, setDefaultSpreadsheetPatchbay] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [splitPickerOpen, setSplitPickerOpen] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const exportMenu = useMenuKeyboard(exportMenuOpen, () => setExportMenuOpen(false))

  // Close the Export menu on an outside click.
  useEffect(() => {
    if (!exportMenuOpen) return
    function onDown(e: MouseEvent): void {
      if (exportMenu.ref.current && !exportMenu.ref.current.contains(e.target as Node)) setExportMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [exportMenuOpen, exportMenu.ref])

  function pickExport(action: () => void): void {
    setExportMenuOpen(false)
    action()
  }

  const resolveKeybind = useKeybindPrefsStore((s) => s.resolve)
  const goToSettings = useNavigationStore((s) => s.goToSettings)
  const goToHome = useNavigationStore((s) => s.goToHome)
  const openSplitView = useNavigationStore((s) => s.openSplitView)
  // This toolbar renders inside BOTH Split View panes once split (see SetupEditorPane.tsx), so
  // the "Split View" button below is disabled rather than hidden while already split — v1
  // doesn't support splitting from within an already-split pane, or combining split view with
  // the dual-monitor pop-out.
  const splitActive = useNavigationStore((s) => s.splitSetupId != null)

  const nameField = useBufferedField(name, setName)
  const sessionDateField = useBufferedField(sessionDate ?? '', (v) => setSessionDate(v || null))
  const engineerField = useBufferedField(engineer ?? '', (v) => setEngineer(v || null))
  const artistField = useBufferedField(artist ?? '', (v) => setArtist(v || null))

  // Transient "✓ Saved" confirmation: today Saving… / Unsaved changes just vanish on success with
  // no positive confirmation autosave landed. Fires on the isSaving true->false edge (only when
  // the save actually succeeded, i.e. nothing re-dirtied it in the meantime), then self-clears.
  const [justSaved, setJustSaved] = useState(false)
  const wasSavingRef = useRef(false)
  useEffect(() => {
    if (wasSavingRef.current && !isSaving && !isDirty) {
      setJustSaved(true)
      const timer = setTimeout(() => setJustSaved(false), 2000)
      wasSavingRef.current = isSaving
      return () => clearTimeout(timer)
    }
    wasSavingRef.current = isSaving
  }, [isSaving, isDirty])
  // A fresh edit while the "Saved" confirmation is still showing should replace it with "Unsaved
  // changes" immediately, rather than showing both at once for the rest of the 2s window.
  useEffect(() => {
    if (isDirty) setJustSaved(false)
  }, [isDirty])

  async function handleSave(): Promise<void> {
    // Commit a focused cell's buffered text first — otherwise Cmd+S saves without it.
    blurActiveElement()
    await save()
  }

  /** Whether the studio has a patchbay drawing, which decides whether the export dialogs offer it.
   *  The drawing's jacks are cached once Patchbay Mode has read them, so this is a cheap call. */
  async function studioHasPatchbay(): Promise<boolean> {
    return studioId ? (await window.api.patchbay.getForStudio(studioId)) != null : false
  }

  // Grays out the mode buttons with nothing to show. Layout's flag is live because its canvas
  // stays mounted; Patchbay's canvas mounts only once visited, so it's checked here.
  const layoutMissing = useLayoutStoreState((s) => s.layoutMissing)
  const [patchbayMissing, setPatchbayMissing] = useState(false)
  useEffect(() => {
    let cancelled = false
    // The file lookup alone: getForStudio would also run jack detection on an uncached drawing.
    const check = (): void => {
      if (!studioId) return setPatchbayMissing(true)
      void window.api.patchbay.getFileForStudio(studioId).then((file) => !cancelled && setPatchbayMissing(!file))
    }
    check()
    const unsubscribe = window.api.patchbay.onChanged(check)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [studioId])

  /** Flattens this setup's patchbay for an export, first saving any cable edit still waiting on
   *  autosave — the picture is drawn from the database, not from the editor's canvas. */
  async function capturePatchbay(currentSetupId: number, monochrome: boolean): Promise<PatchbayImageResult> {
    const patchbayState = patchbayStoreApi.getState()
    if (patchbayState.isDirty) await patchbayState.save()
    return renderPatchbayImage({ studioId, setupId: currentSetupId, monochrome })
  }

  async function handleExport(): Promise<void> {
    // Commit a focused cell's buffered text first, as Save does, rather than relying on the
    // dialog taking focus to do it.
    blurActiveElement()
    setExportMessage(null)
    const [remembered, rememberedColoredRows, effective, hasPatchbay] = await Promise.all([
      window.api.settings.get(APP_SETTINGS_KEYS.defaultPdfExportInclude),
      window.api.settings.get(APP_SETTINGS_KEYS.defaultPdfExportColoredRows),
      studioId ? window.api.layoutFile.getEffectiveForSetup(setupId, studioId) : Promise.resolve(null),
      studioHasPatchbay()
    ])
    setDefaultExportParts(parsePdfExportParts(remembered))
    setDefaultExportColoredRows(rememberedColoredRows === '1')
    setExportHasLayout(!!effective)
    setExportHasPatchbay(hasPatchbay)
    setExportModalOpen(true)
  }

  async function performExport({
    parts,
    coloredRows,
    orientation,
    density,
    includeColumns,
    bandLayout
  }: ExportOptions): Promise<void> {
    setExporting(true)
    setExportMessage(null)
    try {
      await save()
      await layoutStoreApi.getState().save()
      const currentSetupId = setupStoreApi.getState().setupId
      if (!currentSetupId) return

      // Skipped entirely for a sheet-only export — no need to pay for flattening the canvas.
      let dataUrl: string | null = null
      let layoutUnreachable = false
      if (parts.layout) {
        const capture = await captureLayoutImage({
          setupId: currentSetupId,
          studioId,
          stage: stageRef.current,
          monochrome: !coloredRows,
          deselect: () => {
            // A note still being typed is written first, so the export has it.
            layoutStoreApi.getState().commitNoteEdit()
            layoutStoreApi.getState().selectBlock(null)
          }
        })
        if (capture.status === 'ok') dataUrl = capture.dataUrl
        layoutUnreachable = capture.status === 'unreachable'
      }

      // Drawn with the same Colored choice as the layout: off grays the drawing and its cables.
      let patchbayImage: PatchbayExportImage | null = null
      if (parts.patchbay) {
        const patchbay = await capturePatchbay(currentSetupId, !coloredRows)
        if (patchbay.status === 'ok') {
          patchbayImage = { dataUrl: patchbay.dataUrl, roomWidth: patchbay.roomWidth, roomHeight: patchbay.roomHeight }
        }
      }
      const patchbayMissing = parts.patchbay && !patchbayImage

      // Without the setup sheet, a part that couldn't be had may leave nothing at all to write.
      if (!parts.sheet && !dataUrl && !patchbayImage) {
        setExportMessage(
          layoutUnreachable
            ? "Couldn't reach the Layout window to capture the room layout — bring it to the front and try again."
            : parts.layout && parts.patchbay
              ? 'This studio has no room layout or patchbay drawing yet — nothing to export.'
              : parts.layout
                ? 'This studio has no room layout assigned yet — nothing to export.'
                : 'This studio has no patchbay drawing yet — nothing to export.'
        )
        return
      }

      const result = await window.api.exportPdf.exportSetup({
        setupId: currentSetupId,
        layoutImageDataUrl: dataUrl,
        parts,
        patchbayImage,
        coloredRows,
        orientation,
        density,
        includeColumns,
        bandLayout,
        // The dialog saves its checkbox to prefs before calling onExport.
        markBandChanges: usePdfLayoutPrefsStore.getState().markBandChanges
      })
      if (result.canceled) {
        setExportMessage(null)
      } else {
        const skipped: string[] = []
        if (layoutUnreachable) skipped.push("the room layout page was skipped (couldn't reach the Layout window)")
        if (patchbayMissing) skipped.push('the patchbay pages were skipped (this studio has no patchbay drawing)')
        setExportMessage(`Exported to ${result.filePath}${skipped.length > 0 ? ` — ${skipped.join('; ')}.` : ''}`)
      }
      if (!result.canceled) {
        // A part the dialog didn't offer (no layout, or no patchbay drawing, in this studio) keeps
        // its remembered choice rather than being saved as off, so it is back on next time in a
        // studio that has one.
        const remembered: PdfExportParts = {
          sheet: parts.sheet,
          layout: exportHasLayout ? parts.layout : defaultExportParts.layout,
          patchbay: exportHasPatchbay ? parts.patchbay : defaultExportParts.patchbay
        }
        await window.api.settings.set(APP_SETTINGS_KEYS.defaultPdfExportInclude, serializePdfExportParts(remembered))
        await window.api.settings.set(APP_SETTINGS_KEYS.defaultPdfExportColoredRows, coloredRows ? '1' : '0')
      }
    } catch (err) {
      setExportMessage(`Export failed — ${err instanceof Error ? err.message : 'please try again.'}`)
    } finally {
      setExporting(false)
    }
  }

  // The spreadsheet's only per-export decision is which columns go in the file, so it gets its
  // own small dialog (SpreadsheetExportModal) rather than PDF export's full options modal —
  // Export is autofocused there so Cmd/Ctrl+Shift+E → Enter stays a two-keystroke export.
  async function handleExportSpreadsheet(): Promise<void> {
    blurActiveElement() // see handleExport
    setExportMessage(null)
    const setupId = setupStoreApi.getState().setupId
    if (!setupId) return
    const [remembered, rememberedPatchbay, effective, hasPatchbay] = await Promise.all([
      window.api.settings.get(APP_SETTINGS_KEYS.defaultSpreadsheetExportLayout),
      window.api.settings.get(APP_SETTINGS_KEYS.defaultSpreadsheetExportPatchbay),
      studioId ? window.api.layoutFile.getEffectiveForSetup(setupId, studioId) : Promise.resolve(null),
      studioHasPatchbay()
    ])
    setDefaultSpreadsheetLayout(remembered === '1')
    setDefaultSpreadsheetPatchbay(rememberedPatchbay === '1')
    setExportHasLayout(!!effective)
    setExportHasPatchbay(hasPatchbay)
    setSpreadsheetModalOpen(true)
  }

  // Runs once the dialog above resolves the column list. Shares the toolbar's
  // exporting/exportMessage state with the PDF export.
  async function performSpreadsheetExport(
    includeColumns: SetupColumnKey[],
    includeLayout: boolean,
    includePatchbay: boolean,
    bandLayout?: BandExportLayout
  ): Promise<void> {
    setExporting(true)
    setExportMessage(null)
    try {
      await save()
      await layoutStoreApi.getState().save()
      const currentSetupId = setupStoreApi.getState().setupId
      if (!currentSetupId) return

      // Deliberately NOT the PDF's abort-on-failure. A PDF can be layout-only, so a failed capture
      // there means there is nothing to write at all. The spreadsheet always has its data sheet,
      // so throwing away a good export over an optional extra sheet would be the wrong trade —
      // skip the sheet, finish the export, and say so.
      let capture: LayoutCaptureResult = { status: 'none' }
      if (includeLayout) {
        capture = await captureLayoutImage({
          setupId: currentSetupId,
          studioId,
          stage: stageRef.current,
          monochrome: false,
          deselect: () => {
            // A note still being typed is written first, so the export has it.
            layoutStoreApi.getState().commitNoteEdit()
            layoutStoreApi.getState().selectBlock(null)
          }
        })
      }

      // Same trade for the patchbay sheet, down to a render that fails outright: the data sheet
      // still goes out, and the message says what was left off. Always in color, like the layout.
      let patchbay: PatchbayImageResult | 'failed' = { status: 'none' }
      if (includePatchbay) {
        try {
          patchbay = await capturePatchbay(currentSetupId, false)
        } catch (err) {
          console.error('[spreadsheet] skipping the patchbay sheet:', err)
          patchbay = 'failed'
        }
      }

      const result = await window.api.exportSpreadsheet.exportSetup({
        setupId: currentSetupId,
        includeColumns,
        layoutImageDataUrl: capture.status === 'ok' ? capture.dataUrl : null,
        patchbayImage:
          patchbay !== 'failed' && patchbay.status === 'ok'
            ? { dataUrl: patchbay.dataUrl, roomWidth: patchbay.roomWidth, roomHeight: patchbay.roomHeight }
            : null,
        bandLayout,
        markBandChanges: usePdfLayoutPrefsStore.getState().markBandChanges
      })
      if (!result.canceled) {
        await window.api.settings.set(
          APP_SETTINGS_KEYS.defaultSpreadsheetExportLayout,
          includeLayout ? '1' : '0'
        )
        await window.api.settings.set(
          APP_SETTINGS_KEYS.defaultSpreadsheetExportPatchbay,
          includePatchbay ? '1' : '0'
        )
        const skipped: string[] = []
        if (includeLayout && capture.status === 'unreachable') {
          skipped.push("the room layout sheet was skipped (couldn't reach the Layout window)")
        } else if (includeLayout && capture.status === 'none') {
          skipped.push('this setup has no room layout, so that sheet was skipped')
        }
        if (patchbay === 'failed') {
          skipped.push("the patchbay sheet was skipped (couldn't draw the patchbay)")
        } else if (includePatchbay && patchbay.status === 'none') {
          skipped.push('this studio has no patchbay drawing, so that sheet was skipped')
        }
        setExportMessage(`Exported to ${result.filePath}${skipped.length > 0 ? ` — ${skipped.join('; ')}.` : ''}`)
      }
    } catch (err) {
      setExportMessage(`Export failed — ${err instanceof Error ? err.message : 'please try again.'}`)
    } finally {
      setExporting(false)
    }
  }

  async function handleSaveAsTemplate(templateName: string, folderId: number | null): Promise<void> {
    await save()
    const setupId = setupStoreApi.getState().setupId
    if (!setupId) return
    await window.api.setups.saveAsTemplate({ setupId, name: templateName, folderId })
  }

  // Cmd/Ctrl+Z(+Shift) is claimed by our own Undo/Redo menu items (see below), so a focused
  // text field no longer gets native in-field text undo for free the way it would under
  // Electron's `role: 'undo'` — replicate it explicitly via execCommand before falling back
  // to the app-level history, so an in-progress edit still undoes character-by-character.
  function handleUndoRedo(direction: 'undo' | 'redo'): void {
    const active = document.activeElement
    const isTextEditable =
      active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || (active as HTMLElement)?.isContentEditable
    if (isTextEditable) {
      // The session notes editor keeps its own history, which execCommand doesn't reach.
      const notesEditor = sessionNotesEditorRef.current
      if (notesEditor && (active as HTMLElement).closest('.session-notes-editor')) notesEditor.commands[direction]()
      else document.execCommand(direction)
      return
    }
    // A history step can bring back rows the toast would re-insert a second time.
    useToastStore.getState().dismiss()
    if (mode === 'table') {
      setupStoreApi.temporal.getState()[direction]()
      setupStoreApi.setState({ isDirty: true })
    } else if (mode === 'patchbay') {
      patchbayStoreApi.temporal.getState()[direction]()
      patchbayStoreApi.setState({ isDirty: true })
    } else {
      layoutStoreApi.temporal.getState()[direction]()
      layoutStoreApi.setState({ isDirty: true })
    }
  }

  // Cmd/Ctrl+A is claimed by our own menu item (same reasoning as handleUndoRedo above) — a
  // focused text field would otherwise lose native "select all text in this field" behavior,
  // so replicate it explicitly before falling back to selecting every row in Table Mode.
  function handleSelectAll(): void {
    const active = document.activeElement
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      active.select()
      return
    }
    if ((active as HTMLElement)?.isContentEditable) {
      document.execCommand('selectAll')
      return
    }
    if (mode === 'table') {
      setupStoreApi.getState().selectAll()
    } else if (mode === 'layout') {
      layoutStoreApi.getState().selectAllBlocks()
    } else if (mode === 'patchbay') {
      const state = patchbayStoreApi.getState()
      if (!state.drawingMissing) state.selectCables(state.cables.map((c) => c.id), false)
    }
  }

  /** Whether this setup is already open in the standalone window, read fresh at call time and
   *  mirroring how SetupEditorPane derives the `layoutPoppedOut` prop.
   *
   *  Both this and setupId have to be read live rather than off the render closure, because the
   *  keyboard and menu dispatch effects at the bottom of this file capture their handlers in dep
   *  arrays that list neither: a new setup gains its id on its first autosave without remounting,
   *  and the popped-out flag arrives asynchronously over IPC. Reading them stale meant Cmd+L
   *  gating on setup `null` and the pop-out shortcut silently doing nothing. The exported /
   *  save-as-template handlers above already use getState() for the same reason. */
  function isPoppedOutNow(currentSetupId: number | null): boolean {
    return currentSetupId != null && useLayoutWindowStore.getState().openForSetupId === currentSetupId
  }

  /** Patchbay Mode needs nothing first — a studio without a drawing gets an upload prompt on the
   *  canvas itself, and Layout Mode does the same for a setup without a room layout. Toggling from
   *  Patchbay Mode returns to Table Mode. */
  function requestPatchbayMode(): void {
    onToggleMode(mode === 'patchbay' ? 'table' : 'patchbay')
  }

  /** The Table | Layout | Patchbay switch. Entering Layout Mode while it's popped out would set a
   *  mode SetupEditor deliberately doesn't mount anything for; the Layout button is disabled then,
   *  and this covers any other caller. */
  function requestMode(next: EditorMode): boolean {
    if (next === mode) return false
    if (next === 'layout' && isPoppedOutNow(setupStoreApi.getState().setupId)) return false
    onToggleMode(next)
    return true
  }

  /** Cmd+1/2/3: the mode button's click, plus the screen reader line Cmd+L gives. */
  function requestModeByKey(next: EditorMode): void {
    if (requestMode(next))
      useToastStore.getState().announce(`${next === 'patchbay' ? 'Patchbay' : next === 'layout' ? 'Layout' : 'Table'} Mode`)
  }

  /** Cmd+L: Table → Layout → Patchbay → Table, through only the modes that have something to show:
   *  Layout needs a room layout (and isn't popped out), Patchbay needs a drawing. With neither it
   *  does nothing. The mode buttons still open an empty mode, with its upload prompt. */
  async function requestNextMode(): Promise<void> {
    const currentSetupId = setupStoreApi.getState().setupId
    const [hasLayout, hasPatchbay] = await Promise.all([
      studioId && !isPoppedOutNow(currentSetupId)
        ? window.api.layoutFile.getEffectiveForSetup(currentSetupId, studioId).then((l) => l != null)
        : false,
      studioHasPatchbay()
    ])
    const next = nextModeWithContent(mode, hasLayout, hasPatchbay)
    if (!next) return
    onToggleMode(next)
    useToastStore.getState().announce(`${next === 'patchbay' ? 'Patchbay' : next === 'layout' ? 'Layout' : 'Table'} Mode`)
  }

  /** Opens this setup's layout in the standalone window, or focuses it if it's already open. A
   *  setup with no room layout yet gets the same upload prompt there as on Layout Mode's canvas. */
  async function requestPopOut(): Promise<void> {
    const currentSetupId = setupStoreApi.getState().setupId
    if (isPoppedOutNow(currentSetupId)) {
      await window.api.layoutWindow.focus()
      return
    }
    if (!studioId || !currentSetupId) return
    await openLayoutWindow(currentSetupId, studioId)
  }

  async function openLayoutWindow(targetSetupId: number, targetStudioId: number): Promise<void> {
    // Popping out hands editing to the new window entirely — snap out of a local Layout Mode view
    // that has nothing left to show, and persist that as the setup's resting mode so reopening it
    // later (with the window closed) resumes on Table Mode rather than an empty canvas.
    if (mode === 'layout') onToggleMode('table')

    // Flush before handing over. The standalone window loads its blocks from the database, and
    // saving is a whole-list replace: an edit still sitting in this window's debounced autosave
    // would not just be missing over there, it would be deleted outright by that window's first
    // save. save() reports failure through saveError rather than throwing, and once the layout
    // is popped out nothing here saves it again, so a layout still dirty after the flush must not
    // be handed over — the toolbar's error badge tells the user why nothing opened.
    const layoutState = layoutStoreApi.getState()
    if (layoutState.isDirty) await layoutState.save()
    if (layoutStoreApi.getState().isDirty) return

    window.api.layoutWindow.open(targetSetupId, targetStudioId)
  }

  // One handler per rebindable action (see KEYBIND_ACTIONS), shared by both dispatch paths below:
  // the native menu's mouse-click IPC message, and the keyboard shortcut matcher. `open-settings`
  // isn't here — it's handled in App.tsx since it must work from any screen, not just inside an
  // open setup. Recreated each render (cheap) so both effects' closures see current state without
  // needing every dependency spelled out per-key.
  /** Moves the Layout Mode selection to the next/previous block in creation order, wrapping.
   *  Reads the store at call time rather than closing over blocks, so this needs no deps. */
  function cycleBlockSelection(delta: 1 | -1): void {
    const state = layoutStoreApi.getState()
    const { blocks, selectedBlockIds } = state
    if (blocks.length === 0) return
    const current = blocks.findIndex((b) => selectedBlockIds.has(b.id))
    // Nothing selected yet: enter at the first block going forward, the last going backward.
    const next =
      current === -1
        ? delta === 1
          ? 0
          : blocks.length - 1
        : (current + delta + blocks.length) % blocks.length
    state.selectBlock(blocks[next].id)
  }

  const handlers: Record<string, () => void> = {
    'save-setup': handleSave,
    'save-as-studio': () => setTemplateModalOpen(true),
    'export-pdf': handleExport,
    'export-spreadsheet': handleExportSpreadsheet,
    'toggle-mode': () => void requestNextMode(),
    'toggle-patchbay-mode': requestPatchbayMode,
    'mode-table': () => requestModeByKey('table'),
    'mode-layout': () => requestModeByKey('layout'),
    'mode-patchbay': () => requestModeByKey('patchbay'),
    'add-source': () => addItem(GENERIC_INSTRUMENT_TYPE),
    'next-band': () => {
      if (mode === 'table') setupStoreApi.getState().requestAddBand()
    },
    'select-all': handleSelectAll,
    'delete-selection': () => {
      if (mode === 'table' && selectedItemIds.size > 0) removeItems([...selectedItemIds])
      else if (mode === 'layout' && selectedBlockIds.size > 0) removeBlocks([...selectedBlockIds])
      else if (mode === 'patchbay') deleteSelectedCables()
    },
    'duplicate-selection': () => {
      if (mode === 'layout' && selectedBlockIds.size > 0) duplicateBlocks([...selectedBlockIds])
      else if (mode === 'table' && selectedItemIds.size > 0) duplicateItems([...selectedItemIds])
    },
    'sequential-numbering': () => {
      if (mode === 'table') focusNumbering()
    },
    'select-next-block': () => {
      if (mode === 'layout') cycleBlockSelection(1)
    },
    'select-previous-block': () => {
      if (mode === 'layout') cycleBlockSelection(-1)
    },
    'zoom-in': () => {
      if (mode === 'layout') layoutStoreApi.getState().zoomIn()
      else if (mode === 'patchbay') patchbayStoreApi.getState().zoomIn()
    },
    'zoom-out': () => {
      if (mode === 'layout') layoutStoreApi.getState().zoomOut()
      else if (mode === 'patchbay') patchbayStoreApi.getState().zoomOut()
    },
    'reset-view': () => {
      if (mode === 'layout') layoutStoreApi.getState().resetView()
      else if (mode === 'patchbay') patchbayStoreApi.getState().resetView()
    },
    'toggle-markup': () => {
      if (mode === 'layout') {
        const state = layoutStoreApi.getState()
        state.setMarkupOn(!state.markupOn)
      }
    },
    'add-text-note': () => {
      if (mode === 'layout') layoutStoreApi.getState().requestNewNote('text')
    },
    'toggle-snapping': () => {
      if (mode === 'layout') void useSnapPrefsStore.getState().setEnabled(!useSnapPrefsStore.getState().enabled)
    },
    'toggle-markup-visibility': () => {
      if (mode === 'layout') {
        const state = layoutStoreApi.getState()
        state.setMarkupHidden(!state.markupHidden)
      }
    },
    // Tool picks only reach here while markup is on (the 'markup' scope check below).
    ...Object.fromEntries(
      MARKUP_TOOL_KEYBINDS.map(({ tool }) => [markupToolActionId(tool), () => useMarkupPrefsStore.getState().set({ tool })])
    ),
    'open-setup-settings': onOpenSettings,
    undo: () => handleUndoRedo('undo'),
    redo: () => handleUndoRedo('redo'),
    'clear-selection': () => {
      if (mode === 'table') clearSelection()
      else if (mode === 'patchbay') patchbayStoreApi.getState().clearSelection()
      else selectBlock(null)
    },
    'delete-selection-table': () => {
      if (mode === 'table' && selectedItemIds.size > 0) removeItems([...selectedItemIds])
    },
    'delete-selection-layout': () => {
      if (mode === 'layout' && selectedBlockIds.size > 0) removeBlocks([...selectedBlockIds])
    },
    'delete-selection-patchbay': () => {
      if (mode === 'patchbay') deleteSelectedCables()
    }
  }

  function deleteSelectedCables(): void {
    const state = patchbayStoreApi.getState()
    if (!state.drawingMissing && state.selectedCableIds.size > 0) state.removeCables([...state.selectedCableIds])
  }

  // Mouse-click path: the native menu's items still send these over IPC when clicked — this
  // listener only exists while a setup is open, so the menu items are harmless no-ops from any
  // other screen. The menu no longer carries live `accelerator`s (see menu.ts and the Settings →
  // Keybinds tab), so this switch only fires from an actual click now, never a keypress.
  useEffect(() => {
    return window.api.menu.onAction((action: MenuAction) => {
      if (!paneActive) return
      handlers[action]?.()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedItemIds, selectedBlockIds, studioId, onOpenSettings, paneActive])

  // Keyboard path: matches every KEYBIND_ACTIONS entry (except open-settings, see above) against
  // its user-configured (or default) combo. isTextField bails out before matching ANY action —
  // this is a deliberate behavior change from the old native-accelerator Cmd/Ctrl+Backspace,
  // which used to fire even mid-edit in a text field (Electron accelerators can't see DOM focus);
  // routing it through here instead makes it respect text-field focus like bare Delete already
  // did, which is strictly safer. Undo/Redo/Select All specifically WANT to no-op here while a
  // text field is focused, since without a native accelerator claiming the key, the browser's own
  // built-in text-field undo/redo/select-all behavior applies for free — see handleUndoRedo/
  // handleSelectAll's own comments for the mouse-click-path half of that story.
  useEffect(() => {
    function isTextField(target: EventTarget | null): boolean {
      const el = target as HTMLElement | null
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
    }
    function handleKeyDown(e: KeyboardEvent): void {
      if (!paneActive) return
      if (isTextField(e.target)) return
      const combo = normalizeKeyEvent(e)
      if (!combo) return
      const { resolve } = useKeybindPrefsStore.getState()
      for (const action of KEYBIND_ACTIONS) {
        if (action.id === 'open-settings') continue
        if (action.scope === 'table' && mode !== 'table') continue
        // Zoom and Reset View work in Patchbay Mode too; the rest of the Layout actions don't.
        if (action.scope === 'layout' && mode !== 'layout' && !(mode === 'patchbay' && PATCHBAY_VIEW_ACTIONS.has(action.id)))
          continue
        if (action.scope === 'patchbay' && mode !== 'patchbay') continue
        if (action.scope === 'markup' && (mode !== 'layout' || !layoutStoreApi.getState().markupOn)) continue
        if (resolve(action.id) !== combo) continue
        const handler = handlers[action.id]
        if (handler) {
          e.preventDefault()
          handler()
        }
        return
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedItemIds, selectedBlockIds, studioId, onOpenSettings, paneActive])

  const keyTitle = (id: string): string | undefined => (resolveKeybind(id) ? formatCombo(resolveKeybind(id)) : undefined)
  const withKey = (text: string, id: string): string => (keyTitle(id) ? `${text} (${keyTitle(id)})` : text)
  const modes: {
    mode: EditorMode
    label: string
    icon: typeof Table2
    disabled?: boolean
    missing?: boolean
    title?: string
  }[] = [
    { mode: 'table', label: 'Table', icon: Table2, title: keyTitle('mode-table') },
    {
      mode: 'layout',
      label: 'Layout',
      icon: LayoutDashboard,
      disabled: layoutPoppedOut,
      missing: layoutMissing && !layoutPoppedOut,
      title: layoutPoppedOut
        ? 'Open on your other display'
        : layoutMissing
          ? withKey('No room layout yet', 'mode-layout')
          : keyTitle('mode-layout')
    },
    {
      mode: 'patchbay',
      label: 'Patchbay',
      icon: Cable,
      missing: patchbayMissing,
      title: patchbayMissing ? withKey('No patchbay drawing yet', 'mode-patchbay') : keyTitle('mode-patchbay')
    }
  ]
  const modeGroupTitle = resolveKeybind('toggle-mode') ? `Next mode: ${formatCombo(resolveKeybind('toggle-mode'))}` : undefined
  const popOutLabel = layoutPoppedOut ? 'Bring the Layout window to the front' : 'Open Layout Mode in a new window'

  // The pieces both toolbar layouts share (Settings → General → Editor toolbar picks the layout).
  const nameInput = (
    <input
      aria-label="Setup name"
      value={nameField.value}
      onChange={(e) => nameField.onChange(e.target.value)}
      onBlur={nameField.onBlur}
      className={headerLayout ? 'setup-name-input setup-title-input' : 'setup-name-input'}
    />
  )

  const details = (
    <>
      <label className="setup-detail setup-detail-date">
        <CalendarDays size={14} aria-hidden="true" />
        <input
          aria-label="Session date"
          type="date"
          value={sessionDateField.value}
          onChange={(e) => sessionDateField.onChange(e.target.value)}
          onBlur={sessionDateField.onBlur}
          className="setup-meta-input"
        />
      </label>
      <label className="setup-detail">
        <User size={14} aria-hidden="true" />
        <input
          aria-label="Engineer"
          placeholder="Engineer"
          value={engineerField.value}
          onChange={(e) => engineerField.onChange(e.target.value)}
          onBlur={engineerField.onBlur}
          className="setup-meta-input"
        />
      </label>
      <label className="setup-detail">
        <Mic size={14} aria-hidden="true" />
        <input
          aria-label="Artist"
          placeholder="Artist"
          value={artistField.value}
          onChange={(e) => artistField.onChange(e.target.value)}
          onBlur={artistField.onBlur}
          className="setup-meta-input"
        />
      </label>
      <button
        className="setup-detail setup-detail-button"
        onClick={() => setNotesOpen(true)}
        title="Session notes"
        aria-haspopup="dialog"
      >
        <FileText size={14} aria-hidden="true" color={sessionNotes ? 'var(--color-accent)' : undefined} />
        Notes
      </button>
    </>
  )

  /* The message is a full filesystem path the user chose, and Chromium will not break one at its
     slashes — so unbounded it refuses to shrink and shoves the buttons past the right edge of the
     window, unreachable until it clears. Same treatment StudioSetupPage already gives its save
     error. It and the save statuses all live inside this one slot, so they only ever fill the
     toolbar's free room and never decide whether the buttons wrap to a second row (see
     .setup-toolbar-actions). */
  const statusSlot = (
    <div className="setup-toolbar-status-slot">
      {exportMessage && (
        <span className="card-sub truncate" style={{ maxWidth: '46ch' }} title={exportMessage}>
          {exportMessage}
        </span>
      )}
      {/* A failed save used to be completely silent: the store rethrew into a caller that dropped
          the promise, so the only trace was "Unsaved changes" never clearing. Unlike the other
          statuses it never shrinks (the slot keeps room for it), so it can't be squeezed to nothing. */}
      {anySaveError && !isSaving && (
        <span role="alert" className="card-sub toolbar-status" style={{ color: 'var(--color-danger)', flexShrink: 0 }} title={anySaveError.message}>
          Couldn&apos;t save — retrying
        </span>
      )}
      {isDirty && !anySaveError && <span className="card-sub toolbar-status">Unsaved changes</span>}
      {isSaving && <span className="card-sub toolbar-status">Saving…</span>}
      {!isSaving && !isDirty && justSaved && (
        <span className="card-sub inline-icon-text toolbar-status save-confirm">
          <Check size={14} aria-hidden="true" /> Saved
        </span>
      )}
      {exporting && <span className="card-sub toolbar-status">Exporting…</span>}
    </div>
  )

  const exportButton = (
    <div {...exportMenu} style={{ position: 'relative' }}>
      <button
        className="btn primary inline-icon-text"
        onClick={() => setExportMenuOpen((v) => !v)}
        disabled={exporting}
        aria-haspopup="menu"
        aria-expanded={exportMenuOpen}
      >
        <Download size={15} aria-hidden="true" />
        Export
        <Icon name="chevron-down" size={14} />
      </button>
      {exportMenuOpen && (
        <div
          className="picker-menu"
          role="menu"
          style={{ position: 'absolute', top: '100%', right: 0, marginTop: 4, minWidth: 200, zIndex: 30 }}
        >
          <button className="picker-menu-row" role="menuitem" onClick={() => pickExport(() => void handleExport())}>
            Export PDF…
          </button>
          <button className="picker-menu-row" role="menuitem" onClick={() => pickExport(() => void handleExportSpreadsheet())}>
            Export Spreadsheet…
          </button>
          <button
            className="picker-menu-row"
            role="menuitem"
            style={{ borderTop: '1px solid var(--color-border)' }}
            onClick={() => pickExport(() => setTemplateModalOpen(true))}
          >
            Save as Studio…
          </button>
        </div>
      )}
    </div>
  )

  return (
    <div className="editor-shell">
      {!headerLayout && (
        <nav className="editor-rail" aria-label="Editor">
          <button className="rail-btn" onClick={goToHome}>
            <Home size={18} aria-hidden="true" />
            Home
          </button>
          <div className="editor-rail-divider" />
          <div
            ref={modeSwitch.groupRef}
            className="editor-rail-modes slide-group"
            role="group"
            aria-label="Editor mode"
            title={modeGroupTitle}
          >
            {modes.map((m) => (
              <button
                key={m.mode}
                className={m.missing ? 'rail-btn mode-missing' : 'rail-btn'}
                aria-pressed={mode === m.mode}
                aria-description={m.missing ? m.title : undefined}
                onClick={() => requestMode(m.mode)}
                disabled={m.disabled}
                title={m.title}
              >
                <m.icon size={18} aria-hidden="true" />
                {m.label}
              </button>
            ))}
            {modeSwitch.indicator}
          </div>
          <div className="editor-rail-spacer" />
          {/* Always disabled inside a Split View pane, so it isn't worth the room there. */}
          {!splitActive && (
            <button
              className="rail-btn"
              onClick={() => setSplitPickerOpen(true)}
              disabled={layoutPoppedOut}
              title="Open another setup alongside this one"
            >
              <Icon name="columns" size={18} />
              Split View
            </button>
          )}
          <button className="rail-btn" onClick={() => goToSettings('keybinds')} title="Keyboard shortcuts">
            <Keyboard size={18} aria-hidden="true" />
            Shortcuts
          </button>
          <button className="rail-btn" onClick={() => goToSettings()}>
            <Settings size={18} aria-hidden="true" />
            Settings
          </button>
        </nav>
      )}
      <div className="editor-main">
        {headerLayout ? (
          <div className="setup-header">
            <div className="setup-header-top">
              <div className="setup-header-title">
                {nameInput}
                <div className="setup-details">{details}</div>
              </div>
              <div className="setup-toolbar-actions">
                {statusSlot}
                {setupId && (
                  <button className="btn inline-icon-text" onClick={onOpenSettings}>
                    <SlidersHorizontal size={15} aria-hidden="true" />
                    Setup settings
                  </button>
                )}
                {exportButton}
              </div>
            </div>
            <div className="mode-tabs-row">
              <div
                ref={modeSwitch.groupRef}
                className="mode-tabs slide-group"
                role="group"
                aria-label="Editor mode"
                title={modeGroupTitle}
              >
                {modes.map((m) => (
                  <button
                    key={m.mode}
                    className={m.missing ? 'mode-tab mode-missing' : 'mode-tab'}
                    aria-pressed={mode === m.mode}
                    aria-description={m.missing ? m.title : undefined}
                    onClick={() => requestMode(m.mode)}
                    disabled={m.disabled}
                    title={m.title}
                  >
                    <m.icon size={15} aria-hidden="true" />
                    {m.label}
                  </button>
                ))}
                {modeSwitch.indicator}
              </div>
              <div className="spacer" />
              {setupId && (
                <button className="btn small" onClick={requestPopOut} title={popOutLabel} aria-label={popOutLabel}>
                  <ExternalLink size={14} aria-hidden="true" />
                </button>
              )}
              {/* Always disabled inside a Split View pane, so it isn't worth the room there. */}
              {!splitActive && (
                <button
                  className="btn small inline-icon-text"
                  onClick={() => setSplitPickerOpen(true)}
                  disabled={layoutPoppedOut}
                  title="Open another setup alongside this one"
                >
                  <Icon name="columns" size={14} />
                  Split View
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="top-bar setup-toolbar">
            <div className="setup-toolbar-fields">
              {nameInput}
              {details}
            </div>
            <div className="setup-toolbar-actions">
              {statusSlot}
              {setupId && (
                <button className="btn" onClick={onOpenSettings} title="Setup settings" aria-label="Setup settings">
                  <SlidersHorizontal size={16} aria-hidden="true" />
                </button>
              )}
              {setupId && (
                <button className="btn" onClick={requestPopOut} title={popOutLabel} aria-label={popOutLabel}>
                  <ExternalLink size={16} aria-hidden="true" />
                </button>
              )}
              {exportButton}
            </div>
          </div>
        )}
        {children}
      </div>
      {notesOpen && <SessionNotesModal notes={sessionNotes} onSave={setSessionNotes} onClose={() => setNotesOpen(false)} />}
      {templateModalOpen && (
        <SaveAsTemplateModal onClose={() => setTemplateModalOpen(false)} onSave={handleSaveAsTemplate} />
      )}
      {exportModalOpen && (
        <ExportOptionsModal
          defaultParts={defaultExportParts}
          defaultColoredRows={defaultExportColoredRows}
          hasLayout={exportHasLayout}
          hasPatchbay={exportHasPatchbay}
          onClose={() => setExportModalOpen(false)}
          onExport={performExport}
        />
      )}
      {spreadsheetModalOpen && (
        <SpreadsheetExportModal
          hasLayout={exportHasLayout}
          defaultIncludeLayout={defaultSpreadsheetLayout}
          hasPatchbay={exportHasPatchbay}
          defaultIncludePatchbay={defaultSpreadsheetPatchbay}
          onClose={() => setSpreadsheetModalOpen(false)}
          onExport={performSpreadsheetExport}
        />
      )}
      {splitPickerOpen && studioId && (
        <OpenAlongsideModal
          currentSetupId={setupId}
          currentSetupName={name || 'Untitled Setup'}
          onClose={() => setSplitPickerOpen(false)}
          onConfirm={async (picked) => {
            setSplitPickerOpen(false)
            // Save this pane's pending edits first, the same flush SplitSetupView does on close:
            // Split View reloads this setup from the database, which could revert them.
            const setupState = setupStoreApi.getState()
            if (setupState.isDirty) await setupState.save()
            const layoutState = layoutStoreApi.getState()
            if (layoutState.isDirty && !layoutPoppedOut) await layoutState.save()
            const patchbayState = patchbayStoreApi.getState()
            if (patchbayState.isDirty) await patchbayState.save()
            // Mirrors Home.tsx's own buildingId resolution at open-time — the picked setup isn't
            // guaranteed to be this studio's, so its buildingId has to be looked up fresh rather
            // than reused from this pane's own studioId/buildingId.
            const studio = await window.api.studios.get(picked.studioId)
            openSplitView(picked.id, picked.studioId, studio?.buildingId ?? null)
          }}
        />
      )}
    </div>
  )
}
