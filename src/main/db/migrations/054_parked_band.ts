import type Database from 'better-sqlite3'

/** A sheet that drops back to one band loses its last divider, but that band's name, start time,
 *  notes and color are kept here as JSON (see ParkedBand) so adding a second band later restores
 *  them. Null = nothing parked. */
export function run(db: Database.Database): void {
  db.exec('ALTER TABLE setups ADD COLUMN parked_band TEXT')
}
