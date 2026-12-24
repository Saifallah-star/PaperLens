import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { ChatMessage } from '../types/paperlens';
import { InferenceWaitingSkeleton } from './InferenceWaitingSkeleton';
import { Pass1Card } from './Pass1Card';
import { Pass2GradeCard } from './Pass2GradeCard';
import { Pass2QuestionCard } from './Pass2QuestionCard';
import { UserMessageBubble, type UserChatMessage } from './UserMessageBubble';

function isUserMessage(msg: ChatMessage): msg is UserChatMessage {
  return (
    msg.kind === 'user_pass1' ||
    msg.kind === 'user_pass2_question' ||
    msg.kind === 'user_pass2_answer' ||
    msg.kind === 'user_pass3'
  );
}

export function ChatTimeline() {
  const {
    settings,
    activeNotebook,
    healthData,
    inFlight,
    cancelInFlight,
    togglePinGradeMessage,
  } = useWorkspaceStore();

  const isInferenceInActive =
    inFlight !== null &&
    inFlight.chatId === activeNotebook.id &&
    inFlight.operation !== 'upload';

  const optimisticUserTurn =
    isInferenceInActive &&
    inFlight.optimisticUserMessage &&
    isUserMessage(inFlight.optimisticUserMessage)
      ? inFlight.optimisticUserMessage
      : null;

  return (
    <div className="mx-auto w-full max-w-[780px] flex-1 space-y-4 px-4 py-6 sm:px-6">
      {activeNotebook.messages.map((msg) => {
        if (msg.kind === 'system_notice') {
          return (
            <div
              key={msg.id}
              role="separator"
              aria-label={msg.text}
              className="flex items-center gap-3 py-1"
            >
              <span className="h-px flex-1" style={{ backgroundColor: 'var(--border)' }} />
              <span
                className="rounded-full border px-3 py-0.5 font-mono text-[11px]"
                style={{
                  backgroundColor: 'var(--sidebar-bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted)',
                }}
              >
                {msg.text}
              </span>
              <span className="h-px flex-1" style={{ backgroundColor: 'var(--border)' }} />
            </div>
          );
        }

        if (isUserMessage(msg)) {
          return <UserMessageBubble key={msg.id} message={msg} />;
        }

        if (msg.kind === 'assistant_pass1') {
          return <Pass1Card key={msg.id} message={msg} />;
        }

        if (msg.kind === 'assistant_pass2_question') {
          return <Pass2QuestionCard key={msg.id} message={msg} />;
        }

        if (msg.kind === 'assistant_pass2_grade') {
          const isPinned = activeNotebook.pinnedNotes.some(
            (note) => note.sourceMessageId === msg.id,
          );
          return (
            <Pass2GradeCard
              key={msg.id}
              message={msg}
              isPinned={isPinned}
              onTogglePin={togglePinGradeMessage}
            />
          );
        }

        // Clean fallback seam for Pass 3 (Ticket #6) assistant card
        return (
          <div
            key={msg.id}
            className="rounded-2xl border px-4 py-3 text-sm"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
              {msg.kind}
            </span>
          </div>
        );
      })}

      {optimisticUserTurn && <UserMessageBubble message={optimisticUserTurn} />}

      {isInferenceInActive && inFlight && (
        <InferenceWaitingSkeleton
          startedAt={inFlight.startedAt}
          gpuName={healthData?.gpu ?? null}
          isDemo={settings.demoMode}
          onCancel={cancelInFlight}
        />
      )}
    </div>
  );
}
