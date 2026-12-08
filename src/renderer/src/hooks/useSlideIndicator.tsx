import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/** A fill that slides to whichever tab is current, instead of jumping there: by default the
 *  `.btn.primary` in a row of tab buttons (the editor's Table | Layout | Patchbay); pass
 *  `activeSelector` for another shape, like Settings' sidebar, where it slides up and down across
 *  the group headings.
 *
 *  Put `groupRef` and the `slide-group` class on the container and render `indicator` as its LAST
 *  child: last so the `:first-of-type`/`:last-of-type` corner rules on the buttons stay right. Its
 *  stacking is in global.css (.slide-group). Under reduced motion the fill jumps, as before. */
export function useSlideIndicator<T extends HTMLElement>(activeSelector = ':scope > .btn.primary'): {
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
    const active = group.querySelector<HTMLElement>(activeSelector)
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

  // Every render: cheap, and setting the same geometry again starts no transition. The group can
  // mount late or remount (Settings renders it only once loaded, and not on its subviews), so the
  // observer follows whichever element is there, and a fresh indicator lands without sliding.
  const observedRef = useRef<{ group: T; indicator: HTMLSpanElement | null; observer: ResizeObserver } | null>(null)
  useLayoutEffect(() => {
    const group = groupRef.current
    const observed = observedRef.current
    if (observed?.indicator !== indicatorRef.current) placedRef.current = false
    place(true)
    if (observed?.group === group && observed?.indicator === indicatorRef.current) return
    observed?.observer.disconnect()
    observedRef.current = null
    if (!group) return
    const observer = new ResizeObserver(() => place(false))
    observer.observe(group)
    observedRef.current = { group, indicator: indicatorRef.current, observer }
  })
  useEffect(() => () => observedRef.current?.observer.disconnect(), [])

  return { groupRef, indicator: <span ref={indicatorRef} className="slide-indicator" aria-hidden="true" /> }
}
