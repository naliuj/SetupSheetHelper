import { create } from 'zustand'
import { APP_SETTINGS_KEYS } from '@shared/types/entities'
import { parseEditorToolbarLayout, type EditorToolbarLayout } from '@shared/constants/editorToolbarLayout'

interface EditorToolbarState {
  /** How the Setup Editor lays out its toolbar. Loaded from app_settings; defaults to the rail. */
  layout: EditorToolbarLayout
  load(): Promise<void>
  setLayout(layout: EditorToolbarLayout): Promise<void>
}

export const useEditorToolbarStore = create<EditorToolbarState>((set) => ({
  layout: 'rail',

  load: async () => {
    const saved = await window.api.settings.get(APP_SETTINGS_KEYS.editorToolbarLayout)
    set({ layout: parseEditorToolbarLayout(saved) })
  },

  setLayout: async (layout) => {
    set({ layout })
    await window.api.settings.set(APP_SETTINGS_KEYS.editorToolbarLayout, layout)
  }
}))
