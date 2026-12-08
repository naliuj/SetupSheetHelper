import { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { FileStack } from 'lucide-react'
import { useEscapeToClose } from '@renderer/hooks/useEscapeToClose'
import { useModalDialog } from '@renderer/hooks/useModalDialog'
import { useMenuKeyboard } from '@renderer/hooks/useMenuKeyboard'
import { useNavigationStore } from '@renderer/state/navigationStore'
import { useSessionNoteTemplatesStore } from '@renderer/state/sessionNoteTemplatesStore'
import { NotesEditorPanel, useNotesEditor } from './NotesEditor'

interface Props {
  notes: string | null
  onSave: (notes: string | null) => void
  onClose: () => void
}

/** Session notes, formatted as you type. Stored as markdown (see @shared/utils/markdown). The
 *  store only hears about it once per editing session, and only after a real edit, so opening a
 *  setup's notes never rewrites them and each session is one undo step. */
export default function SessionNotesModal({ notes, onSave, onClose }: Props): JSX.Element {
  const dirty = useRef(false)
  const [templateName, setTemplateName] = useState<string | null>(null)

  const editor = useNotesEditor({
    content: notes ?? '',
    label: 'Session notes',
    autofocus: true,
    onUpdate: () => {
      dirty.current = true
    },
    onBlur: (e) => commit(e)
  })

  function commit(e: Editor | null = editor): void {
    if (!dirty.current || !e) return
    dirty.current = false
    onSave(e.getMarkdown().trim() || null)
  }

  function close(): void {
    commit()
    onClose()
  }

  useEscapeToClose(close, templateName === null)
  const dialog = useModalDialog('Session notes')

  return (
    <div className="modal-overlay" onClick={close}>
      <div
        className="modal session-notes-modal"
        {...dialog}
        onClick={(e) => e.stopPropagation()}
        style={{ width: 760, maxWidth: '92vw', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}
      >
        <h2 style={{ marginTop: 0 }}>Session notes</h2>
        <NotesEditorPanel
          editor={editor}
          toolbarEnd={
            editor && (
              <TemplatesMenu
                editor={editor}
                onSaveAs={() => setTemplateName('')}
                onManage={() => {
                  close()
                  useNavigationStore.getState().goToSettings('noteTemplates')
                }}
              />
            )
          }
        />
        {templateName !== null && editor && (
          <SaveTemplateRow
            name={templateName}
            onChange={setTemplateName}
            onSave={() => {
              useSessionNoteTemplatesStore.getState().save(templateName, editor.getMarkdown().trim())
              setTemplateName(null)
              editor.commands.focus()
            }}
            onCancel={() => {
              setTemplateName(null)
              editor.commands.focus()
            }}
          />
        )}
        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

/** Templates ▾ at the end of the toolbar: each saved template goes in at the cursor. */
function TemplatesMenu({ editor, onSaveAs, onManage }: { editor: Editor; onSaveAs: () => void; onManage: () => void }): JSX.Element {
  const templates = useSessionNoteTemplatesStore((s) => s.templates)
  const [open, setOpen] = useState(false)
  const menu = useMenuKeyboard(open, () => setOpen(false))

  useEffect(() => {
    void useSessionNoteTemplatesStore.getState().load()
  }, [])
  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent): void {
      if (menu.ref.current && !menu.ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  function choose(run: () => void): void {
    setOpen(false)
    run()
  }

  return (
    <div {...menu} style={{ position: 'relative', marginLeft: 'auto' }}>
      <button
        type="button"
        className="btn small"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
      >
        <FileStack size={15} aria-hidden="true" />
        Templates
      </button>
      {open && (
        <div
          className="picker-menu"
          role="menu"
          aria-label="Templates"
          style={{ position: 'absolute', top: '100%', right: 0, marginTop: 4, minWidth: 220, maxWidth: 320, maxHeight: 320, zIndex: 20 }}
        >
          {templates.length === 0 && (
            <div className="picker-menu-row-hint" style={{ padding: '6px 8px' }}>
              No templates yet
            </div>
          )}
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="picker-menu-row"
              role="menuitem"
              title="Insert at the cursor"
              onClick={() =>
                choose(() => editor.chain().focus().insertContent(t.markdown, { contentType: 'markdown' }).run())
              }
            >
              <span>{t.name}</span>
            </button>
          ))}
          <button
            type="button"
            className="picker-menu-row"
            role="menuitem"
            disabled={editor.isEmpty}
            style={{ borderTop: '1px solid var(--color-border)' }}
            onClick={() => choose(onSaveAs)}
          >
            Save as template…
          </button>
          <button type="button" className="picker-menu-row" role="menuitem" onClick={() => choose(onManage)}>
            Manage templates…
          </button>
        </div>
      )}
    </div>
  )
}

function SaveTemplateRow({
  name,
  onChange,
  onSave,
  onCancel
}: {
  name: string
  onChange: (name: string) => void
  onSave: () => void
  onCancel: () => void
}): JSX.Element {
  const replacing = useSessionNoteTemplatesStore((s) => (name.trim() ? s.findByName(name) : undefined))
  return (
    <div className="session-notes-link-row">
      <input
        autoFocus
        className="field-input"
        aria-label="Template name"
        placeholder="Template name"
        value={name}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim()) {
            e.preventDefault()
            onSave()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            onCancel()
          }
        }}
      />
      <button type="button" className="btn small" disabled={!name.trim()} onClick={onSave}>
        {replacing ? `Replace “${replacing.name}”` : 'Save template'}
      </button>
      <button type="button" className="btn small" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}
