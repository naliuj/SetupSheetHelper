import type { EditorMode } from '@shared/types/setup'

/** Where Cmd+L goes from `mode`: Table → Layout → Patchbay → Table, skipping a mode with nothing to
 *  show. null when Table is the only mode with content, so the shortcut does nothing. From an empty
 *  mode (opened with its button) it goes back to Table. */
export function nextModeWithContent(mode: EditorMode, hasLayout: boolean, hasPatchbay: boolean): EditorMode | null {
  const modes: EditorMode[] = ['table']
  if (hasLayout) modes.push('layout')
  if (hasPatchbay) modes.push('patchbay')
  if (modes.length === 1) return null
  return modes[(modes.indexOf(mode) + 1) % modes.length]
}
