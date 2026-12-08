import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/** A fill that slides to whichever `.btn.primary` is current in a row of tab buttons (the editor's
 *  Table | Layout | Patchbay, Settings' tab strip), instead of jumping there.
 *
 *  Put `groupRef` and the `slide-group` class on the row and render `indicator` as its LAST child:
 *  last so the `:first-of-type`/`:last-of-type` corner rules on the buttons stay right. Its
 *  stacking is in global.css (.slide-group). Under reduced motion the fill jumps, as before. */
export function useSlideIndicator<T extends HTMLElement>(): {
  groupRef: RefObject<T | null>
  indicator: JSX.Element
} {
  const groupRef = useRef<T>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  const placedRef = useRef(false)

  function place(animate: boolean): void {
    const group = groupRef.current
    const indicator = indicatorRef.current
    if (!group || !indicator) return
    const active = group.querySelector<HTMLElement>(':scope > .btn.primary')
    if (!active) {
      indicator.style.opacity = '0'
      placedRef.current = false
      return
    }
    // The first placement, and any re-measure on resize, lands without sliding from wherever it was.
    const instant = !animate || !placedRef.current
    if (instant) indicator.style.transition = 'none'
    indicator.style.opacity = ''
    indicator.style.width = `${active.offsetWidth}px`
    indicator.style.height = `${active.offsetHeight}px`
    indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`
    if (instant) {
      void indicator.offsetWidth
      indicator.style.transition = ''
    }
    placedRef.current = true
  }

  // Every render: cheap, and setting the same geometry again starts no transition.
  useLayoutEffect(() => place(true))

  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    const observer = new ResizeObserver(() => place(false))
    observer.observe(group)
    return () => observer.disconnect()
  }, [])

  return { groupRef, indicator: <span ref={indicatorRef} className="slide-indicator" aria-hidden="true" /> }
}
