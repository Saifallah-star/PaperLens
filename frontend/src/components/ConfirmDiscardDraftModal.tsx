import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useWorkspaceNotebooks } from '../store/useWorkspaceStore';

export function ConfirmDiscardDraftModal() {
  const { pendingSectionSwitch, cancelSectionSwitch, confirmSectionSwitch } =
    useWorkspaceNotebooks();

  const titleId = useId();
  const descriptionId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const isOpen = pendingSectionSwitch !== null;

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previouslyFocusedRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      requestAnimationFrame(() => {
        cancelButtonRef.current?.focus();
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
        cancelSectionSwitch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, cancelSectionSwitch]);

  if (!isOpen || !pendingSectionSwitch) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          cancelSectionSwitch();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="paperlens-floating-shadow w-full max-w-[440px] overflow-hidden rounded-2xl border"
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
          <h2 id={titleId} className="m-0 flex items-center gap-2 text-base font-semibold">
            <AlertTriangle
              className="h-4 w-4"
              style={{ color: 'var(--amber-text)' }}
              aria-hidden="true"
            />
            Discard Unsaved Answer Draft?
          </h2>
          <button
            type="button"
            onClick={cancelSectionSwitch}
            aria-label="Close discard draft confirmation"
            className="pl-hover-surface inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-4">
          <p
            id={descriptionId}
            className="m-0 text-sm leading-relaxed"
            style={{ color: 'var(--text)' }}
          >
            You have an unsaved explanation in Pass 2 Answer Mode. Switching to{' '}
            <span className="font-mono font-semibold">{pendingSectionSwitch.sectionQuery}</span>{' '}
            will clear the current Socratic question and discard your draft.
          </p>
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3.5"
          style={{
            backgroundColor: 'var(--sidebar-bg)',
            borderColor: 'var(--border)',
          }}
        >
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={cancelSectionSwitch}
            className="pl-hover-surface rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            Keep Answering
          </button>
          <button
            type="button"
            onClick={confirmSectionSwitch}
            className="rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-colors"
            style={{ backgroundColor: 'var(--rust-solid)' }}
          >
            Discard Draft &amp; Switch
          </button>
        </div>
      </div>
    </div>
  );
}
