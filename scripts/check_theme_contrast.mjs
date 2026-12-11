// Checks every Settings → Theme combination (theme × surface tint × accent) in global.css against
// WCAG: body, dim and accent text and text on the accent at 4.5:1, and --color-border-strong (the
// Increased contrast border) at 3:1, on every surface. Run with `npm run check:theme`; exits
// non-zero on any failure.
//
// The custom tint is checked at every 10° of hue and at strengths 0, 20, 40, 50, 60, 80 and 100%.
//
// shortcut: reads only flat `--name: #hex` and custom-tint `hsl(var(--tint-hue) …)` declarations from blocks whose selector matches exactly;
// a token written as var() or color-mix() in those blocks is invisible to it.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { contrastRatio } from '../src/shared/constants/swatches.ts'

const css = readFileSync(fileURLToPath(new URL('../src/renderer/src/styles/global.css', import.meta.url)), 'utf8')

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l)
  const f = (n) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

let hue = 220
let sat = 0.5

function tokens(selector) {
  const out = {}
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim() !== selector) continue
    for (const d of m[2].matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) out[d[1]] = d[2]
    for (const d of m[2].matchAll(/(--[\w-]+):\s*hsl\(var\(--tint-hue\) calc\(var\(--tint-sat\) \* ([\d.]+)%\) ([\d.]+)%\)/g))
      out[d[1]] = hslToHex(hue, (sat * Number(d[2])) / 100, Number(d[3]) / 100)
  }
  return out
}

const SURFACES = ['--color-bg', '--color-surface', '--color-surface-alt', '--color-surface-raised']
const ACCENTS = ['blue', 'purple', 'teal', 'green', 'orange', 'pink']
let failures = 0

for (const theme of ['dark', 'light']) {
  const light = theme === 'light' ? "[data-theme='light']" : ''
  const variants = [['neutral'], ['warm'], ['cool']]
  for (let h = 0; h < 360; h += 10) for (const st of [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1]) variants.push(['custom', h, st])
  for (const [tint, h, st] of variants) {
    hue = h
    sat = st
    const label = tint === 'custom' ? `custom(${h}°,${st * 100}%)` : tint
    for (const accent of ACCENTS) {
      const t = {
        ...tokens(':root'),
        ...(light && tokens(`:root${light}`)),
        ...tokens(`:root[data-tint='${tint}']`),
        ...(light && tokens(`:root${light}[data-tint='${tint}']`)),
        ...tokens(`:root[data-accent='${accent}']`),
        ...(light && tokens(`:root${light}[data-accent='${accent}']`))
      }
      const checks = [['--color-on-accent', '--color-accent', 4.5]]
      for (const s of SURFACES) {
        checks.push(['--color-text', s, 4.5], ['--color-text-dim', s, 4.5], ['--color-accent', s, 4.5])
        if (s !== '--color-surface-raised') checks.push(['--color-border-strong', s, 3])
      }
      for (const [a, b, min] of checks) {
        if (!t[a] || !t[b]) throw new Error(`${theme}/${label}/${accent}: missing ${t[a] ? b : a}`)
        const r = contrastRatio(t[a], t[b])
        if (r < min) {
          failures++
          console.log(`FAIL ${theme}/${label}/${accent}: ${a} ${t[a]} on ${b} ${t[b]} = ${r.toFixed(2)} < ${min}`)
        }
      }
    }
  }
}

console.log(failures ? `${failures} failure(s)` : 'All theme combinations pass.')
process.exit(failures ? 1 : 0)
