import { useEffect, useState } from 'react'
import { useToastStore } from '@renderer/state/toastStore'

/** Bottom-center notification for the current toast, if any — see toastStore for lifecycle.
 *  Mounted once in SetupEditor alongside the toolbar.
 *
 *  The live region is a separate, always-mounted element rather than `role="status"` on the toast
 *  itself, for two reasons. A live region has to already be in the accessibility tree when its
 *  contents change — one that appears at the same moment as its text is routinely missed — and
 *  this component returns null whenever there is no toast, so the visible element cannot be it.
 *  Keeping them separate also means the visible toast is not announced twice.
 *
 *  It mentions Undo because otherwise the availability of a time-limited action is conveyed only
 *  by a button appearing on screen. */
export default function Toast(): JSX.Element {
  const message = useToastStore((s) => s.message)
  const onUndo = useToastStore((s) => s.onUndo)
  const announcement = useToastStore((s) => s.announcement)
  const dismiss = useToastStore((s) => s.dismiss)
  // The toast's Undo re-inserts rows into whichever sheet is open, so it must not outlive the
  // editor that showed it — leaving for Home or another setup would land the rows there.
  useEffect(() => () => useToastStore.getState().dismiss(), [])
  // What the toast last said, kept through its closing fade.
  const [shown, setShown] = useState({ message, hasUndo: !!onUndo })
  if (message && (message !== shown.message || !!onUndo !== shown.hasUndo)) {
    setShown({ message, hasUndo: !!onUndo })
  }

  return (
    <>
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {message ? `${message.replace(/\.$/, '')}${onUndo ? '. Undo available.' : '.'}` : ''}
      </div>
      {/* Announce-only text (e.g. a Cmd+L mode change); separate so it never replays after a toast. */}
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      {/* Always mounted, so opening is a change it can transition from; while closing it keeps
          the last message and button, so they don't vanish before the fade does. */}
      <div className={message ? 'toast open' : 'toast'} aria-hidden={message ? undefined : true}>
        {shown.message && <span>{shown.message}</span>}
        {shown.hasUndo && (
          <button
            className="toast-undo"
            tabIndex={message ? undefined : -1}
            onClick={() => {
              onUndo?.()
              dismiss()
            }}
          >
            Undo
          </button>
        )}
      </div>
    </>
  )
}
