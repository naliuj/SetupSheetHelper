// Verifies migration 054 (setups gains a nullable parked_band) on a COPY of a real database, running
// the real migration code the way migrate.ts does. Same shape as test_051_bands_migration.cjs:
//   ELECTRON_RUN_AS_NODE=1 ./node_modules/.bin/electron scripts/test_054_parked_band_migration.cjs [db]
// [db] defaults to the demo profile's database, which is only read.
const Database = require('better-sqlite3')
const esbuild = require('esbuild')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const Module = require('node:module')

const source =
  process.argv[2] ??
  path.join(os.homedir(), 'Library/Application Support/Setup Sheet Helper (Demo)/setup-sheet-helper.sqlite')

const tsSource = fs.readFileSync(path.join(__dirname, '../src/main/db/migrations/054_parked_band.ts'), 'utf8')
const mod = new Module('054_parked_band')
mod._compile(esbuild.transformSync(tsSource, { loader: 'ts', format: 'cjs' }).code, '054_parked_band.js')

const copyPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'migration-054-')), 'copy.sqlite')
const src = new Database(source, { readonly: true, fileMustExist: true })
src.exec(`VACUUM INTO '${copyPath.replace(/'/g, "''")}'`)
src.close()

const db = new Database(copyPath)
let failures = 0
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`)
  if (!ok) failures++
}

const columns = () => db.pragma('table_info(setups)').map((c) => c.name)
if (columns().includes('parked_band')) db.exec('ALTER TABLE setups DROP COLUMN parked_band')
const before = db.prepare('SELECT * FROM setups ORDER BY id').all()

db.pragma('foreign_keys = OFF')
db.transaction(() => {
  mod.exports.run(db)
  const violations = db.pragma('foreign_key_check')
  if (violations.length > 0) throw new Error(`${violations.length} broken foreign key reference(s)`)
})()
db.pragma('foreign_keys = ON')

const col = db.pragma('table_info(setups)').find((c) => c.name === 'parked_band')
check('parked_band is a nullable TEXT column', col?.type === 'TEXT' && col.notnull === 0, JSON.stringify(col))
const after = db.prepare('SELECT * FROM setups ORDER BY id').all()
check('existing setups park nothing', after.every((r) => r.parked_band === null), `${after.length} setups`)
check(
  'existing values unchanged',
  JSON.stringify(after.map(({ parked_band, ...rest }) => rest)) === JSON.stringify(before)
)

const parked = { sourceName: 'Jazz Trio', startTime: '7:00 pm', notes: 'Upright bass', color: null }
const id = after[0]?.id
if (id != null) {
  db.prepare('UPDATE setups SET parked_band = ? WHERE id = ?').run(JSON.stringify(parked), id)
  const back = JSON.parse(db.prepare('SELECT parked_band FROM setups WHERE id = ?').get(id).parked_band)
  check('parked band round-trips', JSON.stringify(back) === JSON.stringify(parked))
}
check('integrity ok', db.pragma('integrity_check', { simple: true }) === 'ok')

db.close()
fs.rmSync(path.dirname(copyPath), { recursive: true, force: true })
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
