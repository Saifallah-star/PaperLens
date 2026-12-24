import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  LIVE_WORKSPACE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  createEmptyNotebook,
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
  cached_papers: ['transformer_paper', 'lora_paper'],
};

const PASS1_RESPONSE_PAYLOAD = {
  output: {
    prerequisites: ['Attention mechanisms', 'Encoder-decoder models'],
    claims_with_quotes: [
      {
        claim: 'The Transformer dispenses entirely with recurrence and convolutions.',
        verbatim_quote:
          'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms.',
        citation: { verified: true, page: 1, section: 'Abstract' },
      },
      {
        claim: 'Multi-head attention projects queries, keys, and values in parallel.',
        verbatim_quote: 'Multi-head attention allows the model to jointly attend to information.',
        citation: { verified: true, page: 3, section: null },
      },
      {
        claim: 'Self-attention requires zero positional signal on arbitrary graphs.',
        verbatim_quote: 'Positional encodings are unnecessary across all tasks.',
        citation: { verified: false, page: null, section: null },
      },
    ],
    assumptions: ['Training hardware supports parallel matrix multiplications.'],
    five_cs_draft: {
      category: 'Neural sequence transduction architecture',
      context: 'Recurrent architectures bottleneck sequence parallelization.',
      correctness: 'Validated on WMT 2014 EN-DE and EN-FR translation benchmarks.',
      contributions: 'Introduces Scaled Dot-Product and Multi-Head Attention.',
      clarity: 'Clear architectural diagrams and complexity table.',
    },
  },
  metrics: {
    first_pass_valid: false,
    post_retry_valid: true,
    latency_sec: 16.4,
    tokens_per_sec: 7.2,
    peak_vram_gb: 5.88,
  },
};

function configureLiveUrl(baseUrl = 'https://colab.ngrok-free.dev') {
  window.localStorage.setItem(
    SETTINGS_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      baseUrl,
      demoMode: false,
      autoPinAccurateAnswers: true,
      recentLogs: [],
    }),
  );
}

function seedTwoAttachedLiveNotebooks() {
  const nbA = {
    ...createEmptyNotebook('2026-04-10T10:05:00.000Z'),
    id: 'nb_a',
    title: 'Transformer Study',
    hasCustomTitle: true,
    paperId: 'transformer_paper',
    filename: 'Transformer.pdf',
    numChunks: 48,
    sections: ['Abstract', '1 Introduction'],
  };

  const nbB = {
    ...createEmptyNotebook('2026-04-10T10:00:00.000Z'),
    id: 'nb_b',
    title: 'LoRA Study',
    hasCustomTitle: true,
    paperId: 'lora_paper',
    filename: 'LoRA.pdf',
    numChunks: 30,
    sections: ['Abstract', '4 Method'],
  };

  window.localStorage.setItem(
    LIVE_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      activeChatId: nbA.id,
      paperMetadataCache: {},
      chats: [nbA, nbB],
    }),
  );

  return { nbA, nbB };
}

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: 1280,
  });
});

