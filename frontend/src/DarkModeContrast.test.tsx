import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import indexCss from './index.css?raw';
import { AgentMessageTurn } from './components/AgentMessageTurn';
import { CitationPill } from './components/CitationPill';
import { NoticeBanner } from './components/NoticeBanner';
import { Pass1Card } from './components/Pass1Card';
import { Pass2GradeCard } from './components/Pass2GradeCard';
import { Pass2QuestionCard } from './components/Pass2QuestionCard';
import { Pass3Card } from './components/Pass3Card';
import { StudyUiProvider } from './store/StudyUiContext';
import { WorkspaceProvider } from './store/useWorkspaceStore';
import type { InferenceMetrics } from './types/paperlens';

type RGB = [number, number, number];
type RGBA = [number, number, number, number];

function parseColor(raw: string): RGBA {
  const s = raw.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return [
        parseInt(h[0] + h[0], 16),
        parseInt(h[1] + h[1], 16),
        parseInt(h[2] + h[2], 16),
        1,
      ];
    }
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      1,
    ];
  }
  const rgbMatch = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(',').map((p) => parseFloat(p.trim()));
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  }
  throw new Error(`Unsupported color token value: ${raw}`);
}

function composite(fg: RGBA, bg: RGB): RGB {
  const a = fg[3];
  return [
    Math.round(fg[0] * a + bg[0] * (1 - a)),
    Math.round(fg[1] * a + bg[1] * (1 - a)),
    Math.round(fg[2] * a + bg[2] * (1 - a)),
  ];
}

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: RGB): number {
  return (
    0.2126 * srgbToLinear(rgb[0]) +
    0.7152 * srgbToLinear(rgb[1]) +
    0.0722 * srgbToLinear(rgb[2])
  );
}

function contrastRatio(c1: RGB, c2: RGB): number {
  const [hi, lo] = [luminance(c1), luminance(c2)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

function extractCssTokens(css: string, selectorStart: string): Record<string, string> {
  const startIdx = css.indexOf(selectorStart);
  if (startIdx < 0) throw new Error(`Missing CSS block: ${selectorStart}`);
  const openBrace = css.indexOf('{', startIdx);
  const closeBrace = css.indexOf('}', openBrace);
  const block = css.slice(openBrace + 1, closeBrace);
  const tokens: Record<string, string> = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(block)) !== null) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

const SAMPLE_METRICS: InferenceMetrics = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 4.2,
  tokens_per_sec: 12.1,
  peak_vram_gb: 5.4,
};

const FORBIDDEN_LIGHT_ONLY_SUBSTRINGS = [
  '#f5f0e6',
  '#fceeeb',
  '#ecc9c2',
  '#a63d32',
  '#d6cfc2',
  '#ece8df',
  '#8e6215',
  'rgb(245, 240, 230)',
  'rgb(252, 238, 235)',
  'rgb(142, 98, 21)',
];

