// Checks markdown in notes: the shared parser (src/shared/utils/markdown.ts) on the cases old plain
// notes could trip over, the mic-pool tag strip after formatting, and real PDF and spreadsheet
// exports of formatted row notes and long session notes (headings, lists, a checklist, a quote and
// a table) through exportSetupPdf / exportSetupSpreadsheet.
// Run with `node scripts/check_markdown_notes.mjs`; exits non-zero on any failure. Set KEEP=1 to
// keep the exported files and print where they are.
//
// Built the same way as check_band_exports.mjs: esbuild bundles the TypeScript, with Electron's
// save dialog and the repositories faked; pdf-lib and exceljs are the real ones.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import ExcelJS from 'exceljs'
import { PDFArray, PDFDocument, PDFName, StandardFonts, decodePDFRawStream } from 'pdf-lib'

const root = fileURLToPath(new URL('..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'markdown-notes-'))
const entry = join(dir, 'entry.ts')
const out = join(dir, 'markdownNotes.mjs')
const src = (path) => JSON.stringify(join(root, path))
writeFileSync(
  entry,
  [
    `export { inlineRuns, lexBlocks, plainText, hasFormatting } from ${src('src/shared/utils/markdown.ts')}`,
    `export { applyMicPoolNotesTag } from ${src('src/renderer/src/state/micPoolNotesTag.ts')}`,
    `export { exportSetupPdf } from ${src('src/main/pdf/exportSetupPdf.ts')}`,
    `export { exportSetupSpreadsheet } from ${src('src/main/spreadsheet/exportSetupSpreadsheet.ts')}`,
    `export { useSessionNoteTemplatesStore, parseTemplates } from ${src('src/renderer/src/state/sessionNoteTemplatesStore.ts')}`
  ].join('\n')
)
const FAKES = {
  electron: `export const dialog = { showSaveDialog: async () => ({ canceled: false, filePath: globalThis.__savePath }) }`,
  repositories: [
    'export const getSetupWithItems = () => globalThis.__setup',
    'export const getStudio = () => null',
    'export const listBuildings = () => []',
    'export const getSetting = () => null',
    'export const getMicsByIds = () => new Map()',
    'export const getPreampsByIds = () => new Map()',
    'export const getOutboardByIds = () => new Map()',
    'export const listCablesBySetup = () => []'
  ].join('\n'),
  importPatchbay: 'export const getPatchbayWithPoints = async () => null',
  empty: 'export {}'
}
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: out,
  logLevel: 'error',
  tsconfig: join(root, 'tsconfig.node.json'),
  banner: { js: `import { createRequire } from 'node:module'; const require = createRequire(${src('package.json')});` },
  plugins: [
    {
      name: 'fake-runtime-deps',
      setup(build) {
        build.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'fake' }))
        build.onResolve({ filter: /\/repositories\// }, () => ({ path: 'repositories', namespace: 'fake' }))
        build.onResolve({ filter: /\/importPatchbay$/ }, () => ({ path: 'importPatchbay', namespace: 'fake' }))
        build.onResolve({ filter: /^better-sqlite3$|\/db\/index$/ }, () => ({ path: 'empty', namespace: 'fake' }))
        build.onLoad({ filter: /.*/, namespace: 'fake' }, (args) => ({ contents: FAKES[args.path], loader: 'js' }))
      }
    }
  ]
})
const {
  inlineRuns,
  lexBlocks,
  plainText,
  hasFormatting,
  applyMicPoolNotesTag,
  exportSetupPdf,
  exportSetupSpreadsheet,
  useSessionNoteTemplatesStore,
  parseTemplates
} =
  await import(pathToFileURL(out).href)

let failures = 0
function check(name, got, expected) {
  const ok = JSON.stringify(got) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`}`)
}

console.log('inlineRuns')
check('every mark', inlineRuns('**b** _i_ *i2* ~~s~~ <u>u</u>'), [
  { text: 'b', bold: true },
  { text: ' ' },
  { text: 'i', italic: true },
  { text: ' ' },
  { text: 'i2', italic: true },
  { text: ' ' },
  { text: 's', strike: true },
  { text: ' ' },
  { text: 'u', underline: true }
])
check('nested', inlineRuns('***both*** <u>**bu**</u>'), [
  { text: 'both', italic: true, bold: true },
  { text: ' ' },
  { text: 'bu', bold: true, underline: true }
])
check('an escape prints its character', plainText(inlineRuns('\\*literal\\*')), '*literal*')
check('entities decode', plainText(inlineRuns('a &amp; b & c')), 'a & b & c')
for (const plain of ['~3ft back', '2 * 3 = 6', '# not a heading', '- not a list', '1. not a list', 'Snare [Building Office]', '> not a quote']) {
  const runs = inlineRuns(plain)
  check(`"${plain}" stays plain`, [plainText(runs), hasFormatting(plain, runs)], [plain, false])
}
check('a mic-pool tag survives bold before it', applyMicPoolNotesTag('**x** [Building Office]', null), '**x**')
check('and is replaced as usual', applyMicPoolNotesTag('**x** [Building Office]', 'personal'), '**x** [Personal Gear Locker]')

