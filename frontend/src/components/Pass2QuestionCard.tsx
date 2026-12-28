import { useWorkspaceNotebooks } from '../store/useWorkspaceStore';
import type { AssistantPass2QuestionMessage } from '../types/paperlens';
import { formatPagesLabel } from '../utils/pass2';
import { MathText } from './MathText';
import { MetricsMicroChip } from './MetricsMicroChip';

export interface Pass2QuestionCardProps {
  message: AssistantPass2QuestionMessage;
}

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: 'Gentle',
  medium: 'Balanced',
  hard: 'Deep Dive',
};

export function Pass2QuestionCard({ message }: Pass2QuestionCardProps) {
  const { sectionMatched, pages, output, metrics } = message;
  const { inFlight, sendAgentMessage } = useWorkspaceNotebooks();
  const pagesLabel = formatPagesLabel(pages);
  const depthLabel = DIFFICULTY_LABELS[output.difficulty_level] ?? output.difficulty_level;

  return (
    <article aria-label="Pass 2 Socratic Question" className="animate-fade-up w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="font-semibold" style={{ color: 'var(--forest-text)' }}>
          Guided Question · <span className="font-mono">{sectionMatched}</span>
        </span>
        <span className="font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
          {pagesLabel ? `${pagesLabel} · ` : ''}
          {depthLabel}
        </span>
      </div>

      <div
        className="font-display m-0 text-[18px] font-bold leading-snug tracking-tight"
        style={{ color: 'var(--text)' }}
      >
        <MathText content={output.question} inline />
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={inFlight !== null}
          onClick={() => void sendAgentMessage('Give me a hint')}
          className="text-[12.5px] font-medium transition-colors hover:underline disabled:opacity-50"
          style={{ color: 'var(--forest-text)' }}
        >
          Need a hint? (does not affect your score)
        </button>
      </div>

      <MetricsMicroChip metrics={metrics} />
    </article>
  );
}
