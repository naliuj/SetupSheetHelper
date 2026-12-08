// Checks Cmd+L's mode cycle (src/shared/utils/nextModeWithContent.ts): it only visits modes with
// something to show, and does nothing when Table is the only one.
// Run with `node scripts/check_next_mode.mjs`; exits non-zero on any failure.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildSync } from 'esbuild'

const root = fileURLToPath(new URL('..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'next-mode-'))
const out = join(dir, 'nextMode.mjs')
buildSync({ entryPoints: [join(root, 'src/shared/utils/nextModeWithContent.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'error' })
const { nextModeWithContent } = await import(pathToFileURL(out).href)
rmSync(dir, { recursive: true, force: true })

let failures = 0
function check(name, got, expected) {
  const ok = got === expected
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      expected ${expected}\n      got      ${got}`}`)
}

// [from, hasLayout, hasPatchbay, expected]
const cases = [
  ['table', false, false, null],
  ['layout', false, false, null],
  ['table', true, false, 'layout'],
  ['layout', true, false, 'table'],
  ['patchbay', true, false, 'table'],
  ['table', false, true, 'patchbay'],
  ['patchbay', false, true, 'table'],
  ['layout', false, true, 'table'],
  ['table', true, true, 'layout'],
  ['layout', true, true, 'patchbay'],
  ['patchbay', true, true, 'table']
]
for (const [from, layout, patchbay, expected] of cases) {
  check(`${from}, layout ${layout ? 'yes' : 'no'}, patchbay ${patchbay ? 'yes' : 'no'} → ${expected}`, nextModeWithContent(from, layout, patchbay), expected)
}

if (failures) {
  console.log(`\n${failures} failure(s)`)
  process.exit(1)
}
console.log('\nAll checks passed')
