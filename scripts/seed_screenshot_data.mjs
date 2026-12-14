// Fills the demo profile with believable data for manual screenshots: a handful of named setups
// across the Berklee studios, two setup folders, a fully built Studio 2 setup (rows, room
// layout blocks, patch cables), a three-band rock setup in Studio A and one custom studio. Run with
// `npm run seed:screenshots`, with the demo app quit.
//
// Rerunnable: it first deletes EVERY setup and setup folder in the target database, which is fine
// for the disposable demo profile and is why it refuses the live profile outright. Needs the demo
// to have been launched once and onboarded with Berklee data (it looks Studio 2 up by name).
//
// Uses node:sqlite rather than better-sqlite3, so no native-module rebuild is needed either way.
// Patch cables sit on real jacks: the app's own jack detection runs on the bundled Studio 2
// drawing (same temp-copy trick as check_patch_points.mjs) and jacks are picked by section + label.

import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const { resolveDbPath, defaultDbPath, DB_FILE } = createRequire(import.meta.url)('./lib/appDbPath.cjs')

const DEMO_DB = join(homedir(), 'Library', 'Application Support', 'Setup Sheet Helper (Demo)', DB_FILE)
const dbPath = resolveDbPath(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? DEMO_DB)
if (dbPath === defaultDbPath()) {
  console.error('Refusing to seed the live profile: this script deletes every setup first.')
  process.exit(1)
}

let holders = ''
try {
  holders = execFileSync('lsof', ['--', dbPath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore']
  })
} catch {
  holders = '' // lsof exits 1 when nothing has the file open
}
if (holders.trim()) {
  console.error('The app still has this database open. Quit it first, then re-run.')
  process.exit(1)
}

// ---- Studio 2 jacks, from the app's own detector ----------------------------------------------

