// Default import, not `import { Workbook } from 'exceljs'` — exceljs is CommonJS
// (`module.exports = { Workbook, ... }`), and Node's native ESM loader (main is built/run as
// real ESM, unlike the CJS-interop TypeScript performs at compile time) doesn't reliably
// synthesize named exports from it at runtime.
import ExcelJS from 'exceljs'
import { dialog } from 'electron'
import type { ExportSetupSpreadsheetInput, ExportSetupSpreadsheetResult } from '@shared/types/ipc'
import { getSetupWithItems } from '../db/repositories/setupsRepo'
import { resolveMicText, resolvePreampText } from '../db/resolveGearLabels'
import type { SetupItem } from '@shared/types/setup'
import { bandIndexes, bandRanges, hasBands, isBandDivider } from '@shared/utils/bands'
import {
  bandChangeMarks,
  bandTitle,
  exportFileName,
  loadPatchCableRows,
  loadSetupGear,
  outboardSlotTexts,
  pngBytesFromDataUrl,
  withChangeMark
} from '../db/exportShared'
import { COLUMN_LABELS, orderedVisibleColumns } from '@shared/constants/setupColumns'
import { isHexColor, readableTextColor } from '@shared/constants/swatches'
import { layoutPixelsToPoints } from '@shared/constants/roomLayout'
import { PATCHBAY_RENDER_SCALE } from '@shared/types/patchbay'
import { pngSize } from './pngSize'
import type { Token, Tokens } from 'marked'
import { hasFormatting, inlineRuns, lexBlocks, plainText, runsOf, type Run } from '@shared/utils/markdown'

/** OOXML measures a drawing's extent in EMU, and exceljs's `ext` is in the 96-dpi "pixel" it
 *  multiplies by 9525 to get there. An app convention it is not — which is why it lives here
 *  rather than in roomLayout.ts with the layout px/pt relationship. */
const OOXML_IMAGE_DPI = 96

/** Capture pixels -> the on-sheet size that prints at the layout's true physical dimensions.
 *  Composed rather than reduced to its current constant (a divide by 3) so it tracks if either
 *  layout constant ever moves. */
function layoutPixelsToSheetPixels(px: number): number {
  return layoutPixelsToPoints(px) * (OOXML_IMAGE_DPI / 72)
}

/** Patchbay room pixels -> the on-sheet size that prints at the drawing's true dimensions. Takes
 *  ROOM pixels, not the PNG's: the patchbay picture is rendered at whatever sharpness its size
 *  allows (see renderPatchbayImage), so only the room size it travels with says how big it is. */
function patchbayRoomToSheetPixels(roomPx: number): number {
  return (roomPx / PATCHBAY_RENDER_SCALE) * (OOXML_IMAGE_DPI / 72)
}

/** One spreadsheet column, keyed the same way SetupColumnKey is (outboard splits into one
 *  `outboard:N` column per slot). Order and visibility both come from the setup
 *  itself via orderedVisibleColumns(), the same helper the on-screen table uses, so the two can't
 *  drift the way they could when this file hardcoded its own sequence. */
interface ColumnDef {
  key: string
  header: string
  width: number
}

const BASE_WIDTHS: Record<string, number> = {
  sourceName: 22,
  mic: 20,
  phantomPower: 6,
  outboard: 18,
  channel: 10,
  preamp: 20,
  tieLine: 10,
  cueBox: 10,
  polarity: 10,
  notes: 30
}

/** Excel sheet names: 31-char hard limit, `: \ / ? * [ ]` are all rejected outright, and so are
 *  a leading or trailing `'` and the reserved name "History" (exceljs throws on each). Distinct
 *  from exportFileName (exportShared.ts), since file names don't share Excel's limits. */
export function sanitizeSheetName(name: string): string {
  const cleaned = (name || '').replace(/[:\\/?*[\]]/g, '').trim()
  // Stripped after the slice, which can leave a new trailing quote at character 31.
  const sheet = cleaned.slice(0, 31).replace(/^'+|'+$/g, '').trim()
  return sheet && sheet.toLowerCase() !== 'history' ? sheet : 'Setup'
}

/** Excel sheet names must be unique, case-insensitively, and exceljs will happily write a
 *  duplicate that Excel then refuses to open. Reachable without contrivance: a setup actually
 *  named "Room layout", or two bands with the same name. `existing` is the names already used. */
