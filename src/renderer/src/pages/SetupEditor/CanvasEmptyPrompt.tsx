import type { ReactNode } from 'react'

interface Props {
  message: ReactNode
  /** The buttons, side by side under the message. */
  children: ReactNode
}

/** The card that stands in for a canvas whose studio has nothing to show yet: Layout Mode with no
 *  room layout, Patchbay Mode with no patchbay drawing. */
export default function CanvasEmptyPrompt({ message, children }: Props): JSX.Element {
  return (
    <div className="canvas-empty">
      <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
        <p style={{ marginTop: 0 }}>{message}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>{children}</div>
      </div>
    </div>
  )
}
