import { useEffect, useId, useRef, useState } from 'react';
import { RefreshCw, Terminal, Trash2, X } from 'lucide-react';
import {
  useSettingsConnection,
  useUiShell,
  useWorkspaceNotebooks,
} from '../store/useWorkspaceStore';
import type { BackendConnectionStatus } from '../types/paperlens';

function formatStatusBadge(status: BackendConnectionStatus) {
  switch (status) {
    case 'connected':
      return {
        label: 'Connected',
        dotColor: 'var(--forest)',
        textColor: 'var(--forest-text)',
        bgColor: 'var(--forest-tint)',
      };
    case 'checking':
      return {
        label: 'Checking...',
        dotColor: 'var(--amber)',
        textColor: 'var(--text)',
        bgColor: 'var(--amber-tint)',
      };
    case 'offline':
      return {
        label: 'Offline',
        dotColor: 'var(--rust)',
        textColor: 'var(--rust-text)',
        bgColor: 'var(--rust-tint)',
      };
    case 'demo':
      return {
        label: 'Demo Mode',
        dotColor: 'var(--oak)',
        textColor: 'var(--oak)',
        bgColor: 'var(--sidebar-bg)',
      };
    case 'unconfigured':
    default:
      return {
        label: 'Not Configured',
        dotColor: 'var(--muted)',
        textColor: 'var(--muted)',
        bgColor: 'var(--sidebar-bg)',
      };
  }
}

function formatLogTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toTimeString().slice(0, 8);
}

