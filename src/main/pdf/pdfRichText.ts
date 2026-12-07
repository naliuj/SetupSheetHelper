import type { PDFPage, RGB } from 'pdf-lib'
import type { Run } from '@shared/utils/markdown'
import type { FontFor } from './pdfLayout'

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
    const w = font.widthOfTextAtSize(run.text, size)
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