export function uniqueSheetName(existing: string[], desired: string): string {
  const taken = new Set(existing.map((name) => name.toLowerCase()))
  if (!taken.has(desired.toLowerCase())) return desired
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`
    const candidate = desired.slice(0, 31 - suffix.length) + suffix
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

/** App-stored row color is plain `#rrggbb` (6 hex digits, no alpha); exceljs wants 8-hex
 *  `AARRGGBB`. Applied at full saturation here — unlike the PDF's `coloredRows` toggle, there's
 *  no per-export on/off decision for the spreadsheet, so this always runs when a row has a color. */
function hexToArgb(hex: string): string {
  const clean = hex.replace('#', '').toUpperCase()
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  return `FF${full}`
}

const sheetNames = (workbook: ExcelJS.Workbook): string[] => workbook.worksheets.map((ws) => ws.name)

type CellFont = Partial<ExcelJS.Font>

/** Plain text when nothing is styled, rich text otherwise; `font` applies to every run. */
function cellValue(runs: Run[], font: CellFont = {}): ExcelJS.CellValue {
  if (!runs.some(isStyled) && Object.keys(font).length === 0) return plainText(runs)
  return { richText: runs.map((r) => ({ text: r.text, font: { ...RICH_TEXT_BASE, ...font, ...runFont(r) } })) }
}

const HEADING_FONT_SIZES = [14, 12, 11]
const THIN = { style: 'thin' as const }

/** Excel caps a row at 409pt, so a notes cell starts a new one before it gets that tall. */
const MAX_CELL_HEIGHT = 400
const QUOTE_FONT: CellFont = { italic: true, color: { argb: 'FF6B6B6B' } }
/** Lighter than the gray that marks a changed cell (FFD9D9D9), so the two don't blur together. */
const BAND_FILL = 'FFE7E7E7'
const BAND_NOTE_FONT: CellFont = { size: 11, color: { argb: 'FF595959' } }
const LINK_FONT: CellFont = { underline: true, color: { argb: 'FF0563C1' } }

/** Rough row height (pt) for wrapped text in a cell `width` Excel units wide. Excel and Numbers
 *  don't size merged rows to fit, so the export sets every notes row's height itself.
 *  shortcut: character count, not font metrics, so a line may wrap a little early or late. */
function textHeight(lines: Array<{ text: string; size: number }>, width: number): number {
  return lines.reduce((h, l) => {
    // Wraps at words, so a line holds a little less than the column's width in characters.
    // Wraps at words, so a line holds a little less than the column's width in characters.
    const perLine = Math.max(1, Math.floor((width * 1.0 * 11) / l.size))
    return h + Math.max(1, Math.ceil(l.text.length / perLine)) * l.size * 1.35
  }, 4)
}

/** Session notes under a data sheet's rows: a "Session notes" label, then the text in merged,
 *  wrapped cells across the sheet's width (a new cell whenever one would pass Excel's row height
 *  limit), and each notes table as real bordered cells in the sheet's own columns. */
function addSessionNotes(sheet: ExcelJS.Worksheet, notes: string, columnCount: number): void {
  const widthOf = (c: number): number => sheet.getColumn(c).width ?? 9
  let totalWidth = 0
  for (let c = 1; c <= columnCount; c++) totalWidth += widthOf(c)

  let r = sheet.rowCount + 2 // one blank row after the data
  const merged = (row: number): void => {
    if (columnCount > 1) sheet.mergeCells(row, 1, row, columnCount)
  }
  sheet.getCell(r, 1).value = 'Session notes'
  sheet.getCell(r, 1).font = { ...RICH_TEXT_BASE, bold: true, size: 12 }
  merged(r++)

  // The text cell being filled: its runs, and its lines for the height estimate.
  let runs: ExcelJS.RichText[] = []
  let lines: Array<{ text: string; size: number }> = []
  let href: string | undefined
  const flush = (): void => {
    if (runs.length === 0) return
    const cell = sheet.getCell(r, 1)
    // exceljs writes rich text inside a hyperlink cell; its type only allows a string.
    cell.value = href ? { text: { richText: runs } as never, hyperlink: href } : { richText: runs }
    cell.alignment = { wrapText: true, vertical: 'top' }
    merged(r)
    sheet.getRow(r).height = Math.min(409, textHeight(lines, totalWidth))
    r++
    runs = []
    lines = []
    href = undefined
  }
  /** One block (a paragraph, a list item…): its runs on a line of their own, after a blank line
   *  between blocks. Line breaks inside it keep `prefix`'s indent. */
  const addBlock = (rawRuns: Run[], font: CellFont, prefix = '', gapBefore = true): void => {
    const size = font.size ?? 11
    const indent = ' '.repeat(prefix.length)
    const blockRuns = rawRuns.map((run) => ({ ...run, text: run.text.replace(/\n/g, `\n${indent}`) }))
    const text = prefix + plainText(blockRuns)
    const blockLines = text.split('\n').map((t) => ({ text: t, size }))
    // A whole cell is one link, so a block with a link gets a cell of its own, linked to it.
    // shortcut: only a block's first link is clickable; the others still show their address.
    const link = blockRuns.find((run) => run.href)?.href
    if (link || href || (runs.length > 0 && textHeight([...lines, { text: '', size: 11 }, ...blockLines], totalWidth) > MAX_CELL_HEIGHT)) flush()
    href = link
    const lead = runs.length === 0 ? '' : gapBefore ? '\n\n' : '\n'
    if (lead === '\n\n') lines.push({ text: '', size: 11 })
    const all: Run[] = [{ text: lead + prefix }, ...blockRuns]
    for (const run of all) {
      if (run.text) {
        runs.push({ text: run.text, font: { ...RICH_TEXT_BASE, ...font, ...runFont(run), ...(run.href ? LINK_FONT : {}) } })
      }
    }
    lines.push(...blockLines)
  }
  const inlineOf = (t: Token): Run[] => runsOf((t as Tokens.Text).tokens ?? [t])

  const list = (l: Tokens.List, depth: number, font: CellFont, first: boolean): void => {
    let n = typeof l.start === 'number' ? l.start : 1
    for (const item of l.items) {
      const itemRuns: Run[] = []
      item.tokens
        .filter((t) => t.type !== 'list' && t.type !== 'checkbox')
        .forEach((t, i) => {
          if (i > 0) itemRuns.push({ text: '\n' })
          itemRuns.push(...inlineOf(t))
        })
      const mark = item.task ? (item.checked ? '\u2611 ' : '\u2610 ') : l.ordered ? `${n}. ` : '\u2022 '
      n++
      addBlock(itemRuns, font, '    '.repeat(depth) + mark, first)
      first = false
      for (const nested of item.tokens.filter((t): t is Tokens.List => t.type === 'list')) {
        list(nested, depth + 1, font, false)
      }
    }
  }

  const table = (t: Tokens.Table): void => {
    flush()
    const row = (cells: Tokens.TableCell[], header: boolean): void => {
      const cellLines = cells.map((cell, c) => textHeight([{ text: plainText(runsOf(cell.tokens)), size: 11 }], widthOf(c + 1)))
      cells.forEach((cell, c) => {
        const target = sheet.getCell(r, c + 1)
        target.value = cellValue(runsOf(cell.tokens), header ? { bold: true } : {})
        target.alignment = { wrapText: true, vertical: 'top' }
        target.border = { top: THIN, left: THIN, bottom: THIN, right: THIN }
        if (header) target.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } }
      })
      sheet.getRow(r).height = Math.min(409, Math.max(15, ...cellLines))
      r++
    }
    row(t.header, true)
    for (const cells of t.rows) row(cells, false)
    r++ // a blank row after the table
  }

  const blocks = (tokens: Token[], depth: number, font: CellFont): void => {
    for (const t of tokens) {
      const indent = '    '.repeat(depth)
      switch (t.type) {
        case 'space':
        case 'hr':
          break
        case 'heading': {
          const h = t as Tokens.Heading
          addBlock(runsOf(h.tokens), { ...font, bold: true, size: HEADING_FONT_SIZES[Math.min(h.depth, 3) - 1] }, indent)
          break
        }
        case 'paragraph':
          addBlock(runsOf((t as Tokens.Paragraph).tokens), font, indent)
          break
        case 'list':
          list(t as Tokens.List, depth, font, true)
          break
        case 'blockquote':
          blocks((t as Tokens.Blockquote).tokens, depth + 1, { ...font, ...QUOTE_FONT })
          break
        case 'table':
          table(t as Tokens.Table)
          break
        case 'code':
          addBlock([{ text: (t as Tokens.Code).text }], font, indent)
          break
        default:
          addBlock([{ text: t.raw.trim() }], font, indent)
      }
    }
  }
  blocks(lexBlocks(notes), 0, {})
  flush()
}

