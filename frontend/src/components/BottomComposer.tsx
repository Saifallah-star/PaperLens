import { useId, useRef, useState } from 'react';
import { ArrowUp, Compass, MessageSquare, Paperclip, Square } from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import { NoticeBanner } from './NoticeBanner';

export function BottomComposer() {
  const { settings } = useSettingsConnection();
  const { chatErrors, chatNotices, openSettingsModal, setChatError, setChatNotice } = useUiShell();
  const {
    activeNotebook,
    inFlight,
    setChatMode,
    uploadPaperFiles,
    submitPass2Answer,
    sendAgentMessage,
    cancelInFlight,
  } = useWorkspaceNotebooks();

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draftByChat, setDraftByChat] = useState<Record<string, string>>({});

  const hasPaper = Boolean(activeNotebook.paperId);
  const isLocked = inFlight !== null;
  const isStreaming = inFlight !== null && inFlight.operation === 'agent_stream';
  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const activeError = chatErrors[activeNotebook.id] ?? null;
  const activeNotice = chatNotices[activeNotebook.id] ?? null;
  const pendingQuestion = activeNotebook.pendingQuestion;

  // Hide composer on Subframe 04 empty upload screen (no paper attached yet)
  if (!hasPaper && !activeError && !activeNotice) {
    return null;
  }

  const chatMode = activeNotebook.chatMode ?? 'guided';
  const draft = draftByChat[activeNotebook.id] ?? '';
  const placeholder =
    chatMode === 'open'
      ? 'Ask any question about this paper (answers include page citations)...'
      : pendingQuestion
        ? 'Write your answer in your own words, or ask a follow-up question...'
        : 'Say hello, ask about a passage, or start Pass 1 triage...';

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) {
      void uploadPaperFiles(files);
    }
    event.target.value = '';
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !hasPaper || isLocked) return;

    setDraftByChat((prev) => ({ ...prev, [activeNotebook.id]: '' }));

    if (chatMode === 'open') {
      await sendAgentMessage(trimmed);
      return;
    }

    // Route direct answers to active Socratic question through grading unless asking for a hint/command/greeting
    const looksLikeHintOrCommand =
      /\b(hint|clue|stuck|what is|what does|define|explain|illustrate|summarize|synthesize|pass\s*[123]|test me|quiz me|same\s+part|same\s+section|same\s+slice|ask\s+me\s+again|another\s+question|try\s+again|quiz\s+me\s+again|repeat|retest|stay\s+here|next\s+section|next\s+slice|next\s+part|move\s+on|move\s+to\s+the\s+next|continue|next\s+topic)\b|\?/i.test(
        trimmed,
      ) ||
      /^[\s\W]*(hi|hey|hello|yo|good\s+(morning|afternoon|evening)|thanks|thank\s+you|what the fuck|wtf|fuck|shit|damn|asdf|qwerty|lol)[\s\W]*$/i.test(
        trimmed,
      );

    if (pendingQuestion && !looksLikeHintOrCommand) {
      const ok = await submitPass2Answer(trimmed);
      if (!ok) {
        setDraftByChat((prev) => ({ ...prev, [activeNotebook.id]: trimmed }));
      }
      return;
    }

    await sendAgentMessage(trimmed);
  }

  return (
    <div className="composer-bottom-fade shrink-0 px-4 pt-2 pb-4 sm:px-6">
      <div className="mx-auto w-full max-w-[780px] space-y-2">
        {activeError && (
          <div className="space-y-2">
            <NoticeBanner
              tone="error"
              message={activeError}
              onDismiss={() => setChatError(activeNotebook.id, null)}
            />
            {isUnconfigured && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => openSettingsModal()}
                  className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--rust)',
                    color: 'var(--rust-text)',
                  }}
                >
                  Open Backend Settings
                </button>
              </div>
            )}
          </div>
        )}

        {activeNotice && (
          <NoticeBanner
            tone="info"
            message={activeNotice}
            onDismiss={() => setChatNotice(activeNotebook.id, null)}
          />
        )}

        {hasPaper && (
          <>
            {/* Animated Guided Three-Pass / Open Paper Chat mode switch */}
            <div className="flex items-center justify-center">
              <div
                role="group"
                aria-label="Conversation mode"
                className="inline-flex items-center gap-0.5 rounded-full border p-0.5 backdrop-blur-md"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <button
                  type="button"
                  disabled={isLocked}
                  aria-pressed={chatMode === 'guided'}
                  onClick={() => setChatMode('guided')}
                  className="pl-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: chatMode === 'guided' ? 'var(--forest-tint)' : 'transparent',
                    color: chatMode === 'guided' ? 'var(--forest-text)' : 'var(--muted)',
                  }}
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Guided Three-Pass
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  aria-pressed={chatMode === 'open'}
                  onClick={() => setChatMode('open')}
                  className="pl-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: chatMode === 'open' ? 'var(--forest-tint)' : 'transparent',
                    color: chatMode === 'open' ? 'var(--forest-text)' : 'var(--muted)',
                  }}
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Paper Chat
                </button>
              </div>
            </div>

            {/* Floating glassmorphic pill composer */}
            <form
              onSubmit={handleSubmit}
              className="animate-cloud-pop paperlens-floating-shadow flex items-center gap-2.5 rounded-[20px] border px-3 py-2.5 backdrop-blur-xl transition-all duration-200 focus-within:border-[var(--forest)]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={handleFileChange}
                disabled={isLocked}
              />
              <button
                type="button"
                disabled={isLocked}
                onClick={() => fileInputRef.current?.click()}
                className="pl-press pl-hover-surface inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--sidebar-bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <Paperclip className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} aria-hidden="true" />
                <span>Add paper</span>
              </button>

              <input
                type="text"
                aria-label="Ask PaperLens coach"
                disabled={isLocked}
                value={draft}
                onChange={(event) =>
                  setDraftByChat((prev) => ({
                    ...prev,
                    [activeNotebook.id]: event.target.value,
                  }))
                }
                placeholder={placeholder}
                className="min-w-0 flex-1 border-0 bg-transparent px-1 text-[13.5px] outline-none placeholder:text-[var(--muted)] disabled:opacity-55"
                style={{ color: 'var(--text)' }}
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={cancelInFlight}
                  aria-label="Stop streaming"
                  title="Stop"
                  className="pl-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--rust)',
                    color: 'var(--rust-text)',
                  }}
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isLocked || draft.trim().length === 0}
                  aria-label="Send"
                  className="pl-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--forest)',
                    color: 'var(--forest-contrast)',
                  }}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </form>

            <p className="m-0 text-center text-[11px]" style={{ color: 'var(--muted)' }}>
              {chatMode === 'open'
                ? 'Open Paper Chat answers directly with page citations. Request Pass 1, 2, or 3 anytime.'
                : 'Citations link directly to passages in your paper. Asking for a hint does not affect your score.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