console.log('\nlexBlocks')
{
  const blocks = lexBlocks('- [ ] todo\n- [x] done\n\n| a | b |\n| --- | --- |\n| 1<br>2 | 3 |\n\nold line\nnext line')
  const list = blocks.find((t) => t.type === 'list')
  check('checklist items', list.items.map((i) => [i.task, i.checked]), [[true, false], [true, true]])
  const table = blocks.find((t) => t.type === 'table')
  check('a <br> in a table cell is a line break', plainText(inlineRuns(table.rows[0][0].text)), '1\n2')
  const para = blocks.find((t) => t.type === 'paragraph')
  check('a single newline is a line break', para.tokens.some((t) => t.type === 'br'), true)
}

// --- Real exports -------------------------------------------------------------------------------

let nextId = 1
const row = (fields = {}) => ({
  id: nextId++,
  setupId: 1,
  instrumentType: 'other',
  sourceName: '',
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
  ...fields
})
const COLUMNS = ['sourceName', 'mic', 'channel', 'notes']
const setupWith = (items, sessionNotes) => ({
  id: 1,
  studioId: 1,
  name: 'Notes',
  sessionDate: '2026-12-07',
  engineer: 'Sam',
  artist: null,
  sessionNotes,
  outboardColumnCount: 1,
  visibleColumns: COLUMNS,
  columnOrder: COLUMNS,
  items
})

const LONG_NOTES = [
  '# Plan',
  '',
  'Use **ribbon** on <u>guitar</u> and ~~the old~~ new *rug*.',
  '',
  '- [ ] Check SM57',
  '- [x] Tune drums',
  '',
  '1. Line check',
  '2. Soundcheck',
  '   - nested bullet',
  '',
  '> Quiet on the floor during takes.',
  '',
  'Rider: [the venue](https://example.com/rider) has the stage plot.',
  '',
  // Enough lines that the table below starts near the bottom of page 2 and crosses onto page 3.
  ...Array.from({ length: 99 }, (_, i) => `Paragraph ${i + 1} with enough words to wrap across the page width at nine points, more or less.`),
  '',
  '| Ch | Mic | Notes |',
  '| --- | --- | --- |',
  ...Array.from({ length: 12 }, (_, i) => `| ${i + 1} | KM184 | row ${i + 1} |`)
].join('\n')

const formatted = row({ sourceName: 'Kick', micText: 'D112', channel: 1, notes: 'Kick **in** _out_ <u>u</u> ~~old~~', color: '#0f172a' })
const plainRow = row({ sourceName: 'Snare', micText: 'SM57', channel: 2, notes: 'Snare top, 2 * 3 [Building Office]' })

