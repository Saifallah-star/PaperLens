import { AlertTriangle, Check, Pin } from 'lucide-react';
import type { AssistantPass2GradeMessage } from '../types/paperlens';
import { clampAccuracyScore, getPass2GradeVerdict } from '../utils/pass2';
import { MetricsMicroChip } from './MetricsMicroChip';
import { VerbatimQuoteBlock } from './VerbatimQuoteBlock';

export interface Pass2GradeCardProps {
  message: AssistantPass2GradeMessage;
  isPinned: boolean;
  onTogglePin: (gradeMessageId: string) => void;
}

export function Pass2GradeCard({ message, isPinned, onTogglePin }: Pass2GradeCardProps) {
  const { sectionMatched, output, metrics } = message;
  const verdict = getPass2GradeVerdict(output);
  const clampedScore = clampAccuracyScore(output.accuracy_score);

  const pinTooltip = verdict.pinMuted
    ? 'Caution: Distortion detected in this answer. Review before pinning to Pass 3 notes.'
    : isPinned
      ? 'Remove from Pinned Verified Notes'
      : 'Save this explanation to Pinned Verified Notes for Pass 3 synthesis';

  return (
    <article
      aria-label="Pass 2 Rubric Evaluation"
      className="w-full space-y-4 rounded-2xl border p-5 sm:p-6"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--text)',
      }}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <span
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--oak)' }}
        >
          Pass 2 · Rubric Evaluation
        </span>

        <span
          className="max-w-[260px] truncate rounded-full border px-2.5 py-0.5 font-mono text-[11px]"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--muted)',
          }}
          title={sectionMatched}
        >
          {sectionMatched}
        </span>
      </div>

      {/* Score & 4-state verdict badge + thin progress bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span
              className="font-mono text-lg font-bold tracking-tight"
              style={{ color: 'var(--text)' }}
            >
              {output.accuracy_score} / 100
            </span>
          </div>

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold"
            style={{
              backgroundColor: verdict.tintVar,
              borderColor: verdict.colorVar,
              color: verdict.colorVar,
            }}
          >
            {verdict.state === 'distorted' && (
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            {verdict.label}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Accuracy score"
          aria-valuenow={clampedScore}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--border)' }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${clampedScore}%`,
              backgroundColor: verdict.colorVar,
            }}
          />
        </div>
      </div>

      {/* Missing Points */}
      <section aria-label="Missing points" className="space-y-2">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Missing Points
        </h3>

        {output.missing_points.length > 0 ? (
          <ul
            className="m-0 list-disc space-y-1.5 pl-5 text-sm leading-relaxed"
            style={{ color: 'var(--text)' }}
          >
            {output.missing_points.map((point, idx) => (
              <li key={`${idx}-${point.slice(0, 24)}`}>{point}</li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-xs italic" style={{ color: 'var(--muted)' }}>
            No major omissions flagged
          </p>
        )}
      </section>

      {/* Verbatim Evidence + Citation Pill */}
      <section aria-label="Verbatim evidence" className="space-y-1">
        <h3
          className="m-0 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--muted)' }}
        >
          Verbatim Evidence
        </h3>
        <VerbatimQuoteBlock quote={output.verbatim_evidence} citation={output.citation} />
      </section>

      {/* Footer: Pin button + Metrics micro-chip */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          aria-pressed={isPinned}
          title={pinTooltip}
          onClick={() => onTogglePin(message.id)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
            verdict.pinMuted && !isPinned ? 'opacity-60 hover:opacity-85' : 'hover:bg-black/[0.02]'
          }`}
          style={
            isPinned
              ? {
                  backgroundColor: verdict.pinMuted ? 'var(--rust-tint)' : 'var(--forest-tint)',
                  borderColor: verdict.pinMuted ? 'var(--rust)' : 'var(--forest)',
                  color: verdict.pinMuted ? 'var(--rust)' : 'var(--forest-dark)',
                }
              : {
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: verdict.pinMuted ? 'var(--muted)' : 'var(--text)',
                }
          }
        >
          {isPinned ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pinned ✓</span>
            </>
          ) : (
            <>
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pin to Pass 3 Notes</span>
            </>
          )}
        </button>

        <MetricsMicroChip metrics={metrics} />
      </div>
    </article>
  );
}
