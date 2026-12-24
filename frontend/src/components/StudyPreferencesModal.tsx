import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Difficulty } from '../types/paperlens';

export interface StudyPreferences {
  defaultDepth: Difficulty;
  highlightExcerpts: boolean;
  includeOpposingViewpoints: boolean;
}

export const DEFAULT_STUDY_PREFERENCES: StudyPreferences = {
  defaultDepth: 'medium',
  highlightExcerpts: true,
  includeOpposingViewpoints: true,
};

const STORAGE_KEY = 'paperlens.studyPrefs.v1';

export function loadStudyPreferences(): StudyPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STUDY_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<StudyPreferences>;
    const defaultDepth: Difficulty =
      parsed.defaultDepth === 'easy' ||
      parsed.defaultDepth === 'medium' ||
      parsed.defaultDepth === 'hard'
        ? parsed.defaultDepth
        : 'medium';
    return {
      defaultDepth,
      highlightExcerpts:
        typeof parsed.highlightExcerpts === 'boolean' ? parsed.highlightExcerpts : true,
      includeOpposingViewpoints:
        typeof parsed.includeOpposingViewpoints === 'boolean'
          ? parsed.includeOpposingViewpoints
          : true,
    };
  } catch {
    return DEFAULT_STUDY_PREFERENCES;
  }
}

export function saveStudyPreferences(prefs: StudyPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

const DEPTH_OPTIONS: ReadonlyArray<{
  value: Difficulty;
  title: string;
  subtitle: string;
}> = [
  { value: 'easy', title: 'Gentle', subtitle: 'Core ideas first' },
  { value: 'medium', title: 'Balanced', subtitle: 'Concepts & tradeoffs' },
  { value: 'hard', title: 'Deep Dive', subtitle: 'Math & edge cases' },
];

export interface StudyPreferencesModalProps {
  open: boolean;
  onClose: () => void;
  preferences: StudyPreferences;
  onSave: (prefs: StudyPreferences) => void;
  onOpenBackendSettings?: () => void;
}

export function StudyPreferencesModal({
  open,
  onClose,
  preferences,
  onSave,
  onOpenBackendSettings,
}: StudyPreferencesModalProps) {
  const [draft, setDraft] = useState<StudyPreferences>(preferences);
  const wasOpenRef = useRef(false);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
      setDraft(preferences);
      requestAnimationFrame(() => dialogRef.current?.focus());
    } else if (!open && wasOpenRef.current) {
      previouslyFocusedRef.current?.focus?.();
    }
    wasOpenRef.current = open;
  }, [open, preferences]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="study-prefs-title"
        className="paperlens-floating-shadow w-full max-w-[520px] rounded-2xl border p-6 outline-none"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        <div
          className="flex items-start justify-between border-b pb-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2
              id="study-prefs-title"
              className="m-0 text-base font-semibold"
              style={{ color: 'var(--text)' }}
            >
              Study Preferences
            </h2>
            <p className="mt-1 mb-0 text-xs" style={{ color: 'var(--muted)' }}>
              Adjust how PaperLens guides your reading sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Study Preferences"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 py-5">
          <div className="space-y-2.5">
            <p className="m-0 text-xs font-semibold" style={{ color: 'var(--text)' }}>
              Default question depth
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {DEPTH_OPTIONS.map((opt) => {
                const active = draft.defaultDepth === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, defaultDepth: opt.value }))}
                    className="rounded-xl border px-3 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--forest-tint)' : 'var(--bg)',
                      borderColor: active ? 'var(--forest)' : 'var(--border)',
                    }}
                  >
                    <p
                      className="m-0 text-xs font-semibold"
                      style={{ color: active ? 'var(--forest-dark)' : 'var(--text)' }}
                    >
                      {opt.title}
                    </p>
                    <p
                      className="mt-0.5 mb-0 text-[11px]"
                      style={{ color: active ? 'var(--forest)' : 'var(--muted)' }}
                    >
                      {opt.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="space-y-4 border-t pt-4"
            style={{ borderColor: 'var(--border)' }}
          >
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <p className="m-0 text-xs font-semibold" style={{ color: 'var(--text)' }}>
                  Highlight exact paper excerpts
                </p>
                <p className="mt-0.5 mb-0 text-[11px]" style={{ color: 'var(--muted)' }}>
                  Show source quotations on warm parchment blocks.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.highlightExcerpts}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, highlightExcerpts: event.target.checked }))
                }
                className="h-4 w-4 accent-[#2F5D50]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <p className="m-0 text-xs font-semibold" style={{ color: 'var(--text)' }}>
                  Include opposing viewpoints
                </p>
                <p className="mt-0.5 mb-0 text-[11px]" style={{ color: 'var(--muted)' }}>
                  Add counter-perspectives in Study Notes.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.includeOpposingViewpoints}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    includeOpposingViewpoints: event.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#2F5D50]"
              />
            </label>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_STUDY_PREFERENCES)}
              className="text-xs font-medium transition-colors hover:underline"
              style={{ color: 'var(--muted)' }}
            >
              Reset defaults
            </button>
            {onOpenBackendSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBackendSettings();
                }}
                className="text-xs font-medium transition-colors hover:underline"
                style={{ color: 'var(--forest)' }}
              >
                Backend Settings
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors"
            style={{ backgroundColor: 'var(--forest)' }}
          >
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
