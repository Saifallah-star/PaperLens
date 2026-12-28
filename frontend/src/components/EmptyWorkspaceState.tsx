import { useId, useRef, useState, type DragEvent } from 'react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import { useStudyUi } from '../store/StudyUiContext';

const THREE_STAGE_ITEMS = [
  {
    stage: 'Stage 1',
    title: 'Overview',
    description:
      'Background concepts, main claims paired with exact quotes, and a concise Five Cs snapshot.',
  },
  {
    stage: 'Stage 2',
    title: 'Guided Q&A',
    description:
      'Section-by-section questions with hints, clear feedback, and original paper evidence.',
  },
  {
    stage: 'Stage 3',
    title: 'Study Notes',
    description:
      'Verified takeaways, open questions to investigate next, and opposing viewpoints.',
  },
] as const;

export function EmptyWorkspaceState() {
  const { settings, setDemoMode } = useSettingsConnection();
  const { openSettingsModal } = useUiShell();
  const { activeNotebook, inFlight, uploadPaperFiles } = useWorkspaceNotebooks();
  const { openPaperLibrary } = useStudyUi();

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const isLocked = inFlight !== null;
  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const hasAttachedPaper = Boolean(activeNotebook.paperId);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) {
      void uploadPaperFiles(files);
    }
    event.target.value = '';
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);
    if (isLocked) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void uploadPaperFiles(event.dataTransfer.files);
    }
  }

  if (hasAttachedPaper) {
    return (
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <p className="m-0 text-xs font-medium" style={{ color: 'var(--forest-text)' }}>
          {settings.demoMode ? 'Demo paper attached' : 'Paper attached'}
        </p>
        <h2
          className="font-display mt-2 mb-0 text-[24px] font-bold tracking-tight"
          style={{ color: 'var(--text)' }}
        >
          {activeNotebook.filename}
        </h2>
        <p className="mt-2 mb-0 font-mono text-xs" style={{ color: 'var(--muted)' }}>
          {activeNotebook.paperId}
          {activeNotebook.numChunks !== null ? ` · ${activeNotebook.numChunks} chunks` : ''}
          {activeNotebook.sections.length > 0 ? ` · ${activeNotebook.sections.length} sections` : ''}
        </p>
        <p className="mt-4 mb-0 max-w-md text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          Ask below to map the paper with an Overview, jump into Guided Q&amp;A, or build Study Notes.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-6 py-12">
      <div className="animate-fade-up flex flex-col items-center text-center">
        <h2
          className="font-display m-0 text-[28px] font-bold leading-tight tracking-[-0.02em] sm:text-[32px]"
          style={{ color: 'var(--text)' }}
        >
          Read deeply before you summarize
        </h2>
        <p
          className="mt-3 mb-0 max-w-[500px] text-[14px] leading-[22px]"
          style={{ color: 'var(--muted)' }}
        >
          Upload any research paper to work through three focused stages: map the big picture, test
          your understanding, and keep source-backed study notes.
        </p>
      </div>

      {/* Exact Subframe 04 dashed warm dropzone */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!isLocked) setIsDragActive(true);
        }}
        onDragLeave={() => setIsDragActive(false)}
        onDrop={handleDrop}
        className="animate-fade-up pl-stagger-1 pl-dropzone-hover mt-8 flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center transition-all duration-200"
        style={{
          backgroundColor: isDragActive ? 'var(--forest-tint)' : 'var(--dropzone-bg)',
          borderColor: isDragActive ? 'var(--forest)' : 'var(--border-dashed)',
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
        <p className="m-0 text-[15px] font-semibold" style={{ color: 'var(--text)' }}>
          Drop a PDF here or browse your computer
        </p>
        <p className="mt-1.5 mb-0 text-[12px]" style={{ color: 'var(--muted)' }}>
          Supports single- and two-column research papers up to 50 MB
        </p>
        <button
          type="button"
          disabled={isLocked}
          onClick={() => fileInputRef.current?.click()}
          className="pl-press mt-5 inline-flex items-center justify-center rounded-[9px] px-5 py-2.5 text-[13px] font-semibold disabled:opacity-50"
          style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
        >
          Choose PDF
        </button>
      </div>

      {/* Discreet single-line links for Library / Demo / Backend (zero visual clutter) */}
      <div
        className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs"
        style={{ color: 'var(--muted)' }}
      >
        <button
          type="button"
          onClick={openPaperLibrary}
          className="font-medium transition-colors hover:underline"
          style={{ color: 'var(--forest-text)' }}
        >
          Open Paper Library
        </button>
        {isUnconfigured && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => setDemoMode(true)}
              className="font-medium transition-colors hover:underline disabled:opacity-50"
              style={{ color: 'var(--text)' }}
            >
              Try Demo Mode
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openSettingsModal()}
              className="font-medium transition-colors hover:underline"
              style={{ color: 'var(--muted)' }}
            >
              Connect Backend
            </button>
          </>
        )}
      </div>

      {/* Exact Subframe 04 unboxed 3-column Stage row */}
      <div
        className="mt-10 grid w-full grid-cols-1 gap-6 border-t pt-6 sm:grid-cols-3"
        style={{ borderColor: 'var(--border)' }}
      >
        {THREE_STAGE_ITEMS.map((item, idx) => (
          <div
            key={item.stage}
            className={`animate-fade-up flex flex-col items-start gap-1 ${
              idx === 0 ? 'pl-stagger-1' : idx === 1 ? 'pl-stagger-2' : 'pl-stagger-3'
            }`}
          >
            <span className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {item.stage}
            </span>
            <span
              className="font-display text-[14px] font-bold"
              style={{ color: 'var(--text)' }}
            >
              {item.title}
            </span>
            <p className="m-0 text-[12px] leading-[18px]" style={{ color: 'var(--muted)' }}>
              {item.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
