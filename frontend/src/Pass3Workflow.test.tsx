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

const BASE_METRICS = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 17.8,
  tokens_per_sec: 7.4,
  peak_vram_gb: 5.79,
};

const PASS3_RESPONSE_PAYLOAD = {
  output: {
    research_nuggets: [
      {
        takeaway:
          'Scaling dot products by 1/sqrt(d_k) keeps dot-product variance near unit scale and prevents softmax gradient vanishing.',
        verbatim_quote: 'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
        citation: {
          verified: true,
          page: 4,
          section: '3.2.1 Scaled Dot-Product Attention',
        },
      },
      {
        takeaway:
          'Self-attention automatically learns hierarchical parse trees across every domain.',
        verbatim_quote: 'Self-attention recovers universal syntactic trees without supervision.',
        citation: {
          verified: false,
          page: null,
          section: null,
        },
      },
    ],
    open_questions: [
      'How does learned temperature scaling compare against fixed 1/sqrt(d_k) in deeper stacks?',
    ],
    linked_concepts: ['scaled-dot-product-attention', 'softmax-saturation'],
    counter_perspectives: [
      'For small d_k, additive and unscaled dot-product attention perform comparably.',
      'Quadratic O(n^2) memory makes standard self-attention costly for ultra-long documents.',
    ],
  },
  metrics: BASE_METRICS,
};

function configureLiveUrl(baseUrl = 'https://pass3.ngrok-free.dev') {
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

function seedNotebook(overrides: Record<string, unknown> = {}) {
  const nb = {
    ...createEmptyNotebook('2026-04-10T10:05:00.000Z'),
    id: 'nb_p3',
    title: 'Transformer Synthesis',
    hasCustomTitle: true,
    paperId: 'transformer_paper',
    filename: 'Transformer.pdf',
    numChunks: 50,
    sections: ['Abstract', '1 Introduction', '3.2.1 Scaled Dot-Product Attention'],
    currentPass: 3 as const,
    ...overrides,
  };

  window.localStorage.setItem(
    LIVE_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      activeChatId: nb.id,
      paperMetadataCache: {
        transformer_paper: {
          paperId: 'transformer_paper',
          filename: 'Transformer.pdf',
          numChunks: 50,
          sections: nb.sections,
          cachedAt: '2026-04-10T10:00:00.000Z',
        },
      },
      chats: [nb],
    }),
  );

  return nb;
}