export function BackendSettingsModal() {
  const {
    settings,
    healthStatus,
    healthData,
    healthError,
    saveBaseUrl,
    testConnection,
    setDemoMode,
    clearLogs,
  } = useSettingsConnection();
  const { settingsModalOpen, settingsModalHint, closeSettingsModal } = useUiShell();
  const { inFlight } = useWorkspaceNotebooks();

  const titleId = useId();
  const urlInputId = useId();
  const [urlDraft, setUrlDraft] = useState(settings.baseUrl);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (settingsModalOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previouslyFocusedRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setUrlDraft(settings.baseUrl);
      setValidationError(null);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (!settingsModalOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const toRestore = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      toRestore?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsModalOpen]);

  useEffect(() => {
    if (!settingsModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSettingsModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsModalOpen, closeSettingsModal]);

  if (!settingsModalOpen) {
    return null;
  }

  const badge = formatStatusBadge(healthStatus);
  const isLocked = inFlight !== null;

  async function handleSaveUrl(event: React.FormEvent) {
    event.preventDefault();
    if (isLocked) return;
    setValidationError(null);
    setIsTesting(true);
    try {
      const result = await saveBaseUrl(urlDraft);
      if (!result.ok && result.error && result.normalizedUrl === undefined) {
        setValidationError(result.error);
      } else if (result.normalizedUrl !== undefined) {
        setUrlDraft(result.normalizedUrl);
      }
    } finally {
      setIsTesting(false);
    }
  }

  async function handleTestConnection() {
    setValidationError(null);
    setIsTesting(true);
    try {
      const result = await testConnection(settings.demoMode ? undefined : urlDraft);
      if (!result.ok && result.error && result.normalizedUrl === undefined) {
        setValidationError(result.error);
      } else if (result.normalizedUrl !== undefined) {
        setUrlDraft(result.normalizedUrl);
      }
    } finally {
      setIsTesting(false);
    }
  }

  const activeError = validationError ?? (healthStatus === 'offline' ? healthError : null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          closeSettingsModal();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="paperlens-floating-shadow flex max-h-[90vh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--surface-solid)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        {/* Modal Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 id={titleId} className="m-0 text-base font-semibold">
              Backend Settings
            </h2>
            <p className="mt-0.5 mb-0 text-xs" style={{ color: 'var(--muted)' }}>
              Configure your Google Colab FastAPI tunnel or preview offline in Demo Mode.
            </p>
          </div>
          <button
            type="button"
            onClick={closeSettingsModal}
            aria-label="Close Backend Settings"
            className="pl-hover-surface inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {settingsModalHint && (
            <div
              role="status"
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--amber-tint)',
                borderColor: 'var(--amber)',
                color: 'var(--text)',
              }}
            >
              {settingsModalHint}
            </div>
          )}

          {/* Status Summary Row */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
            }}
          >
            <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Live Connection Status
            </span>
            <span
              className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: badge.bgColor,
                color: badge.textColor,
              }}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${healthStatus === 'checking' ? 'animate-pulse' : ''}`}
                style={{ backgroundColor: badge.dotColor }}
              />
              {badge.label}
              {healthStatus === 'connected' && healthData && (
                <span className="font-mono font-normal">
                  · {healthData.gpu} · {healthData.vram_allocated_gb.toFixed(2)} GB
                </span>
              )}
            </span>
          </div>

          {/* Colab ngrok URL form */}
          <form onSubmit={handleSaveUrl} className="space-y-2.5">
            <label
              htmlFor={urlInputId}
              className="block text-xs font-semibold"
              style={{ color: 'var(--text)' }}
            >
              Colab ngrok URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={inputRef}
                id={urlInputId}
                type="text"
                value={urlDraft}
                disabled={isLocked || settings.demoMode}
                onChange={(event) => {
                  setUrlDraft(event.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="https://your-tunnel.ngrok-free.dev"
                className="min-w-0 flex-1 rounded-xl border px-3 py-2 font-mono text-xs transition-colors disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: activeError ? 'var(--rust)' : 'var(--border)',
                  color: 'var(--text)',
                }}
              />
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="submit"
                  disabled={isLocked || isTesting || settings.demoMode}
                  className="pl-hover-surface rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  Save URL
                </button>
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={handleTestConnection}
                  className="pl-press inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: 'var(--forest)', color: 'var(--forest-contrast)' }}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isTesting ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Test Connection
                </button>
              </div>
            </div>
            <p className="m-0 text-[11px]" style={{ color: 'var(--muted)' }}>
              Trailing slashes are normalized automatically; every request includes{' '}
              <span className="font-mono">ngrok-skip-browser-warning: true</span>.
            </p>

            {activeError && (
              <div
                role="alert"
                className="rounded-xl border px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--rust-tint)',
                  borderColor: 'var(--rust)',
                  color: 'var(--rust-text)',
                }}
              >
                {activeError}
              </div>
            )}
          </form>

          {/* Demo Mode Toggle */}
          <div
            className="flex items-center justify-between gap-4 rounded-xl border p-3.5"
            style={{
              backgroundColor: 'var(--sidebar-bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div>
              <p className="m-0 text-xs font-semibold" style={{ color: 'var(--text)' }}>
                Offline Demo Mode
              </p>
              <p className="mt-0.5 mb-0 text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                Explore the full Three-Pass workflow with isolated demo storage and seeded{' '}
                <span className="font-mono">attention_is_all_you_need</span> data without affecting
                live notebooks.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.demoMode}
              aria-label="Offline Demo Mode"
              disabled={isLocked}
              onClick={() => setDemoMode(!settings.demoMode)}
              className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50"
              style={{
                backgroundColor: settings.demoMode ? 'var(--forest)' : 'var(--switch-off-bg)',
                borderColor: settings.demoMode ? 'var(--forest-dark)' : 'var(--border)',
              }}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  settings.demoMode ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Health Metadata Grid */}
          <section aria-label="Backend hardware and model details" className="space-y-2">
            <h3
              className="m-0 text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--muted)' }}
            >
              Server Telemetry
            </h3>
            <dl
              className="m-0 grid grid-cols-1 gap-2.5 rounded-xl border p-3.5 sm:grid-cols-2"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <div>
                <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  Model
                </dt>
                <dd className="m-0 mt-0.5 truncate font-mono text-xs font-medium">
                  {healthData?.model ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  LoRA Adapter
                </dt>
                <dd className="m-0 mt-0.5 truncate font-mono text-xs font-medium">
                  {healthData?.adapter ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  GPU
                </dt>
                <dd className="m-0 mt-0.5 font-mono text-xs font-medium">
                  {healthData?.gpu ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  VRAM Allocated
                </dt>
                <dd className="m-0 mt-0.5 font-mono text-xs font-medium">
                  {healthData ? `${healthData.vram_allocated_gb.toFixed(2)} GB` : '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  Cached Papers (in GPU/RAM store)
                </dt>
                <dd className="m-0 mt-1 flex flex-wrap gap-1.5">
                  {healthData && healthData.cached_papers.length > 0 ? (
                    healthData.cached_papers.map((paperId) => (
                      <span
                        key={paperId}
                        className="rounded-full border px-2 py-0.5 font-mono text-[11px]"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }}
                      >
                        {paperId}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs" style={{ color: 'var(--muted)' }}>
                      None cached yet
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          {/* Compact Dark-Forest Terminal Connection Log (strictly inside Backend Settings) */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--muted)' }}
              >
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                Connection Log ({settings.recentLogs.length}/20)
              </span>
              <button
                type="button"
                onClick={clearLogs}
                aria-label="Clear log"
                disabled={settings.recentLogs.length === 0}
                className="pl-hover-surface inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40"
                style={{ color: 'var(--muted)' }}
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            </div>

            <div
              aria-label="Connection log"
              className="paperlens-terminal max-h-40 overflow-y-auto rounded-xl p-3 text-[11px] leading-relaxed"
            >
              {settings.recentLogs.length === 0 ? (
                <p className="m-0 opacity-75">No requests logged yet.</p>
              ) : (
                <ul className="m-0 list-none space-y-1 p-0">
                  {[...settings.recentLogs].reverse().map((entry) => (
                    <li key={entry.id} className="break-all">
                      <span className="opacity-65">[{formatLogTime(entry.timestamp)}]</span>{' '}
                      <span className="font-semibold">{entry.method}</span>{' '}
                      <span>{entry.endpoint}</span>{' '}
                      <span style={{ color: entry.ok ? '#8ED1B5' : '#F4A28C' }}>
                        {entry.status !== null ? `HTTP ${entry.status}` : 'ERR'}
                      </span>{' '}
                      <span className="opacity-75">({entry.latencyMs}ms)</span>
                      {entry.detail && <span className="block pl-4 opacity-80">{entry.detail}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