describe('Dark and light mode WCAG AA contrast guarantees', () => {
  it('ensures every foreground/background token pair meets WCAG AA (>= 4.5:1) in both themes', () => {
    const themes = {
      dark: extractCssTokens(indexCss, '[data-theme="dark"]'),
      light: extractCssTokens(indexCss, '[data-theme="light"]'),
    };

    for (const [themeName, tokens] of Object.entries(themes)) {
      const surfaceSolid = parseColor(tokens['--surface-solid']).slice(0, 3) as RGB;
      const sidebarBg = parseColor(tokens['--sidebar-bg']).slice(0, 3) as RGB;
      const parchment = parseColor(tokens['--parchment']).slice(0, 3) as RGB;
      const forestTintOnSurf = composite(parseColor(tokens['--forest-tint']), surfaceSolid);
      const amberTintOnSurf = composite(parseColor(tokens['--amber-tint']), surfaceSolid);
      const rustTintOnSurf = composite(parseColor(tokens['--rust-tint']), surfaceSolid);

      const pairs: Array<[string, RGB, RGB]> = [
        ['--text on --surface-solid', parseColor(tokens['--text']).slice(0, 3) as RGB, surfaceSolid],
        ['--text on --parchment', parseColor(tokens['--text']).slice(0, 3) as RGB, parchment],
        ['--muted on --surface-solid', parseColor(tokens['--muted']).slice(0, 3) as RGB, surfaceSolid],
        ['--muted on --parchment', parseColor(tokens['--muted']).slice(0, 3) as RGB, parchment],
        ['--muted on --forest-tint', parseColor(tokens['--muted']).slice(0, 3) as RGB, forestTintOnSurf],
        ['--forest-text on --surface-solid', parseColor(tokens['--forest-text']).slice(0, 3) as RGB, surfaceSolid],
        ['--forest-text on --forest-tint', parseColor(tokens['--forest-text']).slice(0, 3) as RGB, forestTintOnSurf],
        ['--forest-text on --sidebar-bg', parseColor(tokens['--forest-text']).slice(0, 3) as RGB, sidebarBg],
        ['--forest-muted on --forest-tint', parseColor(tokens['--forest-muted']).slice(0, 3) as RGB, forestTintOnSurf],
        ['--amber-text on --amber-tint', parseColor(tokens['--amber-text']).slice(0, 3) as RGB, amberTintOnSurf],
        ['--amber-text on --surface-solid', parseColor(tokens['--amber-text']).slice(0, 3) as RGB, surfaceSolid],
        ['--rust-text on --rust-tint', parseColor(tokens['--rust-text']).slice(0, 3) as RGB, rustTintOnSurf],
        ['--rust-text on --surface-solid', parseColor(tokens['--rust-text']).slice(0, 3) as RGB, surfaceSolid],
        ['--oak on --sidebar-bg', parseColor(tokens['--oak']).slice(0, 3) as RGB, sidebarBg],
        [
          '--forest-contrast on --forest',
          parseColor(tokens['--forest-contrast']).slice(0, 3) as RGB,
          parseColor(tokens['--forest']).slice(0, 3) as RGB,
        ],
        [
          '#ffffff on --rust-solid',
          [255, 255, 255],
          parseColor(tokens['--rust-solid']).slice(0, 3) as RGB,
        ],
      ];

      for (const [label, fg, bg] of pairs) {
        const ratio = contrastRatio(fg, bg);
        expect(ratio, `${themeName}: ${label} contrast ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('uses theme CSS variables instead of hardcoded light-only inline colors on message cards and badges', () => {
    document.documentElement.dataset.theme = 'dark';
    const { container } = render(
      <WorkspaceProvider fetchImpl={vi.fn<typeof fetch>()} demoDelayMs={0}>
        <StudyUiProvider>
          <div>
            <Pass1Card
              message={{
                id: 'p1',
                createdAt: '2026-12-28T00:00:00.000Z',
                kind: 'assistant_pass1',
                output: {
                  prerequisites: ['Softmax'],
                  assumptions: ['Self-attention scales cleanly with sequence length.'],
                  claims_with_quotes: [
                    {
                      claim: 'Verified claim',
                      verbatim_quote: 'Exact sentence.',
                      citation: { verified: true, page: 1, section: '1 Introduction' },
                    },
                    {
                      claim: 'Unverified claim',
                      verbatim_quote: 'Paraphrased sentence.',
                      citation: { verified: false, page: 2, section: '2 Method' },
                    },
                  ],
                  five_cs_draft: {
                    category: 'Arch',
                    context: 'NLP',
                    correctness: 'Good',
                    contributions: 'Attention',
                    clarity: 'High',
                  },
                },
                metrics: SAMPLE_METRICS,
              }}
            />
            <Pass2QuestionCard
              message={{
                id: 'p2q',
                createdAt: '2026-12-28T00:00:00.000Z',
                kind: 'assistant_pass2_question',
                sectionQuery: '3.2.1',
                sectionMatched: '3.2.1 Attention',
                pages: [4],
                output: { question: 'Why scale dot products?', difficulty_level: 'medium' },
                metrics: SAMPLE_METRICS,
              }}
            />
            <Pass2GradeCard
              isPinned={false}
              onTogglePin={vi.fn()}
              message={{
                id: 'p2g_distorted',
                createdAt: '2026-12-28T00:00:00.000Z',
                kind: 'assistant_pass2_grade',
                question: 'Why?',
                sectionQuery: '3.2.1',
                sectionMatched: '3.2.1 Attention',
                studentAnswer: 'Wrong.',
                output: {
                  accuracy_score: 20,
                  is_distorted: true,
                  missing_points: ['Scale by 1/sqrt(d_k).'],
                  verbatim_evidence: 'We scale dot products by 1/sqrt(dk).',
                  citation: { verified: false, page: 4, section: '3.2.1' },
                },
                metrics: SAMPLE_METRICS,
              }}
            />
            {([88, 64, 42] as const).map((score) => (
              <Pass2GradeCard
                key={score}
                isPinned={false}
                onTogglePin={vi.fn()}
                message={{
                  id: `p2g_${score}`,
                  createdAt: '2026-12-28T00:00:00.000Z',
                  kind: 'assistant_pass2_grade',
                  question: 'Why?',
                  sectionQuery: '3.2.1',
                  sectionMatched: '3.2.1 Attention',
                  studentAnswer: 'Answer.',
                  output: {
                    accuracy_score: score,
                    is_distorted: false,
                    missing_points: ['Detail'],
                    verbatim_evidence: 'Evidence.',
                    citation: { verified: true, page: 4, section: '3.2.1' },
                  },
                  metrics: SAMPLE_METRICS,
                }}
              />
            ))}
            <Pass3Card
              message={{
                id: 'p3',
                createdAt: '2026-12-28T00:00:00.000Z',
                kind: 'assistant_pass3',
                verifiedStudentNotes: 'Notes',
                output: {
                  research_nuggets: [
                    {
                      takeaway: 'Verified takeaway',
                      verbatim_quote: 'Exact quote.',
                      citation: { verified: true, page: 4, section: '3.2.1' },
                    },
                    {
                      takeaway: 'Unverified takeaway',
                      verbatim_quote: 'Approx quote.',
                      citation: { verified: false, page: 5, section: '4' },
                    },
                  ],
                  open_questions: ['Open Q'],
                  counter_perspectives: ['Counter'],
                  linked_concepts: ['Attention'],
                },
                metrics: SAMPLE_METRICS,
              }}
            />
            <AgentMessageTurn
              message={{
                id: 'ag1',
                createdAt: '2026-12-28T00:00:00.000Z',
                kind: 'assistant_agent',
                isHint: true,
                proseText: 'Think about variance.',
              }}
              isPinned={false}
              onTogglePin={vi.fn()}
              onChipClick={vi.fn()}
              chipsDisabled={false}
            />
            <NoticeBanner tone="error" message="Request failed" onDismiss={vi.fn()} />
            <CitationPill citation={{ verified: true, page: 4, section: '3.2.1' }} />
            <CitationPill citation={{ verified: false, page: 5, section: '4' }} />
          </div>
        </StudyUiProvider>
      </WorkspaceProvider>,
    );

    const styleValues = Array.from(container.querySelectorAll('[style]'))
      .map((el) => (el.getAttribute('style') ?? '').toLowerCase())
      .join('\n');

    for (const bad of FORBIDDEN_LIGHT_ONLY_SUBSTRINGS) {
      expect(styleValues).not.toContain(bad);
    }

    expect(styleValues).toContain('var(--parchment)');
    expect(styleValues).toContain('var(--rust-tint)');
    expect(styleValues).toContain('var(--rust-text)');
    expect(styleValues).toContain('var(--forest-text)');
    expect(styleValues).toContain('var(--amber-text)');
    expect(styleValues).toContain('var(--track-bg)');
  });
});
