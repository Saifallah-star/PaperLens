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

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="flex h-6 w-10 flex-none items-center rounded-full px-1 transition-colors duration-200"
      style={{
        backgroundColor: checked ? 'var(--forest)' : 'var(--switch-off-bg)',
      }}
    >
      <span
        className="h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out"
        style={{ transform: checked ? 'translateX(16px)' : 'translateX(0)' }}
      />
    </button>
  );
}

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
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center px-6 py-6 backdrop-blur-[2px]"
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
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
        className="animate-modal-in flex w-full max-w-[640px] flex-col gap-5 rounded-2xl border p-6 outline-none"
        style={{
          backgroundColor: 'var(--surface-solid)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-modal)',
          color: 'var(--text)',
        }}
      >
        <div
          className="flex w-full items-center justify-between border-b pb-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex flex-col">
            <h2
              id="study-prefs-title"
              className="font-display m-0 text-[16px] font-bold leading-[23px]"
              style={{ color: 'var(--text)' }}
            >
              Study Preferences
            </h2>
            <p className="m-0 text-[12px] leading-[18px]" style={{ color: 'var(--muted)' }}>
              Adjust how PaperLens guides your reading sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Study Preferences"
            className="pl-hover-surface flex h-8 w-8 items-center justify-center rounded-full transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex w-full flex-col gap-2">
          <span className="text-[12px] font-semibold" style={{ color: 'var(--text)' }}>
            Default question depth
          </span>
          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
            {DEPTH_OPTIONS.map((opt) => {
              const active = draft.defaultDepth === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, defaultDepth: opt.value }))}
                  className="flex flex-col items-start gap-0.5 rounded-[10px] border px-3 py-3 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--forest-tint)' : 'var(--bg)',
                    borderColor: active ? 'var(--forest)' : 'var(--border)',
                  }}
                >
                  <span
                    className="text-[13px] leading-[19.5px]"
                    style={{
                      fontWeight: active ? 700 : 600,
                      color: active ? 'var(--forest-text)' : 'var(--text)',
                    }}
                  >
                    {opt.title}
                  </span>
                  <span
                    className="text-[11px] leading-[16.5px]"
                    style={{ color: active ? 'var(--forest-muted)' : 'var(--muted)' }}
                  >
                    {opt.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="flex w-full flex-col gap-3 border-t pt-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex w-full items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>
                Highlight exact paper excerpts
              </span>
              <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                Show source quotations on warm parchment blocks.
              </span>
            </div>
            <ToggleSwitch
              checked={draft.highlightExcerpts}
              label="Highlight exact paper excerpts"
              onChange={(next) => setDraft((prev) => ({ ...prev, highlightExcerpts: next }))}
            />
          </div>

          <div className="flex w-full items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>
                Include opposing viewpoints
              </span>
              <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                Add counter-perspectives in Study Notes.
              </span>
            </div>
            <ToggleSwitch
              checked={draft.includeOpposingViewpoints}
              label="Include opposing viewpoints"
              onChange={(next) =>
                setDraft((prev) => ({ ...prev, includeOpposingViewpoints: next }))
              }
            />
          </div>
        </div>

        <div
          className="flex w-full flex-wrap items-center justify-between gap-2 border-t pt-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_STUDY_PREFERENCES)}
              className="text-[12px] font-medium transition-colors hover:underline"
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
                className="text-[12px] font-medium transition-colors hover:underline"
                style={{ color: 'var(--forest-text)' }}
              >
                Backend connection &amp; Demo Mode
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="pl-press rounded-[9px] px-4 py-2 text-[13px] font-semibold"
            style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
          >
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
