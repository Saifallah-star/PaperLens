import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Pencil, Pin, Plus, Send, Trash2, X } from 'lucide-react';
import { useSettingsConnection, useWorkspaceNotebooks } from '../store/useWorkspaceStore';

export interface PinnedNotesSectionProps {
  onAfterSendToPass3?: () => void;
}

export function PinnedNotesSection({ onAfterSendToPass3 }: PinnedNotesSectionProps) {
  const { settings, setAutoPinAccurateAnswers } = useSettingsConnection();
  const {
    activeNotebook,
    addPinnedNote,
    updatePinnedNote,
    deletePinnedNote,
    sendPinnedNotesToPass3,
  } = useWorkspaceNotebooks();

  const [newNoteDraft, setNewNoteDraft] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  // Reset local form/edit states when switching notebooks
  useEffect(() => {
    setNewNoteDraft('');
    setEditingNoteId(null);
    setEditDraft('');
  }, [activeNotebook.id]);

  const notes = activeNotebook.pinnedNotes;

  function handleAddNote(event: React.FormEvent) {
    event.preventDefault();
    if (addPinnedNote(newNoteDraft)) {
      setNewNoteDraft('');
    }
  }

  function startEdit(noteId: string, currentText: string) {
    setEditingNoteId(noteId);
    setEditDraft(currentText);
  }

  function cancelEdit() {
    setEditingNoteId(null);
    setEditDraft('');
  }

  function commitEdit(noteId: string) {
    if (updatePinnedNote(noteId, editDraft)) {
      setEditingNoteId(null);
      setEditDraft('');
    }
  }

  function handleSendToPass3() {
    sendPinnedNotesToPass3();
    onAfterSendToPass3?.();
  }

  return (
    <section aria-label="Pinned verified notes" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          className="m-0 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          <Pin className="h-3.5 w-3.5" style={{ color: 'var(--forest-text)' }} aria-hidden="true" />
          <span>Pinned Verified Notes</span>
          {notes.length > 0 && (
            <span
              className="rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {notes.length}
            </span>
          )}
        </h2>
      </div>

      {/* Auto-pin accurate answers switch */}
      <div
        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
        style={{
          backgroundColor: 'var(--sidebar-bg)',
          borderColor: 'var(--border)',
        }}
      >
        <span className="text-[11px] font-medium leading-snug" style={{ color: 'var(--text)' }}>
          Auto-pin accurate answers
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.autoPinAccurateAnswers}
          aria-label="Auto-pin accurate answers"
          onClick={() => setAutoPinAccurateAnswers(!settings.autoPinAccurateAnswers)}
          className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors"
          style={{
            backgroundColor: settings.autoPinAccurateAnswers ? 'var(--forest)' : 'var(--switch-off-bg)',
            borderColor: settings.autoPinAccurateAnswers ? 'var(--forest-dark)' : 'var(--border)',
          }}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              settings.autoPinAccurateAnswers ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      {/* Add custom note form */}
      <form onSubmit={handleAddNote} className="flex gap-1.5">
        <input
          type="text"
          value={newNoteDraft}
          onChange={(event) => setNewNoteDraft(event.target.value)}
          aria-label="Add a custom study note"
          placeholder="Add a verified note..."
          className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        />
        <button
          type="submit"
          disabled={newNoteDraft.trim().length === 0}
          className="pl-press inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
          style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </button>
      </form>

      {/* Notes list */}
      {notes.length === 0 ? (
        <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
          Pin accurate Pass 2 answers or add your own verified notes here.
        </p>
      ) : (
        <ul className="m-0 list-none space-y-2 p-0">
          {notes.map((note) => {
            const isEditing = editingNoteId === note.id;

            return (
              <li
                key={note.id}
                className="rounded-xl border p-2.5"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      aria-label="Edit study note"
                      value={editDraft}
                      onChange={(event) => setEditDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          cancelEdit();
                        }
                      }}
                      className="w-full resize-y rounded-lg border px-2 py-1.5 text-xs leading-relaxed"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--forest)',
                        color: 'var(--text)',
                      }}
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--muted)',
                        }}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={editDraft.trim().length === 0}
                        onClick={() => commitEdit(note.id)}
                        className="pl-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold disabled:opacity-45"
                        style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p
                      className="m-0 whitespace-pre-wrap break-words text-xs leading-relaxed"
                      style={{ color: 'var(--text)' }}
                    >
                      {note.text}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        {note.section && (
                          <span
                            className="max-w-[160px] truncate font-mono text-[10px]"
                            style={{ color: 'var(--muted)' }}
                            title={note.section}
                          >
                            {note.section}
                          </span>
                        )}
                        {note.isDistorted && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: 'var(--rust-tint)',
                              borderColor: 'var(--rust)',
                              color: 'var(--rust-text)',
                            }}
                            title="Pinned from an answer flagged with distortion"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                            Caution
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label="Edit note"
                          onClick={() => startEdit(note.id, note.text)}
                          className="pl-hover-surface inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors"
                          style={{ color: 'var(--muted)' }}
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete note"
                          onClick={() => deletePinnedNote(note.id)}
                          className="pl-hover-surface inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors"
                          style={{ color: 'var(--rust-text)' }}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Seam for Ticket #6 (Pass 3) */}
      <button
        type="button"
        disabled={notes.length === 0 || !activeNotebook.paperId}
        onClick={handleSendToPass3}
        className="pl-hover-surface flex w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-45"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: notes.length > 0 && activeNotebook.paperId ? 'var(--forest)' : 'var(--border)',
          color: notes.length > 0 && activeNotebook.paperId ? 'var(--forest-text)' : 'var(--muted)',
        }}
      >
        <Send className="h-3.5 w-3.5" aria-hidden="true" />
        Send Notes to Pass 3
      </button>
    </section>
  );
}