async function studio2Jacks() {
  const temp = mkdtempSync(join(tmpdir(), 'seed-jacks-'))
  try {
    const pdfjs = import.meta.resolve('pdfjs-dist/legacy/build/pdf.mjs')
    writeFileSync(join(temp, 'patchbay.mts'), readFileSync(join(root, 'src/shared/types/patchbay.ts'), 'utf8'))
    const detector = readFileSync(join(root, 'src/main/pdf/detectPatchPoints.ts'), 'utf8')
      .replace("'@shared/types/patchbay'", "'./patchbay.mts'")
      .replace("'pdfjs-dist/legacy/build/pdf.mjs'", JSON.stringify(pdfjs))
    writeFileSync(join(temp, 'detectPatchPoints.mts'), detector)
    const { readPatchbayPdf } = await import(pathToFileURL(join(temp, 'detectPatchPoints.mts')).href)
    const { points } = await readPatchbayPdf(join(root, 'resources/patchbays/studio_2.pdf'))
    return points
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

const points = await studio2Jacks()
/** A jack by its strip heading and label; labels repeat across strips, so both are needed. */
function jack(section, label) {
  const found = points.filter((p) => p.section === section && p.label === label)
  if (found.length !== 1) throw new Error(`Studio 2 jack "${section}" / "${label}": found ${found.length}`)
  return found[0]
}

// ---- Content ----------------------------------------------------------------------------------

const FOLDERS = ['Fall 2026 Recitals', 'Client Sessions']

const DRUMS = '#94a3b8'
const BASS = '#86efac'
const GUITAR = '#fcd34d'
const KEYS = '#c084fc'
const HORNS = '#fb923c'
const VOX = '#f87171'

/** One sheet row. `extra` takes cue, pre (preamp), ob (outboard), p48, pair, notes, flip, and key:
 *  in a multi-band setup, rows sharing a key are the same source in different bands (the copy key
 *  "Add band" would give them); it defaults to the source name. */
const row = (channel, source, mic, tie, color, extra = {}) => ({ channel, source, mic, tie, color, ...extra })
const band = (name, start, notes) => ({ band: name, start, notes })

const JAZZ_ROWS = [
  row(1, 'Kick In', 'Beta 52A', '37', DRUMS, { cue: '1', notes: 'Inside the port, about 3 in back' }),
  row(2, 'Kick Out', 'U 47 FET', '38', DRUMS, { p48: 1 }),
  row(3, 'Snare Top', 'SM-57', '39', DRUMS, { cue: '2' }),
  row(4, 'Snare Bottom', 'SM-57', '40', DRUMS, { flip: 1 }),
  row(5, 'Hi-Hat', 'KM 184', '41', DRUMS, { p48: 1 }),
  row(6, 'Rack Tom', 'MD 421', '42', DRUMS),
  row(7, 'Floor Tom', 'MD 421', '43', DRUMS),
  row(8, 'OH L', 'C414 XLII', '44', DRUMS, { cue: '3', p48: 1, pair: 'oh' }),
  row(9, 'OH R', 'C414 XLII', '45', DRUMS, { cue: '4', p48: 1, pair: 'oh' }),
  row(10, 'Upright Bass', 'U 87 Ai', '13', BASS, {
    pre: 'Millennia Media STT-1',
    ob: 'Tube-Tech CL-1B',
    p48: 1,
    notes: 'Below the bridge, 8 in off'
  }),
  row(11, 'Bass DI', 'JDI Passive', '14', BASS, { cue: '5', notes: 'Ground lift off' }),
  row(12, 'Piano L', '4006C Omni', '25', KEYS, { cue: '7', pre: 'API 512c', p48: 1, pair: 'piano' }),
  row(13, 'Piano R', '4006C Omni', '26', KEYS, { cue: '8', pre: 'API 512c', p48: 1, pair: 'piano' }),
  row(14, 'Tenor Sax', 'R-121', '15', HORNS, { cue: '6', pre: 'GML 2020' }),
  row(15, 'Vocal', 'M 149 Tube', '249', VOX, {
    cue: '9',
    pre: 'Universal Audio 6176',
    ob: 'Universal Audio 1176LN',
    notes: 'Pop filter, 6 in'
  })
]

// label, shape, color, x, y (centers, room pixels), width, height, rotation, player, kind, mark data
const JAZZ_BLOCKS = [
  ['Drums', 'rect', '#64748b', 826, 791, 140, 120, 0, 'Theo'],
  ['Piano', 'rect', '#a855f7', 508, 409, 102, 144, -54, 'Marcus'],
  ['Upright Bass', 'circle', '#22c55e', 409, 687, 84, 84, 0, 'Ana'],
  ['Tenor Sax', 'circle', '#fb923c', 269, 578, 76, 76, 0, 'Jules'],
  ['Vocal Mic', 'circle', '#f87171', 987, 330, 76, 76, 0, 'Nina'],
  ['DI Box', 'rect', '#14b8a6', 479, 751, 56, 44, 0, null],
  ['Gobo', 'rect', '#94a3b8', 214, 625, 120, 30, 35, null],
  ['Gobo', 'rect', '#94a3b8', 373, 753, 120, 30, 37, null],
  ['Gobo', 'rect', '#94a3b8', 338, 635, 120, 30, -53, null],
  ['Lid closed', 'rect', '#f8e28a', 269, 433, 248, 46, 0, null, 'note'],
  [
    '',
    'rect',
    '#ef4444',
    559,
    356,
    107,
    149,
    -90,
    null,
    'mark',
    '{"tool":"arrow","color":"#ef4444","size":4,"points":[87.87,19,19,130.34]}'
  ]
]

const RED = '#ef4444'
const BLUE = '#3b82f6'
const GREEN = '#22c55e'
const YELLOW = '#fcd34d'
const MIC_LINES = 'MICROPHONE LINES'
const LINE_IN = "LINE (LINE 'B') INPUT"
// from [section, label], to [section, label], color (Studio 2's patchbay)
const JAZZ_CABLES = [
  [[MIC_LINES, 'A10'], ['MILLENNIA', 'CC16 · MIC'], RED],
  [['MILLENNIA', 'DD16 · DIR'], [LINE_IN, 'D10'], RED],
  [[MIC_LINES, 'A12'], ['512C', 'CC36 · IN'], BLUE],
  [[MIC_LINES, 'A13'], ['512C', 'CC37 · IN'], BLUE],
  [['512C', 'DD36 · OUT'], [LINE_IN, 'D12'], BLUE],
  [['512C', 'DD37 · OUT'], [LINE_IN, 'D13'], BLUE],
  [[MIC_LINES, 'A14'], ['GML 2020', 'CC29 · MIC'], GREEN],
  [['GML 2020', 'DD30 · LINE'], [LINE_IN, 'D14'], GREEN],
  [[MIC_LINES, 'A15'], ['6176 #1 IN', 'CC18 · MIC'], RED],
  [['6176 #1 OUT', 'DD19 · LINE'], [LINE_IN, 'D15'], RED],
  [['INSERTION SEND', 'E10'], ['CL1B', 'CC24 · IN'], YELLOW],
  [['CL1B', 'DD24 · OUT'], ['INSERTION RETURN', 'F10'], YELLOW],
  [['INSERTION SEND', 'E15'], ['1176', 'CC6 · IN'], YELLOW],
  [['1176', 'DD6 · OUT'], ['INSERTION RETURN', 'F15'], YELLOW]
]

const JAZZ_NOTES = `## Plan

Track **bass and piano** together first, then drums and sax. Vocal is an <u>overdub</u>, ~~no click~~ click at 132.

- [x] Piano tuned to A440
- [x] Gobos around the upright
- [ ] Check the 1176 on the vocal

> Lid closed on the piano for the first take.

| Song | Key | Tempo |
| --- | --- | --- |
| Blue Harbor | F | 132 |
| Late Light | Bb | 76 |`

// Shared drum kit and backline, so later bands show only the real changeover work.
const rockDrums = (snareTop = 'SM-57') => [
  row(1, 'Kick In', 'Beta 52A', '1', DRUMS),
  row(2, 'Kick Out', 'D-112', '2', DRUMS),
  row(3, 'Snare Top', snareTop, '3', DRUMS, { cue: '1' }),
  row(4, 'Snare Bottom', 'SM-57', '4', DRUMS, { flip: 1 }),
  row(5, 'Hi-Hat', 'SM-81', '5', DRUMS, { p48: 1 }),
  row(6, 'Rack Tom', 'MD 421', '6', DRUMS),
  row(7, 'Floor Tom', 'MD 421', '7', DRUMS),
  row(8, 'OH L', 'C414 XL', '8', DRUMS, { p48: 1, pair: 'oh' }),
  row(9, 'OH R', 'C414 XL', '9', DRUMS, { p48: 1, pair: 'oh' })
]
const bassDi = row(10, 'Bass DI', 'JDI', '10', BASS, { cue: '2' })
const bassAmp = row(11, 'Bass Amp', 'RE-20', '11', BASS, { ob: 'DBX 165A' })
const leadVox = (mic, p48 = 0) =>
  row(14, 'Lead Vox', mic, '14', VOX, { cue: '5', pre: 'Universal Audio 6176', ob: 'UREI 1176LN', p48 })

const ROCK_ROWS = [
  band('Glass Harbor', '7:00 PM', 'Four-piece: two guitars, bass, drums, lead and backing vocals'),
  ...rockDrums(),
  bassDi,
  bassAmp,
  row(12, 'Gtr 1', 'SM-57', '12', GUITAR, { cue: '3', notes: 'Off-axis, edge of the cone' }),
  row(13, 'Gtr 2', 'R-121', '13', GUITAR, { cue: '4' }),
  leadVox('SM-7B'),
  row(15, 'BGV', 'SM-58', '15', VOX),
  band('The Static Hours', '8:15 PM', 'Same kit and bass rig; keys replace the second guitar'),
  ...rockDrums(),
  bassDi,
  bassAmp,
  row(12, 'Gtr 1', 'SM-57', '12', GUITAR, { cue: '3' }),
  row(13, 'Keys DI', 'JDI', '13', KEYS, { cue: '4', notes: 'Stage piano, mono out' }),
  leadVox('U 47 FET', 1),
  row(15, 'BGV', 'SM-58', '15', VOX),
  band('Velvet Riot', '9:30 PM', 'Power trio, singer plays guitar; bass amp only'),
  ...rockDrums('Beta 57A'),
  bassAmp,
  row(12, 'Gtr 1', 'SM-57', '12', GUITAR, { cue: '3' }),
  leadVox('SM-7B')
]

// [name, building, studio, folder, date, engineer, artist, { rows, blocks, cables }]
const SETUPS = [
  ['Senior Recital: Dana Okafor', '150', 'Studio A', 'Fall 2026 Recitals', '2026-12-05', 'Priya Raman', 'Dana Okafor'],
  [
    'Senior Recital: The Halvorsen Trio',
    '150',
    'Studio B',
    'Fall 2026 Recitals',
    '2026-12-09',
    'Marcus Webb',
    'The Halvorsen Trio'
  ],
  ['Gospel Choir Session', '150', 'Studio A76', 'Client Sessions', '2026-11-21', 'Sam Lee', 'Berklee Gospel Ensemble'],
  ['Podcast: Behind the Mix, Ep. 12', '150', 'Studio E', 'Client Sessions', '2026-11-14', 'Leah Kim', 'Behind the Mix'],
  ['Singer-Songwriter Demo', '160', 'Studio 3', null, '2026-12-02', 'Diego Alvarez', 'June Hartley'],
  ['Big Band Rhythm Section', '160', 'Studio 1', null, '2026-12-11', 'Priya Raman', 'Berklee Concert Jazz Orchestra'],
  [
    'Rock Night: Three-Band Showcase',
    '150',
    'Studio A',
    null,
    '2026-12-20',
    'Leah Kim',
    'Berklee Rock Ensembles',
    { rows: ROCK_ROWS }
  ],
  // Last, so it is the most recently updated one on Home.
  [
    'Jazz Quartet Tracking',
    '160',
    'Studio 2',
    null,
    '2026-12-18',
    'Sam Lee',
    'The Northern Lights',
    { rows: JAZZ_ROWS, blocks: JAZZ_BLOCKS, cables: JAZZ_CABLES, notes: JAZZ_NOTES }
  ]
]

/** The one custom (non-Berklee) studio, so Home and the studio editor have a realistic room to show. It
 *  borrows Berklee Studio A's gear, room layout and patchbay drawings. */
const CUSTOM_STUDIO = { name: 'Harbor Street Studio', from: ['150', 'Studio A'], drawing: 'studio_a.pdf' }

// ---- Write ------------------------------------------------------------------------------------

const db = new DatabaseSync(dbPath)
db.exec('PRAGMA foreign_keys = ON')

const studioId = (building, studio) => {
  const found = db
    .prepare('SELECT s.id FROM studios s JOIN buildings b ON b.id = s.building_id WHERE b.name = ? AND s.name = ?')
    .get(building, studio)
  if (!found) {
    console.error(
      `No studio "${studio}" in building ${building}. Launch the demo once and load the Berklee studios first.`
    )
    process.exit(1)
  }
  return found.id
}
const gearId = (table, studio, name) => {
  const found = db.prepare(`SELECT id FROM ${table} WHERE studio_id = ? AND name = ?`).get(studio.id, name)
  if (!found) throw new Error(`No ${table} "${name}" in ${studio.name}`)
  return found.id
}

db.exec('BEGIN')
try {
  db.exec('DELETE FROM setups')
  db.exec("DELETE FROM folders WHERE scope = 'setup'")
  // Custom studios (no building), quick setups' throwaway ones included, give way to CUSTOM_STUDIO.
  db.exec('DELETE FROM studios WHERE building_id IS NULL')

  const source = studioId(...CUSTOM_STUDIO.from)
  const customId = db.prepare('INSERT INTO studios (name) VALUES (?)').run(CUSTOM_STUDIO.name).lastInsertRowid
  for (const [table, amount] of [
    ['mics', 'quantity'],
    ['preamps', 'channels'],
    ['outboard_gear', 'quantity']
  ]) {
    db.prepare(
      `INSERT INTO ${table} (pool_type, studio_id, name, manufacturer, category, notes, ${amount}, sort_order)
       SELECT 'studio', ?, name, manufacturer, category, notes, ${amount}, sort_order FROM ${table} WHERE studio_id = ?`
    ).run(customId, source)
  }
  // The app keeps each studio's drawings as <userData>/{layouts,patchbays}/studio_<id>.pdf.
  // shortcut: a rerun leaves the previous custom studio's copies behind; harmless in the demo profile, clean them
  // up if the script ever seeds a profile that is kept.
  for (const [dir, table] of [
    ['layouts', 'room_layout_files'],
    ['patchbays', 'patchbay_files']
  ]) {
    const from = db.prepare(`SELECT page_width_pt, page_height_pt FROM ${table} WHERE studio_id = ?`).get(source)
    const target = join(dirname(dbPath), dir, `studio_${customId}.pdf`)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(join(root, 'resources', dir, CUSTOM_STUDIO.drawing), target)
    db.prepare(
      `INSERT INTO ${table} (studio_id, file_path, original_name, page_width_pt, page_height_pt) VALUES (?, ?, ?, ?, ?)`
    ).run(customId, target, CUSTOM_STUDIO.drawing, from.page_width_pt, from.page_height_pt)
  }

  // Screenshot look: zebra-striped PDF exports.
  db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('pdf_zebra_stripes', '1')").run()

  const folderIds = {}
  for (const name of FOLDERS) {
    folderIds[name] = db.prepare("INSERT INTO folders (name, scope) VALUES (?, 'setup')").run(name).lastInsertRowid
  }

  const insertSetup = db.prepare(`
    INSERT INTO setups (studio_id, name, session_date, engineer, artist, folder_id, sort_order, session_notes,
      created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`)
  const insertItem = db.prepare(`
    INSERT INTO setup_items (setup_id, instrument_type, source_name, mic_id, channel, tie_line, cue_box, polarity_flip,
      notes, preamp_id, color, phantom_power, group_id, start_time, copy_key, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  const insertOutboard = db.prepare(
    'INSERT INTO setup_item_outboards (setup_item_id, slot_index, outboard_id) VALUES (?, 0, ?)'
  )
  const insertBlock = db.prepare(`
    INSERT INTO room_layout_blocks (setup_id, label, shape, color, x, y, width, height, rotation, z_index, person_name,
      kind, mark_data)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  const insertCable = db.prepare(`
    INSERT INTO patchbay_cables (setup_id, from_x, from_y, to_x, to_y, from_point, to_point, color, sag, z_index)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.35, ?)`)

  SETUPS.forEach(([name, building, studioName, folder, date, engineer, artist, content = {}], i) => {
    const studio = { id: studioId(building, studioName), name: studioName }
    const age = `-${SETUPS.length - i} hours`
    const folderId = folder ? folderIds[folder] : null
    const notes = content.notes ?? null
    const setupId = insertSetup.run(
      studio.id,
      name,
      date,
      engineer,
      artist,
      folderId,
      i,
      notes,
      age,
      age
    ).lastInsertRowid

    const rows = content.rows ?? []
    const multiBand = rows.some((r) => r.band)
    const copyKeys = {}
    const pairIds = {}
    let bandIndex = 0
    rows.forEach((r, sortOrder) => {
      if (r.band) {
        bandIndex++
        insertItem.run(
          setupId,
          'band_divider',
          r.band,
          null,
          null,
          null,
          null,
          0,
          r.notes,
          null,
          null,
          0,
          null,
          r.start,
          null,
          sortOrder
        )
        return
      }
      const groupId = r.pair ? (pairIds[`${bandIndex}:${r.pair}`] ??= randomUUID()) : null
      const copyKey = multiBand ? (copyKeys[r.key ?? r.source] ??= randomUUID()) : null
      const itemId = insertItem.run(
        setupId,
        'custom_source',
        r.source,
        gearId('mics', studio, r.mic),
        r.channel,
        r.tie,
        r.cue ?? null,
        r.flip ?? 0,
        r.notes ?? null,
        r.pre ? gearId('preamps', studio, r.pre) : null,
        r.color,
        r.p48 ?? 0,
        groupId,
        null,
        copyKey,
        sortOrder
      ).lastInsertRowid
      if (r.ob) insertOutboard.run(itemId, gearId('outboard_gear', studio, r.ob))
    })

    ;(content.blocks ?? []).forEach(
      ([label, shape, color, x, y, w, h, rotation, player, kind = 'block', mark = null], z) => {
        insertBlock.run(setupId, label, shape, color, x, y, w, h, rotation, z, player, kind, mark)
      }
    )

    ;(content.cables ?? []).forEach(([from, to, color], z) => {
      const a = jack(...from)
      const b = jack(...to)
      insertCable.run(setupId, a.x, a.y, b.x, b.y, a.id, b.id, color, z)
    })
  })

  db.exec('COMMIT')
} catch (error) {
  db.exec('ROLLBACK')
  throw error
}

console.log(`Seeded ${SETUPS.length} setups in ${FOLDERS.length} folders, and the custom studio ${CUSTOM_STUDIO.name}:`)
for (const [name, , , , , , , content] of SETUPS) {
  if (!content) continue
  const bands = content.rows.filter((r) => r.band).length
  console.log(
    `  ${name}: ${content.rows.length - bands} rows${bands ? ` in ${bands} bands` : ''}, ` +
      `${content.blocks?.length ?? 0} layout blocks, ${content.cables?.length ?? 0} patch cables`
  )
}
