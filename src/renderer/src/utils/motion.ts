/** The few animations CSS can't do on its own: the click ripple, rows sliding in and out of a list,
 *  and a modal fading out after React has already removed it. Durations and curves match the
 *  --motion-* and --ease-* tokens in global.css; everything else lives there. */

export const EASE_OUT = 'cubic-bezier(0.2, 0, 0, 1)'
export const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)'

/** Settings → Accessibility → Motion, resolved: data-motion carries the preference verbatim (like
 *  data-contrast), so 'system' is answered by the OS media query here, as global.css does. */
export function prefersReducedMotion(): boolean {
  const preference = document.documentElement.dataset.motion
  if (preference === 'reduce') return true
  if (preference === 'full') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** A soft circle spreading from the click point on primary buttons, or a flat flash of the whole
 *  button under reduced motion. One capture-phase listener for the whole window instead of a prop
 *  on every button. */
export function installButtonRipple(): void {
  document.addEventListener(
    'click',
    (e) => {
      const button = (e.target as Element | null)?.closest?.('.btn.primary')
      if (!(button instanceof HTMLElement) || button.matches(':disabled, [aria-disabled="true"]')) return
      const reduced = prefersReducedMotion()
      const host = document.createElement('span')
      host.className = 'btn-ripple-host'
      host.setAttribute('aria-hidden', 'true')
      const dot = document.createElement('span')
      dot.className = reduced ? 'btn-ripple flash' : 'btn-ripple'
      if (!reduced) {
        const rect = button.getBoundingClientRect()
        // A keyboard click (Enter/Space) has no pointer position: spread from the middle.
        const keyboard = e.detail === 0
        const x = keyboard ? rect.width / 2 : e.clientX - rect.left
        const y = keyboard ? rect.height / 2 : e.clientY - rect.top
        const reach = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y))
        dot.style.left = `${x}px`
        dot.style.top = `${y}px`
        // The dot is 8px across, so this scale makes its radius reach the farthest corner.
        dot.style.setProperty('--ripple-scale', String(reach / 4))
      }
      host.appendChild(dot)
      button.appendChild(host)
      dot.addEventListener('animationend', () => host.remove(), { once: true })
    },
    true
  )
}

/** A closing fade for something React has just unmounted, without the parent keeping it mounted
 *  through the animation. Runs a microtask later, by which point React has detached the node, so
 *  the node itself can go back on screen with `leavingClass` (whose CSS animation fades it), inert,
 *  and be removed when done. Only for position: fixed elements, which look the same appended to
 *  <body>. Still attached means it wasn't really removed: StrictMode's simulated unmount in
 *  development, which this must not answer with a fade. `shouldFade` is asked at that point too. */
