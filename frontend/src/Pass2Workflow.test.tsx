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
  cached_papers: ['transformer_paper'],
};

const BASE_METRICS = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 9.2,
  tokens_per_sec: 7.3,
  peak_vram_gb: 5.65,
};

function configureLiveUrl(baseUrl = 'https://pass2.ngrok-free.dev', autoPinAccurateAnswers = true) {
  window.localStorage.setItem(
    SETTINGS_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      baseUrl,
      demoMode: false,
      autoPinAccurateAnswers,
      recentLogs: [],
    }),
  );
}

function seedAttachedNotebook(overrides: Record<string, unknown> = {}) {
  const nb = {
    ...createEmptyNotebook('2026-04-10T10:05:00.000Z'),
    id: 'nb_p2',
    title: 'Transformer Deep Read',
    hasCustomTitle: true,
    paperId: 'transformer_paper',
    filename: 'Transformer.pdf',
    numChunks: 50,
    sections: [
      'Abstract',
      '1 Introduction',
      '3.2.1 Scaled Dot-Product Attention',
      '5 Training',
    ],
    currentPass: 2 as const,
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

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: 1280,
  });
});

describe('Pass 2: Socratic Deep Read, Rubric Grading & Completed Passes', () => {
  it('supports combo dropdown + free-text section_query, difficulty selection, Pass 2A -> Answer Mode -> Pass 2B grade, denormalized persistence, and completedPasses chip', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://pass2.ngrok-free.dev///');
    seedAttachedNotebook({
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
      ],
    });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass2/question')) {
        expect(url).toBe('https://pass2.ngrok-free.dev/pass2/question');
        expect(init?.credentials).toBe('omit');
        expect(new Headers(init?.headers).get('ngrok-skip-browser-warning')).toBe('true');
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'transformer_paper',
          section_query: '3.2.1',
          difficulty: 'hard',
        });
        return jsonResponse({
          section_matched: '3.2.1 Scaled Dot-Product Attention',
          pages: [5, 4],
          output: {
            question: 'Why does scaling by 1/sqrt(d_k) stabilize softmax gradients?',
            difficulty_level: 'hard',
          },
          metrics: BASE_METRICS,
        });
      }
      if (url.endsWith('/pass2/grade')) {
        expect(url).toBe('https://pass2.ngrok-free.dev/pass2/grade');
        expect(JSON.parse(String(init?.body))).toEqual({
          paper_id: 'transformer_paper',
          section_query: '3.2.1',
          question: 'Why does scaling by 1/sqrt(d_k) stabilize softmax gradients?',
          student_answer:
            'Dividing by sqrt(d_k) keeps dot-product variance near 1 so softmax avoids tiny gradients.',
        });
        return jsonResponse({
          output: {
            accuracy_score: 91,
            is_distorted: false,
            missing_points: [],
            verbatim_evidence:
              'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
            citation: {
              verified: true,
              page: 4,
              section: '3.2.1 Scaled Dot-Product Attention',
            },
          },
          metrics: BASE_METRICS,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    // Initially 1 pass completed (Pass 1)
    expect(screen.getByText('Transformer.pdf · 1 pass')).toBeInTheDocument();

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });

    // Default difficulty is medium
    expect(within(composer).getByRole('button', { name: /^Medium$/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Combo dropdown shows cached sections[] and populates input on click
    await user.click(within(composer).getByRole('button', { name: /Browse cached sections/i }));
    const listbox = within(composer).getByRole('listbox', { name: /Cached paper sections/i });
    await user.click(within(listbox).getByRole('option', { name: '1 Introduction' }));

    const sectionInput = within(composer).getByRole('combobox', { name: /Section query/i });
    expect(sectionInput).toHaveValue('1 Introduction');

    // Whitespace validation disables Ask Question
    await user.clear(sectionInput);
    await user.type(sectionInput, '   ');
    expect(within(composer).getByRole('button', { name: /Ask Question/i })).toBeDisabled();

    // Free-text substring query + hard difficulty
    await user.clear(sectionInput);
    await user.type(sectionInput, '  3.2.1  ');
    await user.click(within(composer).getByRole('button', { name: /^Hard$/i }));
    expect(within(composer).getByRole('button', { name: /^Hard$/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    // Pass 2A Socratic Examiner card rendered with sorted pp. 4, 5
    await waitFor(() => {
      expect(
        screen.getByText('Why does scaling by 1/sqrt(d_k) stabilize softmax gradients?'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('pp. 4, 5')).toBeInTheDocument();

    // Header completedPasses MUST still be 1 pass (Pass 2 counts only after grading)
    expect(screen.getByText('Transformer.pdf · 1 pass')).toBeInTheDocument();

    // Composer automatically switched into Pass 2 Answer Mode with contextual banner
    expect(
      within(composer).getByText(/3\.2\.1 Scaled Dot-Product Attention/i),
    ).toBeInTheDocument();
    const answerBox = within(composer).getByPlaceholderText(
      /Explain in your own words without checking the summary\.\.\./i,
    );
    const submitAnswerBtn = within(composer).getByRole('button', { name: /Submit Answer/i });
    expect(submitAnswerBtn).toBeDisabled();

    await user.type(answerBox, '   ');
    expect(submitAnswerBtn).toBeDisabled();

    await user.clear(answerBox);
    await user.type(
      answerBox,
      'Dividing by sqrt(d_k) keeps dot-product variance near 1 so softmax avoids tiny gradients.',
    );
    expect(submitAnswerBtn).toBeEnabled();

    await user.click(submitAnswerBtn);

    // Pass 2B Rubric Evaluation Card rendered
    await waitFor(() => {
      expect(screen.getByText('91 / 100')).toBeInTheDocument();
    });
    expect(screen.getByText('Accurate')).toBeInTheDocument();
    expect(screen.getByText('No major omissions flagged')).toBeInTheDocument();
    expect(
      screen.getByText('Verified · p.4 · 3.2.1 Scaled Dot-Product Attention'),
    ).toBeInTheDocument();

    // Header chip now displays 2 passes
    expect(screen.getByText('Transformer.pdf · 2 passes')).toBeInTheDocument();

    // Composer automatically returned to Pass 2 Question Mode (pendingQuestion cleared)
    expect(within(composer).getByRole('button', { name: /Ask Question/i })).toBeInTheDocument();

    // Verify denormalized fields persisted in localStorage and survive reload
    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    const gradeMsg = saved.chats[0].messages.find(
      (m: { kind: string }) => m.kind === 'assistant_pass2_grade',
    );
    expect(gradeMsg).toMatchObject({
      kind: 'assistant_pass2_grade',
      question: 'Why does scaling by 1/sqrt(d_k) stabilize softmax gradients?',
      sectionQuery: '3.2.1',
      sectionMatched: '3.2.1 Scaled Dot-Product Attention',
      studentAnswer:
        'Dividing by sqrt(d_k) keeps dot-product variance near 1 so softmax avoids tiny gradients.',
    });
    expect(saved.chats[0].pendingQuestion).toBeNull();

    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    await waitFor(() => {
      expect(screen.getByText('91 / 100')).toBeInTheDocument();
    });
    expect(screen.getByText('Transformer.pdf · 2 passes')).toBeInTheDocument();
  });

  it('supports Skip / New question clearing pendingQuestion permanently and renders Partially Accurate, Incomplete, and Distortion Detected states', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://states.ngrok-free.dev');
    seedAttachedNotebook();

    let gradeCall = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass2/question')) {
        return jsonResponse({
          section_matched: '3.2.1 Scaled Dot-Product Attention',
          pages: [4],
          output: {
            question: 'Explain the scaling factor in attention.',
            difficulty_level: 'medium',
          },
          metrics: BASE_METRICS,
        });
      }
      if (url.endsWith('/pass2/grade')) {
        gradeCall += 1;
        if (gradeCall === 1) {
          return jsonResponse({
            output: {
              accuracy_score: 65,
              is_distorted: false,
              missing_points: ['Connect magnitude growth to softmax saturation.'],
              verbatim_evidence: 'Dot products grow large in magnitude.',
              citation: { verified: true, page: 4, section: '3.2.1' },
            },
            metrics: BASE_METRICS,
          });
        }
        if (gradeCall === 2) {
          return jsonResponse({
            output: {
              accuracy_score: 40,
              is_distorted: false,
              missing_points: ['Explain 1/sqrt(d_k) scaling.'],
              verbatim_evidence: 'We scale by 1/sqrt(dk).',
              citation: { verified: false, page: null, section: null },
            },
            metrics: BASE_METRICS,
          });
        }
        return jsonResponse({
          output: {
            accuracy_score: 20,
            is_distorted: true,
            missing_points: ['Scaling divides by sqrt(d_k), not multiplies.'],
            verbatim_evidence: 'We scale the dot products by 1/sqrt(dk).',
            citation: { verified: true, page: 4, section: '3.2.1' },
          },
          metrics: BASE_METRICS,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });

    // 1. Ask a question, then click Skip / New question
    await user.type(within(composer).getByRole('combobox', { name: /Section query/i }), '3.2.1');
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(screen.getByText('Explain the scaling factor in attention.')).toBeInTheDocument();
    });

    await user.click(within(composer).getByRole('button', { name: /Skip \/ New question/i }));

    // Back in Question Mode, unanswered question stays in history, pendingQuestion is null, 0 passes completed
    expect(within(composer).getByRole('button', { name: /Ask Question/i })).toBeInTheDocument();
    expect(screen.getByText('Explain the scaling factor in attention.')).toBeInTheDocument();
    expect(screen.queryByText(/Transformer\.pdf · 1 pass/i)).not.toBeInTheDocument();

    const savedAfterSkip = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    expect(savedAfterSkip.chats[0].pendingQuestion).toBeNull();

    // 2. Ask & Grade -> Partially Accurate (65)
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });
    await user.type(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
      'They divide dot products by sqrt(d_k).',
    );
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));
    await waitFor(() => {
      expect(screen.getByText('Partially Accurate')).toBeInTheDocument();
    });
    expect(screen.getByText('65 / 100')).toBeInTheDocument();
    expect(screen.getByText('Transformer.pdf · 1 pass')).toBeInTheDocument();

    // 3. Ask & Grade -> Incomplete (40)
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });
    await user.type(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
      'It helps training somehow.',
    );
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));
    await waitFor(() => {
      expect(screen.getByText('Incomplete')).toBeInTheDocument();
    });
    expect(screen.getByText('40 / 100')).toBeInTheDocument();

    // 4. Ask & Grade -> Distortion Detected (is_distorted === true)
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });
    await user.type(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
      'They multiply dot products by sqrt(d_k) to make them larger.',
    );
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));
    await waitFor(() => {
      expect(screen.getByText('Distortion Detected')).toBeInTheDocument();
    });
    expect(screen.getByText('20 / 100')).toBeInTheDocument();
  });

  it('recovers cleanly from 404 section error, 500 grade error, and client Cancel while preserving pendingQuestion and typed drafts', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://recover.ngrok-free.dev');
    seedAttachedNotebook();

    let gradeAttempt = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass2/question')) {
        const body = JSON.parse(String(init?.body)) as { section_query: string };
        if (body.section_query === '9.9 Unknown') {
          return jsonResponse(
            { detail: "No chunks found matching section: '9.9 Unknown'" },
            404,
          );
        }
        return jsonResponse({
          section_matched: '3.2.1 Scaled Dot-Product Attention',
          pages: [4],
          output: {
            question: 'Why divide by sqrt(d_k)?',
            difficulty_level: 'medium',
          },
          metrics: BASE_METRICS,
        });
      }
      if (url.endsWith('/pass2/grade')) {
        gradeAttempt += 1;
        if (gradeAttempt === 1) {
          return jsonResponse({ detail: 'Rubric grading schema failed after retry.' }, 500);
        }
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

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const sectionInput = within(composer).getByRole('combobox', { name: /Section query/i });

    // 404 section error -> rolls back optimistic turn, preserves section_query, shows rust alert
    await user.type(sectionInput, '9.9 Unknown');
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        "No chunks found matching section: '9.9 Unknown'",
      );
    });
    expect(sectionInput).toHaveValue('9.9 Unknown');
    expect(screen.queryByText(/Pass 2 · Ask Question/i)).not.toBeInTheDocument();

    // Recover with valid section -> activates Answer Mode
    await user.clear(sectionInput);
    await user.type(sectionInput, '3.2.1');
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(screen.getByText('Why divide by sqrt(d_k)?')).toBeInTheDocument();
    });

    const answerBox = within(composer).getByPlaceholderText(/Explain in your own words/i);
    await user.type(answerBox, 'My careful draft explanation.');

    // 500 grade error -> preserves BOTH pendingQuestion and student_answer
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Rubric grading schema failed after retry.',
      );
    });
    expect(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
    ).toHaveValue('My careful draft explanation.');
    expect(screen.queryByText('Your Explanation')).not.toBeInTheDocument();

    // Client Cancel during grading -> preserves BOTH pendingQuestion and student_answer
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(screen.getByRole('status')).toHaveTextContent(/Request cancelled on client/i);
    expect(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
    ).toHaveValue('My careful draft explanation.');
    expect(screen.queryByText('Your Explanation')).not.toBeInTheDocument();
  });

  it('wires Section Navigator clicks to Pass 2 Question Mode, clearing pendingQuestion immediately when draft is empty and prompting confirmation with focus restoration when Answer draft is non-empty', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://nav.ngrok-free.dev');
    seedAttachedNotebook({ currentPass: 1 });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass2/question')) {
        return jsonResponse({
          section_matched: '3.2.1 Scaled Dot-Product Attention',
          pages: [4],
          output: {
            question: 'How does scaled dot-product attention work?',
            difficulty_level: 'medium',
          },
          metrics: BASE_METRICS,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });

    // Starts in Pass 1
    expect(within(composer).getByRole('tab', { name: /Pass 1/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Click section in Right Drawer -> switches to Pass 2 Question Mode and pre-fills section_query
    await user.click(
      within(drawer).getByRole('button', { name: '3.2.1 Scaled Dot-Product Attention' }),
    );
    expect(within(composer).getByRole('tab', { name: /Pass 2/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(within(composer).getByRole('combobox', { name: /Section query/i })).toHaveValue(
      '3.2.1 Scaled Dot-Product Attention',
    );

    // Ask Question -> enters Answer Mode
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });

    // Click another section while Answer textarea is EMPTY -> clears pendingQuestion immediately (no modal)
    await user.click(within(drawer).getByRole('button', { name: '5 Training' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(composer).getByRole('combobox', { name: /Section query/i })).toHaveValue(
      '5 Training',
    );

    // Ask Question again -> enter non-empty draft in Answer textarea
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });
    const answerBox = within(composer).getByPlaceholderText(/Explain in your own words/i);
    await user.type(answerBox, 'My unsaved work-in-progress explanation');

    // Click '1 Introduction' in Section Navigator -> prompts accessible confirmation modal
    const introSectionBtn = within(drawer).getByRole('button', { name: '1 Introduction' });
    await user.click(introSectionBtn);

    const dialog = screen.getByRole('dialog', { name: /Discard Unsaved Answer Draft/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Pressing Escape cancels, restores focus to section button, and preserves pendingQuestion & draft
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(introSectionBtn).toHaveFocus();
    expect(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
    ).toHaveValue('My unsaved work-in-progress explanation');

    // Click again and confirm discard -> clears pendingQuestion & draft, switches to Question Mode with pre-fill
    await user.click(introSectionBtn);
    const dialog2 = screen.getByRole('dialog', { name: /Discard Unsaved Answer Draft/i });
    await user.click(within(dialog2).getByRole('button', { name: /Discard Draft & Switch/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(composer).getByRole('combobox', { name: /Section query/i })).toHaveValue(
      '1 Introduction',
    );
    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    expect(saved.chats[0].pendingQuestion).toBeNull();
  });

  it('manages Pinned Verified Notes CRUD in Right Drawer, syncs auto-pin vs manual pin states with grade cards, and wires Send Notes to Pass 3 without clearing pendingQuestion', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://pins.ngrok-free.dev', true);
    seedAttachedNotebook();

    let gradeCall = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass2/question')) {
        return jsonResponse({
          section_matched: '3.2.1 Scaled Dot-Product Attention',
          pages: [4],
          output: {
            question: 'Why scale dot products by 1/sqrt(d_k)?',
            difficulty_level: 'medium',
          },
          metrics: BASE_METRICS,
        });
      }
      if (url.endsWith('/pass2/grade')) {
        gradeCall += 1;
        if (gradeCall === 1) {
          return jsonResponse({
            output: {
              accuracy_score: 88,
              is_distorted: false,
              missing_points: [],
              verbatim_evidence: 'We scale the dot products by 1/sqrt(dk).',
              citation: { verified: true, page: 4, section: '3.2.1' },
            },
            metrics: BASE_METRICS,
          });
        }
        if (gradeCall === 2) {
          return jsonResponse({
            output: {
              accuracy_score: 65,
              is_distorted: false,
              missing_points: ['Mention softmax saturation.'],
              verbatim_evidence: 'Dot products grow large.',
              citation: { verified: true, page: 4, section: '3.2.1' },
            },
            metrics: BASE_METRICS,
          });
        }
        if (gradeCall === 3) {
          return jsonResponse({
            output: {
              accuracy_score: 80,
              is_distorted: true,
              missing_points: ['Incorrectly claimed multiplication.'],
              verbatim_evidence: 'We scale by 1/sqrt(dk).',
              citation: { verified: true, page: 4, section: '3.2.1' },
            },
            metrics: BASE_METRICS,
          });
        }
        return jsonResponse({
          output: {
            accuracy_score: 92,
            is_distorted: false,
            missing_points: [],
            verbatim_evidence: 'We scale the dot products by 1/sqrt(dk).',
            citation: { verified: true, page: 4, section: '3.2.1' },
          },
          metrics: BASE_METRICS,
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    const notesSection = within(drawer).getByRole('region', { name: /Pinned verified notes/i });

    const autoPinSwitch = within(notesSection).getByRole('switch', {
      name: /Auto-pin accurate answers/i,
    });
    expect(autoPinSwitch).toHaveAttribute('aria-checked', 'true');
    expect(
      within(notesSection).getByRole('button', { name: /Send Notes to Pass 3/i }),
    ).toBeDisabled();

    async function runQuestionAndAnswer(answerText: string) {
      const sectionInput = within(composer).getByRole('combobox', { name: /Section query/i });
      if ((sectionInput as HTMLInputElement).value.trim() === '') {
        await user.type(sectionInput, '3.2.1');
      }
      await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
      await waitFor(() => {
        expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
      });
      await user.type(
        within(composer).getByPlaceholderText(/Explain in your own words/i),
        answerText,
      );
      await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));
      await waitFor(() => {
        expect(within(composer).getByRole('button', { name: /Ask Question/i })).toBeInTheDocument();
      });
    }

    // 1. Accurate (88, !distorted) with Auto-pin ON -> auto-pinned once
    await runQuestionAndAnswer('Accurate answer one');
    const gradeCards1 = screen.getAllByRole('article', { name: /Pass 2 Rubric Evaluation/i });
    expect(within(gradeCards1[0]).getByRole('button', { name: /Pinned ✓/i })).toBeInTheDocument();
    expect(within(notesSection).getByText('Accurate answer one')).toBeInTheDocument();
    expect(
      within(notesSection).getByRole('button', { name: /Send Notes to Pass 3/i }),
    ).toBeEnabled();

    // 2. Partially Accurate (65) -> NOT auto-pinned
    await runQuestionAndAnswer('Partial answer two');
    const gradeCards2 = screen.getAllByRole('article', { name: /Pass 2 Rubric Evaluation/i });
    expect(
      within(gradeCards2[1]).getByRole('button', { name: /Pin to Pass 3 Notes/i }),
    ).toBeInTheDocument();
    expect(within(notesSection).queryByText('Partial answer two')).not.toBeInTheDocument();

    // 3. Distorted (is_distorted === true) -> NOT auto-pinned, manual toggle works
    await runQuestionAndAnswer('Distorted answer three');
    const gradeCards3 = screen.getAllByRole('article', { name: /Pass 2 Rubric Evaluation/i });
    const distortedPinBtn = within(gradeCards3[2]).getByRole('button', {
      name: /Pin to Pass 3 Notes/i,
    });
    expect(distortedPinBtn).toHaveAttribute('title', expect.stringMatching(/caution|distortion/i));
    await user.click(distortedPinBtn);
    expect(within(gradeCards3[2]).getByRole('button', { name: /Pinned ✓/i })).toBeInTheDocument();
    expect(within(notesSection).getByText('Distorted answer three')).toBeInTheDocument();
    // Toggle back off idempotently
    await user.click(within(gradeCards3[2]).getByRole('button', { name: /Pinned ✓/i }));
    expect(
      within(gradeCards3[2]).getByRole('button', { name: /Pin to Pass 3 Notes/i }),
    ).toBeInTheDocument();
    expect(within(notesSection).queryByText('Distorted answer three')).not.toBeInTheDocument();

    // 4. Turn Auto-pin OFF -> Accurate (92) is NOT auto-pinned, manual pin works
    await user.click(autoPinSwitch);
    expect(autoPinSwitch).toHaveAttribute('aria-checked', 'false');

    await runQuestionAndAnswer('Accurate answer four');
    const gradeCards4 = screen.getAllByRole('article', { name: /Pass 2 Rubric Evaluation/i });
    expect(
      within(gradeCards4[3]).getByRole('button', { name: /Pin to Pass 3 Notes/i }),
    ).toBeInTheDocument();
    await user.click(within(gradeCards4[3]).getByRole('button', { name: /Pin to Pass 3 Notes/i }));
    expect(within(gradeCards4[3]).getByRole('button', { name: /Pinned ✓/i })).toBeInTheDocument();

    // 5. Add custom note (whitespace-validated)
    const addInput = within(notesSection).getByLabelText(/Add a custom study note/i);
    const addBtn = within(notesSection).getByRole('button', { name: /^Add$/i });
    expect(addBtn).toBeDisabled();
    await user.type(addInput, '   ');
    expect(addBtn).toBeDisabled();
    await user.clear(addInput);
    await user.type(addInput, 'Custom note for synthesis');
    await user.click(addBtn);
    expect(within(notesSection).getByText('Custom note for synthesis')).toBeInTheDocument();

    // 6. Edit pinned note inline -> preserves sourceMessageId sync with Grade 1 card
    const noteItem1 = within(notesSection)
      .getByText('Accurate answer one')
      .closest('li') as HTMLElement;
    await user.click(within(noteItem1).getByRole('button', { name: /Edit note/i }));
    const editInput = within(noteItem1).getByLabelText(/Edit study note/i);
    await user.clear(editInput);
    await user.type(editInput, 'Refined accurate answer one');
    await user.click(within(noteItem1).getByRole('button', { name: /^Save$/i }));
    expect(within(notesSection).getByText('Refined accurate answer one')).toBeInTheDocument();
    // Grade 1 card MUST still be Pinned ✓
    expect(within(gradeCards4[0]).getByRole('button', { name: /Pinned ✓/i })).toBeInTheDocument();

    // 7. Delete pinned note -> syncs Grade 1 card back to Pin to Pass 3 Notes
    const updatedNoteItem1 = within(notesSection)
      .getByText('Refined accurate answer one')
      .closest('li') as HTMLElement;
    await user.click(within(updatedNoteItem1).getByRole('button', { name: /Delete note/i }));
    expect(within(notesSection).queryByText('Refined accurate answer one')).not.toBeInTheDocument();
    expect(
      within(gradeCards4[0]).getByRole('button', { name: /Pin to Pass 3 Notes/i }),
    ).toBeInTheDocument();

    // 8. Send Notes to Pass 3 switches to Pass 3 WITHOUT clearing active pendingQuestion
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });

    await user.click(within(notesSection).getByRole('button', { name: /Send Notes to Pass 3/i }));
    expect(within(composer).getByRole('tab', { name: /Pass 3/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    expect(saved.chats[0].pendingQuestion).not.toBeNull();
  });

  it('runs deterministic Demo Mode Pass 2 (404 unmatched section, distorted multiply/larger answer, accurate divide/gradient answer + auto-pin)', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Attention Is All You Need\.pdf/i }),
      ).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });
    const notesSection = within(drawer).getByRole('region', { name: /Pinned verified notes/i });

    // Switch to Pass 2
    await user.click(within(composer).getByRole('tab', { name: /Pass 2/i }));

    // Unmatched section -> 404 alert
    const sectionInput = within(composer).getByRole('combobox', { name: /Section query/i });
    await user.type(sectionInput, 'nonexistent-section-99');
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /No chunks found matching section: 'nonexistent-section-99'/i,
      );
    });

    // Valid section via Section Navigator -> 3.2.1 Scaled Dot-Product Attention
    await user.click(
      within(drawer).getByRole('button', { name: '3.2.1 Scaled Dot-Product Attention' }),
    );
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(screen.getByText('p. 4')).toBeInTheDocument();
    });

    // Submit distorted answer mentioning multiply & larger -> Distortion Detected, not auto-pinned
    await user.type(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
      'They multiply dot products by sqrt(d_k) to make magnitudes larger.',
    );
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));

    await waitFor(() => {
      expect(screen.getByText('Distortion Detected')).toBeInTheDocument();
    });
    expect(within(notesSection).queryByText(/multiply dot products/i)).not.toBeInTheDocument();

    // Ask again and submit accurate answer mentioning divide & gradient -> Accurate (>= 70) + auto-pinned
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));
    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });

    await user.type(
      within(composer).getByPlaceholderText(/Explain in your own words/i),
      'We divide dot products by sqrt(d_k) so softmax gradients do not vanish.',
    );
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));

    await waitFor(() => {
      expect(screen.getByText('Accurate')).toBeInTheDocument();
    });
    expect(
      within(notesSection).getByText(/We divide dot products by sqrt\(d_k\)/i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('disables Section Navigator triggers while inFlight !== null so pendingQuestion and Answer draft cannot be wiped mid-request', async () => {
    const user = userEvent.setup();
    configureLiveUrl('https://section-guard.ngrok-free.dev');
    seedAttachedNotebook();

    let resolveGrade!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) return jsonResponse(HEALTH_PAYLOAD);
      if (url.endsWith('/papers')) return jsonResponse({ papers: ['transformer_paper'] });
      if (url.endsWith('/pass2/question')) {
        return jsonResponse({
          section_matched: '3.2.1 Scaled Dot-Product Attention',
          pages: [4],
          output: {
            question: 'Why scale dot products by 1/sqrt(d_k)?',
            difficulty_level: 'medium',
          },
          metrics: BASE_METRICS,
        });
      }
      if (url.endsWith('/pass2/grade')) {
        return new Promise<Response>((resolve) => {
          resolveGrade = resolve;
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const composer = screen.getByRole('region', { name: /Reading pass composer/i });
    const drawer = screen.getByRole('complementary', { name: /Sources and study notes/i });

    // Select section and ask question to enter Answer Mode
    await user.click(
      within(drawer).getByRole('button', { name: '3.2.1 Scaled Dot-Product Attention' }),
    );
    await user.click(within(composer).getByRole('button', { name: /Ask Question/i }));

    await waitFor(() => {
      expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    });

    const answerInput = within(composer).getByPlaceholderText(/Explain in your own words/i);
    await user.type(answerInput, 'Preserved draft during grade failure');
    await user.click(within(composer).getByRole('button', { name: /Submit Answer/i }));

    // While pass2_grade is inFlight, Section Navigator buttons MUST be disabled
    const introSectionButton = within(drawer).getByRole('button', { name: '1 Introduction' });
    expect(introSectionButton).toBeDisabled();

    // Fail the in-flight grade request -> pendingQuestion and draft remain preserved
    resolveGrade(jsonResponse({ detail: 'Grade schema error' }, 500));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Grade schema error/i);
    });
    expect(within(composer).getByRole('button', { name: /Submit Answer/i })).toBeInTheDocument();
    expect(within(composer).getByPlaceholderText(/Explain in your own words/i)).toHaveValue(
      'Preserved draft during grade failure',
    );
    // Section Navigator re-enables once inFlight clears
    expect(introSectionButton).toBeEnabled();
  });
});
