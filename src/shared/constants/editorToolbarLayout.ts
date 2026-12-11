/** How the Setup Editor arranges its toolbar. A user preference (Settings → General), stored as a
 *  single app-setting string. */
export type EditorToolbarLayout = 'rail' | 'header'

export const EDITOR_TOOLBAR_LAYOUTS: { id: EditorToolbarLayout; label: string; description: string }[] = [
  { id: 'rail', label: 'Side rail', description: 'Modes and navigation in a strip down the left.' },
  { id: 'header', label: 'Header', description: 'A title header with Table, Layout and Patchbay as tabs.' }
]

/** Coerce a stored/unknown value to a valid layout; anything unrecognized falls back to the rail. */
export function parseEditorToolbarLayout(value: string | null | undefined): EditorToolbarLayout {
  return value === 'header' ? 'header' : 'rail'
}
