import { useEffect, useId, useRef } from 'react';
import { FilePlus2, RefreshCw, X } from 'lucide-react';
import { useWorkspaceNotebooks } from '../store/useWorkspaceStore';

export function PaperReplacementModal() {
  const { workspace, pendingPaperReplacement, resolvePaperReplacement } = useWorkspaceNotebooks();

  const titleId = useId();
  const descriptionId = useId();
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const isOpen = pendingPaperReplacement !== null;
  const targetNotebook = pendingPaperReplacement
    ? workspace.chats.find((c) => c.id === pendingPaperReplacement.chatId) ?? null
    : null;

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previouslyFocusedRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      requestAnimationFrame(() => {
        primaryButtonRef.current?.focus();
      });
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const toRestore = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (toRestore && document.contains(toRestore)) {
        toRestore.focus();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        resolvePaperReplacement('cancel');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, resolvePaperReplacement]);

  if (!isOpen || !pendingPaperReplacement || !targetNotebook) {
    return null;
  }

  const nextPaperLabel =
    pendingPaperReplacement.paper.filename || pendingPaperReplacement.paper.paperId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          resolvePaperReplacement('cancel');
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="paperlens-floating-shadow w-full max-w-[490px] overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--surface-solid)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 id={titleId} className="m-0 text-base font-semibold">
            Replace Paper in Active Notebook?
          </h2>
          <button
            type="button"
            onClick={() => resolvePaperReplacement('cancel')}
            aria-label="Close paper replacement dialog"
            className="pl-hover-surface inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <p id={descriptionId} className="m-0 text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
            This study notebook already has reading history for{' '}
            <span className="font-semibold">
              {targetNotebook.filename ?? targetNotebook.paperId ?? 'another paper'}
            </span>
            . How would you like to open{' '}
            <span className="font-semibold">{nextPaperLabel}</span>?
          </p>
          <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
            Starting a new notebook keeps each paper&apos;s triage, Socratic grading, and pinned
            notes cleanly isolated. Replacing in-place appends a divider notice, clears any pending
            Pass 2 question, and resets the pass count for the new paper.
          </p>
        </div>

        <div
          className="flex flex-col gap-2 border-t px-5 py-4"
          style={{
            backgroundColor: 'var(--sidebar-bg)',
            borderColor: 'var(--border)',
          }}
        >
          <button
            ref={primaryButtonRef}
            type="button"
            onClick={() => resolvePaperReplacement('new_notebook')}
            className="pl-press inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Start New Notebook with this Paper (Recommended)
          </button>

          <button
            type="button"
            onClick={() => resolvePaperReplacement('replace_current')}
            className="pl-hover-surface inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Replace Paper in Current Notebook
          </button>

          <button
            type="button"
            onClick={() => resolvePaperReplacement('cancel')}
            className="pl-hover-surface mt-0.5 self-center rounded-full px-3 py-1 text-xs font-medium transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
