import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { PaperPickerPanel } from './PaperPickerPanel';

export interface PaperLibraryModalProps {
  open: boolean;
  onClose: () => void;
}

export function PaperLibraryModal({ open, onClose }: PaperLibraryModalProps) {
  const wasOpenRef = useRef(false);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => dialogRef.current?.focus());
    } else if (!open && wasOpenRef.current) {
      previouslyFocusedRef.current?.focus?.();
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#282d2a73] p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="paper-library-title"
        className="animate-modal-in w-full max-w-[640px] rounded-2xl border p-6 shadow-[0px_20px_50px_0px_#282d2a24] outline-none"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        <div
          className="mb-4 flex items-center justify-between border-b pb-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2
              id="paper-library-title"
              className="font-display m-0 text-base font-bold"
              style={{ color: 'var(--text)' }}
            >
              Paper Library
            </h2>
            <p className="mt-0.5 mb-0 text-xs" style={{ color: 'var(--muted)' }}>
              Upload a new PDF or open an already-indexed paper in this study notebook.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Paper Library"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[#F5F3EE]"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <PaperPickerPanel variant="spacious" idPrefix="library" onAttached={onClose} />
      </div>
    </div>
  );
}
