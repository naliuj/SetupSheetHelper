import { Keyboard, Settings } from 'lucide-react'
import { useNavigationStore } from '@renderer/state/navigationStore'

/** Shortcuts and Settings for the editor's own top row, which stands in for the app bar while a
 *  setup is open (see App.tsx). */
export default function EditorAppButtons(): JSX.Element {
  const goToSettings = useNavigationStore((s) => s.goToSettings)
  return (
    <>
      <button
        className="btn small"
        onClick={() => goToSettings('keybinds')}
        title="Keyboard shortcuts"
        aria-label="Keyboard shortcuts"
      >
        <Keyboard size={14} aria-hidden="true" />
      </button>
      <button className="btn small inline-icon-text" onClick={() => goToSettings()}>
        <Settings size={14} aria-hidden="true" />
        Settings
      </button>
    </>
  )
}