/** A rich-text run without a font name falls back to a serif in some apps (LibreOffice), so runs
 *  name the workbook's default font. */
const RICH_TEXT_BASE: CellFont = { name: 'Calibri', size: 11 }

const isStyled = (r: Run): boolean => !!(r.bold || r.italic || r.strike || r.underline)

const runFont = (r: Run): Partial<ExcelJS.Font> => ({
  ...(r.bold ? { bold: true } : {}),
  ...(r.italic ? { italic: true } : {}),
  ...(r.strike ? { strike: true } : {}),
  ...(r.underline ? { underline: true } : {})
})

export async function exportSetupSpreadsheet(input: ExportSetupSpreadsheetInput): Promise<ExportSetupSpreadsheetResult> {
  const setup = getSetupWithItems(input.setupId)
  if (!setup) return { canceled: true }

  const { micById, preampById, outboardById } = loadSetupGear(setup.items)

  // Which columns get written. Normally the renderer's export chips have already decided —
  // `includeColumns` is the resolved, ordered list the user saw and could flip. Falling back to
  // the setup's own visible columns covers callers that predate the chips. Note the deliberate
  // behavior change the chips bring: their defaults leave EMPTY columns off, where this export
  // previously wrote every visible column blank-or-not. 'stereoLink' is skipped either way —
  // it's a row-pairing ornament, not data, with no spreadsheet equivalent.
  const exportedKeys = (
    input.includeColumns ?? orderedVisibleColumns(setup.columnOrder, setup.visibleColumns)
  ).filter((key) => key !== 'stereoLink')
  // Still needed below when filling each row's values: exceljs maps values to columns BY KEY, so
  // that loop is order-independent and only cares whether a column is present at all.
  const shownColumns = new Set(exportedKeys)
  // Everything follows the resolved order, so the spreadsheet reads left-to-right the same way
  // the on-screen table does.
  const columns: ColumnDef[] = []
  for (const key of exportedKeys) {
    if (key === 'outboard') {
      // One real column per slot — deliberately NOT consolidated into one cell like the PDF export,
      // since a spreadsheet has no print-width constraint to save.
      for (let i = 0; i < setup.outboardColumnCount; i++) {
        columns.push({
          key: `outboard:${i}`,
          header: i === 0 ? 'Outboard' : `Outboard ${i + 1}`,
          width: BASE_WIDTHS.outboard
        })
      }
      continue
    }
    columns.push({ key, header: COLUMN_LABELS[key], width: BASE_WIDTHS[key] })
  }

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Setup Sheet Helper'
  workbook.title = setup.name
  const bandOf = bandIndexes(setup.items)
  const marks = input.markBandChanges && hasBands(setup.items) ? bandChangeMarks(setup.items) : null
  const columnKeys = new Set(columns.map((c) => c.key))
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0)

  /** A merged row across the whole width, as the band heading and notes use. */
  const addWideRow = (sheet: ExcelJS.Worksheet, text: string, font: Partial<ExcelJS.Font>): void => {
    const row = sheet.addRow([text])
    row.getCell(1).font = font
    if (columns.length > 1) sheet.mergeCells(row.number, 1, row.number, columns.length)
  }

  /** A data sheet with the column headers frozen on row 1, then `items` (band dividers included). */
  const addDataSheet = (name: string, items: SetupItem[]): ExcelJS.Worksheet => {
    const sheet = workbook.addWorksheet(uniqueSheetName(sheetNames(workbook), sanitizeSheetName(name)))
    sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width }))
    sheet.getRow(1).font = { bold: true }
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
    for (const item of items) {
      addItemRow(sheet, item)
      // The band's change note, after its last row.
      const note = marks?.notes.get(item.id)
      if (note) addWideRow(sheet, note, { italic: true })
    }
    return sheet
  }

  /** A divider becomes one shaded bar across the whole width, as in the PDF: a heavier line on
   *  top, the band's title in bold and its notes in gray under it, in the same cell. */
  const addBandRows = (sheet: ExcelJS.Worksheet, divider: SetupItem): void => {
    const title = bandTitle(divider, bandOf[setup.items.indexOf(divider)])
    const note = divider.notes?.trim()
    const titleFont: CellFont = { ...RICH_TEXT_BASE, bold: true, size: 13 }
    const row = sheet.addRow([title])
    const cell = row.getCell(1)
    if (note) {
      cell.value = { richText: [{ text: title, font: titleFont }, { text: `\n${note}`, font: { ...RICH_TEXT_BASE, ...BAND_NOTE_FONT } }] }
    }
    cell.font = titleFont
    cell.alignment = { wrapText: true, vertical: 'top' }
    for (let c = 1; c <= columns.length; c++) {
      row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BAND_FILL } }
      row.getCell(c).border = { top: { style: 'medium' } }
    }
    if (columns.length > 1) sheet.mergeCells(row.number, 1, row.number, columns.length)
    const noteLines = (note ?? '').split('\n').filter(() => !!note).map((text) => ({ text, size: 11 }))
    row.height = Math.min(409, textHeight([{ text: title, size: 13 }, ...noteLines], totalWidth))
  }

  const addItemRow = (worksheet: ExcelJS.Worksheet, item: SetupItem): void => {
    if (isBandDivider(item)) {
      addBandRows(worksheet, item)
      return
    }
    const values: Record<string, string> = {
      sourceName: item.sourceName || ''
    }
    if (shownColumns.has('mic')) values.mic = resolveMicText(item, micById)
    if (shownColumns.has('phantomPower')) values.phantomPower = item.phantomPower ? 'Yes' : ''
    if (shownColumns.has('outboard')) {
      outboardSlotTexts(item, setup.outboardColumnCount, outboardById).forEach((text, i) => {
        values[`outboard:${i}`] = text
      })
    }
    if (shownColumns.has('channel')) values.channel = item.channel != null ? String(item.channel) : ''
    if (shownColumns.has('preamp')) values.preamp = resolvePreampText(item, preampById)
    if (shownColumns.has('tieLine')) values.tieLine = item.tieLine ?? ''
    if (shownColumns.has('cueBox')) values.cueBox = item.cueBox ?? ''
    if (shownColumns.has('polarity')) values.polarity = item.polarityFlip ? 'Yes' : ''
    // Notes are markdown: the cell gets the plain text, and rich text below when it's formatted.
    const noteRuns = shownColumns.has('notes') ? inlineRuns(item.notes ?? '') : []
    if (shownColumns.has('notes')) values.notes = plainText(noteRuns)

    if (marks?.newRows.has(item.id)) values.sourceName = `+ ${values.sourceName}`
    const marked = [...(marks?.cells.get(item.id) ?? [])].filter((key) => columnKeys.has(key))
    for (const key of marked) values[key] = withChangeMark(values[key] ?? '')

    const row = worksheet.addRow(values)
    // Validated, not merely truthy: an imported .json can carry anything, and an unparseable value
    // used to land in xl/styles.xml as rgb="FFNOT-A-COLOR" — schema-invalid, tolerated by
    // LibreOffice, a repair prompt in Excel.
    if (isHexColor(item.color)) {
      const argb = hexToArgb(item.color)
      // The fill is full-strength, so the text has to move instead. Excel's default font is black
      // and nothing here used to set one, which made every `dark` and `darkest` swatch a row of
      // black-on-near-black: Slate darkest (#0f172a) came out at about 1.2:1. The PDF never had
      // this problem because it mixes the fill 78% toward white first (hexToPaleRgb) so black text
      // always reads; the spreadsheet keeps full saturation deliberately — that is what makes a
      // row match the swatch the user picked — so it picks the text color to suit the fill.
      const fontArgb = `FF${readableTextColor(item.color).replace('#', '').toUpperCase()}`
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }
        cell.font = { color: { argb: fontArgb } }
      })
    }
    // After the row color, so a changed cell reads as changed on a colored row too. The font is
    // replaced, not merged: a dark row's white text would be nearly unreadable on the light gray.
    for (const key of marked) {
      const cell = row.getCell(key)
      cell.font = { bold: true }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } }
    }
    // Last, so each run keeps the row's text color: a run's font replaces the cell's.
    if (hasFormatting(item.notes ?? '', noteRuns) && noteRuns.some(isStyled)) {
      const cell = row.getCell('notes')
      const base = cell.font ?? {}
      cell.value = { richText: noteRuns.map((r) => ({ text: r.text, font: { ...RICH_TEXT_BASE, ...base, ...runFont(r) } })) }
    }
  }

  const dataSheets: ExcelJS.Worksheet[] = []
  if (input.bandLayout === 'pagePerBand' && hasBands(setup.items)) {
    // One sheet per band, each opening with its own band heading under the column headers. Rows
    // above the first divider (if any) keep the setup's name.
    for (const range of bandRanges(setup.items)) {
      const from = range.divider ? range.start - 1 : range.start
      // The name only: a start time's colon is not allowed in a sheet name.
      const name = range.divider ? bandTitle({ ...range.divider, startTime: null }, range.index) : setup.name
      dataSheets.push(addDataSheet(name, setup.items.slice(from, range.end)))
    }
  } else {
    dataSheets.push(addDataSheet(setup.name, setup.items))
  }

  // Under the first sheet's rows, so the frozen column headers stay on row 1.
  if (setup.sessionNotes?.trim()) addSessionNotes(dataSheets[0], setup.sessionNotes, columns.length)

  // Second sheet, after the data: a workbook opens on sheet 1, and the sheet is the document —
  // the PDF appends its layout page for the same reason. Guarded rather than trusted, so a
  // malformed capture costs the picture rather than the whole export.
  if (input.layoutImageDataUrl) {
    try {
      const bytes = pngBytesFromDataUrl(input.layoutImageDataUrl)
      const { width, height } = pngSize(bytes)
      const layoutSheet = workbook.addWorksheet(uniqueSheetName(sheetNames(workbook), 'Room layout'), {
        // It is a figure, not a table; gridlines behind it just read as noise.
        views: [{ showGridLines: false }]
      })
      const imageId = workbook.addImage({ base64: bytes.toString('base64'), extension: 'png' })
      layoutSheet.addImage(imageId, {
        tl: { col: 0, row: 0 },
        ext: { width: layoutPixelsToSheetPixels(width), height: layoutPixelsToSheetPixels(height) },
        // Anchored absolutely so resizing a column cannot stretch the floor plan out of scale.
        editAs: 'absolute'
      })
    } catch (err) {
      console.error('[spreadsheet] skipping the room layout sheet:', err)
    }
  }

  // Last sheet: the patch cables as a table, which is the part worth having as data, with the
  // patchbay picture below it. Guarded the same way as the layout sheet.
  if (input.patchbayImage) {
    try {
      const { dataUrl, roomWidth, roomHeight } = input.patchbayImage
      const bytes = pngBytesFromDataUrl(dataUrl)
      pngSize(bytes) // throws on a malformed capture before the sheet is added
      const rows = await loadPatchCableRows(setup)

      const patchbaySheet = workbook.addWorksheet(uniqueSheetName(sheetNames(workbook), 'Patchbay'), {
        views: [{ showGridLines: false }]
      })
      // No header row for a setup without cables: the picture then starts at the top on its own.
      const header = (label: string): string | undefined => (rows.length > 0 ? label : undefined)
      patchbaySheet.columns = [
        { header: header('#'), key: 'number', width: 6 },
        { header: header('From'), key: 'from', width: 28 },
        { header: header('To'), key: 'to', width: 28 },
        { header: header('Color'), key: 'color', width: 12 }
      ]
      if (rows.length > 0) patchbaySheet.getRow(1).font = { bold: true }
      let section: string | null = null
      rows.forEach((row, i) => {
        // A heading gets a bold row of its own above its first cable, as in the PDF.
        if (row.section != null && (i === 0 || row.section !== section)) {
          patchbaySheet.addRow({ number: row.section }).font = { bold: true }
        }
        section = row.section
        const added = patchbaySheet.addRow({ number: i + 1, from: row.from, to: row.to, color: row.colorName })
        // The color cell in its own color, with the text picked to read on it — the same treatment
        // the data sheet gives a colored row.
        if (isHexColor(row.colorHex)) {
          const cell = added.getCell('color')
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexToArgb(row.colorHex) } }
          cell.font = { color: { argb: `FF${readableTextColor(row.colorHex).replace('#', '').toUpperCase()}` } }
        }
      })

      const imageId = workbook.addImage({ base64: bytes.toString('base64'), extension: 'png' })
      patchbaySheet.addImage(imageId, {
        // Zero-based: the header row and the table's rows, then one blank row before the picture.
        tl: { col: 0, row: rows.length > 0 ? patchbaySheet.rowCount + 1 : 0 },
        ext: { width: patchbayRoomToSheetPixels(roomWidth), height: patchbayRoomToSheetPixels(roomHeight) },
        editAs: 'absolute'
      })
    } catch (err) {
      console.error('[spreadsheet] skipping the patchbay sheet:', err)
    }
  }

  const saveResult = await dialog.showSaveDialog({
    title: 'Export Setup Sheet Spreadsheet',
    defaultPath: `${exportFileName(setup.name)}.xlsx`,
    filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
  })
  if (saveResult.canceled || !saveResult.filePath) return { canceled: true }

  await workbook.xlsx.writeFile(saveResult.filePath)
  return { canceled: false, filePath: saveResult.filePath }
}