async function exportPdf(setup, name) {
  globalThis.__setup = setup
  globalThis.__savePath = join(dir, name)
  const result = await exportSetupPdf({
    setupId: 1,
    layoutImageDataUrl: null,
    parts: { sheet: true, layout: false, patchbay: false },
    patchbayImage: null,
    coloredRows: true,
    orientation: 'portrait',
    density: 'normal'
  })
  return PDFDocument.load(readFileSync(result.filePath))
}
/** Per page: the strings drawn and the y of every text position. */
function pageOps(doc) {
  return doc.getPages().map((page) => {
    const contents = page.node.get(PDFName.of('Contents'))
    const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
    const ops = refs.map((ref) => Buffer.from(decodePDFRawStream(doc.context.lookup(ref)).decode()).toString('latin1')).join('\n')
    return {
      texts: [...ops.matchAll(/<([0-9A-Fa-f]*)> Tj/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1')),
      ys: [...ops.matchAll(/1 0 0 1 [-\d.]+ ([-\d.]+) Tm/g)].map((m) => Number(m[1]))
    }
  })
}
const fontNames = (doc) =>
  [...doc.context.enumerateIndirectObjects()]
    .map(([, obj]) => obj?.get?.(PDFName.of('BaseFont'))?.toString())
    .filter(Boolean)
    .sort()

console.log('\nPDF')
{
  const doc = await exportPdf(setupWith([formatted, plainRow], LONG_NOTES), 'notes.pdf')
  const pages = pageOps(doc)
  const texts = pages.flatMap((p) => p.texts)
  check('long session notes spill onto more pages', doc.getPageCount() > 1, true)
  check('every line sits at or above the bottom margin', pages.every((p) => p.ys.every((y) => y >= 36 - 0.01)), true)
  check('bold oblique and dingbats are embedded', ['/Helvetica-BoldOblique', '/ZapfDingbats'].every((f) => fontNames(doc).includes(f)), true)
  check('the heading is drawn', texts.includes('Plan'), true)
  check('markdown symbols are not printed', texts.some((t) => /\*\*|~~|<u>/.test(t)), false)
  // pdf-lib writes WinAnsi bytes, so the bullet reads back as 0x95 here
  check('a bullet and a number mark the lists', [texts.includes('\x95'), texts.includes('1.')], [true, true])
  const tablePage = pages.findIndex((p) => p.texts.includes('Ch'))
  check('the table starts after page 1', tablePage > 0, true)
  const later = pages.slice(tablePage + 1).filter((p) => p.texts.includes('KM184'))
  check('the table crosses a page break', later.length > 0, true)
  check('and repeats its header row there', later.every((p) => p.texts.includes('Ch')), true)
  check('plain notes print unchanged', texts.includes('Snare top, 2 * 3 [Building Office]'), true)
  check('formatted notes print their text', ['in', 'out', 'old'].every((t) => texts.some((s) => s.includes(t))), true)
}
{
  // Runs on one line are drawn one after another, so each must start where the last one's drawn
  // (unkerned) text ends, or the space at the boundary is covered: "Trackbass", "anoverdub".
  const doc = await exportPdf(
    setupWith([plainRow], 'Track **bass and piano** together first, then drums and sax. Vocal is an <u>overdub</u>, ~~no click~~ click at 132.'),
    'spaces.pdf'
  )
  const fonts = { Helvetica: await doc.embedFont(StandardFonts.Helvetica), 'Helvetica-Bold': await doc.embedFont(StandardFonts.HelveticaBold) }
  const page = doc.getPages()[0]
  const contents = page.node.get(PDFName.of('Contents'))
  const ops = (contents instanceof PDFArray ? contents.asArray() : [contents])
    .map((ref) => Buffer.from(decodePDFRawStream(doc.context.lookup(ref)).decode()).toString('latin1'))
    .join('\n')
  const fontKeys = page.node.Resources().lookup(PDFName.of('Font'))
  const runs = [...ops.matchAll(/\/(\S+) ([\d.]+) Tf[\s\S]*?1 0 0 1 ([-\d.]+) ([-\d.]+) Tm\s*<([0-9A-Fa-f]*)> Tj/g)].map((m) => ({
    font: doc.context.lookup(fontKeys.get(PDFName.of(m[1]))).get(PDFName.of('BaseFont')).decodeText(),
    size: Number(m[2]),
    x: Number(m[3]),
    y: Number(m[4]),
    text: Buffer.from(m[5], 'hex').toString('latin1')
  }))
  const line = runs.filter((r) => r.y === runs.find((s) => s.text.startsWith('Track'))?.y)
  const lineText = line.map((r) => r.text).join('')
  check('a formatted run keeps the spaces around it', ['Track bass', 'an overdub', 'overdub, no click click'].every((t) => lineText.includes(t)), true)
  const unkerned = (r) => [...r.text].reduce((w, ch) => w + fonts[r.font].widthOfTextAtSize(ch, r.size), 0)
  check('each run starts where the one before it ends', line.slice(1).every((r, i) => Math.abs(r.x - line[i].x - unkerned(line[i])) < 0.01), true)
}

async function exportXlsx(setup, name) {
  globalThis.__setup = setup
  globalThis.__savePath = join(dir, name)
  const result = await exportSetupSpreadsheet({ setupId: 1, layoutImageDataUrl: null, patchbayImage: null })
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(result.filePath)
  return wb
}

console.log('\nSpreadsheet')
{
  const wb = await exportXlsx(setupWith([formatted, plainRow], LONG_NOTES), 'notes.xlsx')
  check('no separate notes sheet', wb.worksheets.map((ws) => ws.name), ['Notes'])
  const sheet = wb.worksheets[0]
  const notesCol = COLUMNS.indexOf('notes') + 1
  const rich = sheet.getRow(2).getCell(notesCol).value
  check(
    'formatted notes are rich text',
    rich.richText.map((r) => [r.text, !!r.font.bold, !!r.font.italic, !!r.font.underline, !!r.font.strike]),
    [
      ['Kick ', false, false, false, false],
      ['in', true, false, false, false],
      [' ', false, false, false, false],
      ['out', false, true, false, false],
      [' ', false, false, false, false],
      ['u', false, false, true, false],
      [' ', false, false, false, false],
      ['old', false, false, false, true]
    ]
  )
  check('and keep the colored row\'s text color', rich.richText.every((r) => r.font.color?.argb === 'FFFFFFFF'), true)
  check('plain notes stay a plain string', sheet.getRow(3).getCell(notesCol).value, 'Snare top, 2 * 3 [Building Office]')

  const textOf = (v) => (v?.richText ? v.richText.map((t) => t.text).join('') : v ?? '')
  const rows = []
  sheet.eachRow((r, n) => rows.push({ n, values: r.values.slice(1).map(textOf), height: r.height }))
  const label = rows.find((r) => r.values[0] === 'Session notes')
  check('a label one blank row under the data', label?.n, 5)
  check('the header row is still the frozen row 1', [sheet.views[0].ySplit, rows[0].values[0]], [1, 'Source name'])
  const after = rows.filter((r) => r.n > label.n)
  const first = sheet.getCell(label.n + 1, 1)
  check('the notes text starts with the bold heading', [textOf(first.value).split('\n')[0], first.value.richText[0].font.bold], ['Plan', true])
  check('text cells span every column', sheet.getCell(label.n + 1, COLUMNS.length).isMerged, true)
  const firstText = textOf(first.value)
  check('lists stay in the text cell, one item per line', ['☐ Check SM57\n☑ Tune drums', '1. Line check\n2. Soundcheck\n    • nested bullet'].every((t) => firstText.includes(t)), true)
  const quote = first.value.richText.find((t) => t.text.includes('Quiet'))
  check('quotes are gray italic', [quote.font.italic, quote.font.color?.argb], [true, 'FF6B6B6B'])
  const textCells = after.filter((r) => sheet.getCell(r.n, 1).isMerged && !r.values.includes('Ch'))
  check('long notes split into several cells', textCells.length > 1, true)
  check('no row passes Excel\'s height limit', after.every((r) => (r.height ?? 0) <= 409), true)
  check('every text cell sets its height', textCells.every((r) => r.height > 15), true)
  const linkRow = after.find((r) => sheet.getCell(r.n, 1).value?.hyperlink)
  const linkCell = linkRow && sheet.getCell(linkRow.n, 1).value
  check('a block with a link is its own clickable cell', [linkCell?.hyperlink, textOf(linkCell?.text)], [
    'https://example.com/rider',
    'Rider: the venue (https://example.com/rider) has the stage plot.'
  ])
  check('and its link text is blue and underlined', linkCell.text.richText.filter((t) => t.font.underline).map((t) => t.text), [
    'the venue (https://example.com/rider)'
  ])
  check('the text around it stays in plain cells', [textOf(first.value).includes('Rider'), !!sheet.getCell(linkRow.n + 1, 1).value?.hyperlink], [false, false])
  const header = after.find((r) => r.values[0] === 'Ch')
  check('table cells are separate columns', header.values.slice(0, 3), ['Ch', 'Mic', 'Notes'])
  check('the table header is bold and bordered', [sheet.getCell(header.n, 1).value.richText[0].font.bold, !!sheet.getCell(header.n, 2).border?.top], [true, true])
  check('table rows follow', after.find((r) => r.values[0] === '12').values.slice(0, 3), ['12', 'KM184', 'row 12'])
}
{
  const wb = await exportXlsx(setupWith([plainRow], '  '), 'empty.xlsx')
  check('no notes rows without notes', wb.worksheets[0].rowCount, 2)
}

// Session notes templates: one app setting, saved by name.
{
  const saved = {}
  globalThis.window = { api: { settings: { get: async (k) => saved[k] ?? null, set: async (k, v) => (saved[k] = v) } } }
  check('garbage template settings read as none', [parseTemplates('{'), parseTemplates('{"a":1}'), parseTemplates('[{"id":1}]')], [[], [], []])
  const store = useSessionNoteTemplatesStore.getState()
  const live = store.save('Live band', '# Live')
  store.save('Overdubs', '- [ ] click')
  check('saving the same name replaces that template', [store.save(' live BAND ', '# Live v2'), useSessionNoteTemplatesStore.getState().templates.length], [live, 2])
  check('rename refuses a name in use or blank', [store.rename(live, 'overdubs'), store.rename(live, '  '), store.rename(live, 'Gig')], [false, false, true])
  await useSessionNoteTemplatesStore.getState().load()
  check(
    'templates round-trip through the setting, in name order',
    useSessionNoteTemplatesStore.getState().templates.map((t) => [t.name, t.markdown]),
    [['Gig', '# Live v2'], ['Overdubs', '- [ ] click']]
  )
}

if (process.env.KEEP) console.log(`\nFiles kept in ${dir}`)
else rmSync(dir, { recursive: true, force: true })
console.log(failures ? `\n${failures} failure(s)` : '\nAll passed')
process.exit(failures ? 1 : 0)
