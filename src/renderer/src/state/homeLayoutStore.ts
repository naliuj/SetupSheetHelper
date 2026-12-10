import { create } from 'zustand'
import { APP_SETTINGS_KEYS } from '@shared/types/entities'
import { parseHomeLayout, parseHomeStyle, type HomeLayout, type HomeStyle } from '@shared/constants/homeLayout'

interface HomeLayoutState {
  /** How the home screen renders both sections. Loaded from app_settings; defaults to blocks. */
  layout: HomeLayout
  /** Library or Classic home page. Defaults to library. */
  style: HomeStyle
  load(): Promise<void>
  setLayout(layout: HomeLayout): Promise<void>
  setStyle(style: HomeStyle): Promise<void>
}

export const useHomeLayoutStore = create<HomeLayoutState>((set) => ({
  layout: 'blocks',
  style: 'library',

  load: async () => {
    const [layout, style] = await Promise.all([
      window.api.settings.get(APP_SETTINGS_KEYS.homeLayout),
      window.api.settings.get(APP_SETTINGS_KEYS.homeStyle)
    ])
    set({ layout: parseHomeLayout(layout), style: parseHomeStyle(style) })
  },

  setLayout: async (layout) => {
    set({ layout })
    await window.api.settings.set(APP_SETTINGS_KEYS.homeLayout, layout)
  },

  setStyle: async (style) => {
    set({ style })
    await window.api.settings.set(APP_SETTINGS_KEYS.homeStyle, style)
  }
}))
