import { useId, useRef, useState, type DragEvent } from 'react';
import { FileText, FileUp, Loader2, RefreshCw } from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';

export interface PaperPickerPanelProps {
  variant?: 'spacious' | 'compact';
  idPrefix: string;
  onAttached?: () => void;
}

export function PaperPickerPanel({
  variant = 'spacious',
  idPrefix,
  onAttached,
}: PaperPickerPanelProps) {
  const {
    settings,
    healthStatus,
    indexedPapers,
    indexedPapersLoading,
    indexedPapersError,
    refreshIndexedPapers,
    retryConnection,
  } = useSettingsConnection();
  const { openSettingsModal } = useUiShell();
  const { workspace, activeNotebook, inFlight, uploadPaperFiles, selectIndexedPaper } =
    useWorkspaceNotebooks();

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const isCompact = variant === 'compact';
  const isLocked = inFlight !== null;
  const isUnconfigured = !settings.demoMode && settings.baseUrl.trim() === '';
  const isOffline = !settings.demoMode && healthStatus === 'offline';

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (files && files.length > 0) {
      void uploadPaperFiles(files).then(() => onAttached?.());
    }
    // Reset value so uploading the same filename again triggers onChange
    event.target.value = '';
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isLocked) {
      setIsDragActive(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);
    if (isLocked) return;
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      void uploadPaperFiles(files);
    }
  }

  return (
    <div className={isCompact ? 'space-y-4' : 'space-y-5'}>
      {/* Drag-and-drop PDF Upload Zone */}
      <div
        data-testid={`${idPrefix}-pdf-dropzone`}
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-2xl border border-dashed text-center transition-colors ${
          isCompact ? 'p-3.5' : 'p-6'
        }`}
        style={{
          backgroundColor: isDragActive ? 'var(--forest-tint)' : 'var(--bg)',
          borderColor: isDragActive ? 'var(--forest)' : 'var(--border)',
        }}
      >
        <input
          ref={fileInputRef}
          id={fileInputId}
          type="file"
          accept=".pdf,application/pdf"
          disabled={isLocked}
          onChange={handleFileChange}
          aria-label={isCompact ? 'Upload PDF file from Sources drawer' : 'Upload PDF file'}
          className="sr-only"
        />

        <div className="flex flex-col items-center gap-2">
          <div
            className={`flex items-center justify-center rounded-full border ${
              isCompact ? 'h-8 w-8' : 'h-11 w-11'
            }`}
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--forest-text)',
            }}
          >
            {inFlight?.operation === 'upload' ? (
              <Loader2 className={isCompact ? 'h-4 w-4 animate-spin' : 'h-5 w-5 animate-spin'} aria-hidden="true" />
            ) : (
              <FileUp className={isCompact ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
            )}
          </div>

          <p
            className={`m-0 font-semibold ${isCompact ? 'text-xs' : 'text-sm'}`}
            style={{ color: 'var(--text)' }}
          >
            {isCompact
              ? 'Drop a PDF or choose a file'
              : 'Drag and drop a research paper PDF'}
          </p>

          <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
            {isCompact
              ? 'Single .pdf file · indexed into FAISS'
              : 'Single .pdf file — parsed column-aware, embedded, and cached with its sections.'}
          </p>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => {
                if (isUnconfigured) {
                  openSettingsModal(
                    'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
                  );
                  return;
                }
                fileInputRef.current?.click();
              }}
              className="pl-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
              style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              {inFlight?.operation === 'upload' ? 'Indexing PDF...' : 'Choose PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* Indexed Paper Picker (GET /papers) */}
      <div className="space-y-2 text-left">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--muted)' }}
          >
            {isCompact ? 'Indexed Papers' : 'Or pick an indexed paper'}
          </span>
          <button
            type="button"
            disabled={isUnconfigured || indexedPapersLoading || isLocked}
            onClick={() => void refreshIndexedPapers()}
            aria-label={isCompact ? 'Refresh indexed papers in drawer' : 'Refresh indexed papers'}
            className="pl-hover-surface inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40"
            style={{ color: 'var(--muted)' }}
          >
            <RefreshCw
              className={`h-3 w-3 ${indexedPapersLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {isUnconfigured ? (
          <div
            className="rounded-xl border px-3 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
          >
            Connect your Colab backend or enable Demo Mode to browse indexed papers.
          </div>
        ) : indexedPapersLoading && indexedPapers.length === 0 ? (
          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Loading indexed papers...
          </div>
        ) : isOffline || indexedPapersError ? (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--rust-tint)',
              borderColor: 'var(--rust)',
              color: 'var(--rust-text)',
            }}
          >
            <span>
              {indexedPapersError ??
                'Backend is offline. Verify your ngrok URL in Backend Settings.'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={healthStatus === 'checking'}
                onClick={() => void retryConnection()}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--rust)',
                  color: 'var(--rust-text)',
                }}
              >
                <RefreshCw
                  className={`h-3 w-3 ${healthStatus === 'checking' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Retry Connection
              </button>
              <button
                type="button"
                onClick={() => openSettingsModal()}
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--rust)',
                  color: 'var(--rust-text)',
                }}
              >
                Backend Settings
              </button>
            </div>
          </div>
        ) : indexedPapers.length === 0 ? (
          <div
            className="rounded-xl border px-3 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
          >
            No indexed papers found
          </div>
        ) : (
          <ul
            aria-label={isCompact ? 'Indexed papers in drawer' : 'Indexed papers'}
            className={`m-0 list-none space-y-1.5 p-0 ${isCompact ? 'max-h-44 overflow-y-auto' : 'max-h-52 overflow-y-auto'}`}
          >
            {indexedPapers.map((paperId) => {
              const cached = workspace.paperMetadataCache[paperId];
              const isAttached = activeNotebook.paperId === paperId;
              return (
                <li key={paperId}>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => selectIndexedPaper(paperId)}
                    className="pl-hover-surface flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-50"
                    style={{
                      backgroundColor: isAttached ? 'var(--forest-tint)' : 'var(--surface)',
                      borderColor: isAttached ? 'var(--forest)' : 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: isAttached ? 'var(--forest-text)' : 'var(--muted)' }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium">
                          {cached ? cached.filename : paperId}
                        </span>
                        <span
                          className="block truncate font-mono text-[10px]"
                          style={{ color: 'var(--muted)' }}
                        >
                          {paperId}
                          {cached && cached.sections.length > 0
                            ? ` · ${cached.sections.length} sections`
                            : ' · sections uncached'}
                        </span>
                      </span>
                    </span>
                    {isAttached && (
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          color: 'var(--forest-text)',
                        }}
                      >
                        Active
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
