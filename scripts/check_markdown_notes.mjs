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
import { PDFArray, PDFDocument, PDFName, decodePDFRawStream } from 'pdf-lib'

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
    `export { exportSetupSpreadsheet } from ${src('src/main/spreadsheet/exportSetupSpreadsheet.ts')}`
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
const { inlineRuns, lexBlocks, plainText, hasFormatting, applyMicPoolNotesTag, exportSetupPdf, exportSetupSpreadsheet } =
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
  check('sheets', wb.worksheets.map((ws) => ws.name), ['Notes', 'Session Notes'])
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

  const notes = wb.getWorksheet('Session Notes')
  const values = []
  notes.eachRow((r) => values.push(r.values.slice(1).map((v) => (v?.richText ? v.richText.map((t) => t.text).join('') : v))))
  check('the heading comes first, in bold', [values[0][0], notes.getCell('A1').value.richText[0].font.bold], ['Plan', true])
  check('checklist items carry boxes', values.filter((v) => /^[☐☑] /.test(v[0] ?? '')).map((v) => v[0]), ['☐ Check SM57', '☑ Tune drums'])
  check('numbered items carry numbers', values.filter((v) => /^\d\. /.test(v[0] ?? '')).map((v) => v[0]), ['1. Line check', '2. Soundcheck'])
  check('table cells are separate columns', values.find((v) => v[0] === 'Ch'), ['Ch', 'Mic', 'Notes'])
  check('table rows follow', values.find((v) => v[0] === '12'), ['12', 'KM184', 'row 12'])
}
{
  const wb = await exportXlsx(setupWith([plainRow], '  '), 'empty.xlsx')
  check('no Session Notes sheet without notes', wb.worksheets.map((ws) => ws.name), ['Notes'])
}

if (process.env.KEEP) console.log(`\nFiles kept in ${dir}`)
else rmSync(dir, { recursive: true, force: true })
console.log(failures ? `\n${failures} failure(s)` : '\nAll passed')
process.exit(failures ? 1 : 0)
