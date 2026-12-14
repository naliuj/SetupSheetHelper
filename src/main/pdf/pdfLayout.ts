import type { PDFFont } from 'pdf-lib'
import type { Run } from '@shared/utils/markdown'
import { bandIndexes } from '@shared/utils/bands'
import { tieLineKey } from '@shared/utils/tieLine'

// Pure layout math for the setup-sheet PDF table — no electron/db/pdf-document dependencies, so it
// can be unit-tested in plain node. exportSetupPdf.ts owns the actual drawing.

/** A column's natural (unfitted) width plus a floor it won't shrink below when auto-fitting. Text
 *  columns get generous floors so long content has room before wrapping; numeric columns stay tight. */
export interface ColumnSpec {
  key: string
  label: string
  width: number
  minWidth: number
}

export interface RenderColumn {
  key: string
  label: string
  width: number
}

// Text columns receive any leftover width when the table is narrower than the page (so long text
// gets more room before it wraps); numeric columns stay at their natural width.
const TEXT_COLUMN_KEYS = new Set(['sourceName', 'mic', 'outboard', 'notes'])

export function isTextColumn(key: string): boolean {
  return TEXT_COLUMN_KEYS.has(key)
}

/** Characters that have a sensible ASCII reading. Only characters WinAnsi genuinely cannot encode
 *  belong here — mapping one it can (bullet, ellipsis, en/em dash, the curly quotes) would
 *  needlessly degrade text that was already fine. */
const WINANSI_REPLACEMENTS = new Map<string, string>([
  ['\u2192', '->'],
  ['\u2190', '<-'],
  ['\u2194', '<->'],
  ['\u21d2', '=>'],
  ['\u2713', 'x'],
  ['\u2714', 'x'],
  ['\u2717', 'x'],
  ['\u2718', 'x'],
  ['\u26a0', '!'],
  ['\u2248', '~'],
  ['\u2264', '<='],
  ['\u2265', '>='],
  ['\u2260', '!='],
  ['\u266d', 'b'],
  ['\u266f', '#'],
  // Latin letters that do NOT decompose under NFKD, so the normalization pass below cannot save
  // them. Polish and Croatian names are the realistic case.
  ['\u0142', 'l'],
  ['\u0141', 'L'],
  ['\u0111', 'd'],
  ['\u0110', 'D'],
  ['\u0131', 'i'],
  ['\u0127', 'h'],
  ['\u0126', 'H']
])

/** The 27 printable characters WinAnsi places in 0x80-0x9F, where Latin-1 has control codes. */
const WINANSI_HIGH_RANGE = new Set(
  '\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d' +
    '\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178'
)

function isWinAnsiEncodable(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0
  if (code >= 0x20 && code <= 0x7e) return true
  if (code >= 0xa0 && code <= 0xff) return true
  return WINANSI_HIGH_RANGE.has(ch)
}

/** Makes `text` safe to measure and draw in a WinAnsi-encoded font.
 *
 *  This is not cosmetic. pdf-lib throws on a character the encoding cannot represent, and it
 *  throws during MEASUREMENT — so one pasted arrow, one emoji, or one accented name anywhere in a
 *  setup aborts the whole export before a single byte is written, and the user gets no file at
 *  all rather than a file with an odd-looking character in it.
 *
 *  Three passes, cheapest first: a small map of characters with an obvious ASCII reading; NFKD
 *  normalization, which splits an accented letter into a base letter plus a combining mark so
 *  "Dvořák" degrades to "Dvorak" rather than "Dvo?ak"; then '?' for anything still unencodable. */
export function sanitizeForWinAnsi(text: string): string {
  if (!text) return text

  let out = ''
  for (const ch of text) {
    // Every caller runs the result through wrapText, which splits paragraphs on '\n' itself.
    if (ch === '\n') {
      out += ch
      continue
    }
    if (ch === '\t') {
      out += ' '
      continue
    }
    if (ch === '\r') continue
    if (isWinAnsiEncodable(ch)) {
      out += ch
      continue
    }
    const mapped = WINANSI_REPLACEMENTS.get(ch)
    if (mapped !== undefined) {
      out += mapped
      continue
    }
    // Strip combining marks left behind by the decomposition; if what remains is encodable, the
    // accented letter survives as its base letter.
    const decomposed = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    out += decomposed.length > 0 && [...decomposed].every(isWinAnsiEncodable) ? decomposed : '?'
  }
  return out
}

