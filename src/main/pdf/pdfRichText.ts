import type { PDFFont, PDFPage, RGB } from 'pdf-lib'
import type { Token, Tokens } from 'marked'
import { lexBlocks, runsOf, type Run } from '@shared/utils/markdown'
import { drawnWidth, wrapRuns, type FontFor } from './pdfLayout'

/** Draws one wrapped line of styled runs starting at (x, y), each run in its own font, with
 *  underline and strikethrough as drawn lines (Helvetica has no styles for those). Returns the
 *  line's width. */
export function drawRuns(
  page: PDFPage,
  line: Run[],
  x: number,
  y: number,
  size: number,
  fontFor: FontFor,
  color?: RGB
): number {
  let cursor = x
  for (const run of line) {
    const font = fontFor(run)
    const w = drawnWidth(font, run.text, size)
    page.drawText(run.text, { x: cursor, y, size, font, color })
    const thickness = Math.max(0.5, size * 0.06)
    if (run.underline) {
      page.drawLine({ start: { x: cursor, y: y - size * 0.12 }, end: { x: cursor + w, y: y - size * 0.12 }, thickness, color })
    }
    if (run.strike) {
      page.drawLine({ start: { x: cursor, y: y + size * 0.3 }, end: { x: cursor + w, y: y + size * 0.3 }, thickness, color })
    }
    cursor += w
  }
  return cursor - x
}

/** Where block drawing is on the page; `y` is the baseline of the next line. exportSetupPdf backs
 *  this with its own page/cursorY variables. */
export interface BlockCursor {
  readonly page: PDFPage
  y: number
  newPage(): void
}

export interface SessionNotesStyle {
  x: number
  width: number
  bottom: number
  size: number
  lineGap: number
  color: RGB
  headingColor: RGB
  gridColor: RGB
  headerFill: RGB
  fontFor: FontFor
  dingbats: PDFFont
  /** Makes text WinAnsi-safe (sanitizeForWinAnsi). */
  safe: (text: string) => string
}

const HEADING_SIZES = [13, 11.5, 10]
const LIST_INDENT = 12
const QUOTE_INDENT = 10

/** Session notes under the title: headings, paragraphs, lists, checklists, quotes, tables and
 *  rules, breaking to a new page instead of running off the bottom. */