describe('Bottom Pill Composer, Single In-Flight Lock, and Pass 1 Triage Workflow', () => {
  it('mutes/disables pass controls when no paper is attached, never offers free-form chat inputs, wires + PDF attach, and updates currentPass on segmented switching', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://composer.ngrok-free.dev');

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/upload')) {
        return jsonResponse({
          paper_id: 'composer_paper',
          filename: 'Composer Paper.pdf',
          num_chunks: 22,
          sections: ['Abstract', '1 Intro'],
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });

    // No free-form chat input exists
    expect(within(composer).queryByRole('textbox')).not.toBeInTheDocument();

    // Pass tabs and Run Triage are disabled when no paper is attached
    const pass1Tab = within(composer).getByRole('tab', { name: /Pass 1/i });
    const pass2Tab = within(composer).getByRole('tab', { name: /Pass 2/i });
    const pass3Tab = within(composer).getByRole('tab', { name: /Pass 3/i });
    expect(pass1Tab).toBeDisabled();
    expect(pass2Tab).toBeDisabled();
    expect(pass3Tab).toBeDisabled();
    expect(within(composer).getByRole('button', { name: /Run Triage/i })).toBeDisabled();

    // Left + PDF button / composer file input remains enabled and attaches paper
    const attachBtn = within(composer).getByRole('button', { name: /Attach PDF/i });
    expect(attachBtn).toBeEnabled();
    const composerFileInput = within(composer).getByLabelText(/Attach PDF file from composer/i);
    await user.upload(
      composerFileInput,
      new File(['%PDF-1.4 data'], 'Composer Paper.pdf', { type: 'application/pdf' }),
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Composer Paper.pdf' })).toBeInTheDocument();
    });

    // Now pass controls are enabled and switching updates currentPass & sidebar badge
    expect(pass1Tab).toBeEnabled();
    expect(pass2Tab).toBeEnabled();
    expect(pass3Tab).toBeEnabled();

    await user.click(pass2Tab);
    expect(pass2Tab).toHaveAttribute('aria-selected', 'true');
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    expect(within(nav).getByText('P2')).toBeInTheDocument();

    await user.click(pass3Tab);
    expect(pass3Tab).toHaveAttribute('aria-selected', 'true');
    expect(within(nav).getByText('P3')).toBeInTheDocument();

    // Persists currentPass across reload
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });
    const composerAfterReload = screen.getByRole('region', { name: /Reading pass composer/i });
    expect(within(composerAfterReload).getByRole('tab', { name: /Pass 3/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('runs Pass 1 Triage against POST /pass1/analyze, renders editorial Pass1Card + citations + metrics, updates pass chip, and persists across reload', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://pass1.ngrok-free.dev///');
    seedTwoAttachedLiveNotebooks();

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper', 'lora_paper'] });
      if (url.endsWith('/pass1/analyze')) {
        expect(url).toBe('https://pass1.ngrok-free.dev/pass1/analyze');
        expect(init?.method).toBe('POST');
        expect(init?.credentials).toBe('omit');
        expect(new Headers(init?.headers).get('ngrok-skip-browser-warning')).toBe('true');
        expect(JSON.parse(String(init?.body))).toEqual({ paper_id: 'transformer_paper' });
        return jsonResponse(PASS1_RESPONSE_PAYLOAD);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Run Triage/i }));

    await waitFor(() => {
      expect(
        screen.getByText('The Transformer dispenses entirely with recurrence and convolutions.'),
      ).toBeInTheDocument();
    });

    // User turn + editorial Pass1Card content
    expect(screen.getByText('Run Pass 1: Triage & Context')).toBeInTheDocument();
    expect(screen.getByText('Attention mechanisms')).toBeInTheDocument();
    expect(screen.getByText('Verified · p.1 · Abstract')).toBeInTheDocument();
    expect(screen.getByText('Verified · p.3')).toBeInTheDocument();
    expect(screen.getByText('Unverified')).toBeInTheDocument();
    expect(
      screen.getByText('Training hardware supports parallel matrix multiplications.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Neural sequence transduction architecture')).toBeInTheDocument();

    // Header pass chip now shows 1 pass
    expect(screen.getByText('Transformer.pdf · 1 pass')).toBeInTheDocument();

    // Collapsible metrics chip expands to reveal Repaired JSON
    const metricsBtn = screen.getByRole('button', { name: /Metrics/i });
    expect(metricsBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(metricsBtn);
    expect(screen.getByText('16.4s')).toBeInTheDocument();
    expect(screen.getByText('7.2 tok/s')).toBeInTheDocument();
    expect(screen.getByText('5.88 GB')).toBeInTheDocument();
    expect(screen.getByText('Repaired JSON')).toBeInTheDocument();

    // Persists across unmount/remount
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });
    expect(
      screen.getByText('The Transformer dispenses entirely with recurrence and convolutions.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Transformer.pdf · 1 pass')).toBeInTheDocument();
  });

  it('enforces global single in-flight lock, disables mutating controls and origin deletion, allows viewing other notebooks, and commits strictly to originChatId', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://lock.ngrok-free.dev');
    seedTwoAttachedLiveNotebooks();

    let resolvePass1!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper', 'lora_paper'] });
      if (url.endsWith('/pass1/analyze')) {
        return new Promise<Response>((resolve) => {
          resolvePass1 = resolve;
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    // Start Pass 1 in Notebook A (Transformer Study)
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));

    // Waiting skeleton + optimistic user turn visible in Notebook A
    const waitingRegion = screen.getByRole('status');
    expect(waitingRegion).toHaveAttribute('aria-live', 'polite');
    expect(waitingRegion).toHaveTextContent(/Analyzing on Tesla T4\.\.\. \d+s/);
    expect(screen.getByText('Run Pass 1: Triage & Context')).toBeInTheDocument();

    // Concurrent submits, composer + PDF, drawer uploads/indexed papers, origin delete are disabled
    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    expect(within(composer).getByRole('button', { name: /Run Triage/i })).toBeDisabled();
    expect(within(composer).getByRole('button', { name: /Attach PDF/i })).toBeDisabled();

    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    expect(within(drawer).getByRole('button', { name: /Choose PDF/i })).toBeDisabled();
    expect(within(drawer).getByRole('button', { name: /lora_paper/i })).toBeDisabled();

    // Origin notebook delete is disabled, non-origin delete remains enabled
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    expect(within(nav).getByRole('button', { name: 'Delete Transformer Study' })).toBeDisabled();
    expect(within(nav).getByRole('button', { name: 'Delete LoRA Study' })).toBeEnabled();

    // Backend Settings Save URL and Demo Mode switch are disabled while in flight
    await user.click(screen.getByRole('button', { name: /Backend status: Connected/i }));
    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });
    expect(within(dialog).getByRole('button', { name: /Save URL/i })).toBeDisabled();
    expect(within(dialog).getByRole('switch', { name: /Offline Demo Mode/i })).toBeDisabled();
    await user.keyboard('{Escape}');

    // Switch to Notebook B while Notebook A is in flight
    await user.click(within(nav).getByRole('button', { name: /^LoRA Study/i }));
    expect(screen.getByRole('heading', { name: 'LoRA Study' })).toBeInTheDocument();

    // Waiting skeleton & Notebook A optimistic turn must NOT appear in Notebook B
    expect(screen.queryByText(/Analyzing on Tesla T4/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Run Pass 1: Triage & Context')).not.toBeInTheDocument();
    // Global lock still disables Run Triage in Notebook B
    expect(within(composer).getByRole('button', { name: /Run Triage/i })).toBeDisabled();

    // Resolve Notebook A's request while viewing Notebook B
    resolvePass1(jsonResponse(PASS1_RESPONSE_PAYLOAD));

    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Run Triage/i })).toBeEnabled();
    });

    // Notebook B remained clean (still empty messages)
    expect(
      screen.queryByText('The Transformer dispenses entirely with recurrence and convolutions.'),
    ).not.toBeInTheDocument();

    // Switch back to Notebook A -> Pass 1 result landed strictly in Notebook A
    await user.click(within(nav).getByRole('button', { name: /^Transformer Study/i }));
    expect(
      screen.getByText('The Transformer dispenses entirely with recurrence and convolutions.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Transformer.pdf · 1 pass')).toBeInTheDocument();
  });

  it('cancels in-flight inference via AbortController, rolls back optimistic turn, preserves pendingQuestion, and shows dismissible cancel notice', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://cancel.ngrok-free.dev');

    const nbWithPending = {
      ...createEmptyNotebook('2026-04-10T10:05:00.000Z'),
      id: 'nb_cancel',
      title: 'Cancel Study',
      hasCustomTitle: true,
      paperId: 'transformer_paper',
      filename: 'Transformer.pdf',
      numChunks: 48,
      sections: ['Abstract'],
      pendingQuestion: {
        question: 'Why scale by 1/sqrt(d_k)?',
        sectionQuery: '3.2.1',
        sectionMatched: '3.2.1 Scaled Dot-Product Attention',
        pages: [4],
        difficulty: 'medium' as const,
        messageId: 'm_q1',
      },
    };

    window.localStorage.setItem(
      LIVE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        activeChatId: nbWithPending.id,
        paperMetadataCache: {},
        chats: [nbWithPending],
      }),
    );

    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass1/analyze')) {
        capturedSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    expect(screen.getByText('Run Pass 1: Triage & Context')).toBeInTheDocument();

    // Click Cancel on waiting skeleton
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(capturedSignal?.aborted).toBe(true);
    // Lock released immediately
    expect(screen.getByRole('button', { name: /Run Triage/i })).toBeEnabled();
    // Optimistic turn rolled back
    expect(screen.queryByText('Run Pass 1: Triage & Context')).not.toBeInTheDocument();

    // Dismissible muted cancel notice shown
    const cancelNotice = screen.getByRole('status');
    expect(cancelNotice).toHaveTextContent(
      /Request cancelled on client\. Note: the Colab GPU may finish the previous run before accepting the next request\./i,
    );
    await user.click(within(cancelNotice).getByRole('button', { name: /Dismiss notice/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // pendingQuestion preserved and no optimistic message persisted
    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    const nbSaved = saved.chats.find((c: { id: string }) => c.id === 'nb_cancel');
    expect(nbSaved.messages).toHaveLength(0);
    expect(nbSaved.pendingQuestion?.question).toBe('Why scale by 1/sqrt(d_k)?');
  });

  it('rolls back optimistic user turn, preserves pendingQuestion, and surfaces ephemeral per-chat dismissible rust alerts on 404 and 500 errors', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://err.ngrok-free.dev');
    const { nbA } = seedTwoAttachedLiveNotebooks();

    // Attach pendingQuestion to nbA
    const stored = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    stored.chats[0].pendingQuestion = {
      question: 'Preserve me on failure.',
      sectionQuery: 'Abstract',
      sectionMatched: 'Abstract',
      pages: [1],
      difficulty: 'easy',
      messageId: 'm_keep',
    };
    window.localStorage.setItem(LIVE_WORKSPACE_STORAGE_KEY, JSON.stringify(stored));

    let attempt = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper', 'lora_paper'] });
      if (url.endsWith('/pass1/analyze')) {
        attempt += 1;
        if (attempt === 1) {
          return jsonResponse({ detail: "Paper 'transformer_paper' not found in FAISS index." }, 404);
        }
        return jsonResponse({ detail: 'Model failed JSON schema validation after retry.' }, 500);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    // 404 error
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        "Paper 'transformer_paper' not found in FAISS index.",
      );
    });
    expect(screen.queryByText('Run Pass 1: Triage & Context')).not.toBeInTheDocument();

    // Error is per-chat: switching to Notebook B hides it; switching back shows it
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    await user.click(within(nav).getByRole('button', { name: /^LoRA Study/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(nav).getByRole('button', { name: /^Transformer Study/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Paper 'transformer_paper' not found in FAISS index.",
    );

    // Dismiss 404 banner
    await user.click(
      within(screen.getByRole('alert')).getByRole('button', { name: /Dismiss notice/i }),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // 500 error
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Model failed JSON schema validation after retry.',
      );
    });

    // Verify optimistic turn not persisted and pendingQuestion intact
    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    const savedA = saved.chats.find((c: { id: string }) => c.id === nbA.id);
    expect(savedA.messages).toHaveLength(0);
    expect(savedA.pendingQuestion?.question).toBe('Preserve me on failure.');

    // Error banner is ephemeral (gone after remount)
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores stale responses resolving after client cancel and rolls back cleanly on network failure', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://stale.ngrok-free.dev');
    const { nbA } = seedTwoAttachedLiveNotebooks();

    let resolveStalePass1!: (res: Response) => void;
    let pass1Attempt = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper', 'lora_paper'] });
      if (url.endsWith('/pass1/analyze')) {
        pass1Attempt += 1;
        if (pass1Attempt === 1) {
          // Deliberately ignore AbortSignal and resolve later to exercise requestId stale guard
          return new Promise<Response>((resolve) => {
            resolveStalePass1 = resolve;
          });
        }
        throw new TypeError('Failed to fetch');
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Resolve stale promise AFTER cancellation -> must be ignored
    resolveStalePass1(jsonResponse(PASS1_RESPONSE_PAYLOAD));
    await Promise.resolve();

    expect(
      screen.queryByText('The Transformer dispenses entirely with recurrence and convolutions.'),
    ).not.toBeInTheDocument();

    // Subsequent network failure rolls back optimistic turn and shows rust error banner
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Unable to reach the Colab backend/i);
    });
    expect(screen.queryByText('Run Pass 1: Triage & Context')).not.toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    const savedA = saved.chats.find((c: { id: string }) => c.id === nbA.id);
    expect(savedA.messages).toHaveLength(0);
  });

  it('runs Pass 1 in Demo Mode with Verified & Unverified citations and honors AbortController cancellation', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    // Use a 250ms demo delay so Cancel never races under parallel Vitest load
    render(<App fetchImpl={fetchMock} demoDelayMs={250} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });

    // First run -> observe Demo waiting skeleton and cancel
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Simulating Demo response\.\.\. \d+s/);
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Request cancelled on client/i);
    expect(screen.queryByText('Run Pass 1: Triage & Context')).not.toBeInTheDocument();

    // Second run -> completes with realistic Verified and Unverified citations
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          /The Transformer dispenses entirely with recurrence and convolutions/i,
        ),
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Verified · p.1 · Abstract')).toBeInTheDocument();
    expect(screen.getByText('Verified · p.2 · 1 Introduction')).toBeInTheDocument();
    expect(screen.getByText('Unverified')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps read-only Test Connection (GET /health) enabled while inFlight !== null while disabling Save URL and Demo Mode toggle', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://health-during-inflight.ngrok-free.dev');
    seedTwoAttachedLiveNotebooks();

    let healthCalls = 0;
    let resolvePass1!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        healthCalls += 1;
        return jsonResponse(HEALTH_PAYLOAD);
      }
      if (url.endsWith('/papers')) {
        return jsonResponse({ papers: ['transformer_paper', 'lora_paper'] });
      }
      if (url.endsWith('/pass1/analyze')) {
        return new Promise<Response>((resolve) => {
          resolvePass1 = resolve;
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });
    expect(healthCalls).toBe(1);

    // Start an in-flight Pass 1 request
    await user.click(screen.getByRole('button', { name: /Run Triage/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Analyzing on Tesla T4/i);

    // Open Backend Settings while inFlight !== null
    await user.click(screen.getByRole('button', { name: /Backend status: Connected/i }));
    const dialog = screen.getByRole('dialog', { name: /Backend Settings/i });

    expect(within(dialog).getByRole('button', { name: /Save URL/i })).toBeDisabled();
    expect(within(dialog).getByRole('switch', { name: /Offline Demo Mode/i })).toBeDisabled();

    const testBtn = within(dialog).getByRole('button', { name: /Test Connection/i });
    expect(testBtn).toBeEnabled();

    // Clicking Test Connection fires a read-only GET /health during inFlight
    await user.click(testBtn);
    await waitFor(() => {
      expect(healthCalls).toBe(2);
    });

    await user.keyboard('{Escape}');
    resolvePass1(jsonResponse(PASS1_RESPONSE_PAYLOAD));

    await waitFor(() => {
      expect(
        screen.getByText('The Transformer dispenses entirely with recurrence and convolutions.'),
      ).toBeInTheDocument();
    });
  });
});
