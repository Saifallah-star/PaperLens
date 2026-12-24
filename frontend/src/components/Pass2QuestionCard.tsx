import type { AssistantPass2QuestionMessage, Difficulty } from '../types/paperlens';
import { formatPagesLabel } from '../utils/pass2';
import { MetricsMicroChip } from './MetricsMicroChip';

export interface Pass2QuestionCardProps {
  message: AssistantPass2QuestionMessage;
}

function getDifficultyStyle(difficulty: Difficulty): {
  color: string;
  backgroundColor: string;
  borderColor: string;
} {
  switch (difficulty) {
    case 'easy':
      return {
        color: 'var(--forest)',
        backgroundColor: 'var(--forest-tint)',
        borderColor: 'var(--forest)',
      };
    case 'hard':
      return {
        color: 'var(--rust)',
        backgroundColor: 'var(--rust-tint)',
        borderColor: 'var(--rust)',
      };
    case 'medium':
    default:
      return {
        color: 'var(--oak)',
        backgroundColor: 'var(--amber-tint)',
        borderColor: 'var(--amber)',
      };
  }
}

export function Pass2QuestionCard({ message }: Pass2QuestionCardProps) {
  const { sectionMatched, pages, output, metrics } = message;
  const pagesLabel = formatPagesLabel(pages);
  const difficultyStyle = getDifficultyStyle(output.difficulty_level);

  return (
    <article
      aria-label="Pass 2 Socratic Examiner question"
      className="w-full space-y-4 rounded-2xl border p-5 sm:p-6"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--text)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <span
          className="font-mono text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--oak)' }}
        >
          Pass 2 · Socratic Examiner
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="max-w-[260px] truncate rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
            title={sectionMatched}
          >
            {sectionMatched}
          </span>

          {pagesLabel && (
            <span
              className="rounded-full border px-2 py-0.5 font-mono text-[11px]"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--muted)',
              }}
            >
              {pagesLabel}
            </span>
          )}

          <span
            className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase"
            style={difficultyStyle}
          >
            {output.difficulty_level}
          </span>
        </div>
      </div>

      <p
        className="m-0 text-[15px] font-medium leading-relaxed sm:text-base"
        style={{ color: 'var(--text)' }}
      >
        {output.question}
      </p>

      <div className="border-t pt-3" style={{ borderColor: 'var(--border)' }}>
        <MetricsMicroChip metrics={metrics} />
      </div>
    </article>
  );
}
