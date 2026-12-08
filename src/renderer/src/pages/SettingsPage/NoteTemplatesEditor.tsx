import { useEffect, useRef, useState } from 'react'
import { useEscapeToClose } from '@renderer/hooks/useEscapeToClose'
import { useModalDialog } from '@renderer/hooks/useModalDialog'
import { useSessionNoteTemplatesStore, type SessionNoteTemplate } from '@renderer/state/sessionNoteTemplatesStore'
import { NotesEditorPanel, useNotesEditor } from '../SetupEditor/NotesEditor'

/** Settings › Note Templates: the session notes templates saved from a setup's notes, to rename,
 *  edit and delete. New ones start here too. */
export default function NoteTemplatesEditor(): JSX.Element {
  const templates = useSessionNoteTemplatesStore((s) => s.templates)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SessionNoteTemplate | null>(null)
  const newButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    void useSessionNoteTemplatesStore.getState().load()
  }, [])

  const selected = templates.find((t) => t.id === selectedId) ?? templates[0]

  function addTemplate(): void {
    const store = useSessionNoteTemplatesStore.getState()
    let name = 'New template'
    for (let n = 2; store.findByName(name); n++) name = `New template ${n}`
    setSelectedId(store.save(name, ''))
  }

  useEscapeToClose(() => setDeleteTarget(null), !!deleteTarget)
  const deleteDialog = useModalDialog(deleteTarget ? `Delete "${deleteTarget.name}"?` : 'Delete template?', !!deleteTarget)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <p className="card-sub" style={{ marginTop: 0, flex: 1 }}>
          Starting points for a setup&rsquo;s session notes. In the notes, Templates puts one in at the cursor, and
          Save as template&hellip; adds the notes here.
        </p>
        <button ref={newButtonRef} type="button" className="btn small" onClick={addTemplate}>
          New template
        </button>
      </div>

      {templates.length === 0 ? (
        <p className="card-sub">No templates yet.</p>
      ) : (
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
          <ul aria-label="Templates" style={{ listStyle: 'none', margin: 0, padding: 0, width: 200, flexShrink: 0 }}>
            {templates.map((t) => (
              <li key={t.id} style={{ marginBottom: 4 }}>
                <button
                  type="button"
                  className={t.id === selected?.id ? 'btn primary' : 'btn'}
                  aria-current={t.id === selected?.id ? 'true' : undefined}
                  onClick={() => setSelectedId(t.id)}
                  style={{ width: '100%', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {t.name}
                </button>
              </li>
            ))}
          </ul>
          {/* Keyed so switching templates starts a fresh editor with that template's text. */}
          {selected && <TemplateForm key={selected.id} template={selected} onDelete={() => setDeleteTarget(selected)} />}
        </div>
      )}

      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal" {...deleteDialog} onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <h2 style={{ marginTop: 0 }}>Delete &ldquo;{deleteTarget.name}&rdquo;?</h2>
            <p className="card-sub">
              Notes you already added it to keep their text. This can&rsquo;t be undone.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  useSessionNoteTemplatesStore.getState().remove(deleteTarget.id)
                  setSelectedId(null)
                  // The dialog's opener (Delete template…) unmounts with the template, so focus has nowhere to return.
                  newButtonRef.current?.focus()
                  setDeleteTarget(null)
                }}
              >
                Delete template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function TemplateForm({ template, onDelete }: { template: SessionNoteTemplate; onDelete: () => void }): JSX.Element {
  const [name, setName] = useState(template.name)
  const [nameError, setNameError] = useState<string | null>(null)
  // Saved on every edit: Escape closes Settings without blurring the editor first.
  const editor = useNotesEditor({
    content: template.markdown,
    label: `${template.name} template`,
    onUpdate: (e) => useSessionNoteTemplatesStore.getState().setMarkdown(template.id, e.getMarkdown().trim())
  })

  function commitName(): void {
    if (name.trim() === template.name) return setNameError(null)
    if (useSessionNoteTemplatesStore.getState().rename(template.id, name)) return setNameError(null)
    setNameError(name.trim() ? 'Another template has that name.' : 'A template needs a name.')
  }

  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <label htmlFor="note-template-name" style={{ display: 'block', marginBottom: 4 }}>
        Name
      </label>
      <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
        <input
          id="note-template-name"
          value={name}
          aria-invalid={nameError ? 'true' : undefined}
          aria-describedby={nameError ? 'note-template-name-error' : undefined}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitName()
          }}
          style={{ width: 280 }}
        />
        <button type="button" className="btn danger small" onClick={onDelete} style={{ marginLeft: 'auto' }}>
          Delete template…
        </button>
      </div>
      <p id="note-template-name-error" role="alert" className="card-sub" style={{ margin: '0 0 8px', color: 'var(--color-danger)' }}>
        {nameError}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '60vh' }}>
        <NotesEditorPanel editor={editor} />
      </div>
    </div>
  )
}
