import { create } from 'zustand'
import { APP_SETTINGS_KEYS } from '@shared/types/entities'

export interface SessionNoteTemplate {
  id: string
  name: string
  /** Session notes markdown, the same form setups store. */
  markdown: string
}

export function parseTemplates(raw: string | null | undefined): SessionNoteTemplate[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw) as unknown
    if (!Array.isArray(list)) return []
    return list.filter(
      (t): t is SessionNoteTemplate =>
        !!t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.markdown === 'string'
    )
  } catch {
    return []
  }
}

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

interface SessionNoteTemplatesState {
  templates: SessionNoteTemplate[]
  load(): Promise<void>
  findByName(name: string): SessionNoteTemplate | undefined
  /** Saves notes under a name, replacing the template that already has it. Returns its id. */
  save(name: string, markdown: string): string
  /** False when the name is blank or another template has it. */
  rename(id: string, name: string): boolean
  setMarkdown(id: string, markdown: string): void
  remove(id: string): void
}

/** Saved session notes templates, kept in one app setting (no table: they're a short list of text). */
export const useSessionNoteTemplatesStore = create<SessionNoteTemplatesState>((set, get) => {
  function commit(next: SessionNoteTemplate[]): void {
    const sorted = [...next].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    set({ templates: sorted })
    void window.api.settings.set(APP_SETTINGS_KEYS.sessionNoteTemplates, JSON.stringify(sorted))
  }

  return {
    templates: [],

    load: async () => {
      set({ templates: parseTemplates(await window.api.settings.get(APP_SETTINGS_KEYS.sessionNoteTemplates)) })
    },

    findByName: (name) => get().templates.find((t) => sameName(t.name, name)),

    save: (name, markdown) => {
      const existing = get().findByName(name)
      const id = existing?.id ?? crypto.randomUUID()
      commit([...get().templates.filter((t) => t.id !== id), { id, name: name.trim(), markdown }])
      return id
    },

    rename: (id, name) => {
      const taken = get().findByName(name)
      if (!name.trim() || (taken && taken.id !== id)) return false
      commit(get().templates.map((t) => (t.id === id ? { ...t, name: name.trim() } : t)))
      return true
    },

    setMarkdown: (id, markdown) => commit(get().templates.map((t) => (t.id === id ? { ...t, markdown } : t))),

    remove: (id) => commit(get().templates.filter((t) => t.id !== id))
  }
})