/** Greedy word-wrap: break `text` into lines that each fit within `maxWidth` at the given font/size.
 *  A single token longer than `maxWidth` is hard-broken character-by-character so nothing overflows. */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (!text) return ['']
  const fits = (s: string): boolean => font.widthOfTextAtSize(s, size) <= maxWidth
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (fits(candidate)) {
        line = candidate
        continue
      }
      if (line) lines.push(line)
      // The word itself may still be wider than the column — hard-break it.
      if (fits(word)) {
        line = word
      } else {
        let chunk = ''
        for (const ch of word) {
          if (fits(chunk + ch)) {
            chunk += ch
          } else {
            if (chunk) lines.push(chunk)
            chunk = ch
          }
        }
        line = chunk
      }
    }
    if (line) lines.push(line)
  }
  return lines.length > 0 ? lines : ['']
}

export type FontFor = (run: Run) => PDFFont

const sameStyle = (a: Run, b: Run): boolean =>
  !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.strike === !!b.strike && !!a.underline === !!b.underline

function mergeRuns(line: Run[]): Run[] {
  const out: Run[] = []
  for (const r of line) {
    const last = out[out.length - 1]
    if (last && sameStyle(last, r)) last.text += r.text
    else out.push({ ...r })
  }
  return out
}

/** Width as drawText lays it out: pdf-lib's widthOfTextAtSize subtracts kerning pairs, but drawText
 *  draws without kerning, so measuring a whole run would start the next run too far left. */
export const drawnWidth = (font: PDFFont, text: string, size: number): number =>
  [...text].reduce((w, ch) => w + font.widthOfTextAtSize(ch, size), 0)

export const runsWidth = (line: Run[], fontFor: FontFor, size: number): number =>
  line.reduce((w, r) => w + drawnWidth(fontFor(r), r.text, size), 0)

/** wrapText for styled runs: same greedy wrap, but a word may span runs (`**Ki**ck`) and each
 *  piece is measured in its own font. A space keeps the style of the run it was typed in, so an
 *  underline runs on under it. Runs must already be WinAnsi-safe. */
export function wrapRuns(runs: Run[], fontFor: FontFor, size: number, maxWidth: number): Run[][] {
  const paragraphs: Run[][] = [[]]
  for (const r of runs) {
    r.text.split('\n').forEach((part, i) => {
      if (i > 0) paragraphs.push([])
      if (part) paragraphs[paragraphs.length - 1].push({ ...r, text: part })
    })
  }
  const lines: Run[][] = []
  for (const para of paragraphs) {
    const words: { space: Run | null; segs: Run[] }[] = []
    let current: Run[] | null = null
    let space: Run | null = null
    for (const r of para) {
      for (const piece of r.text.split(/(\s+)/)) {
        if (!piece) continue
        if (/^\s+$/.test(piece)) {
          current = null
          space = { ...r, text: ' ' }
          continue
        }
        if (!current) {
          current = []
          words.push({ space: words.length > 0 ? space : null, segs: current })
        }
        current.push({ ...r, text: piece })
      }
    }
    if (words.length === 0) {
      lines.push([])
      continue
    }
    let line: Run[] = []
    let lineWidth = 0
    for (const word of words) {
      const w = runsWidth(word.segs, fontFor, size)
      const sw = line.length > 0 && word.space ? runsWidth([word.space], fontFor, size) : 0
      if (line.length > 0 && lineWidth + sw + w <= maxWidth) {
        if (word.space) line.push(word.space)
        line.push(...word.segs)
        lineWidth += sw + w
        continue
      }
      if (line.length > 0) lines.push(line)
      if (w <= maxWidth) {
        line = [...word.segs]
        lineWidth = w
        continue
      }
      // Wider than the column on its own: hard-break it character by character.
      line = []
      lineWidth = 0
      for (const seg of word.segs) {
        for (const ch of seg.text) {
          const piece = { ...seg, text: ch }
          const cw = runsWidth([piece], fontFor, size)
          if (line.length > 0 && lineWidth + cw > maxWidth) {
            lines.push(line)
            line = []
            lineWidth = 0
          }
          line.push(piece)
          lineWidth += cw
        }
      }
    }
    if (line.length > 0) lines.push(line)
  }
  return lines.length > 0 ? lines.map(mergeRuns) : [[]]
}

