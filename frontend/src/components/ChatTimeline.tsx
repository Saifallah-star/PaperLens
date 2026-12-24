import { useSettingsConnection, useWorkspaceNotebooks } from '../store/useWorkspaceStore';
import type { ChatMessage } from '../types/paperlens';
import { AgentMessageTurn } from './AgentMessageTurn';
import { InferenceWaitingSkeleton } from './InferenceWaitingSkeleton';
import { Pass1Card } from './Pass1Card';
import { Pass2GradeCard } from './Pass2GradeCard';
import { Pass2QuestionCard } from './Pass2QuestionCard';
import { Pass3Card } from './Pass3Card';
import { UserMessageBubble, type UserChatMessage } from './UserMessageBubble';

function isUserMessage(msg: ChatMessage): msg is UserChatMessage {
  return (
    msg.kind === 'user_pass1' ||
    msg.kind === 'user_pass2_question' ||
    msg.kind === 'user_pass2_answer' ||
    msg.kind === 'user_pass3' ||
    msg.kind === 'user_agent'
  );
}

export function ChatTimeline() {
  const { settings, healthData } = useSettingsConnection();
  const { activeNotebook, inFlight, cancelInFlight, togglePinGradeMessage, sendAgentMessage } =
    useWorkspaceNotebooks();

  const isInferenceInActive =
    inFlight !== null &&
    inFlight.chatId === activeNotebook.id &&
    inFlight.operation !== 'upload' &&
    inFlight.operation !== 'agent_stream';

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
                className="rounded-full border px-3 py-0.5 text-[11px]"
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

        if (msg.kind === 'assistant_pass3') {
          return <Pass3Card key={msg.id} message={msg} />;
        }

        if (msg.kind === 'assistant_agent') {
          const isPinned = activeNotebook.pinnedNotes.some(
            (note) => note.sourceMessageId === msg.id,
          );
          return (
            <AgentMessageTurn
              key={msg.id}
              message={msg}
              isPinned={isPinned}
              onTogglePin={togglePinGradeMessage}
              onChipClick={(chip) => {
                void sendAgentMessage(chip);
              }}
              chipsDisabled={inFlight !== null}
            />
          );
        }

        return null;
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
