import type { KeyboardEvent } from 'react'
import type { Run } from '@shared/utils/markdown'
import { TAG_PATTERN } from '@renderer/state/micPoolNotesTag'

/** A row note's formatted text, shown over its input while the input isn't focused. */
export function NoteRuns({ runs }: { runs: Run[] }): JSX.Element {
  return (
    <>
      {runs.map((r, i) => (
        <span
          key={i}
          style={{
            fontWeight: r.bold ? 700 : undefined,
            fontStyle: r.italic ? 'italic' : undefined,
            textDecoration: [r.underline && 'underline', r.strike && 'line-through'].filter(Boolean).join(' ') || undefined
          }}
        >
          {r.text}
        </span>
      ))}
    </>
  )
}

const MARKERS: Record<string, [string, string]> = {
  b: ['**', '**'],
  i: ['_', '_'],
  u: ['<u>', '</u>']
}

/** ⌘B / ⌘I / ⌘U / ⌘⇧X on a row's Notes input: wrap the selection in markdown, or unwrap it. */
export function handleNoteFormatKey(e: KeyboardEvent<HTMLInputElement>): void {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return
  const key = e.key.toLowerCase()
  const markers = e.shiftKey ? (key === 'x' ? (['~~', '~~'] as [string, string]) : null) : MARKERS[key]
  if (!markers) return
  e.preventDefault()
  wrapSelection(e.currentTarget, markers[0], markers[1])
}

function replaceRange(input: HTMLInputElement, from: number, to: number, text: string): void {
  input.setSelectionRange(from, to)
  // execCommand keeps the input's own undo stack and fires the input event React listens to.
  document.execCommand(text ? 'insertText' : 'delete', false, text)
}

export function wrapSelection(input: HTMLInputElement, open: string, close: string): void {
  const value = input.value
  let s = input.selectionStart ?? value.length
  let e = input.selectionEnd ?? s
  // Leave a trailing mic-pool tag outside the markers, so applyMicPoolNotesTag can still find it.
  const tag = TAG_PATTERN.exec(value)
  if (tag) {
    e = Math.min(e, tag.index)
    s = Math.min(s, e)
  }
  // `** x **` isn't bold in markdown, so keep surrounding spaces outside the markers.
  while (s < e && value[s] === ' ') s++
  while (e > s && value[e - 1] === ' ') e--

  const inner = value.slice(s, e)
  if (value.slice(s - open.length, s) === open && value.slice(e, e + close.length) === close) {
    replaceRange(input, s - open.length, e + close.length, inner)
    input.setSelectionRange(s - open.length, e - open.length)
  } else if (inner.length >= open.length + close.length && inner.startsWith(open) && inner.endsWith(close)) {
    const unwrapped = inner.slice(open.length, inner.length - close.length)
    replaceRange(input, s, e, unwrapped)
    input.setSelectionRange(s, s + unwrapped.length)
  } else {
    replaceRange(input, s, e, open + inner + close)
    input.setSelectionRange(s + open.length, e + open.length)
  }
}
