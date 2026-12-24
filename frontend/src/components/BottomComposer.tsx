import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronDown,
  CornerDownLeft,
  HelpCircle,
  Layers,
  Paperclip,
  Pin,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  useDrafts,
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import type { Difficulty, PassNumber } from '../types/paperlens';
import { NoticeBanner } from './NoticeBanner';

const PASS_TABS: ReadonlyArray<{ pass: PassNumber; shortLabel: string; fullLabel: string }> = [
  { pass: 1, shortLabel: 'Pass 1', fullLabel: 'Pass 1: Triage' },
  { pass: 2, shortLabel: 'Pass 2', fullLabel: 'Pass 2: Socratic' },
  { pass: 3, shortLabel: 'Pass 3', fullLabel: 'Pass 3: Synthesize' },
];

const DIFFICULTY_OPTIONS: ReadonlyArray<{ value: Difficulty; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

export function BottomComposer() {
  const { settings } = useSettingsConnection();
  const { chatErrors, chatNotices, openSettingsModal, setChatError, setChatNotice } = useUiShell();
  const {
    requestedSectionQuery,
    requestedPass3NotesTransfer,
    pass2AnswerDrafts,
    pass3NotesDrafts,
    setPass2AnswerDraft,
    setPass3NotesDraft,
    mergePass3NotesDraft,
  } = useDrafts();
  const {
    activeNotebook,
    inFlight,
    setActivePass,
    uploadPaperFiles,
    runPass1Triage,
    askPass2Question,
    submitPass2Answer,
    skipPendingQuestion,
    runPass3Synthesis,
    sendAgentMessage,
    cancelInFlight,
  } = useWorkspaceNotebooks();

  const fileInputId = useId();
  const sectionListboxId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sectionInputRef = useRef<HTMLInputElement | null>(null);
  const pass3TextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const comboContainerRef = useRef<HTMLDivElement | null>(null);
  const lastConsumedSectionSeqRef = useRef<number>(0);
  const lastConsumedPass3SeqRef = useRef<number>(0);

  const [sectionDrafts, setSectionDrafts] = useState<Record<string, string>>({});
  const [difficultyByChat, setDifficultyByChat] = useState<Record<string, Difficulty>>({});
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [agentDraftByChat, setAgentDraftByChat] = useState<Record<string, string>>({});

  const hasPaper = Boolean(activeNotebook.paperId);
  const isLocked = inFlight !== null;
  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const activeError = chatErrors[activeNotebook.id] ?? null;
  const activeNotice = chatNotices[activeNotebook.id] ?? null;
  const currentPass = activeNotebook.currentPass;
  const pendingQuestion = activeNotebook.pendingQuestion;

  const isStreamingAgent =
    inFlight !== null && inFlight.operation === 'agent_stream';
  const agentDraft = agentDraftByChat[activeNotebook.id] ?? '';

  const handleAgentSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = agentDraft.trim();
    if (!trimmed || !hasPaper || isLocked) return;
    setAgentDraftByChat((prev) => ({ ...prev, [activeNotebook.id]: '' }));
    await sendAgentMessage(trimmed);
  };

  const sectionQuery = sectionDrafts[activeNotebook.id] ?? '';
  const difficulty: Difficulty = difficultyByChat[activeNotebook.id] ?? 'medium';
  const answerDraft = pass2AnswerDrafts[activeNotebook.id] ?? '';
  const pass3Draft = pass3NotesDrafts[activeNotebook.id] ?? '';

  // Consume Section Navigator -> Pass 2 prefill requests
  useEffect(() => {
    if (
      !requestedSectionQuery ||
      requestedSectionQuery.chatId !== activeNotebook.id ||
      requestedSectionQuery.seq <= lastConsumedSectionSeqRef.current
    ) {
      return;
    }

    lastConsumedSectionSeqRef.current = requestedSectionQuery.seq;
    setSectionDrafts((prev) => ({
      ...prev,
      [activeNotebook.id]: requestedSectionQuery.sectionQuery,
    }));
    setSectionMenuOpen(false);
    requestAnimationFrame(() => {
      sectionInputRef.current?.focus();
    });
  }, [requestedSectionQuery, activeNotebook.id]);

  // Consume Right Drawer "Send Notes to Pass 3" requests non-destructively
  useEffect(() => {
    if (
      !requestedPass3NotesTransfer ||
      requestedPass3NotesTransfer.chatId !== activeNotebook.id ||
      requestedPass3NotesTransfer.seq <= lastConsumedPass3SeqRef.current
    ) {
      return;
    }

    lastConsumedPass3SeqRef.current = requestedPass3NotesTransfer.seq;
    mergePass3NotesDraft(activeNotebook.id, requestedPass3NotesTransfer.notes);
    if (pass3TextareaRef.current) {
      pass3TextareaRef.current.focus();
    } else {
      requestAnimationFrame(() => {
        pass3TextareaRef.current?.focus();
      });
    }
  }, [requestedPass3NotesTransfer, activeNotebook.id, mergePass3NotesDraft]);

  // Close section listbox on outside click or notebook change
  useEffect(() => {
    setSectionMenuOpen(false);
  }, [activeNotebook.id, currentPass, pendingQuestion]);

  useEffect(() => {
    if (!sectionMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        comboContainerRef.current &&
        event.target instanceof Node &&
        !comboContainerRef.current.contains(event.target)
      ) {
        setSectionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [sectionMenuOpen]);

  function setSectionQueryForActive(next: string) {
    setSectionDrafts((prev) => ({
      ...prev,
      [activeNotebook.id]: next,
    }));
  }

  function setDifficultyForActive(next: Difficulty) {
    setDifficultyByChat((prev) => ({
      ...prev,
      [activeNotebook.id]: next,
    }));
  }

  function handleAttachClick() {
    if (isLocked) return;
    if (isUnconfigured) {
      openSettingsModal(
        'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
      );
      return;
    }
    fileInputRef.current?.click();
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) {
      void uploadPaperFiles(files);
    }
    event.target.value = '';
  }

  function handleAskQuestionSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!hasPaper || isLocked || sectionQuery.trim().length === 0) return;
    setSectionMenuOpen(false);
    void askPass2Question(sectionQuery, difficulty);
  }

  function handleSubmitAnswer(event: React.FormEvent) {
    event.preventDefault();
    if (!hasPaper || !pendingQuestion || isLocked || answerDraft.trim().length === 0) return;
    void submitPass2Answer(answerDraft);
  }

  function handleFillPinnedNotes() {
    if (!hasPaper || isLocked || activeNotebook.pinnedNotes.length === 0) return;
    mergePass3NotesDraft(
      activeNotebook.id,
      activeNotebook.pinnedNotes.map((note) => note.text),
    );
    pass3TextareaRef.current?.focus();
  }

  function handlePass3Submit(event: React.FormEvent) {
    event.preventDefault();
    if (!hasPaper || isLocked || pass3Draft.trim().length === 0) return;
    void runPass3Synthesis(pass3Draft);
  }

  const cachedSections = activeNotebook.sections;
  const trimmedSectionNeedle = sectionQuery.trim().toLowerCase();
  const matchingSections = trimmedSectionNeedle
    ? cachedSections.filter((sec) => sec.toLowerCase().includes(trimmedSectionNeedle))
    : cachedSections;
  const visibleSectionOptions = matchingSections.length > 0 ? matchingSections : cachedSections;

  return (
    <div className="relative shrink-0">
      {/* Gentle --bg bottom fade above the floating pill */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-6 -mt-6 w-full"
        style={{
          background: 'linear-gradient(to top, var(--bg), rgba(255, 253, 249, 0))',
        }}
      />

      <div
        className="mx-auto w-full max-w-[780px] space-y-2.5 px-4 pb-4 sm:px-6"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        {/* Per-chat ephemeral notice & --rust error banners directly above composer */}
        {activeNotice && (
          <NoticeBanner
            message={activeNotice}
            tone="info"
            onDismiss={() => setChatNotice(activeNotebook.id, null)}
          />
        )}
        {activeError && (
          <NoticeBanner
            message={activeError}
            tone="error"
            onDismiss={() => setChatError(activeNotebook.id, null)}
          />
        )}

        {/* Floating phase-aware pill composer (strictly zero free-form chat input) */}
        <section
          role="region"
          aria-label="Reading pass composer"
          className="paperlens-floating-shadow rounded-[20px] border p-3 transition-colors"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Hidden composer PDF file input */}
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept=".pdf,application/pdf"
            disabled={isLocked}
            onChange={handleFileChange}
            aria-label="Attach PDF file from composer"
            className="sr-only"
          />

          {/* Top row: Left + PDF attach trigger & Segmented Pass 1 / Pass 2 / Pass 3 selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={handleAttachClick}
              aria-label="Attach PDF"
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/[0.02] disabled:opacity-45"
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <Paperclip
                className="h-3.5 w-3.5"
                style={{ color: 'var(--forest)' }}
                aria-hidden="true"
              />
              <span>+ PDF</span>
            </button>

            <div
              role="tablist"
              aria-label="Reading passes"
              className={`inline-flex items-center gap-1 rounded-full border p-0.5 ${
                !hasPaper ? 'opacity-55' : ''
              }`}
              style={{
                backgroundColor: 'var(--sidebar-bg)',
                borderColor: 'var(--border)',
              }}
            >
              {PASS_TABS.map((tab) => {
                const isSelected = currentPass === tab.pass;
                return (
                  <button
                    key={tab.pass}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    disabled={!hasPaper}
                    onClick={() => setActivePass(tab.pass)}
                    className="rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60"
                    style={
                      isSelected && hasPaper
                        ? {
                            backgroundColor: 'var(--forest)',
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--muted)',
                          }
                    }
                  >
                    <span className="hidden sm:inline">{tab.fullLabel}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phase-aware body */}
          <div
            className={`mt-2.5 border-t pt-2.5 ${!hasPaper ? 'opacity-65' : ''}`}
            style={{ borderColor: 'var(--border)' }}
          >
            {currentPass === 1 && (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {hasPaper
                    ? 'Extract prerequisites, verbatim claims, assumptions & Five Cs draft'
                    : 'Attach or select a research paper PDF above to start Pass 1, Pass 2, or Pass 3.'}
                </p>
                <button
                  type="button"
                  disabled={!hasPaper || isLocked}
                  onClick={() => void runPass1Triage()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                  style={{ backgroundColor: 'var(--forest)' }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Run Triage
                </button>
              </div>
            )}

            {currentPass === 2 && !hasPaper && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Attach or select a research paper PDF above to start Pass 2 Socratic reading.
                </p>
              </div>
            )}

            {currentPass === 2 && hasPaper && pendingQuestion === null && (
              <form onSubmit={handleAskQuestionSubmit} className="space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {/* Combo input + cached sections dropdown */}
                  <div ref={comboContainerRef} className="relative min-w-0 flex-1">
                    <div className="flex items-center">
                      <input
                        ref={sectionInputRef}
                        type="text"
                        role="combobox"
                        aria-label="Section query"
                        aria-autocomplete="list"
                        aria-expanded={sectionMenuOpen && cachedSections.length > 0}
                        aria-controls={cachedSections.length > 0 ? sectionListboxId : undefined}
                        value={sectionQuery}
                        disabled={isLocked}
                        onChange={(event) => {
                          setSectionQueryForActive(event.target.value);
                          if (cachedSections.length > 0) {
                            setSectionMenuOpen(true);
                          }
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape' && sectionMenuOpen) {
                            event.preventDefault();
                            setSectionMenuOpen(false);
                          }
                        }}
                        placeholder={
                          cachedSections.length > 0
                            ? 'Select or type a section (e.g. 3.2.1, Introduction)'
                            : 'Type a section keyword or number (e.g. 3.2.1, Introduction)'
                        }
                        className={`min-w-0 flex-1 rounded-xl border py-2 pl-3 font-mono text-xs transition-colors disabled:opacity-55 ${
                          cachedSections.length > 0 ? 'pr-9' : 'pr-3'
                        }`}
                        style={{
                          backgroundColor: 'var(--bg)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }}
                      />

                      {cachedSections.length > 0 && (
                        <button
                          type="button"
                          disabled={isLocked}
                          aria-label="Browse cached sections"
                          aria-expanded={sectionMenuOpen}
                          aria-controls={sectionListboxId}
                          onClick={() => setSectionMenuOpen((open) => !open)}
                          className="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-black/5 disabled:opacity-45"
                          style={{ color: 'var(--muted)' }}
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              sectionMenuOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>

                    {sectionMenuOpen && cachedSections.length > 0 && (
                      <ul
                        id={sectionListboxId}
                        role="listbox"
                        aria-label="Cached paper sections"
                        className="paperlens-floating-shadow absolute right-0 bottom-full left-0 z-30 mb-1.5 max-h-48 list-none overflow-y-auto rounded-xl border p-1"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        {visibleSectionOptions.map((sec) => {
                          const isSelected = sec === sectionQuery;
                          return (
                            <li key={sec} className="m-0">
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setSectionQueryForActive(sec);
                                  setSectionMenuOpen(false);
                                  sectionInputRef.current?.focus();
                                }}
                                className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors hover:bg-black/[0.04]"
                                style={{
                                  backgroundColor: isSelected ? 'var(--forest-tint)' : 'transparent',
                                  color: isSelected ? 'var(--forest-dark)' : 'var(--text)',
                                }}
                              >
                                <span className="truncate">{sec}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Difficulty segmented selector */}
                  <div
                    role="group"
                    aria-label="Question difficulty"
                    className="inline-flex shrink-0 items-center gap-0.5 self-start rounded-full border p-0.5 sm:self-auto"
                    style={{
                      backgroundColor: 'var(--sidebar-bg)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    {DIFFICULTY_OPTIONS.map((opt) => {
                      const active = difficulty === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isLocked}
                          aria-pressed={active}
                          onClick={() => setDifficultyForActive(opt.value)}
                          className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--surface)',
                                  color: 'var(--text)',
                                  boxShadow: '0 1px 2px rgba(46, 34, 25, 0.08)',
                                }
                              : {
                                  backgroundColor: 'transparent',
                                  color: 'var(--muted)',
                                }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Ask Question button */}
                  <button
                    type="submit"
                    disabled={isLocked || sectionQuery.trim().length === 0}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                    style={{ backgroundColor: 'var(--forest)' }}
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Ask Question
                  </button>
                </div>
              </form>
            )}

            {currentPass === 2 && hasPaper && pendingQuestion !== null && (
              <form onSubmit={handleSubmitAnswer} className="space-y-2.5">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--sidebar-bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--muted)',
                  }}
                >
                  <span className="min-w-0 truncate">
                    Answering question on{' '}
                    <span className="font-mono font-semibold" style={{ color: 'var(--text)' }}>
                      {pendingQuestion.sectionMatched}
                    </span>
                  </span>
                  <span
                    className="shrink-0 text-[11px] font-semibold uppercase"
                    style={{ color: 'var(--oak)' }}
                  >
                    {pendingQuestion.difficulty}
                  </span>
                </div>

                <textarea
                  rows={3}
                  aria-label="Your answer"
                  disabled={isLocked}
                  value={answerDraft}
                  onChange={(event) => setPass2AnswerDraft(activeNotebook.id, event.target.value)}
                  placeholder="Explain in your own words without checking the summary..."
                  className="w-full resize-y rounded-xl border px-3 py-2 text-sm leading-relaxed transition-colors disabled:opacity-55"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => skipPendingQuestion()}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/[0.02] disabled:opacity-45"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--muted)',
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Skip / New question
                  </button>

                  <button
                    type="submit"
                    disabled={isLocked || answerDraft.trim().length === 0}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                    style={{ backgroundColor: 'var(--forest)' }}
                  >
                    <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Submit Answer
                  </button>
                </div>
              </form>
            )}

            {currentPass === 3 && !hasPaper && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Attach or select a research paper PDF above to start Pass 3 synthesis.
                </p>
              </div>
            )}

            {currentPass === 3 && hasPaper && (
              <form onSubmit={handlePass3Submit} className="space-y-2.5">
                <textarea
                  ref={pass3TextareaRef}
                  rows={3}
                  aria-label="Verified student notes"
                  disabled={isLocked}
                  value={pass3Draft}
                  onChange={(event) => setPass3NotesDraft(activeNotebook.id, event.target.value)}
                  placeholder="Enter or fill your verified notes from Pass 2 to synthesize research nuggets and counter-perspectives..."
                  className="w-full resize-y rounded-xl border px-3 py-2 text-sm leading-relaxed transition-colors disabled:opacity-55"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activeNotebook.pinnedNotes.length > 0 ? (
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={handleFillPinnedNotes}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/[0.02] disabled:opacity-45"
                      style={{
                        backgroundColor: 'var(--sidebar-bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    >
                      <Pin
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--forest)' }}
                        aria-hidden="true"
                      />
                      <span>Fill pinned notes</span>
                    </button>
                  ) : (
                    <span className="text-xs" style={{ color: 'var(--muted)' }}>
                      Pin accurate Pass 2 notes in Sources &amp; Notes or write yours above.
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={isLocked || pass3Draft.trim().length === 0}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                    style={{ backgroundColor: 'var(--forest)' }}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Synthesize Nuggets
                  </button>
                </div>
              </form>
            )}
          </div>

          {hasPaper && (
            <form
              onSubmit={handleAgentSubmit}
              className="flex items-center gap-2 border-t px-3 py-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <input
                type="text"
                aria-label="Ask PaperLens coach"
                disabled={isLocked}
                value={agentDraft}
                onChange={(event) =>
                  setAgentDraftByChat((prev) => ({
                    ...prev,
                    [activeNotebook.id]: event.target.value,
                  }))
                }
                placeholder="Ask the coach (e.g., “Illustrate this paper”, “Test me on 3.2.1”, “What is softmax?”)..."
                className="min-w-0 flex-1 rounded-full border px-3 py-1.5 text-xs transition-colors disabled:opacity-55"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              />
              {isStreamingAgent ? (
                <button
                  type="button"
                  onClick={cancelInFlight}
                  className="inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--rust)',
                    color: 'var(--rust)',
                  }}
                >
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isLocked || agentDraft.trim().length === 0}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-45"
                  style={{ backgroundColor: 'var(--forest)' }}
                >
                  Send
                </button>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