export function fadeOutOnRemove(node: HTMLElement, leavingClass: string, shouldFade?: () => boolean): void {
  // Read now, while it is still laid out: a detached element forgets how far it was scrolled.
  const scrollTop = node.scrollTop
  // A menu placed against its row (position: absolute) would land in the page's corner once it is
  // moved to body, so pin it where it is on screen.
  const rect = getComputedStyle(node).position === 'fixed' ? null : node.getBoundingClientRect()
  queueMicrotask(() => {
    if (node.isConnected || (shouldFade && !shouldFade())) return
    node.classList.add(leavingClass)
    node.setAttribute('inert', '')
    node.setAttribute('aria-hidden', 'true')
    if (rect) {
      Object.assign(node.style, {
        position: 'fixed',
        top: `${rect.top}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
        right: 'auto',
        bottom: 'auto',
        margin: '0'
      })
    }
    document.body.appendChild(node)
    node.scrollTop = scrollTop
    const remove = (): void => node.remove()
    node.addEventListener('animationend', (e) => e.target === node && remove())
    setTimeout(remove, 400)
  })
}

/** Modal close: called from useModalDialog when its dialog goes away. */
export function fadeOutAfterClose(overlay: HTMLElement): void {
  fadeOutOnRemove(overlay, 'modal-leaving')
}

const LIST_ENTER_MS = 180
const LIST_FADE_OUT_MS = 120
const LIST_CLOSE_MS = 160
/** More rows than this changing at once is a different list being shown (another studio, a band
 *  collapsing), not an add or remove to animate. */
const LIST_BULK_LIMIT = 3
/** Rows below the change that slide; past this they are well off screen. */
const LIST_SLIDE_LIMIT = 60

/** How far the rows after `row` sit below it: its height plus any gap (div rows have margins). */
function rowPitch(row: HTMLElement): number {
  const next = row.nextElementSibling
  return next instanceof HTMLElement ? next.offsetTop - row.offsetTop : row.offsetHeight
}

function slideFollowing(start: Element | null, fromY: number, duration: number): void {
  let el = start
  for (let i = 0; el && i < LIST_SLIDE_LIMIT; i++, el = el.nextElementSibling) {
    el.animate([{ transform: `translateY(${fromY}px)` }, { transform: 'translateY(0)' }], {
      duration,
      easing: EASE_OUT
    })
  }
}

/** Reduced motion's stand-in for the slide: hold a tint on the new row, then fade it, like the
 *  gear-row flash's own reduced variant. On the cells of a table row, since a <tr>'s background is
 *  painted under its cells. */
function tint(row: HTMLElement): void {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()
  const color = `color-mix(in srgb, ${accent} 24%, transparent)`
  const cells = row.tagName === 'TR' ? Array.from(row.children) : [row]
  for (const cell of cells) {
    cell.animate(
      [{ backgroundColor: color }, { backgroundColor: color, offset: 0.6 }, { backgroundColor: 'transparent' }],
      { duration: 900 }
    )
  }
}

/** Callback ref for a list or <tbody> whose rows should animate as they're added and removed:
 *  `<tbody ref={listMotion}>`. Watches the DOM rather than the data, so no list has to say what
 *  changed; a moved row (drag to reorder) shows up as removed and re-added in the same batch and is
 *  left alone. A removed row is put back where it was to fade, then the rows below slide up. */
export function listMotion(list: HTMLElement | null): (() => void) | void {
  if (!list) return
  const observer = new MutationObserver((records) => {
    const added = new Set<HTMLElement>()
    const removed: { node: HTMLElement; next: Node | null; prev: Node | null }[] = []
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement && !node.dataset.listLeaving) added.add(node)
      }
      for (const node of record.removedNodes) {
        if (node instanceof HTMLElement && !node.dataset.listLeaving) {
          removed.push({ node, next: record.nextSibling, prev: record.previousSibling })
        }
      }
    }
    const gone = removed.filter((r) => !r.node.isConnected && !added.has(r.node))
    const fresh = [...added].filter((n) => n.isConnected && !removed.some((r) => r.node === n))
    if (gone.length > 0 && fresh.length > 0) return
    if (gone.length > LIST_BULK_LIMIT || fresh.length > LIST_BULK_LIMIT) return
    // An empty list filling up is a page loading its rows, not someone adding one.
    if (fresh.length > 0 && list.childElementCount === fresh.length) return
    if (!list.isConnected || list.getClientRects().length === 0) return
    const reduced = prefersReducedMotion()

    for (const row of fresh) {
      if (reduced) {
        tint(row)
        continue
      }
      row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LIST_ENTER_MS, easing: EASE_OUT })
      slideFollowing(row.nextElementSibling, -rowPitch(row), LIST_ENTER_MS)
    }

    if (reduced) return
    for (const { node, next, prev } of gone) {
      node.dataset.listLeaving = '1'
      node.setAttribute('inert', '')
      node.setAttribute('aria-hidden', 'true')
      const before = next?.parentNode === list ? next : prev?.parentNode === list ? prev.nextSibling : null
      list.insertBefore(node, before)
      const height = rowPitch(node)
      const fade = node.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: LIST_FADE_OUT_MS,
        easing: EASE_IN,
        fill: 'forwards'
      })
      const finish = (): void => {
        const after = node.nextElementSibling
        node.remove()
        slideFollowing(after, height, LIST_CLOSE_MS)
      }
      fade.finished.then(finish, () => node.remove())
    }
  })
  observer.observe(list, { childList: true })
  return () => observer.disconnect()
}
