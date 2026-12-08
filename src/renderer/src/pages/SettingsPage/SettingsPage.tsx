import { useEffect, useState } from 'react'
import { APP_SETTINGS_KEYS } from '@shared/types/entities'
import type { SetupExportFile, StudioExportFile } from '@shared/types/ipc'
import { useNavigationStore } from '@renderer/state/navigationStore'
import { useThemeStore } from '@renderer/state/themeStore'
import { useBerkleeFeaturesStore } from '@renderer/state/berkleeFeaturesStore'
import { useColumnPrefsStore } from '@renderer/state/columnPrefsStore'
import { useHomeLayoutStore } from '@renderer/state/homeLayoutStore'
import { THEME_PREFERENCES } from '@shared/constants/theme'
import { HOME_LAYOUTS } from '@shared/constants/homeLayout'
import ColumnOrderList from '@renderer/components/ColumnOrderList'
import ToggleSwitch from '@renderer/components/ToggleSwitch'
import FacultyReserveEditor from './FacultyReserveEditor'
import PersonalGearEditor from './PersonalGearEditor'
import PaletteEditor from './PaletteEditor'
import PdfLayoutEditor from './PdfLayoutEditor'
import KeybindsEditor from './KeybindsEditor'
import StudioExportPage from './StudioExportPage'
import StudioImportPage from './StudioImportPage'
import ImportExportTab from './ImportExportTab'
import StudioLibraryPage from './StudioLibraryPage'
import type { ImportFeedback } from './ImportExportTab'
import SetupExportPage from './SetupExportPage'
import SetupImportPage from './SetupImportPage'
import FeedbackForm from './FeedbackForm'
import AccessibilityEditor from './AccessibilityEditor'
import NoteTemplatesEditor from './NoteTemplatesEditor'
import ManagePresetsModal from '../PresetManager/ManagePresetsModal'
import { useSlideIndicator } from '@renderer/hooks/useSlideIndicator'

type Subview =
  | { kind: 'main' }
  | { kind: 'export' }
  | { kind: 'browseLibrary' }
  | { kind: 'import'; file: StudioExportFile }
  | { kind: 'exportSetups' }
  | { kind: 'importSetups'; file: SetupExportFile }
type Tab =
  | 'general'
  | 'columns'
  | 'noteTemplates'
  | 'personalGear'
  | 'facultyReserve'
  | 'backup'
  | 'theme'
  | 'accessibility'
  | 'pdfLayout'
  | 'keybinds'
  | 'palette'
  | 'feedback'
const TAB_IDS: Tab[] = [
  'general',
  'columns',
  'noteTemplates',
  'personalGear',
  'facultyReserve',
  'backup',
  'theme',
  'accessibility',
  'pdfLayout',
  'keybinds',
  'palette',
  'feedback'
]