export function drawSessionNotes(src: string, cur: BlockCursor, st: SessionNotesStyle): void {
  const safeRuns = (runs: Run[]): Run[] => runs.map((r) => ({ ...r, text: st.safe(r.text) }))
  let first = true

  const ensure = (size: number): void => {
    if (cur.y < st.bottom + size) cur.newPage()
  }

  /** Wrapped runs at an indent, with a bar at the left of each enclosing quote. */
  const drawParagraph = (runs: Run[], indent: number, quoteDepth: number, size = st.size, color = st.color): void => {
    const gap = size === st.size ? st.lineGap : size + 4
    for (const line of wrapRuns(safeRuns(runs), st.fontFor, size, st.width - indent)) {
      ensure(size)
      for (let q = 0; q < quoteDepth; q++) {
        const bx = st.x + q * QUOTE_INDENT + 2
        cur.page.drawLine({ start: { x: bx, y: cur.y - 3 }, end: { x: bx, y: cur.y + size }, thickness: 1.5, color: st.gridColor })
      }
      drawRuns(cur.page, line, st.x + indent, cur.y, size, st.fontFor, color)
      cur.y -= gap
    }
  }

  const inlineOf = (t: Token): Run[] => runsOf((t as Tokens.Text).tokens ?? [t])

  const drawList = (list: Tokens.List, indent: number, quoteDepth: number): void => {
    let n = typeof list.start === 'number' ? list.start : 1
    for (const item of list.items) {
      const textTokens = item.tokens.filter((t) => t.type !== 'list' && t.type !== 'checkbox')
      const runs: Run[] = []
      textTokens.forEach((t, i) => {
        if (i > 0) runs.push({ text: '\n' })
        runs.push(...inlineOf(t))
      })
      ensure(st.size)
      const mx = st.x + indent
      if (item.task) {
        const box = st.size * 0.8
        cur.page.drawRectangle({ x: mx, y: cur.y - 1, width: box, height: box, borderColor: st.color, borderWidth: 0.6 })
        if (item.checked) cur.page.drawText('✓', { x: mx + 0.8, y: cur.y, size: box, font: st.dingbats, color: st.color })
      } else {
        const marker = list.ordered ? `${n}.` : '•'
        cur.page.drawText(marker, { x: mx, y: cur.y, size: st.size, font: st.fontFor({ text: marker }), color: st.color })
      }
      n++
      drawParagraph(runs.length > 0 ? runs : [{ text: '' }], indent + LIST_INDENT, quoteDepth)
      for (const nested of item.tokens.filter((t): t is Tokens.List => t.type === 'list')) {
        drawList(nested, indent + LIST_INDENT, quoteDepth)
      }
    }
  }

  const drawTable = (table: Tokens.Table, indent: number): void => {
    const cols = table.header.length
    if (cols === 0) return
    const left = st.x + indent
    const colWidth = (st.width - indent) / cols
    const pad = 2
    const wrapCell = (cell: Tokens.TableCell, bold: boolean): Run[][] =>
      wrapRuns(
        safeRuns(runsOf(cell.tokens)).map((r) => (bold ? { ...r, bold: true } : r)),
        st.fontFor,
        st.size,
        colWidth - 2 * pad
      )
    const header = table.header.map((c) => wrapCell(c, true))
    const rows = table.rows.map((row) => row.map((c) => wrapCell(c, false)))
    const heightOf = (cells: Run[][][]): number =>
      2 * pad + st.size + (Math.max(1, ...cells.map((c) => c.length)) - 1) * st.lineGap + 2

    let top = cur.y + st.size
    const drawRow = (cells: Run[][][], isHeader: boolean): void => {
      // shortcut: a row taller than a whole page runs off it; split rows if that ever matters
      const h = heightOf(cells)
      if (top - h < st.bottom) {
        cur.newPage()
        top = cur.y + st.size
        if (!isHeader) drawRow(header, true)
      }
      cells.forEach((lines, c) => {
        const cx = left + c * colWidth
        cur.page.drawRectangle({
          x: cx,
          y: top - h,
          width: colWidth,
          height: h,
          borderColor: st.gridColor,
          borderWidth: 0.5,
          ...(isHeader ? { color: st.headerFill } : {})
        })
        lines.forEach((line, i) => {
          drawRuns(cur.page, line, cx + pad, top - pad - st.size * 0.85 - i * st.lineGap, st.size, st.fontFor, st.color)
        })
      })
      top -= h
    }
    drawRow(header, true)
    for (const row of rows) drawRow(row, false)
    cur.y = top - 6 - st.size
  }

  const drawBlocks = (tokens: Token[], indent: number, quoteDepth: number): void => {
    for (const t of tokens) {
      if (t.type === 'space') continue
      if (!first) cur.y -= 3
      first = false
      switch (t.type) {
        case 'heading': {
          const h = t as Tokens.Heading
          const size = HEADING_SIZES[Math.min(h.depth, 3) - 1]
          cur.y -= 2
          drawParagraph(runsOf(h.tokens).map((r) => ({ ...r, bold: true })), indent, quoteDepth, size, st.headingColor)
          break
        }
        case 'paragraph':
          drawParagraph(runsOf((t as Tokens.Paragraph).tokens), indent, quoteDepth)
          break
        case 'list':
          drawList(t as Tokens.List, indent, quoteDepth)
          break
        case 'blockquote':
          drawBlocks((t as Tokens.Blockquote).tokens, indent + QUOTE_INDENT, quoteDepth + 1)
          break
        case 'table':
          drawTable(t as Tokens.Table, indent)
          break
        case 'hr':
          ensure(st.size)
          cur.page.drawLine({
            start: { x: st.x + indent, y: cur.y + st.size * 0.3 },
            end: { x: st.x + st.width, y: cur.y + st.size * 0.3 },
            thickness: 0.5,
            color: st.gridColor
          })
          cur.y -= st.lineGap
          break
        case 'code':
          drawParagraph([{ text: (t as Tokens.Code).text }], indent, quoteDepth)
          break
        default:
          drawParagraph([{ text: t.raw.trim() }], indent, quoteDepth)
      }
    }
  }

  drawBlocks(lexBlocks(src), 0, 0)
}
