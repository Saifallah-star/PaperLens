import type {
  AgentMessageStreamRequest,
  AgentStreamHandlers,
  CachedPaperMetadata,
  ConnectionLogEntry,
  HealthResponse,
  PaperLensTransport,
  PapersResponse,
  Pass1Response,
  Pass2GradeRequest,
  Pass2GradeResponse,
  Pass2QuestionRequest,
  Pass2QuestionResponse,
  Pass3Response,
  Pass3SynthesizeRequest,
  RequestOptions,
  UploadResponse,
} from '../types/paperlens';
import { createId } from '../utils/id';
import { PaperLensApiError } from './paperlensClient';

export const DEMO_SEED_PAPER: CachedPaperMetadata = {
  paperId: 'attention_is_all_you_need',
  filename: 'Attention Is All You Need.pdf',
  numChunks: 50,
  sections: [
    'Abstract',
    '1 Introduction',
    '3.2.1 Scaled Dot-Product Attention',
    '5 Training',
    '6 Results',
    '7 Conclusion',
  ],
  cachedAt: '2025-01-01T00:00:00.000Z',
};

const DEFAULT_UPLOADED_SECTIONS = [
  'Abstract',
  '1 Introduction',
  '2 Background',
  '3 Methodology',
  '4 Experiments',
  '5 Conclusion',
];

interface DemoPaperRecord {
  paperId: string;
  filename: string;
  numChunks: number;
  sections: string[];
}

export interface DemoClientOptions {
  delayMs?: number;
  initialPaperIds?: string[];
  initialPapers?: CachedPaperMetadata[];
  onLog?: (entry: ConnectionLogEntry) => void;
}

