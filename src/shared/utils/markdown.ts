import { Marked, type Token, type Tokens } from 'marked'

/** Notes are stored as markdown text. Underline isn't markdown, so it's `<u>…</u>`, which is what the
 *  session notes editor (Tiptap) writes. Everything that reads notes goes through this module. */

/** A fresh, identically configured parser. The session notes editor gets its own instance, because
 *  Tiptap registers extra tokenizers on whatever instance it's given. */
export function createMarked(): Marked {
  const md = new Marked({ gfm: true, breaks: true })
  md.use({
    tokenizer: {
      // Only `~~x~~` strikes through; old notes like "~3ft back" stay literal. undefined = no match,
      // false = fall back to marked's own tokenizer.
      del(src: string) {
        return src.startsWith('~~') ? false : undefined
      }
    }
  })
  return md
}

const md = createMarked()

export interface Run {
  text: string
  bold?: boolean
  italic?: boolean
  strike?: boolean
  underline?: boolean
  /** The link this text belongs to, for exports that can make it clickable. */
  href?: string
}

type Style = Omit<Run, 'text'>

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

/** Inline tokens to styled runs. `<u>`/`</u>` arrive as separate html tokens, so underline is shared
 *  state across the walk. Anything unrecognized prints its raw source, so text is never dropped. */
export function runsOf(tokens: Token[] | undefined): Run[] {
  const out: Run[] = []
  const state = { underline: false }
  const push = (text: string, style: Style): void => {
    if (!text) return
    const run: Run = { text, ...style, ...(state.underline ? { underline: true } : {}) }
    const last = out[out.length - 1]
    if (
      last &&
      !!last.bold === !!run.bold &&
      !!last.italic === !!run.italic &&
      !!last.strike === !!run.strike &&
      !!last.underline === !!run.underline &&
      last.href === run.href
    ) {
      last.text += text
    } else {
      out.push(run)
    }
  }
  const walk = (list: Token[] | undefined, style: Style): void => {
    for (const t of list ?? []) {
      switch (t.type) {
        case 'strong':
          walk((t as Tokens.Strong).tokens, { ...style, bold: true })
          break
        case 'em':
          walk((t as Tokens.Em).tokens, { ...style, italic: true })
          break
        case 'del':
          walk((t as Tokens.Del).tokens, { ...style, strike: true })
          break
        case 'text': {
          const tt = t as Tokens.Text
          if (tt.tokens?.length) walk(tt.tokens, style)
          else push(decodeEntities(tt.text), style)
          break
        }
        case 'escape':
          push((t as Tokens.Escape).text, style)
          break
        case 'br':
          push('\n', style)
          break
        case 'html': {
          const tag = t.raw.trim().toLowerCase()
          if (tag === '<u>') state.underline = true
          else if (tag === '</u>') state.underline = false
          else if (/^<br\s*\/?>$/.test(tag)) push('\n', style)
          else push(t.raw, style)
          break
        }
        case 'link': {
          const link = t as Tokens.Link
          const before = out.length
          const linked = link.href ? { ...style, href: link.href } : style
          walk(link.tokens, linked)
          const shown = out.slice(before).map((r) => r.text).join('')
          if (link.href && link.href !== shown && `mailto:${shown}` !== link.href) push(` (${link.href})`, linked)
          break
        }
        case 'codespan':
          push(decodeEntities((t as Tokens.Codespan).text), style)
          break
        case 'checkbox':
          break
        default:
          push(t.raw, style)
      }
    }
  }
  walk(tokens, {})
  return out
}

/** Row notes: inline formatting only, so `# x`, `- x` and `1. x` stay as typed. */
export function inlineRuns(src: string): Run[] {
  if (!src) return []
  return runsOf(md.Lexer.lexInline(src, md.defaults))
}

/** Session notes: marked's block tokens (heading, paragraph, list, blockquote, table, hr, code…). */
export function lexBlocks(src: string): Token[] {
  return src.trim() ? md.lexer(src) : []
}

export const plainText = (runs: Run[]): string => runs.map((r) => r.text).join('')

/** True when the runs differ from the source, i.e. there is formatting (or an escape) to show. */
export const hasFormatting = (src: string, runs: Run[]): boolean =>
  runs.some((r) => r.bold || r.italic || r.strike || r.underline) || plainText(runs) !== src
