import { Check, Pin } from 'lucide-react';
import { useStudyUi } from '../store/StudyUiContext';
import type { AssistantPass2GradeMessage } from '../types/paperlens';
import { clampAccuracyScore, getPass2GradeVerdict } from '../utils/pass2';
import { MetricsMicroChip } from './MetricsMicroChip';

export interface Pass2GradeCardProps {
  message: AssistantPass2GradeMessage;
  isPinned: boolean;
  onTogglePin: (gradeMessageId: string) => void;
}

export function Pass2GradeCard({ message, isPinned, onTogglePin }: Pass2GradeCardProps) {
  const { output, metrics } = message;
  const { preferences } = useStudyUi();
  const score = clampAccuracyScore(output.accuracy_score);
  const verdict = getPass2GradeVerdict({
    accuracy_score: score,
    is_distorted: output.is_distorted,
  });
  const isDistorted = output.is_distorted;

  const badgeLabel = isDistorted
    ? 'Misconception flagged'
    : score >= 70
      ? 'Verified understanding'
      : verdict.label;

  const evMeta = output.citation.verified
    ? [
        output.citation.page !== null ? `p. ${output.citation.page}` : null,
        output.citation.section,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Unverified excerpt';

  if (isDistorted) {
    return (
      <article
        aria-label="Pass 2 Rubric Evaluation"
        className="animate-fade-up w-full space-y-3 rounded-xl border p-4"
        style={{
          backgroundColor: 'var(--rust-tint)',
          borderColor: 'var(--rust-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12.5px] font-bold" style={{ color: 'var(--rust)' }}>
            Misconception Detected
          </span>
          <span className="font-mono text-[12px] font-bold" style={{ color: 'var(--rust)' }}>
            {score} / 100 · Incorrect
          </span>
        </div>

        <p className="m-0 text-[13px] leading-relaxed" style={{ color: 'var(--text)' }}>
          {output.verbatim_evidence}
        </p>

        {output.missing_points.length > 0 && (
          <ul
            className="m-0 list-disc space-y-1 pl-5 text-[12px]"
            style={{ color: 'var(--rust)' }}
          >
            {output.missing_points.map((pt, idx) => (
              <li key={`${idx}-${pt.slice(0, 16)}`}>{pt}</li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
          <span className="font-mono" style={{ color: 'var(--rust)' }}>
            {evMeta}
          </span>
          <button
            type="button"
            onClick={() => onTogglePin(message.id)}
            title="Contains a flagged distortion — save only for review"
            className="inline-flex items-center gap-1 font-medium opacity-70 hover:opacity-100"
            style={{ color: 'var(--rust)' }}
          >
            {isPinned ? (
              <>
                <Check className="h-3 w-3" aria-hidden="true" /> Saved
              </>
            ) : (
              <>
                <Pin className="h-3 w-3" aria-hidden="true" /> Save anyway
              </>
            )}
          </button>
        </div>

        <MetricsMicroChip metrics={metrics} />
      </article>
    );
  }

  return (
    <article
      aria-label="Pass 2 Rubric Evaluation"
      className="animate-fade-up w-full space-y-4 rounded-xl border p-5"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top verdict + score bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>
              AI Evaluation
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor:
                  score >= 70
                    ? 'var(--forest-tint)'
                    : score >= 60
                      ? 'var(--amber-tint)'
                      : 'var(--rust-tint)',
                color: verdict.colorVar,
              }}
            >
              {badgeLabel}
            </span>
          </div>
          <span className="font-mono text-[13px] font-bold" style={{ color: 'var(--text)' }}>
            {score} / 100
          </span>
        </div>

        <div
          className="h-1.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: '#ECE8DF' }}
        >
          <div
            className="pl-progress-fill h-full rounded-full"
            style={{
              width: `${score}%`,
              backgroundColor: verdict.colorVar,
            }}
          />
        </div>
      </div>

      {/* Feedback / Missing Points */}
      <div className="text-[13px] leading-relaxed" style={{ color: 'var(--text)' }}>
        {output.missing_points.length === 0 ? (
          <p className="m-0">No major omissions flagged. Your explanation is well grounded.</p>
        ) : (
          <ul className="m-0 list-disc space-y-1 pl-5">
            {output.missing_points.map((pt, idx) => (
              <li key={`${idx}-${pt.slice(0, 16)}`}>{pt}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Warm parchment Original Paper Evidence block */}
      <div
        className="space-y-2 rounded-lg border-l-[3px] px-4 py-3"
        style={{
          backgroundColor: preferences.highlightExcerpts ? 'var(--parchment)' : 'var(--bg)',
          borderLeftColor: 'var(--forest)',
        }}
      >
        <p className="m-0 text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
          Original Paper Evidence
        </p>
        <blockquote className="m-0 text-[13px] leading-relaxed" style={{ color: 'var(--text)' }}>
          &ldquo;{output.verbatim_evidence}&rdquo;
        </blockquote>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
          <span className="font-mono" style={{ color: 'var(--muted)' }}>
            {evMeta}
          </span>
          <button
            type="button"
            onClick={() => onTogglePin(message.id)}
            className="inline-flex items-center gap-1 font-semibold transition-colors hover:underline"
            style={{ color: isPinned ? 'var(--forest)' : 'var(--forest-hover)' }}
          >
            {isPinned ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved to Study Notes
              </>
            ) : (
              'Save to Study Notes'
            )}
          </button>
        </div>
      </div>

      <MetricsMicroChip metrics={metrics} />
    </article>
  );
}
