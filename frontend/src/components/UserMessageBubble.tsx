import type {
  UserAgentMessage,
  UserPass1Message,
  UserPass2AnswerMessage,
  UserPass2QuestionMessage,
  UserPass3Message,
} from '../types/paperlens';

export type UserChatMessage =
  | UserPass1Message
  | UserPass2QuestionMessage
  | UserPass2AnswerMessage
  | UserPass3Message
  | UserAgentMessage;

export interface UserMessageBubbleProps {
  message: UserChatMessage;
}

export function UserMessageBubble({ message }: UserMessageBubbleProps) {
  return (
    <div className="animate-fade-up flex justify-end">
      <div
        className="max-w-[78%] rounded-2xl border px-4 py-2.5 text-sm leading-relaxed"
        style={{
          backgroundColor: 'var(--sidebar-bg)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        {message.kind === 'user_pass1' && (
          <p className="m-0 font-medium">{message.label}</p>
        )}

        {message.kind === 'user_pass2_question' && (
          <div className="space-y-1">
            <p
              className="m-0 text-[11px] font-semibold tracking-wide uppercase"
              style={{ color: 'var(--muted)' }}
            >
              Pass 2 · Ask Question ({message.difficulty})
            </p>
            <p className="m-0 font-mono text-xs">{message.sectionQuery}</p>
          </div>
        )}

        {message.kind === 'user_pass2_answer' && (
          <div className="space-y-1">
            <p
              className="m-0 text-[11px] font-semibold tracking-wide uppercase"
              style={{ color: 'var(--muted)' }}
            >
              Your Explanation
            </p>
            <p className="m-0 whitespace-pre-wrap">{message.studentAnswer}</p>
          </div>
        )}

        {message.kind === 'user_pass3' && (
          <div className="space-y-1">
            <p
              className="m-0 text-[11px] font-semibold tracking-wide uppercase"
              style={{ color: 'var(--muted)' }}
            >
              Pass 3 · Verified Notes for Synthesis
            </p>
            <p className="m-0 whitespace-pre-wrap">{message.verifiedStudentNotes}</p>
          </div>
        )}

        {message.kind === 'user_agent' && (
          <p className="m-0 whitespace-pre-wrap">{message.text}</p>
        )}
      </div>
    </div>
  );
}