export default function SettingsPage(): JSX.Element {
  const tabStrip = useSlideIndicator<HTMLDivElement>()
  const goToHome = useNavigationStore((s) => s.goToHome)
  const closeSettings = useNavigationStore((s) => s.closeSettings)
  const themePreference = useThemeStore((s) => s.preference)
  const resolvedTheme = useThemeStore((s) => s.resolved)
  const setThemePreference = useThemeStore((s) => s.setPreference)
  const berkleeFeaturesEnabled = useBerkleeFeaturesStore((s) => s.enabled)
  const enableBerkleeFeatures = useBerkleeFeaturesStore((s) => s.enable)
  const disableBerkleeFeatures = useBerkleeFeaturesStore((s) => s.disable)
  const defaultVisibleColumns = useColumnPrefsStore((s) => s.defaultVisibleColumns)
  const setDefaultColumns = useColumnPrefsStore((s) => s.setDefault)
  const defaultColumnOrder = useColumnPrefsStore((s) => s.defaultColumnOrder)
  const setDefaultOrder = useColumnPrefsStore((s) => s.setDefaultOrder)
  const homeLayout = useHomeLayoutStore((s) => s.layout)
  const setHomeLayout = useHomeLayoutStore((s) => s.setLayout)
  // Read, not consumed, while rendering: clearing it is a store write, and a write during render
  // updates App (which reads the same store) mid-render — React's "Cannot update a component while
  // rendering a different component". It's cleared in the effect below instead. Reading also
  // survives StrictMode running this initializer twice, which consuming here did not.
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const requested = useNavigationStore.getState().settingsInitialTab
    return TAB_IDS.includes(requested as Tab) ? (requested as Tab) : 'general'
  })
  useEffect(() => {
    useNavigationStore.getState().consumeSettingsInitialTab()
  }, [])
  const [defaultEngineerName, setDefaultEngineerName] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [subview, setSubview] = useState<Subview>({ kind: 'main' })
  const [managePresetsOpen, setManagePresetsOpen] = useState(false)
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null)

  const TABS: { id: Tab; label: string }[] = [
    { id: 'general', label: 'General' },
    { id: 'columns', label: 'Columns' },
    { id: 'noteTemplates', label: 'Note Templates' },
    { id: 'theme', label: 'Theme' },
    { id: 'accessibility', label: 'Accessibility' },
    { id: 'pdfLayout', label: 'PDF Layout' },
    { id: 'keybinds', label: 'Keybinds' },
    { id: 'personalGear', label: 'Personal Gear Locker' },
    ...(berkleeFeaturesEnabled ? [{ id: 'facultyReserve' as const, label: 'Faculty Reserve' }] : []),
    { id: 'palette', label: 'Layout Palette' },
    { id: 'backup', label: 'Import/Export' },
    { id: 'feedback', label: 'Feedback' }
  ]

  // If Berklee features get disabled while the Faculty Reserve tab is selected, fall back to
  // General rather than leaving the page on a now-hidden tab with no matching button.
  useEffect(() => {
    if (!berkleeFeaturesEnabled && activeTab === 'facultyReserve') setActiveTab('general')
  }, [berkleeFeaturesEnabled, activeTab])

  useEffect(() => {
    window.api.settings.get(APP_SETTINGS_KEYS.defaultEngineerName).then((engineerValue) => {
      setDefaultEngineerName(engineerValue ?? '')
      setLoaded(true)
    })
  }, [])

  async function handleDefaultEngineerNameBlur(): Promise<void> {
    await window.api.settings.set(APP_SETTINGS_KEYS.defaultEngineerName, defaultEngineerName.trim())
  }

  async function handleImportClick(): Promise<void> {
    setImportFeedback(null)
    const result = await window.api.studios.pickImportFile()
    if (result.canceled) return
    if (result.error || !result.data) {
      setImportFeedback({ kind: 'error', message: result.error ?? 'Could not read that file.' })
      return
    }
    // A single-studio file used to skip the picker outright. It no longer can: the picker is where
    // a studio you already have gets flagged, and a re-downloaded pack is exactly the one-studio
    // case that would otherwise duplicate silently.
    setSubview({ kind: 'import', file: result.data })
  }

  // Unlike studio import, this always shows the picker page — even a single exported setup
  // still needs a target studio chosen, so there's no "just import it" shortcut to take.
  async function handleImportSetupsClick(): Promise<void> {
    setImportFeedback(null)
    const result = await window.api.setups.pickImportFile()
    if (result.canceled) return
    if (result.error || !result.data) {
      setImportFeedback({ kind: 'error', message: result.error ?? 'Could not read that file.' })
      return
    }
    setSubview({ kind: 'importSetups', file: result.data })
  }

  // Escape backs out one level at a time — closes an open Export/Import subview back to the
  // main tabs first, only closes Settings entirely once already on the main tabs.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key !== 'Escape') return
      // The Manage-presets modal is layered on top and owns Escape while open — let it handle it.
      if (managePresetsOpen) return
      // So does any other dialog a tab panel has opened. This used to be the managePresetsOpen
      // flag alone, which meant one Escape closed both PaletteEditor's "Reset the whole palette?"
      // confirm AND the entire Settings page under it — and FacultyReserveEditor's reset the same
      // way. SettingsPage cannot know about every dialog its panels render, so it asks the DOM:
      // every modal now carries role="dialog", which makes "is something layered above me?" a
      // question with a general answer rather than one flag per case.
      if (document.querySelector('[role="dialog"]')) return
      if (subview.kind === 'main') closeSettings()
      else setSubview({ kind: 'main' })
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [subview, closeSettings, managePresetsOpen])

  if (!loaded) return <div className="page" />

  if (subview.kind === 'export') {
    return <StudioExportPage onBack={() => setSubview({ kind: 'main' })} />
  }
  if (subview.kind === 'browseLibrary') {
    return (
      <StudioLibraryPage
        onBack={() => setSubview({ kind: 'main' })}
        // Downloaded packs go through the same confirmation as a file, so the two paths cannot
        // drift apart on duplicate handling or reporting.
        onDownloaded={(file) => setSubview({ kind: 'import', file })}
      />
    )
  }
  if (subview.kind === 'import') {
    return (
      <StudioImportPage
        file={subview.file}
        onBack={() => setSubview({ kind: 'main' })}
        onDone={(imported, skipped) => {
          setImportFeedback({ kind: 'done', noun: 'studio', imported, skipped })
          setSubview({ kind: 'main' })
        }}
      />
    )
  }
  if (subview.kind === 'exportSetups') {
    return <SetupExportPage onBack={() => setSubview({ kind: 'main' })} />
  }
  if (subview.kind === 'importSetups') {
    return (
      <SetupImportPage
        file={subview.file}
        onBack={() => setSubview({ kind: 'main' })}
        onDone={(imported) => {
          setImportFeedback({ kind: 'done', noun: 'setup', imported, skipped: [] })
          setSubview({ kind: 'main' })
        }}
      />
    )
  }

  return (
    <div className="page">
      <div className="nav-crumbs">
        <button onClick={goToHome}>Home</button> / Settings
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ margin: '8px 0' }}>Settings</h2>
        <button className="btn" onClick={closeSettings}>
          Close
        </button>
      </div>

      <div ref={tabStrip.groupRef} className="inline-form slide-group" style={{ marginBottom: 16 }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? 'btn primary' : 'btn'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
        {tabStrip.indicator}
      </div>

      {activeTab === 'general' && (
        <div className="panel">
          <div>
            <label htmlFor="default-engineer-name" style={{ display: 'block', marginBottom: 4 }}>
              Default engineer name
            </label>
            <input
              id="default-engineer-name"
              value={defaultEngineerName}
              onChange={(e) => setDefaultEngineerName(e.target.value)}
              onBlur={handleDefaultEngineerNameBlur}
              placeholder="e.g. Julian Rose"
              style={{ width: 240 }}
            />
            <p className="card-sub" style={{ marginTop: 4 }}>Prefills the Engineer field on every new setup.</p>
          </div>

          <div style={{ marginTop: 20 }}>
            {/* role=group rather than a <label>: a label before a row of buttons points at nothing,
                so a screen reader would announce four unexplained buttons. Same pattern as the
                Accessibility tab's contrast picker. */}
            <div id="home-layout-label" style={{ marginBottom: 6 }}>
              Home screen layout
            </div>
            <div
              className="inline-form"
              style={{ marginTop: 0, flexWrap: 'wrap' }}
              role="group"
              aria-labelledby="home-layout-label"
            >
              {HOME_LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  className={homeLayout === l.id ? 'btn primary' : 'btn'}
                  aria-pressed={homeLayout === l.id}
                  onClick={() => setHomeLayout(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <p className="card-sub" style={{ marginTop: 4 }}>
              {HOME_LAYOUTS.find((l) => l.id === homeLayout)?.description}
            </p>
          </div>

          <div style={{ marginTop: 20 }}>
            <button className="btn" onClick={() => setManagePresetsOpen(true)}>
              Manage channel presets…
            </button>
          </div>

          <div style={{ marginTop: 20 }}>
            <ToggleSwitch
              checked={berkleeFeaturesEnabled === true}
              onChange={(on) => (on ? enableBerkleeFeatures() : disableBerkleeFeatures())}
              label="Berklee features"
            />
            <p className="card-sub" style={{ marginTop: 4 }}>
              Shows Berklee's studios, gear lists, and faculty reserve pool. Also adds a "Faculty Reserve" tab here
              in Settings for gear shared across studios.
            </p>
          </div>

          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: '1px solid var(--color-border)'
            }}
          >
            <p className="card-sub" style={{ margin: 0 }}>Created by Julian Rose</p>
            <p className="card-sub" style={{ margin: 0 }}>
              Icon by Regan Kulig{' '}
              <a
                href="https://www.instagram.com/gagekaymusic"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--color-accent)' }}
              >
                @gagekaymusic
              </a>
            </p>
            <p className="card-sub" style={{ margin: 0 }}>
              <a
                href="https://paypal.me/julianrose27"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--color-accent)' }}
              >
                Donate (If you want)
              </a>
            </p>
            <p className="card-sub" style={{ margin: 0 }}>
              <a
                href="https://github.com/naliuj/SetupSheetHelper"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--color-accent)' }}
              >
                View source on GitHub
              </a>
            </p>
          </div>
        </div>
      )}

      {activeTab === 'columns' && (
        <div className="panel">
          <p style={{ marginTop: 0, marginBottom: 16, fontWeight: 600 }}>
            This sets the default for new setups only — it won't change any setup you already have open. To
            show/hide columns on an existing setup, use the Columns menu above its table instead.
          </p>
          <p className="card-sub" style={{ marginTop: 0, marginBottom: 16 }}>
            Drag to set the left-to-right order.
          </p>
          <div style={{ maxWidth: 320 }}>
            <ColumnOrderList
              order={defaultColumnOrder}
              visible={defaultVisibleColumns}
              onReorder={setDefaultOrder}
              onToggle={(key, on) =>
                setDefaultColumns(
                  on ? [...defaultVisibleColumns, key] : defaultVisibleColumns.filter((k) => k !== key)
                )
              }
            />
          </div>
        </div>
      )}

      {activeTab === 'personalGear' && (
        <div className="panel">
          <p className="card-sub" style={{ marginTop: 0 }}>
            Your own gear, always available in the mic/outboard pickers for every setup — persists across every
            studio and project.
          </p>
          <PersonalGearEditor />
        </div>
      )}

      {activeTab === 'facultyReserve' && berkleeFeaturesEnabled && (
        <div className="panel">
          <FacultyReserveEditor />
        </div>
      )}

      {activeTab === 'backup' && (
        <div className="panel">
          <ImportExportTab
            feedback={importFeedback}
            onDismissFeedback={() => setImportFeedback(null)}
            onExportStudios={() => setSubview({ kind: 'export' })}
            onImportStudios={handleImportClick}
            onBrowseLibrary={() => {
              setImportFeedback(null)
              setSubview({ kind: 'browseLibrary' })
            }}
            onExportSetups={() => setSubview({ kind: 'exportSetups' })}
            onImportSetups={handleImportSetupsClick}
          />
        </div>
      )}

      {activeTab === 'theme' && (
        <div className="panel">
          <div id="appearance-label" style={{ marginBottom: 6 }}>
            Appearance
          </div>
          <div className="inline-form" style={{ marginTop: 0 }} role="group" aria-labelledby="appearance-label">
            {THEME_PREFERENCES.map((t) => (
              <button
                key={t.id}
                className={themePreference === t.id ? 'btn primary' : 'btn'}
                aria-pressed={themePreference === t.id}
                onClick={() => setThemePreference(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="card-sub" style={{ marginTop: 4 }}>
            {THEME_PREFERENCES.find((t) => t.id === themePreference)?.description}
            {/* Only Follow OS leaves any doubt about what you'll actually get, so only it says. */}
            {themePreference === 'system' && ` Currently ${resolvedTheme === 'dark' ? 'dark' : 'light'}.`}
          </p>
        </div>
      )}

      {activeTab === 'accessibility' && (
        <div className="panel">
          <AccessibilityEditor />
        </div>
      )}

      {activeTab === 'pdfLayout' && (
        <div className="panel">
          <PdfLayoutEditor />
        </div>
      )}

      {activeTab === 'noteTemplates' && (
        <div className="panel">
          <NoteTemplatesEditor />
        </div>
      )}

      {activeTab === 'keybinds' && (
        <div className="panel">
          <KeybindsEditor />
        </div>
      )}

      {activeTab === 'palette' && (
        <div className="panel">
          <PaletteEditor />
        </div>
      )}

      {activeTab === 'feedback' && (
        <div className="panel">
          <FeedbackForm />
        </div>
      )}

      {managePresetsOpen && <ManagePresetsModal onClose={() => setManagePresetsOpen(false)} />}
    </div>
  )
}