/** withEllipsis for runs: trims from the end until the line plus "…" fits. */
export function ellipsizeRuns(line: Run[], fontFor: FontFor, size: number, maxWidth: number): Run[] {
  const out = line.map((r) => ({ ...r }))
  const tail = (): Run => out[out.length - 1] ?? { text: '' }
  const withDots = (): Run[] => [...out.slice(0, -1), { ...tail(), text: tail().text.trimEnd() + '\u2026' }]
  while (out.length > 0 && runsWidth(withDots(), fontFor, size) > maxWidth) {
    const last = tail()
    last.text = last.text.slice(0, -1)
    if (!last.text.trimEnd()) out.pop()
  }
  return out.length > 0 ? withDots() : [{ text: '\u2026' }]
}

export const runsText = (line: Run[]): string => line.map((r) => r.text).join('')

/** Scale/allot the visible columns to exactly fill `usableWidth`. Over-wide tables shrink
 *  proportionally (respecting each column's floor); narrow tables hand the slack to text columns. */
export function fitColumns(columns: ColumnSpec[], usableWidth: number): RenderColumn[] {
  const total = columns.reduce((w, c) => w + c.width, 0)

  if (total > usableWidth) {
    // Shrink toward each column's minWidth. Distribute the overflow across the shrinkable slack
    // (width - minWidth) so tight numeric columns keep their size and text columns give the most.
    const minTotal = columns.reduce((w, c) => w + c.minWidth, 0)
    const shrinkable = total - minTotal
    const overflow = total - usableWidth
    // If even the minimums don't fit (extreme column count), fall back to a flat proportional scale.
    if (shrinkable <= 0 || minTotal > usableWidth) {
      const scale = usableWidth / total
      return columns.map((c) => ({ key: c.key, label: c.label, width: c.width * scale }))
    }
    return columns.map((c) => {
      const slack = c.width - c.minWidth
      return { key: c.key, label: c.label, width: c.width - overflow * (slack / shrinkable) }
    })
  }

  const slack = usableWidth - total
  if (slack > 0) {
    // Pour all the leftover width into Notes — the free-form, usually-longest column — so the
    // fixed left-hand columns stay tight against their content instead of spreading across the
    // page and leaving big gaps after short entries like "D6". If Notes was omitted (blank
    // everywhere), fall back to spreading the slack across the other text columns.
    const hasNotes = columns.some((c) => c.key === 'notes')
    if (hasNotes) {
      return columns.map((c) => ({ key: c.key, label: c.label, width: c.key === 'notes' ? c.width + slack : c.width }))
    }
    const textCols = columns.filter((c) => isTextColumn(c.key))
    if (textCols.length > 0) {
      const per = slack / textCols.length
      return columns.map((c) => ({
        key: c.key,
        label: c.label,
        width: isTextColumn(c.key) ? c.width + per : c.width
      }))
    }
  }
  return columns.map((c) => ({ key: c.key, label: c.label, width: c.width }))
}

/** Ids of the rows whose tie line another row in the SAME band also uses. Each band is patched on
 *  its own, so one tie line reused across bands is not a clash. A sheet without bands is one band,
 *  which is the old whole-sheet check. */
export function tieLineConflictIds<T extends { id: number; instrumentType: string; tieLine: string | null }>(
  items: T[]
): Set<number> {
  const bands = bandIndexes(items)
  const idsByKey = new Map<string, number[]>()
  items.forEach((item, i) => {
    if (item.tieLine == null) return
    const key = `${bands[i]}:${tieLineKey(item.tieLine)}`
    idsByKey.set(key, [...(idsByKey.get(key) ?? []), item.id])
  })
  return new Set([...idsByKey.values()].filter((ids) => ids.length > 1).flat())
}
