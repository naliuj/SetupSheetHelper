import { useState, type ReactNode } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Strike from '@tiptap/extension-strike'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import { Node as PMNode, Slice } from '@tiptap/pm/model'
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Strikethrough,
  Table,
  TextQuote,
  Underline
} from 'lucide-react'
import { createMarked } from '@shared/utils/markdown'

/** Text that has markdown in it: inline markers, a link, or a heading, list, quote or table line. */
const MARKDOWN_HINT = /[*_~`]|<u>|\[[^\]]*\]\(|https?:\/\/|^ {0,3}(#{1,6} |[-+*] |\d+[.)] |> |\|)/m

/** The open notes editor, so the Edit menu's Undo/Redo can reach its own history (see SetupToolbar). */
export const sessionNotesEditorRef: { current: Editor | null } = { current: null }

interface Options {
  content: string
  label: string
  autofocus?: boolean
  onUpdate?: (editor: Editor) => void
  onBlur?: (editor: Editor) => void
}

/** A formatted-as-you-type markdown editor: the session notes dialog's, and Settings' templates. */
export function useNotesEditor({ content, label, autofocus, onUpdate, onBlur }: Options): Editor | null {
  return useEditor({
    extensions: [
      // ⌘⇧S is Save as Studio elsewhere, so strikethrough is ⌘⇧X, as in a row's Notes cell.
      StarterKit.configure({
        strike: false,
        link: { openOnClick: true, autolink: true, defaultProtocol: 'https' }
      }),
      Strike.extend({ addKeyboardShortcuts: () => ({ 'Mod-Shift-x': ({ editor }) => editor.commands.toggleStrike() }) }),
      TaskList,
      TaskItem.configure({
        nested: true,
        a11y: { checkboxLabel: (node) => `Checklist item: ${node.textContent || 'empty'}` }
      }),
      TableKit.configure({ table: { resizable: false } }),
      Markdown.configure({ marked: createMarked() as never })
    ],
    content,
    contentType: 'markdown',
    autofocus: autofocus ? 'end' : false,
    editorProps: {
      attributes: { 'aria-label': label, 'aria-multiline': 'true', role: 'textbox', class: 'session-notes-editor' },
      // Plain-text pastes (no HTML on the clipboard, or ⌘⇧V) that contain markdown are read as
      // markdown, so pasted `**bold**`, `# Heading` or a table arrive formatted. Other text takes
      // ProseMirror's own path (null), which keeps spaces markdown would trim. Rich pastes keep
      // their own formatting.
      clipboardTextParser: (text, _context, _plain, view) => {
        const json = MARKDOWN_HINT.test(text) ? sessionNotesEditorRef.current?.markdown?.parse(text) : null
        if (!json?.content?.length) return null as unknown as Slice
        return Slice.maxOpen(PMNode.fromJSON(view.state.schema, json).content)
      }
    },
    onCreate: ({ editor }) => {
      sessionNotesEditorRef.current = editor
    },
    onDestroy: () => {
      sessionNotesEditorRef.current = null
    },
    onUpdate: ({ editor }) => onUpdate?.(editor),
    onBlur: ({ editor }) => onBlur?.(editor)
  })
}

/** The editor's toolbar, link field and text area. `toolbarEnd` adds controls after the toolbar's
 *  own buttons. */