function slugifyPaperId(filename: string): string {
  const withoutExt = filename.replace(/\.pdf$/i, '');
  const slug = withoutExt
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return slug || 'demo_paper';
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(
      new PaperLensApiError('Request cancelled on client.', {
        code: 'ABORTED',
        status: null,
      }),
    );
  }

  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(
        new PaperLensApiError('Request cancelled on client.', {
          code: 'ABORTED',
          status: null,
        }),
      );
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function createDemoPaperLensClient(options: DemoClientOptions = {}): PaperLensTransport {
  const inferenceDelayMs = options.delayMs ?? 600;
  const quickDelayMs = Math.min(inferenceDelayMs, 120);

  const registry = new Map<string, DemoPaperRecord>([
    [
      DEMO_SEED_PAPER.paperId,
      {
        paperId: DEMO_SEED_PAPER.paperId,
        filename: DEMO_SEED_PAPER.filename,
        numChunks: DEMO_SEED_PAPER.numChunks ?? 50,
        sections: [...DEMO_SEED_PAPER.sections],
      },
    ],
  ]);

  for (const meta of options.initialPapers ?? []) {
    if (!registry.has(meta.paperId)) {
      registry.set(meta.paperId, {
        paperId: meta.paperId,
        filename: meta.filename || `${meta.paperId}.pdf`,
        numChunks: meta.numChunks ?? 42,
        sections: meta.sections.length > 0 ? [...meta.sections] : [...DEFAULT_UPLOADED_SECTIONS],
      });
    }
  }

  for (const id of options.initialPaperIds ?? []) {
    if (!registry.has(id)) {
      registry.set(id, {
        paperId: id,
        filename: `${id}.pdf`,
        numChunks: 42,
        sections: [...DEFAULT_UPLOADED_SECTIONS],
      });
    }
  }

  function emitLog(
    method: 'GET' | 'POST',
    endpoint: string,
    startedAt: number,
    status: number | null,
    ok: boolean,
    detail?: string,
  ) {
    if (!options.onLog) return;
    options.onLog({
      id: createId('demo_log'),
      timestamp: new Date().toISOString(),
      method,
      endpoint: `${endpoint} [demo]`,
      status,
      latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
      ok,
      detail,
    });
  }

  function requirePaper(paperId: string): DemoPaperRecord {
    const found = registry.get(paperId);
    if (!found) {
      throw new PaperLensApiError(
        `Paper '${paperId}' not found. Upload it via POST /upload first.`,
        { code: 'HTTP', status: 404 },
      );
    }
    return found;
  }

  return {
    async getHealth(reqOptions?: RequestOptions): Promise<HealthResponse> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(quickDelayMs, reqOptions?.signal);
        const res: HealthResponse = {
          status: 'ok',
          model: 'Qwen/Qwen2.5-7B-Instruct',
          adapter: 'qwen7b-paperlens-v1',
          gpu: 'Tesla T4',
          vram_allocated_gb: 5.33,
          cached_papers: Array.from(registry.keys()),
        };
        emitLog('GET', '/health', startedAt, 200, true);
        return res;
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        emitLog('GET', '/health', startedAt, apiErr?.status ?? null, false, apiErr?.message);
        throw err;
      }
    },

    async getPapers(reqOptions?: RequestOptions): Promise<PapersResponse> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(quickDelayMs, reqOptions?.signal);
        const res: PapersResponse = {
          papers: Array.from(registry.keys()).sort(),
        };
        emitLog('GET', '/papers', startedAt, 200, true);
        return res;
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        emitLog('GET', '/papers', startedAt, apiErr?.status ?? null, false, apiErr?.message);
        throw err;
      }
    },

    async uploadPdf(file: File, reqOptions?: RequestOptions): Promise<UploadResponse> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(quickDelayMs, reqOptions?.signal);

        if (!file.name.toLowerCase().endsWith('.pdf')) {
          const err = new PaperLensApiError('Only PDF files are supported.', {
            code: 'HTTP',
            status: 400,
            detail: 'Only PDF files are supported.',
          });
          emitLog('POST', '/upload', startedAt, 400, false, err.message);
          throw err;
        }

        if (file.size === 0) {
          const err = new PaperLensApiError('Could not extract readable text from PDF.', {
            code: 'HTTP',
            status: 422,
            detail: 'Could not extract readable text from PDF.',
          });
          emitLog('POST', '/upload', startedAt, 422, false, err.message);
          throw err;
        }

        const paperId = slugifyPaperId(file.name);
        const sections = [...DEFAULT_UPLOADED_SECTIONS];
        registry.set(paperId, {
          paperId,
          filename: file.name,
          numChunks: 42,
          sections,
        });

        const res: UploadResponse = {
          paper_id: paperId,
          filename: file.name,
          num_chunks: 42,
          sections,
        };
        emitLog('POST', '/upload', startedAt, 200, true);
        return res;
      } catch (err) {
        if (!(err instanceof PaperLensApiError) || err.code === 'ABORTED') {
          emitLog('POST', '/upload', startedAt, null, false, 'Request cancelled on client.');
        }
        throw err;
      }
    },

    async runPass1(paperId: string, reqOptions?: RequestOptions): Promise<Pass1Response> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(inferenceDelayMs, reqOptions?.signal);
        requirePaper(paperId);

        const res: Pass1Response = {
          output: {
            prerequisites: [
              'Sequence-to-sequence encoder-decoder architectures',
              'Recurrent (LSTM/GRU) and convolutional neural networks',
              'Dot-product and additive attention mechanisms',
              'Softmax saturation and gradient scaling',
            ],
            claims_with_quotes: [
              {
                claim:
                  'The Transformer dispenses entirely with recurrence and convolutions, relying solely on attention mechanisms.',
                verbatim_quote:
                  'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.',
                citation: {
                  verified: true,
                  page: 1,
                  section: 'Abstract',
                },
              },
              {
                claim:
                  'Removing sequential recurrence enables significantly greater training parallelization while reaching state-of-the-art translation quality.',
                verbatim_quote:
                  'The Transformer allows for significantly more parallelization and can reach a new state of the art in translation quality after being trained for as little as twelve hours on eight P100 GPUs.',
                citation: {
                  verified: true,
                  page: 2,
                  section: '1 Introduction',
                },
              },
              {
                claim:
                  'Self-attention generalizes cleanly to long-document tasks beyond machine translation without architecture changes.',
                verbatim_quote:
                  'Self-attention immediately outperforms all prior long-context models across every modality.',
                citation: {
                  verified: false,
                  page: null,
                  section: null,
                },
              },
            ],
            assumptions: [
              'Sequence lengths are short enough that quadratic O(n^2) self-attention memory remains practical.',
              'Positional encodings can inject sufficient sequence-order signal without recurrent state transitions.',
            ],
            five_cs_draft: {
              category: 'Neural sequence transduction architecture (NLP / Deep Learning)',
              context:
                'Prior encoder-decoder models relied on sequential RNNs or deep CNNs that bottlenecked parallel training and long-range dependency paths.',
              correctness:
                'Strong empirical validation on WMT 2014 English-to-German and English-to-French benchmarks with controlled ablations.',
              contributions:
                'Introduces the Transformer, Scaled Dot-Product Attention, Multi-Head Attention, and sinusoidal positional encodings.',
              clarity:
                'Well-structured architecture breakdown with explicit complexity comparisons against recurrent and convolutional layers.',
            },
          },
          metrics: {
            first_pass_valid: true,
            post_retry_valid: true,
            latency_sec: 14.2,
            tokens_per_sec: 7.4,
            peak_vram_gb: 5.82,
          },
        };

        emitLog('POST', '/pass1/analyze', startedAt, 200, true);
        return res;
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        emitLog('POST', '/pass1/analyze', startedAt, apiErr?.status ?? null, false, apiErr?.message);
        throw err;
      }
    },

    async runPass2Question(
      payload: Pass2QuestionRequest,
      reqOptions?: RequestOptions,
    ): Promise<Pass2QuestionResponse> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(inferenceDelayMs, reqOptions?.signal);
        const paper = requirePaper(payload.paper_id);
        const query = payload.section_query.trim().toLowerCase();
        const matched = paper.sections.find((sec) => sec.toLowerCase().includes(query));

        if (!matched) {
          const err = new PaperLensApiError(
            `No chunks found matching section: '${payload.section_query}'`,
            {
              code: 'HTTP',
              status: 404,
              detail: `No chunks found matching section: '${payload.section_query}'`,
            },
          );
          emitLog('POST', '/pass2/question', startedAt, 404, false, err.message);
          throw err;
        }

        const isScaledDot = matched.toLowerCase().includes('3.2.1');
        const questionByDifficulty: Record<Pass2QuestionRequest['difficulty'], string> = {
          easy: isScaledDot
            ? 'What scaling factor is applied to the dot products in Scaled Dot-Product Attention before softmax?'
            : `What is the primary technical goal presented in ${matched}?`,
          medium: isScaledDot
            ? 'Why do the authors scale the dot products by 1/sqrt(d_k) for large values of d_k instead of using unscaled dot-product attention?'
            : `How do the design choices in ${matched} support the paper's main argument?`,
          hard: isScaledDot
            ? 'Assuming query and key components are independent random variables with mean 0 and variance 1, how does the variance of q·k grow with d_k, and what failure mode does that trigger in softmax without 1/sqrt(d_k) scaling?'
            : `What implicit tradeoff or failure mode arises from the mechanism introduced in ${matched}?`,
        };

        const res: Pass2QuestionResponse = {
          section_matched: matched,
          pages: isScaledDot ? [4] : [1, 2],
          output: {
            question: questionByDifficulty[payload.difficulty],
            difficulty_level: payload.difficulty,
          },
          metrics: {
            first_pass_valid: true,
            post_retry_valid: true,
            latency_sec: 6.48,
            tokens_per_sec: 7.1,
            peak_vram_gb: 5.58,
          },
        };

        emitLog('POST', '/pass2/question', startedAt, 200, true);
        return res;
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        if (apiErr?.status !== 404) {
          emitLog(
            'POST',
            '/pass2/question',
            startedAt,
            apiErr?.status ?? null,
            false,
            apiErr?.message,
          );
        }
        throw err;
      }
    },

    async runPass2Grade(
      payload: Pass2GradeRequest,
      reqOptions?: RequestOptions,
    ): Promise<Pass2GradeResponse> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(inferenceDelayMs, reqOptions?.signal);
        requirePaper(payload.paper_id);

        const normalized = payload.student_answer.toLowerCase();
        const isDistorted =
          normalized.includes('multiply') ||
          normalized.includes('larger') ||
          normalized.includes('amplify');
        const mentionsDivisionOrGradient =
          normalized.includes('divide') ||
          normalized.includes('1/sqrt') ||
          normalized.includes('gradient') ||
          normalized.includes('vanish') ||
          normalized.includes('softmax');

        let output: Pass2GradeResponse['output'];
        if (isDistorted) {
          output = {
            accuracy_score: 15,
            is_distorted: true,
            missing_points: [
              'Dot products are divided by sqrt(d_k), not multiplied to make them larger.',
              'Large dot products push softmax into regions with extremely small gradients.',
            ],
            verbatim_evidence:
              'We suspect that for large values of dk, the dot products grow large in magnitude, pushing the softmax function into regions where it has extremely small gradients. To counteract this effect, we scale the dot products by 1/sqrt(dk).',
            citation: {
              verified: true,
              page: 4,
              section: '3.2.1 Scaled Dot-Product Attention',
            },
          };
        } else if (mentionsDivisionOrGradient) {
          output = {
            accuracy_score: 88,
            is_distorted: false,
            missing_points: [],
            verbatim_evidence:
              'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
            citation: {
              verified: true,
              page: 4,
              section: '3.2.1 Scaled Dot-Product Attention',
            },
          };
        } else {
          output = {
            accuracy_score: 64,
            is_distorted: false,
            missing_points: [
              'Explicitly connect large dot-product magnitudes for high d_k to vanishing softmax gradients.',
            ],
            verbatim_evidence:
              'We suspect that for large values of dk, the dot products grow large in magnitude, pushing the softmax function into regions where it has extremely small gradients.',
            citation: {
              verified: true,
              page: 4,
              section: '3.2.1 Scaled Dot-Product Attention',
            },
          };
        }

        const res: Pass2GradeResponse = {
          output,
          metrics: {
            first_pass_valid: true,
            post_retry_valid: true,
            latency_sec: 11.12,
            tokens_per_sec: 6.83,
            peak_vram_gb: 5.63,
          },
        };

        emitLog('POST', '/pass2/grade', startedAt, 200, true);
        return res;
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        emitLog('POST', '/pass2/grade', startedAt, apiErr?.status ?? null, false, apiErr?.message);
        throw err;
      }
    },

    async runPass3Synthesize(
      payload: Pass3SynthesizeRequest,
      reqOptions?: RequestOptions,
    ): Promise<Pass3Response> {
      const startedAt = performance.now();
      try {
        await waitWithAbort(inferenceDelayMs, reqOptions?.signal);
        requirePaper(payload.paper_id);

        const res: Pass3Response = {
          output: {
            research_nuggets: [
              {
                takeaway:
                  'Scaling dot-product attention by 1/sqrt(d_k) keeps dot-product variance near unit scale and prevents softmax gradient saturation.',
                verbatim_quote:
                  'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
                citation: {
                  verified: true,
                  page: 4,
                  section: '3.2.1 Scaled Dot-Product Attention',
                },
              },
              {
                takeaway:
                  'Dot-product attention matches additive attention in theoretical complexity while running faster via optimized matrix multiplication.',
                verbatim_quote:
                  'In practice, dot-product attention is much faster and more space-efficient in practice, since it can be implemented using highly optimized matrix multiplication code.',
                citation: {
                  verified: true,
                  page: 4,
                  section: '3.2.1 Scaled Dot-Product Attention',
                },
              },
              {
                takeaway:
                  'Learned attention heads automatically specialize into syntactic dependency trackers across all downstream NLP benchmarks.',
                verbatim_quote:
                  'Every attention head cleanly learns universal parse trees without task supervision.',
                citation: {
                  verified: false,
                  page: null,
                  section: null,
                },
              },
            ],
            open_questions: [
              'How sensitive is training stability to learned temperature parameters compared to fixed 1/sqrt(d_k) scaling?',
              'Under very long context windows, where does quadratic self-attention become inferior to linear or sparse attention?',
            ],
            linked_concepts: [
              'scaled-dot-product-attention',
              'softmax-saturation',
              'multi-head-attention',
              'variance-preservation',
            ],
            counter_perspectives: [
              'For small d_k, additive and unscaled dot-product attention perform comparably, so scaling alone does not explain all Transformer gains.',
              'Quadratic O(n^2) attention cost introduces a memory bottleneck that recurrent and state-space models avoid on ultra-long sequences.',
            ],
          },
          metrics: {
            first_pass_valid: true,
            post_retry_valid: true,
            latency_sec: 18.4,
            tokens_per_sec: 7.31,
            peak_vram_gb: 5.75,
          },
        };

        emitLog('POST', '/pass3/synthesize', startedAt, 200, true);
        return res;
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        emitLog(
          'POST',
          '/pass3/synthesize',
          startedAt,
          apiErr?.status ?? null,
          false,
          apiErr?.message,
        );
        throw err;
      }
    },

    async streamAgentMessage(
      payload: AgentMessageStreamRequest,
      handlers: AgentStreamHandlers,
      signal?: AbortSignal,
    ) {
      const startedAt = Date.now();
      const emitWords = async (
        target: 'intro' | 'prose' | 'next_step',
        text: string,
      ) => {
        const chunks = text.match(/\S+\s*/g) ?? [text];
        for (const delta of chunks) {
          if (signal?.aborted) {
            throw new PaperLensApiError('Request aborted.', { code: 'ABORTED' });
          }
          handlers.onToken?.({ target, delta });
          if (inferenceDelayMs > 0) {
            await waitWithAbort(Math.min(18, Math.max(4, Math.floor(inferenceDelayMs / 8))), signal);
          }
        }
      };

      try {
        const msg = payload.message.trim();
        const lower = msg.toLowerCase();
        const chatMode = payload.mode ?? 'guided';
        const state = {
          ...payload.session_state,
          covered_sections: [...payload.session_state.covered_sections],
          verified_notes: [...payload.session_state.verified_notes],
        };

        const isProfanityOnly =
          /^[\s\W]*(what the fuck|wtf|fuck|shit|damn|bs|bullshit|asshole|bitch)[\s\W]*$/i.test(
            msg,
          );
        const isGreeting =
          /^[\s\W]*(hi|hey|hello|yo|good\s+(morning|afternoon|evening)|how\s+are\s+you|thanks|thank\s+you)[\s\W]*$/i.test(
            msg,
          );
        const isCasualStart =
          /^[\s\W]*(let'?s\s+go|lets\s+go|let'?s\s+start|start|begin|ready|ok|okay|go\s+ahead)[\s\W]*$/i.test(
            msg,
          );
        const isNextSlice =
          /\b(next\s+slice|next\s+part|next\s+section|move\s+on|move\s+to\s+the\s+next|continue|next\s+topic)\b/i.test(
            lower,
          );
        const isOverview =
          /\b(illustrate|walk me through|summarize|summary|overview|what is this paper|explain this paper|triage|pass\s*1)\b/i.test(
            lower,
          ) ||
          (chatMode === 'guided' &&
            (state.stage === 'uploaded' || state.stage === 'no_paper') &&
            isCasualStart);
        const isSynth =
          /\b(synthesize|synthesis|pass\s*3|wrap\s*up|research nuggets?)\b/i.test(lower);
        const isSocratic =
          /\b(test me|quiz me|ask me|socratic|pass\s*2|next\s+section|next\s+slice|next\s+part|move\s+on|move\s+to\s+the\s+next|continue|next\s+topic|question on)\b/i.test(
            lower,
          );
        const isHint =
          /\b(hint|clue|stuck|what is|what does|define|clarify|softmax|d_k|help)\b|\?/i.test(
            lower,
          );

        const paper = requirePaper(payload.paper_id);
        const coreSections = paper.sections.filter(
          (s) => !/^(title|abstract|acknowledg|references|appendix)/i.test(s),
        );
        const nextAfterLast = () => {
          if (coreSections.length === 0) return paper.sections[0] ?? '1 Introduction';
          if (state.last_section) {
            const idx = paper.sections.findIndex(
              (s) => s.toLowerCase() === state.last_section!.toLowerCase(),
            );
            if (idx >= 0) {
              const coreSet = new Set(coreSections.map((s) => s.toLowerCase()));
              const found = paper.sections.slice(idx + 1).find((s) => coreSet.has(s.toLowerCase()));
              if (found) return found;
            }
          }
          return coreSections[0];
        };

        if (isProfanityOnly) {
          handlers.onMeta?.({
            intent: 'off_topic_or_invalid',
            pass_type: 'invalid',
            is_hint: false,
          });
          await emitWords(
            'prose',
            'Let’s stay focused on the paper. You can request **Pass 1 triage**, ask for a question on **3.2.1 Scaled Dot-Product Attention**, or ask about a specific concept.',
          );
          handlers.onSuggestions?.({
            chips: [
              'Illustrate this paper',
              'Test me on 3.2.1 Scaled Dot-Product Attention',
            ],
          });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (isGreeting) {
          handlers.onMeta?.({
            intent: 'chat',
            pass_type: 'coach',
            is_hint: false,
          });
          handlers.onStatus?.({ label: 'Thinking...' });
          await waitWithAbort(Math.min(inferenceDelayMs, 250), signal);
          const rec = nextAfterLast();
          const reply =
            chatMode === 'open'
              ? `Hello. We have **${paper.filename}** loaded in Open Paper Chat—ask any grounded question with citations, or request a Pass card anytime.`
              : `Hello. We have **${paper.filename}** ready for Guided Three-Pass study—start with **Pass 1 Triage**, or ask for a Socratic question on **${rec}**.`;
          await emitWords('prose', reply);
          handlers.onSuggestions?.({
            chips:
              chatMode === 'open'
                ? ['What is scaled dot-product attention?', 'Run Pass 1 triage']
                : ['Illustrate this paper', `Test me on ${rec}`],
          });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (chatMode === 'open' && !isSynth && !isSocratic && !/\b(pass\s*1|triage)\b/i.test(lower)) {
          handlers.onMeta?.({
            intent: 'chat',
            pass_type: 'coach',
            is_hint: false,
          });
          handlers.onStatus?.({ label: 'Reading paper passages...' });
          await waitWithAbort(Math.min(inferenceDelayMs, 350), signal);
          await emitWords(
            'prose',
            `In **${paper.filename}**, scaled dot-product attention computes softmax(Q K^T / sqrt(d_k)) V. Dividing by sqrt(d_k) keeps dot-product variance bounded so softmax avoids extremely small gradients at large d_k (p. 4, 3.2.1 Scaled Dot-Product Attention).` +
              (payload.history && payload.history.length > 0
                ? ' Building on our prior discussion, let me know which section or equation you want to inspect next.'
                : ''),
          );
          handlers.onSuggestions?.({
            chips: ['Run Pass 1 triage', 'Test me on 3.2.1 Scaled Dot-Product Attention'],
          });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (state.stage === 'awaiting_answer' && state.pending_question && isHint) {
          handlers.onMeta?.({
            intent: 'ask_hint_or_prerequisite',
            pass_type: 'hint',
            is_hint: true,
          });
          handlers.onStatus?.({ label: 'Preparing grounded hint...' });
          await waitWithAbort(inferenceDelayMs, signal);
          await emitWords(
            'prose',
            'Softmax converts a vector of raw scores into probabilities that sum to 1. When input magnitudes grow very large, softmax pushes outputs toward 0 or 1 where its gradient becomes nearly zero. Think about how scaling the dot products affects those input magnitudes before softmax.\n\n**Next step:** Return to the active question above and explain the effect in your own words.',
          );
          handlers.onSuggestions?.({ chips: ['Back to my question'] });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (
          state.stage === 'awaiting_answer' &&
          state.pending_question &&
          !isOverview &&
          !isSynth &&
          !isSocratic
        ) {
          const pq = state.pending_question;
          handlers.onMeta?.({
            intent: 'answer_active_question',
            pass_type: 'pass2_grade',
            is_hint: false,
          });
          handlers.onStatus?.({ label: 'Grading answer & checking verbatim evidence...' });
          const grade = await this.runPass2Grade(
            {
              paper_id: payload.paper_id,
              section_query: pq.section_query,
              question: pq.question,
              student_answer: msg,
            },
            { signal },
          );
          handlers.onCard?.({ cardType: 'pass2_grade', payload: grade });
          if (!grade.output.is_distorted && grade.output.accuracy_score >= 70) {
            if (!state.verified_notes.includes(msg)) state.verified_notes.push(msg);
            if (!state.covered_sections.includes(pq.section_query)) {
              state.covered_sections.push(pq.section_query);
            }
            state.stage = 'reading';
            state.pending_question = null;
            await emitWords(
              'next_step',
              '**Next step:** Great grounding. Try a **hard** follow-up, move to the next section, or run **Pass 3 synthesis**.',
            );
            handlers.onSuggestions?.({
              chips: ['Synthesize my notes', 'Test me on the next section'],
            });
          } else {
            state.stage = 'reading';
            state.pending_question = null;
            await emitWords(
              'next_step',
              '**Next step:** Review the missing points and verbatim evidence above, then re-test this section or ask for a prerequisite hint.',
            );
            handlers.onSuggestions?.({
              chips: [`Test me on ${pq.section_query}`, 'Give me a hint'],
            });
          }
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (isSynth) {
          handlers.onMeta?.({
            intent: 'run_synthesis',
            pass_type: 'pass3',
            is_hint: false,
          });
          handlers.onStatus?.({ label: 'Synthesizing research nuggets & counter-perspectives...' });
          const notes =
            msg.length >= 25 && msg.split(/\s+/).length >= 4 && !/synthesize my notes/i.test(msg)
              ? msg
              : state.verified_notes.map((n) => `- ${n}`).join('\n');
          if (!notes.trim()) {
            await emitWords(
              'prose',
              'Please write a short study note referencing a concept from this paper (or pass a Pass 2 question first).\n\n**Next step:** Pass a Pass 2 Socratic question or add a note about a section, then try Pass 3 again.',
            );
            handlers.onError?.({
              detail:
                'Please write a short study note (at least 4 words and 25 characters) referencing a concept from the paper, or use verified Pass 2 notes.',
              code: 422,
            });
            handlers.onSuggestions?.({
              chips: ['Test me on 3.2.1 Scaled Dot-Product Attention', 'Illustrate this paper'],
            });
            return;
          }
          const pass3 = await this.runPass3Synthesize(
            { paper_id: payload.paper_id, verified_student_notes: notes },
            { signal },
          );
          handlers.onCard?.({ cardType: 'pass3', payload: pass3 });
          state.stage = 'synthesized';
          await emitWords(
            'next_step',
            '**Next step:** Explore the **Open Questions** and **Counter-Perspectives** above, or export your study notebook as Markdown/JSON.',
          );
          handlers.onSuggestions?.({ chips: ['Test me on another section'] });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (isSocratic) {
          handlers.onMeta?.({
            intent: 'start_socratic',
            pass_type: 'pass2_question',
            is_hint: false,
          });
          const sec =
            payload.preferred_section ||
            (isNextSlice ? nextAfterLast() : null) ||
            paper.sections.find((s) => lower.includes(s.toLowerCase())) ||
            nextAfterLast();
          handlers.onStatus?.({ label: `Generating medium Socratic question for ${sec}...` });
          const q = await this.runPass2Question(
            {
              paper_id: payload.paper_id,
              section_query: sec,
              difficulty: payload.preferred_difficulty ?? 'medium',
            },
            { signal },
          );
          handlers.onCard?.({ cardType: 'pass2_question', payload: q });
          state.stage = 'awaiting_answer';
          state.last_section = q.section_matched;
          state.pending_question = {
            question: q.output.question,
            section_query: q.section_matched,
            difficulty: q.output.difficulty_level,
          };
          await emitWords(
            'next_step',
            '**Next step:** Explain your answer in your own words without checking a summary. If a term feels unclear, ask for a hint first.',
          );
          handlers.onSuggestions?.({
            chips: ['Give me a hint', 'What is softmax?'],
          });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        if (isHint && !isOverview && !isSynth && !isSocratic) {
          handlers.onMeta?.({
            intent: 'ask_hint_or_prerequisite',
            pass_type: 'hint',
            is_hint: true,
          });
          handlers.onStatus?.({ label: 'Preparing grounded hint...' });
          await waitWithAbort(inferenceDelayMs, signal);
          await emitWords(
            'prose',
            'Self-attention relates different positions of a single sequence to compute a representation of that sequence in parallel without recurrence.\n\n**Next step:** Ask for a **Pass 2 Socratic question** on **3.2.1 Scaled Dot-Product Attention** to check your understanding.',
          );
          handlers.onSuggestions?.({
            chips: ['Test me on 3.2.1 Scaled Dot-Product Attention'],
          });
          handlers.onDone?.({ session_state: state });
          emitLog('POST', '/agent/message/stream', startedAt, 200, true);
          return;
        }

        // Default: overview / Pass 1 triage
        handlers.onMeta?.({
          intent: 'want_overview_or_summary',
          pass_type: 'pass1',
          is_hint: false,
        });
        await emitWords(
          'intro',
          'PaperLens skips passive one-shot summaries so you build real comprehension instead. Starting with **Pass 1 (Triage)** to extract prerequisites, verbatim-verified claims, assumptions, and a Five Cs draft.',
        );
        handlers.onStatus?.({ label: 'Reading Abstract, Introduction & Conclusion...' });
        const pass1 = await this.runPass1(payload.paper_id, { signal });
        handlers.onCard?.({ cardType: 'pass1', payload: pass1 });
        state.stage = 'triaged';
        state.pending_question = null;
        await emitWords(
          'next_step',
          '**Next step:** Read **3.2.1 Scaled Dot-Product Attention** and **5 Training** in the paper, then ask for a **Pass 2 Socratic question** to test your understanding.',
        );
        handlers.onSuggestions?.({
          chips: [
            'Test me on 3.2.1 Scaled Dot-Product Attention',
            'Test me on 5 Training',
            'What is softmax?',
          ],
        });
        handlers.onDone?.({ session_state: state });
        emitLog('POST', '/agent/message/stream', startedAt, 200, true);
      } catch (err) {
        const apiErr = err instanceof PaperLensApiError ? err : null;
        emitLog(
          'POST',
          '/agent/message/stream',
          startedAt,
          apiErr?.status ?? null,
          false,
          apiErr?.message,
        );
        throw err;
      }
    },
  };
}