function seedTwoNotebooks() {
  const nbA = {
    ...createEmptyNotebook('2026-04-10T10:10:00.000Z'),
    id: 'nb_a',
    title: 'Transformer Study',
    hasCustomTitle: true,
    paperId: 'transformer_paper',
    filename: 'Transformer.pdf',
    numChunks: 50,
    sections: ['Abstract', '3.2.1 Scaled Dot-Product Attention'],
    currentPass: 3 as const,
    pinnedNotes: [
      {
        id: 'note_a1',
        text: 'Scaling by 1/sqrt(d_k) keeps softmax gradients healthy.',
        createdAt: '2026-04-10T10:09:00.000Z',
      },
    ],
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
    currentPass: 3 as const,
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

describe('Pass 3: Synthesis & Anti-Echo-Chamber Memory Workflow', () => {
  it('supports whitespace validation, non-destructive Fill pinned notes append/dedup, POST /pass3/synthesize, Pass3Card rendering, header completedPasses increment, and reload persistence', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://pass3.ngrok-free.dev///');
    seedNotebook({
      pinnedNotes: [
        {
          id: 'note_1',
          text: 'Dividing dot products by sqrt(d_k) prevents softmax saturation.',
          createdAt: '2026-04-10T10:02:00.000Z',
        },
        {
          id: 'note_2',
          text: 'Multi-head attention attends to multiple representation subspaces.',
          createdAt: '2026-04-10T10:03:00.000Z',
        },
      ],
      messages: [
        {
          id: 'a_p1_existing',
          createdAt: '2026-04-10T10:01:00.000Z',
          kind: 'assistant_pass1',
          output: {
            prerequisites: ['Attention'],
            claims_with_quotes: [],
            assumptions: [],
            five_cs_draft: {
              category: 'Architecture',
              context: 'RNNs',
              correctness: 'Strong',
              contributions: 'Transformer',
              clarity: 'Clear',
            },
          },
          metrics: BASE_METRICS,
        },
        {
          id: 'a_p2g_existing',
          createdAt: '2026-04-10T10:02:00.000Z',
          kind: 'assistant_pass2_grade',
          question: 'Why scale by 1/sqrt(d_k)?',
          sectionQuery: '3.2.1',
          sectionMatched: '3.2.1 Scaled Dot-Product Attention',
          studentAnswer: 'Dividing dot products by sqrt(d_k) prevents softmax saturation.',
          output: {
            accuracy_score: 90,
            is_distorted: false,
            missing_points: [],
            verbatim_evidence: 'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
            citation: { verified: true, page: 4, section: '3.2.1 Scaled Dot-Product Attention' },
          },
          metrics: BASE_METRICS,
        },
      ],
    });

    const expectedNotesBody =
      'My own framing note.\n\n' +
      '- Dividing dot products by sqrt(d_k) prevents softmax saturation.\n' +
      '- Multi-head attention attends to multiple representation subspaces.';

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass3/synthesize')) {
        expect(url).toBe('https://pass3.ngrok-free.dev/pass3/synthesize');
        expect(init?.method).toBe('POST');
        expect(init?.credentials).toBe('omit');
        expect(new Headers(init?.headers).get('ngrok-skip-browser-warning')).toBe('true');
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'transformer_paper',
          verified_student_notes: expectedNotesBody,
        });
        return jsonResponse(PASS3_RESPONSE_PAYLOAD);
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    // Starts with 2 completed passes (Pass 1 + Pass 2 grade)
    expect(screen.getByText('Transformer.pdf · 2 passes')).toBeInTheDocument();

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const textarea = within(composer).getByLabelText(/Verified student notes/i);
    const submitBtn = within(composer).getByRole('button', { name: /Synthesize Nuggets/i });
    const fillChip = within(composer).getByRole('button', { name: /Fill pinned notes/i });

    // Whitespace validation disables Synthesize Nuggets
    expect(submitBtn).toBeDisabled();
    await user.type(textarea, '   \n  ');
    expect(submitBtn).toBeDisabled();

    // Fill pinned notes on whitespace-only textarea populates immediately
    await user.click(fillChip);
    expect(textarea).toHaveValue(
      '- Dividing dot products by sqrt(d_k) prevents softmax saturation.\n' +
        '- Multi-head attention attends to multiple representation subspaces.',
    );

    // Non-destructive append when unsaved edits exist + idempotent deduplication
    await user.clear(textarea);
    await user.type(textarea, 'My own framing note.');
    await user.click(fillChip);
    expect(textarea).toHaveValue(expectedNotesBody);

    // Clicking Fill pinned notes again does not duplicate existing lines
    await user.click(fillChip);
    expect(textarea).toHaveValue(expectedNotesBody);

    // Submit synthesis
    expect(submitBtn).toBeEnabled();
    await user.click(submitBtn);

    // Editorial Pass3Card rendered with research nuggets, quotes, citations, open questions, linked concepts, Oak Brown counter-perspectives, and metrics
    await waitFor(() => {
      expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
    });

    const pass3Card = screen.getByRole('article', { name: /Pass 3 Synthesis and Memory/i });
    expect(
      within(pass3Card).getByText(
        'Scaling dot products by 1/sqrt(d_k) keeps dot-product variance near unit scale and prevents softmax gradient vanishing.',
      ),
    ).toBeInTheDocument();
    expect(
      within(pass3Card).getByText('Verified · p.4 · 3.2.1 Scaled Dot-Product Attention'),
    ).toBeInTheDocument();
    expect(within(pass3Card).getByText('Unverified')).toBeInTheDocument();
    expect(
      within(pass3Card).getByText(
        'How does learned temperature scaling compare against fixed 1/sqrt(d_k) in deeper stacks?',
      ),
    ).toBeInTheDocument();

    const conceptPill = within(pass3Card).getByText('scaled-dot-product-attention');
    expect(conceptPill.className).toMatch(/font-mono/);

    const counterItem = within(pass3Card).getByText(
      'For small d_k, additive and unscaled dot-product attention perform comparably.',
    );
    expect((counterItem.closest('li') as HTMLElement).style.borderLeftColor).toBe('var(--oak)');

    // Metrics micro-chip expands cleanly
    const metricsBtn = within(pass3Card).getByRole('button', { name: /Metrics/i });
    expect(metricsBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(metricsBtn);
    expect(within(pass3Card).getByText('17.8s')).toBeInTheDocument();

    // Draft cleared on success
    expect(textarea).toHaveValue('');

    // Header completedPasses chip updated to 3 passes
    expect(screen.getByText('Transformer.pdf · 3 passes')).toBeInTheDocument();

    // Persists across unmount/remount
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    await waitFor(() => {
      expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Transformer.pdf · 3 passes')).toBeInTheDocument();
  });

  it('wires Right Drawer Send Notes to Pass 3 (disabled when empty; switches tab, focuses textarea, merges non-destructively, and keeps Pass 2 pendingQuestion intact)', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://transfer.ngrok-free.dev');
    seedNotebook({
      currentPass: 2,
      pendingQuestion: {
        question: 'Why scale dot products by 1/sqrt(d_k)?',
        sectionQuery: '3.2.1',
        sectionMatched: '3.2.1 Scaled Dot-Product Attention',
        pages: [4],
        difficulty: 'medium',
        messageId: 'a_p2q_active',
      },
      pinnedNotes: [],
    });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    const notesSection = within(drawer).getByRole('region', { name: /Pinned verified notes/i });

    // Send Notes to Pass 3 is disabled when pinnedNotes.length === 0
    const sendBtn = within(notesSection).getByRole('button', { name: /Send Notes to Pass 3/i });
    expect(sendBtn).toBeDisabled();

    // Also switch to Pass 3 momentarily to verify Fill pinned notes chip is hidden when pinnedNotes is empty
    await user.click(within(composer).getByRole('tab', { name: /Pass 3/i }));
    expect(
      within(composer).queryByRole('button', { name: /Fill pinned notes/i }),
    ).not.toBeInTheDocument();

    // Type an unsaved Pass 3 draft, then switch back to Pass 2 (where Answer Mode is active)
    await user.type(within(composer).getByLabelText(/Verified student notes/i), 'Unsaved draft');
    await user.click(within(composer).getByRole('tab', { name: /Pass 2/i }));
    expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();

    // Add a pinned note in the Right Drawer -> Send Notes to Pass 3 becomes enabled
    await user.type(
      within(notesSection).getByLabelText(/Add a custom study note/i),
      'Verified scaling keeps softmax gradients stable.',
    );
    await user.click(within(notesSection).getByRole('button', { name: /^Add$/i }));
    expect(sendBtn).toBeEnabled();

    // Click Send Notes to Pass 3 -> switches to Pass 3, focuses textarea, appends non-destructively
    await user.click(sendBtn);

    expect(within(composer).getByRole('tab', { name: /Pass 3/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const pass3Textarea = within(composer).getByLabelText(/Verified student notes/i);
    expect(pass3Textarea).toHaveValue(
      'Unsaved draft\n\n- Verified scaling keeps softmax gradients stable.',
    );
    await waitFor(() => {
      expect(pass3Textarea).toHaveFocus();
    });

    // Clicking Send Notes to Pass 3 a second time does not duplicate the bullet line
    await user.click(sendBtn);
    expect(pass3Textarea).toHaveValue(
      'Unsaved draft\n\n- Verified scaling keeps softmax gradients stable.',
    );

    // Switching back to Pass 2 proves pendingQuestion was NOT cleared
    await user.click(within(composer).getByRole('tab', { name: /Pass 2/i }));
    expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    expect(
      within(composer).getByText(/3\.2\.1 Scaled Dot-Product Attention/i),
    ).toBeInTheDocument();
  });

  it('rolls back optimistic user turn and preserves draft on 500 error & client Cancel, and enforces single in-flight lock with origin-chat scoping', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://errors.ngrok-free.dev');
    seedTwoNotebooks();

    let callCount = 0;
    let resolveDelayedPass3!: (res: Response) => void;

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) {
        return jsonResponse({ papers: ['transformer_paper', 'lora_paper'] });
      }
      if (url.endsWith('/pass3/synthesize')) {
        callCount += 1;
        if (callCount === 1) {
          return jsonResponse({ detail: 'Pass 3 JSON schema validation failed after retry.' }, 500);
        }
        if (callCount === 2) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        }
        return new Promise<Response>((resolve) => {
          resolveDelayedPass3 = resolve;
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const textarea = within(composer).getByLabelText(/Verified student notes/i);

    await user.type(textarea, '- Preserve this synthesis draft across errors.');

    // 1. 500 error rolls back optimistic user_pass3 turn and preserves draft
    await user.click(within(composer).getByRole('button', { name: /Synthesize Nuggets/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Pass 3 JSON schema validation failed after retry\./i,
      );
    });
    expect(textarea).toHaveValue('- Preserve this synthesis draft across errors.');
    expect(screen.queryByText(/Pass 3 · Verified Notes for Synthesis/i)).not.toBeInTheDocument();

    // 2. Client Cancel rolls back optimistic turn, preserves draft, and shows muted notice
    await user.click(within(composer).getByRole('button', { name: /Synthesize Nuggets/i }));
    const waiting = screen.getByRole('status');
    expect(waiting).toBeInTheDocument();
    await user.click(within(waiting).getByRole('button', { name: /^Cancel$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Request cancelled on client/i)).toBeInTheDocument();
    });
    expect(textarea).toHaveValue('- Preserve this synthesis draft across errors.');
    expect(screen.queryByText(/Pass 3 · Verified Notes for Synthesis/i)).not.toBeInTheDocument();

    // 3. Single in-flight lock + origin-chat scoping when switching to Notebook B mid-request
    await user.click(within(composer).getByRole('button', { name: /Synthesize Nuggets/i }));
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Switch to Notebook B while Notebook A's Pass 3 is running
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    await user.click(within(nav).getByText('LoRA Study'));

    // Waiting skeleton is NOT shown in Notebook B, and submit is locked in Notebook B
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(within(composer).getByRole('button', { name: /Synthesize Nuggets/i })).toBeDisabled();
    expect(within(composer).getByLabelText(/Verified student notes/i)).toBeDisabled();

    // Resolve Notebook A's Pass 3 while viewing Notebook B
    resolveDelayedPass3(jsonResponse(PASS3_RESPONSE_PAYLOAD));

    await waitFor(() => {
      expect(within(composer).getByLabelText(/Verified student notes/i)).toBeEnabled();
    });
    // Notebook B remains completely untouched
    expect(screen.queryByText(/Pass 3 · Synthesis & Memory/i)).not.toBeInTheDocument();

    // Switch back to Notebook A: Pass3Card landed cleanly and Notebook A's draft was cleared
    await user.click(within(nav).getByText('Transformer Study'));
    expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
    expect(within(composer).getByLabelText(/Verified student notes/i)).toHaveValue('');
  });

  it('runs Demo Mode Pass 3 end-to-end with verified & unverified citations, open questions, linked concepts, counter-perspectives, and completedPasses chip update', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });

    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    const notesSection = within(drawer).getByRole('region', { name: /Pinned verified notes/i });
    const composer = screen.getByRole('region', { name: /Reading pass composer/i });

    // Add a pinned note and transfer it via Send Notes to Pass 3
    await user.type(
      within(notesSection).getByLabelText(/Add a custom study note/i),
      'Scaled dot-product attention divides by sqrt(d_k) to prevent vanishing softmax gradients.',
    );
    await user.click(within(notesSection).getByRole('button', { name: /^Add$/i }));
    await user.click(within(notesSection).getByRole('button', { name: /Send Notes to Pass 3/i }));

    expect(within(composer).getByLabelText(/Verified student notes/i)).toHaveValue(
      '- Scaled dot-product attention divides by sqrt(d_k) to prevent vanishing softmax gradients.',
    );

    await user.click(within(composer).getByRole('button', { name: /Synthesize Nuggets/i }));

    await waitFor(() => {
      expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();
    });

    const pass3Card = screen.getByRole('article', { name: /Pass 3 Synthesis and Memory/i });
    expect(
      within(pass3Card).getAllByText('Verified · p.4 · 3.2.1 Scaled Dot-Product Attention').length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(pass3Card).getByText('Unverified')).toBeInTheDocument();
    expect(within(pass3Card).getByText('scaled-dot-product-attention')).toBeInTheDocument();
    expect(
      within(pass3Card).getByText(/For small d_k, additive and unscaled dot-product attention/i),
    ).toBeInTheDocument();

    // Header chip reflects 1 completed pass
    expect(screen.getByText('Attention Is All You Need.pdf · 1 pass')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