export function NotesEditorPanel({ editor, toolbarEnd }: { editor: Editor | null; toolbarEnd?: ReactNode }): JSX.Element {
  const [linkUrl, setLinkUrl] = useState<string | null>(null)

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive('bold'),
            italic: e.isActive('italic'),
            strike: e.isActive('strike'),
            underline: e.isActive('underline'),
            h1: e.isActive('heading', { level: 1 }),
            h2: e.isActive('heading', { level: 2 }),
            h3: e.isActive('heading', { level: 3 }),
            bullet: e.isActive('bulletList'),
            ordered: e.isActive('orderedList'),
            task: e.isActive('taskList'),
            quote: e.isActive('blockquote'),
            link: e.isActive('link'),
            table: e.isActive('table')
          }
        : null
  })

  const chain = () => editor!.chain().focus()

  function applyLink(): void {
    const url = (linkUrl ?? '').trim()
    if (url) chain().extendMarkRange('link').setLink({ href: url }).run()
    else chain().extendMarkRange('link').unsetLink().run()
    setLinkUrl(null)
  }

  const tool = (label: string, pressed: boolean | undefined, run: () => void, icon: ReactNode): JSX.Element => (
    <button
      type="button"
      className="btn small"
      aria-label={label}
      title={label}
      aria-pressed={pressed ?? false}
      onClick={run}
    >
      {icon}
    </button>
  )

  return (
    <>
      {editor && state && (
        // Buttons keep the editor's focus and selection, so a format applies where the caret is.
        <div
          role="toolbar"
          aria-label="Formatting"
          className="session-notes-toolbar"
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
          }}
        >
          {tool('Bold (⌘B)', state.bold, () => chain().toggleBold().run(), <Bold size={15} aria-hidden="true" />)}
          {tool('Italic (⌘I)', state.italic, () => chain().toggleItalic().run(), <Italic size={15} aria-hidden="true" />)}
          {tool('Strikethrough (⌘⇧X)', state.strike, () => chain().toggleStrike().run(), <Strikethrough size={15} aria-hidden="true" />)}
          {tool('Underline (⌘U)', state.underline, () => chain().toggleUnderline().run(), <Underline size={15} aria-hidden="true" />)}
          <span className="session-notes-toolbar-gap" />
          {tool('Heading 1', state.h1, () => chain().toggleHeading({ level: 1 }).run(), <Heading1 size={15} aria-hidden="true" />)}
          {tool('Heading 2', state.h2, () => chain().toggleHeading({ level: 2 }).run(), <Heading2 size={15} aria-hidden="true" />)}
          {tool('Heading 3', state.h3, () => chain().toggleHeading({ level: 3 }).run(), <Heading3 size={15} aria-hidden="true" />)}
          <span className="session-notes-toolbar-gap" />
          {tool('Bulleted list', state.bullet, () => chain().toggleBulletList().run(), <List size={15} aria-hidden="true" />)}
          {tool('Numbered list', state.ordered, () => chain().toggleOrderedList().run(), <ListOrdered size={15} aria-hidden="true" />)}
          {tool('Checklist', state.task, () => chain().toggleTaskList().run(), <ListChecks size={15} aria-hidden="true" />)}
          {tool('Quote', state.quote, () => chain().toggleBlockquote().run(), <TextQuote size={15} aria-hidden="true" />)}
          <span className="session-notes-toolbar-gap" />
          {tool(
            'Link',
            state.link,
            () => setLinkUrl(editor.getAttributes('link').href ?? ''),
            <Link size={15} aria-hidden="true" />
          )}
          {tool(
            'Table',
            state.table,
            () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
            <Table size={15} aria-hidden="true" />
          )}
          {state.table && (
            <>
              <span className="session-notes-toolbar-gap" />
              <button type="button" className="btn small" onClick={() => chain().addRowAfter().run()}>
                Add row
              </button>
              <button type="button" className="btn small" onClick={() => chain().deleteRow().run()}>
                Delete row
              </button>
              <button type="button" className="btn small" onClick={() => chain().addColumnAfter().run()}>
                Add column
              </button>
              <button type="button" className="btn small" onClick={() => chain().deleteColumn().run()}>
                Delete column
              </button>
              <button type="button" className="btn small" onClick={() => chain().deleteTable().run()}>
                Delete table
              </button>
            </>
          )}
          {toolbarEnd}
        </div>
      )}
      {linkUrl !== null && (
        <div className="session-notes-link-row">
          <input
            type="url"
            autoFocus
            className="field-input"
            aria-label="Link address"
            placeholder="https://…"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyLink()
              } else if (e.key === 'Escape') {
                // Only the link field closes, not the dialog it sits in.
                e.preventDefault()
                e.stopPropagation()
                setLinkUrl(null)
                editor?.commands.focus()
              }
            }}
          />
          <button type="button" className="btn small" onClick={applyLink}>
            {linkUrl.trim() ? 'Apply' : 'Remove link'}
          </button>
        </div>
      )}
      <EditorContent editor={editor} className="session-notes-body" />
    </>
  )
}
