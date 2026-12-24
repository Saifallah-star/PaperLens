import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  DEMO_WORKSPACE_STORAGE_KEY,
  LIVE_WORKSPACE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from './utils/storage';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const HEALTH_PAYLOAD = {
  status: 'ok',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  adapter: 'qwen7b-paperlens-v1',
  gpu: 'Tesla T4',
  vram_allocated_gb: 5.33,
  cached_papers: ['attention_is_all_you_need'],
};

describe('PaperLens App shell, cold start & Backend Settings seam', () => {
  it('renders cold-start wordmark, active "New Study Notebook", unconfigured setup bar, and Not Configured status pill', () => {
    const fetchMock = vi.fn<typeof fetch>();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    expect(screen.getAllByText('Paper').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lens').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: /New Study Notebook/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect Colab Backend/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try Offline Demo Mode/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Backend status: Not Configured/i })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens Backend Settings modal with a11y semantics, validates URL, tests GET /health, shows metadata & clearable terminal log, and restores focus on Escape', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return jsonResponse(HEALTH_PAYLOAD);
      }
      if (url.endsWith('/papers')) {
        return jsonResponse({ papers: ['attention_is_all_you_need'] });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    const statusButton = screen.getByRole('button', { name: /Backend status: Not Configured/i });
    await user.click(statusButton);

    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const urlInput = within(dialog).getByLabelText(/Colab ngrok URL/i);
    await user.type(urlInput, 'ftp://invalid.example.com');
    await user.click(within(dialog).getByRole('button', { name: /Test Connection/i }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(/http:\/\/ or https:\/\//i);
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(urlInput);
    await user.type(urlInput, 'https://synopses-race.ngrok-free.dev///');
    await user.click(within(dialog).getByRole('button', { name: /Test Connection/i }));

    await waitFor(() => {
      expect(within(dialog).getByText('Qwen/Qwen2.5-7B-Instruct')).toBeInTheDocument();
    });
    const telemetry = within(dialog).getByRole('region', {
      name: /Backend hardware and model details/i,
    });
    expect(within(telemetry).getByText('Qwen/Qwen2.5-7B-Instruct')).toBeInTheDocument();
    expect(within(telemetry).getByText('qwen7b-paperlens-v1')).toBeInTheDocument();
    expect(within(telemetry).getByText('Tesla T4')).toBeInTheDocument();
    expect(within(telemetry).getByText('5.33 GB')).toBeInTheDocument();
    expect(within(telemetry).getByText('attention_is_all_you_need')).toBeInTheDocument();

    // Normalized URL without trailing slash + ngrok header + credentials: omit
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe('https://synopses-race.ngrok-free.dev/health');
    expect(init?.credentials).toBe('omit');
    expect(new Headers(init?.headers).get('ngrok-skip-browser-warning')).toBe('true');

    // Terminal log records the health request and can be cleared
    const logRegion = within(dialog).getByLabelText(/Connection log/i);
    expect(within(logRegion).getByText(/\/health/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Clear log/i }));
    expect(within(logRegion).getByText(/No requests logged yet/i)).toBeInTheDocument();

    // Pressing Escape closes modal and restores focus to the triggering pill
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(statusButton).toHaveFocus();
    expect(
      screen.getByRole('button', { name: /Backend status: Connected/i }),
    ).toHaveTextContent(/Tesla T4 · 5\.33 GB/i);
  });

  it('automatically runs GET /health on mount when baseUrl is configured and reports Offline when unreachable', async () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        baseUrl: 'https://offline.ngrok-free.dev',
        demoMode: false,
        autoPinAccurateAnswers: true,
        recentLogs: [],
      }),
    );

    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Backend status: Offline/i }),
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://offline.ngrok-free.dev/health');
  });

  it('toggles isolated Offline Demo Mode, seeds attention_is_all_you_need, and preserves untouched live storage', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Backend status: Demo Mode/i }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Demo storage has seeded paper, live storage remains untouched without demo paper
    const demoRaw = window.localStorage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
    const liveRaw = window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY);
    expect(demoRaw).toContain('attention_is_all_you_need');
    expect(liveRaw ?? '').not.toContain('attention_is_all_you_need');

    // Switch back to live mode via Backend Settings toggle
    await user.click(screen.getByRole('button', { name: /Backend status: Demo Mode/i }));
    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    const demoSwitch = within(dialog).getByRole('switch', { name: /Offline Demo Mode/i });
    expect(demoSwitch).toHaveAttribute('aria-checked', 'true');

    await user.click(demoSwitch);
    expect(demoSwitch).toHaveAttribute('aria-checked', 'false');

    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { name: /New Study Notebook/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Backend status: Not Configured/i })).toBeInTheDocument();
  });

  it('surfaces a non-blocking dismissible notice when recovering from corrupted localStorage', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, '{corrupt');
    window.localStorage.setItem(LIVE_WORKSPACE_STORAGE_KEY, JSON.stringify({ schemaVersion: 99 }));

    const fetchMock = vi.fn<typeof fetch>();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(/reset/i);

    await user.click(within(notice).getByRole('button', { name: /Dismiss notice/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('persists configured baseUrl across unmount/remount and closes Backend Settings on backdrop click', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['attention_is_all_you_need'] });
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    const connectButton = screen.getByRole('button', { name: /Connect Colab Backend/i });
    await user.click(connectButton);

    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    const urlInput = within(dialog).getByLabelText(/Colab ngrok URL/i);
    await user.type(urlInput, 'https://persisted.ngrok-free.dev/');
    await user.click(within(dialog).getByRole('button', { name: /Save URL/i }));

    await waitFor(() => {
      expect(within(dialog).getByText('Qwen/Qwen2.5-7B-Instruct')).toBeInTheDocument();
    });

    // Click backdrop directly (parent of the dialog element)
    const backdrop = dialog.parentElement!;
    await user.click(backdrop);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    unmount();

    fetchMock.mockClear();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Backend status: Connected/i }),
      ).toHaveTextContent(/Tesla T4 · 5\.33 GB/i);
    });
    expect(fetchMock.mock.calls[0][0]).toBe('https://persisted.ngrok-free.dev/health');
  });

  it('keeps Test Connection strictly read-only without mutating persisted settings.baseUrl until Save URL is clicked', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        baseUrl: 'https://saved-original.ngrok-free.dev',
        demoMode: false,
        autoPinAccurateAnswers: true,
        recentLogs: [],
      }),
    );

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: [] });
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Backend status: Connected/i }));
    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    const urlInput = within(dialog).getByLabelText(/Colab ngrok URL/i);

    await user.clear(urlInput);
    await user.type(urlInput, 'https://candidate-only.ngrok-free.dev///');
    await user.click(within(dialog).getByRole('button', { name: /Test Connection/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        'https://candidate-only.ngrok-free.dev/health',
        expect.anything(),
      );
    });

    // Persisted baseUrl MUST still be the original saved URL
    const persisted = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) || '{}');
    expect(persisted.baseUrl).toBe('https://saved-original.ngrok-free.dev');
  });

  it('provides a manual Retry Connection button on offline notices that triggers GET /health directly', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        baseUrl: 'https://retry-test.ngrok-free.dev',
        demoMode: false,
        autoPinAccurateAnswers: true,
        recentLogs: [],
      }),
    );

    let healthCalls = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        healthCalls += 1;
        if (healthCalls === 1) {
          throw new TypeError('Failed to fetch');
        }
        return jsonResponse(HEALTH_PAYLOAD);
      }
      if (url.endsWith('/papers')) {
        return jsonResponse({ papers: ['attention_is_all_you_need'] });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Offline/i })).toBeInTheDocument();
    });

    const retryButtons = screen.getAllByRole('button', { name: /Retry Connection/i });
    expect(retryButtons.length).toBeGreaterThan(0);

    await user.click(retryButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });
    expect(healthCalls).toBe(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
