import { X } from 'lucide-react';

export interface NoticeBannerProps {
  message: string;
  tone?: 'info' | 'error';
  onDismiss: () => void;
}

export function NoticeBanner({ message, tone = 'info', onDismiss }: NoticeBannerProps) {
  const isError = tone === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className="flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm"
      style={{
        backgroundColor: isError ? 'var(--rust-tint)' : 'var(--sidebar-bg)',
        borderColor: isError ? 'var(--rust)' : 'var(--border)',
        color: isError ? 'var(--rust-text)' : 'var(--text)',
      }}
    >
      <p className="m-0 leading-relaxed">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        className="pl-hover-surface inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors"
        style={{ color: isError ? 'var(--rust-text)' : 'var(--muted)' }}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
