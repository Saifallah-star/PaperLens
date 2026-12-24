import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createDemoPaperLensClient } from './api/demoClient';
import { App } from './App';
import { MathText } from './components/MathText';
import { Pass2GradeCard } from './components/Pass2GradeCard';
import { StudyUiProvider } from './store/StudyUiContext';

describe('4 Targeted Fixes + Page 2 Misconception Card', () => {
  it('renders inline \\(...\\) and display \\[...\\] LaTeX cleanly via KaTeX in MathText', () => {
    const { container } = render(
      <MathText content="Scale by \(\frac{1}{\sqrt{d_k}}\) and compute \[z = q^T k\]." />,
    );
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.textContent).not.toContain('\\(');
    expect(container.textContent).not.toContain('\\[');
  });

  it('renders the updated Page 2 Misconception Detected card layout with Points to revisit and Save anyway', () => {
    render(
      <StudyUiProvider>
        <Pass2GradeCard
          isPinned={false}
          onTogglePin={vi.fn()}
          message={{
            id: 'g_1',
            createdAt: '2026-12-24T00:00:00.000Z',
            kind: 'assistant_pass2_grade',
            question: 'What is a downside?',
            sectionQuery: '1 Introduction',
            sectionMatched: '1 Introduction',
            studentAnswer: 'They add a decoder.',
            output: {
              accuracy_score: 20,
              is_distorted: true,
              missing_points: [
                'Hybrid models do not introduce a decoder.',
                'Fast decoding is not supported by the source text.',
              ],
              verbatim_evidence: 'Such models may produce hallucinations.',
              citation: { verified: false, page: 1, section: '1 Introduction' },
            },
            metrics: {
              first_pass_valid: true,
              post_retry_valid: true,
              latency_sec: 12.1,
              tokens_per_sec: 13.0,
              peak_vram_gb: 5.5,
            },
          }}
        />
      </StudyUiProvider>,
    );

    expect(screen.getByText('Misconception Detected')).toBeInTheDocument();
    expect(screen.getByText('20 / 100 · Incorrect')).toBeInTheDocument();
    expect(screen.getByText('Points to revisit')).toBeInTheDocument();
    expect(screen.getByText(/Hybrid models do not introduce a decoder/i)).toBeInTheDocument();
    expect(screen.getByText(/p\. 1 · 1 Introduction · Unverified excerpt/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save anyway/i })).toBeInTheDocument();
  });

  it('routes casual starter "let\'s go" directly to Pass 1 triage before triage runs', async () => {
    const user = userEvent.setup();
    render(<App fetchImpl={vi.fn<typeof fetch>()} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Demo Mode/i }));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Ask PaperLens coach/i })).toBeInTheDocument();
    });

    await user.type(screen.getByRole('textbox', { name: /Ask PaperLens coach/i }), "let's go");
    await user.click(screen.getByRole('button', { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Helpful Background/i)).toBeInTheDocument();
      expect(screen.getByText(/Five Cs Snapshot/i)).toBeInTheDocument();
    });
  });

  it('advances past last_section on "next slice" even when covered_sections is empty', async () => {
    const client = createDemoPaperLensClient({ delayMs: 0 });
    let matchedSection = '';
    let nextStateLastSection: string | null | undefined = null;

    await client.streamAgentMessage(
      {
        paper_id: 'attention_is_all_you_need',
        message: 'next slice',
        session_state: {
          stage: 'reading',
          last_section: '1 Introduction',
          covered_sections: [],
          pending_question: null,
          verified_notes: [],
        },
      },
      {
        onCard: (ev) => {
          if (ev.cardType === 'pass2_question' && 'section_matched' in ev.payload) {
            matchedSection = ev.payload.section_matched;
          }
        },
        onDone: (ev) => {
          nextStateLastSection = ev.session_state.last_section;
        },
      },
    );

    expect(matchedSection).toBe('3.2.1 Scaled Dot-Product Attention');
    expect(nextStateLastSection).toBe('3.2.1 Scaled Dot-Product Attention');
  });
});
