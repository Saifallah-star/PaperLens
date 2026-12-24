import { useEffect, useState } from 'react';
import type {
  AssistantAgentMessage,
  Pass1Response,
  Pass2GradeResponse,
  Pass2QuestionResponse,
  Pass3Response,
} from '../types/paperlens';
import { MathText } from './MathText';
import { Pass1Card } from './Pass1Card';
import { Pass2GradeCard } from './Pass2GradeCard';
import { Pass2QuestionCard } from './Pass2QuestionCard';
import { Pass3Card } from './Pass3Card';

function StreamCaret() {
  return (
    <span
      aria-hidden="true"
      className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle"
      style={{ backgroundColor: 'var(--forest)' }}
    />
  );
}

export interface AgentMessageTurnProps {
  message: AssistantAgentMessage;
  isPinned: boolean;
  onTogglePin: (gradeMessageId: string) => void;
  onChipClick: (chipText: string) => void;
  chipsDisabled: boolean;
}

export function AgentMessageTurn({
  message,
  isPinned,
  onTogglePin,
  onChipClick,
  chipsDisabled,
}: AgentMessageTurnProps) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!message.cardType || !message.cardPayload) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setRevealed(true);
      return;
    }
    const timer = window.setTimeout(() => setRevealed(true), 25);
    return () => window.clearTimeout(timer);
  }, [message.cardType, message.cardPayload]);

  const showIntroCaret = Boolean(
    message.isStreaming && message.introText && !message.statusLabel && !message.cardPayload && !message.nextStepText,
  );
  const showProseCaret = Boolean(
    message.isStreaming && message.proseText && !message.nextStepText,
  );
  const showNextCaret = Boolean(message.isStreaming && message.nextStepText);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
      {message.introText && (
        <div className="whitespace-pre-wrap">
          <MathText content={message.introText} inline />
          {showIntroCaret && <StreamCaret />}
        </div>
      )}

      {message.statusLabel && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--muted)',
          }}
        >
          <span
            className="h-2 w-2 animate-pulse rounded-full"
            style={{ backgroundColor: 'var(--forest)' }}
          />
          <span>{message.statusLabel}</span>
        </div>
      )}

      {message.cardType && message.cardPayload && (
        <div
          onClick={() => setRevealed(true)}
          className="transition-opacity duration-200"
          style={{ opacity: revealed ? 1 : 0.72 }}
        >
          {message.cardType === 'pass1' && (
            <Pass1Card
              message={{
                id: message.id,
                createdAt: message.createdAt,
                kind: 'assistant_pass1',
                output: (message.cardPayload as Pass1Response).output,
                metrics: (message.cardPayload as Pass1Response).metrics,
              }}
            />
          )}
          {message.cardType === 'pass2_question' && (
            <Pass2QuestionCard
              message={{
                id: message.id,
                createdAt: message.createdAt,
                kind: 'assistant_pass2_question',
                sectionQuery: (message.cardPayload as Pass2QuestionResponse).section_matched,
                sectionMatched: (message.cardPayload as Pass2QuestionResponse).section_matched,
                pages: (message.cardPayload as Pass2QuestionResponse).pages,
                output: (message.cardPayload as Pass2QuestionResponse).output,
                metrics: (message.cardPayload as Pass2QuestionResponse).metrics,
              }}
            />
          )}
          {message.cardType === 'pass2_grade' && (
            <Pass2GradeCard
              message={{
                id: message.id,
                createdAt: message.createdAt,
                kind: 'assistant_pass2_grade',
                question: '',
                sectionQuery: '',
                sectionMatched: '',
                studentAnswer: '',
                output: (message.cardPayload as Pass2GradeResponse).output,
                metrics: (message.cardPayload as Pass2GradeResponse).metrics,
              }}
              isPinned={isPinned}
              onTogglePin={onTogglePin}
            />
          )}
          {message.cardType === 'pass3' && (
            <Pass3Card
              message={{
                id: message.id,
                createdAt: message.createdAt,
                kind: 'assistant_pass3',
                verifiedStudentNotes: '',
                output: (message.cardPayload as Pass3Response).output,
                metrics: (message.cardPayload as Pass3Response).metrics,
              }}
            />
          )}
        </div>
      )}

      {message.proseText && (
        <div className="space-y-1">
          {message.isHint && (
            <p
              className="m-0 text-[11px] font-medium"
              style={{ color: 'var(--muted)' }}
            >
              Grounded hint · not a verbatim card
            </p>
          )}
          <div className="whitespace-pre-wrap">
            <MathText content={message.proseText} inline />
            {showProseCaret && <StreamCaret />}
          </div>
        </div>
      )}

      {message.nextStepText && (
        <div className="whitespace-pre-wrap">
          <MathText content={message.nextStepText} inline />
          {showNextCaret && <StreamCaret />}
        </div>
      )}

      {message.suggestionChips && message.suggestionChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {message.suggestionChips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={chipsDisabled}
              onClick={() => onChipClick(chip)}
              className="rounded-full border px-3 py-1 text-xs font-medium transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {chip}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
