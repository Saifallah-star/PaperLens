import { useId, useRef, useState } from 'react';
import { ArrowUp, Paperclip, Square } from 'lucide-react';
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

  const draft = draftByChat[activeNotebook.id] ?? '';
  const placeholder = pendingQuestion
    ? 'Write your answer in your own words, or ask a follow-up question...'
    : 'Ask about a passage, request a hint, or answer in your own words...';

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

    // Route direct answers to active Socratic question through grading unless asking for a hint/command or junk
    const looksLikeHintOrCommand =
      /\b(hint|clue|stuck|what is|what does|define|explain|illustrate|summarize|synthesize|pass\s*[123]|test me|quiz me|same\s+part|same\s+section|same\s+slice|ask\s+me\s+again|another\s+question|try\s+again|quiz\s+me\s+again|repeat|retest|stay\s+here|next\s+section|next\s+slice|next\s+part|move\s+on|move\s+to\s+the\s+next|continue|next\s+topic)\b|\?/i.test(
        trimmed,
      ) ||
      /^[\s\W]*(what the fuck|wtf|fuck|shit|damn|asdf|qwerty|lol|hi|hey|hello)[\s\W]*$/i.test(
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
                    color: 'var(--rust)',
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
            {/* Exact Subframe single-line floating rounded pill composer */}
            <form
              onSubmit={handleSubmit}
              className="animate-fade-up paperlens-floating-shadow flex items-center gap-2.5 rounded-[18px] border px-3 py-2.5 transition-shadow duration-200 focus-within:border-[#234E42]/45"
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
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-[#F5F3EE] disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg)',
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
                className="min-w-0 flex-1 border-0 bg-transparent px-1 text-[13.5px] outline-none placeholder:text-[#8B8F8B] disabled:opacity-55"
                style={{ color: 'var(--text)' }}
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={cancelInFlight}
                  aria-label="Stop streaming"
                  title="Stop"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border transition-colors"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--rust)',
                    color: 'var(--rust)',
                  }}
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isLocked || draft.trim().length === 0}
                  aria-label="Send"
                  className="pl-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white hover:bg-[#36715E] disabled:opacity-40"
                  style={{ backgroundColor: 'var(--forest)' }}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </form>

            <p className="m-0 text-center text-[11px]" style={{ color: 'var(--muted)' }}>
              Citations link directly to passages in your paper. Asking for a hint does not affect
              your score.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
