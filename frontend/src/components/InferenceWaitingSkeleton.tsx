import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

export interface InferenceWaitingSkeletonProps {
  startedAt: number;
  gpuName: string | null;
  isDemo: boolean;
  onCancel: () => void;
}

export function InferenceWaitingSkeleton({
  startedAt,
  gpuName,
  isDemo,
  onCancel,
}: InferenceWaitingSkeletonProps) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
  );

  useEffect(() => {
    setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    const intervalId = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [startedAt]);

  const statusText = isDemo
    ? `Simulating Demo response... ${elapsedSec}s`
    : gpuName
      ? `Analyzing on ${gpuName}... ${elapsedSec}s`
      : `Analyzing paper... ${elapsedSec}s`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-cloud-pop pl-cloud-bubble w-full space-y-4 p-5"
      style={{ color: 'var(--text)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2.5 text-xs font-medium">
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <span className="pl-typing-dot" />
            <span className="pl-typing-dot" />
            <span className="pl-typing-dot" />
          </span>
          <Loader2
            className="h-3.5 w-3.5 animate-spin"
            style={{ color: 'var(--forest-text)' }}
            aria-hidden="true"
          />
          <span className="font-mono">{statusText}</span>
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="pl-press pl-hover-surface rounded-full border px-3 py-1 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--sidebar-bg)',
            borderColor: 'var(--border)',
            color: 'var(--muted)',
          }}
        >
          Cancel
        </button>
      </div>

      {/* Calm neutral pulsing skeleton lines */}
      <div className="animate-pulse space-y-2.5" aria-hidden="true">
        <div
          className="h-3 w-1/3 rounded-full"
          style={{ backgroundColor: 'var(--sidebar-bg)' }}
        />
        <div
          className="h-3.5 w-full rounded-full"
          style={{ backgroundColor: 'var(--sidebar-bg)' }}
        />
        <div
          className="h-3.5 w-5/6 rounded-full"
          style={{ backgroundColor: 'var(--sidebar-bg)' }}
        />
        <div
          className="h-12 w-full rounded-xl"
          style={{ backgroundColor: 'var(--sidebar-bg)' }}
        />
      </div>
    </div>
  );
}
