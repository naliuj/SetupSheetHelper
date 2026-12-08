import { useState } from 'react'
import { useSetupStoreApi } from '@renderer/state/setupStoreContext'
import CanvasEmptyPrompt from './CanvasEmptyPrompt'

interface Props {
  studioId: number
  setupId: number | null
}

/** Layout Mode's canvas when this setup has no effective layout (its own override, or the
 *  studio's shared file), matching Patchbay Mode's upload card. Upload a file (then choose whether
 *  it's saved to the studio or just this setup), or use a blank sheet. Every way out saves through
 *  the layoutFile IPC, which broadcasts the change, so LayoutBackground redraws on its own and this
 *  card goes away. */
export default function MissingLayoutPrompt({ studioId, setupId }: Props): JSX.Element {
  const [picked, setPicked] = useState<{ sourcePath: string; fileName: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set by Back, so the Upload button takes focus only when the user came back to it, not on first open.
  const [cameBack, setCameBack] = useState(false)
  const setupStoreApi = useSetupStoreApi()

  // Brand-new, never-saved setups have no id yet — get one the same way save-as-template does,
  // since a per-setup layout override needs a real setup row to attach to.
  async function ensureSetupId(): Promise<number | null> {
    if (setupId) return setupId
    await setupStoreApi.getState().save()
    return setupStoreApi.getState().setupId
  }

  /** Runs one way out, with the busy state and error message every button shares. */
  async function run(action: () => Promise<unknown>, failure: string): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  async function forThisSetup(apply: (id: number) => Promise<unknown>): Promise<void> {
    const id = await ensureSetupId()
    if (id == null) throw new Error('Setup not saved')
    await apply(id)
  }

  const errorLine = error && <span role="alert" style={{ display: 'block', marginTop: 8, color: 'var(--color-danger)' }}>{error}</span>

  if (picked) {
    return (
      <CanvasEmptyPrompt
        message={
          <>
            Save &ldquo;{picked.fileName}&rdquo; to this studio so every setup here uses it, or keep it just for this
            setup.
            {errorLine}
          </>
        }
      >
        <button
          className="btn primary"
          autoFocus
          disabled={busy}
          onClick={() =>
            void run(
              () => window.api.layoutFile.commitPickedToStudio(studioId, picked.sourcePath),
              'Could not save this layout. Please try again.'
            )
          }
        >
          {busy ? 'Saving…' : 'Save to studio'}
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            void run(
              () => forThisSetup((id) => window.api.layoutFile.commitPickedToSetup(id, picked.sourcePath)),
              'Could not save this layout. Please try again.'
            )
          }
        >
          Just this setup
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setPicked(null)
            setError(null)
            setCameBack(true)
          }}
        >
          Back
        </button>
      </CanvasEmptyPrompt>
    )
  }

  return (
    <CanvasEmptyPrompt
      message={
        <>
          This studio doesn&apos;t have a room layout yet.
          {errorLine}
        </>
      }
    >
      <button
        className="btn primary"
        autoFocus={cameBack}
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const result = await window.api.layoutFile.pickFile()
            if (result) setPicked(result) // null: the OS dialog was canceled, nothing changed
          }, 'Could not open the file picker. Please try again.')
        }
      >
        {busy ? 'Opening…' : 'Upload room layout…'}
      </button>
      <button
        className="btn"
        disabled={busy}
        onClick={() =>
          void run(
            () => forThisSetup((id) => window.api.layoutFile.setBlankForSetup(id)),
            'Could not save this setup. Please try again.'
          )
        }
      >
        Use a blank sheet
      </button>
    </CanvasEmptyPrompt>
  )
}
