import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { AssistantPass3Message } from '../types/paperlens';
import { Pass3Card } from './Pass3Card';

const SAMPLE_PASS3_MESSAGE: AssistantPass3Message = {
  id: 'm_p3_1',
  createdAt: '2026-04-10T10:15:00.000Z',
  kind: 'assistant_pass3',
  verifiedStudentNotes: '- Dividing by sqrt(d_k) keeps dot-product variance near 1.',
  output: {
    research_nuggets: [
      {
        takeaway:
          'Scaling dot products by 1/sqrt(d_k) keeps variance near unit scale and prevents softmax saturation.',
        verbatim_quote: 'To counteract this effect, we scale the dot products by 1/sqrt(dk).',
        citation: {
          verified: true,
          page: 4,
          section: '3.2.1 Scaled Dot-Product Attention',
        },
      },
      {
        takeaway: 'Attention heads universally discover parse trees across every modality.',
        verbatim_quote: 'Every attention head learns exact syntax trees without supervision.',
        citation: {
          verified: false,
          page: null,
          section: null,
        },
      },
    ],
    open_questions: [
      'How does learned temperature scaling compare to fixed 1/sqrt(d_k) on deep transformers?',
      'At what sequence length do linear attention approximations outperform dense attention?',
    ],
    linked_concepts: ['scaled-dot-product-attention', 'softmax-saturation', 'variance-preservation'],
    counter_perspectives: [
      'For small d_k, additive and unscaled dot-product attention perform similarly.',
      'Quadratic O(n^2) memory remains a bottleneck on ultra-long documents.',
    ],
  },
  metrics: {
    first_pass_valid: false,
    post_retry_valid: true,
    latency_sec: 18.4,
    tokens_per_sec: 7.3,
    peak_vram_gb: 5.75,
  },
};

describe('Pass3Card', () => {
  it('renders research nuggets with verbatim quotes & citations, open questions, monospace linked concepts, Oak Brown counter-perspectives, and collapsible metrics', async () => {
    const user = userEvent.setup();
    render(<Pass3Card message={SAMPLE_PASS3_MESSAGE} />);

    expect(screen.getByText(/Pass 3 · Synthesis & Memory/i)).toBeInTheDocument();

    // Research Nuggets
    const nuggetsSection = screen.getByRole('region', { name: /Research nuggets/i });
    expect(
      within(nuggetsSection).getByText(
        'Scaling dot products by 1/sqrt(d_k) keeps variance near unit scale and prevents softmax saturation.',
      ),
    ).toBeInTheDocument();
    expect(
      within(nuggetsSection).getByText(
        /To counteract this effect, we scale the dot products by 1\/sqrt\(dk\)\./,
      ),
    ).toBeInTheDocument();
    expect(
      within(nuggetsSection).getByText('Verified · p.4 · 3.2.1 Scaled Dot-Product Attention'),
    ).toBeInTheDocument();
    expect(within(nuggetsSection).getByText('Unverified')).toBeInTheDocument();

    // Open Questions
    const questionsSection = screen.getByRole('region', { name: /Open questions/i });
    expect(
      within(questionsSection).getByText(
        'How does learned temperature scaling compare to fixed 1/sqrt(d_k) on deep transformers?',
      ),
    ).toBeInTheDocument();
    expect(
      within(questionsSection).getByText(
        'At what sequence length do linear attention approximations outperform dense attention?',
      ),
    ).toBeInTheDocument();

    // Linked Concepts (monospace pills)
    const conceptsSection = screen.getByRole('region', { name: /Linked concepts/i });
    const conceptPill = within(conceptsSection).getByText('scaled-dot-product-attention');
    expect(conceptPill).toBeInTheDocument();
    expect(conceptPill.className).toMatch(/font-mono/);
    expect(within(conceptsSection).getByText('softmax-saturation')).toBeInTheDocument();
    expect(within(conceptsSection).getByText('variance-preservation')).toBeInTheDocument();

    // Counter-Perspectives with Oak Brown (--oak / #9A6338) left-border accent
    const counterSection = screen.getByRole('region', { name: /Counter-perspectives/i });
    const counterItem = within(counterSection).getByText(
      'For small d_k, additive and unscaled dot-product attention perform similarly.',
    );
    expect(counterItem).toBeInTheDocument();
    const accentedEl = counterItem.closest('li') as HTMLElement;
    expect(accentedEl.style.borderLeftColor).toBe('var(--oak)');
    expect(
      within(counterSection).getByText(
        'Quadratic O(n^2) memory remains a bottleneck on ultra-long documents.',
      ),
    ).toBeInTheDocument();

    // Metrics micro-chip starts collapsed and expands on click
    const metricsToggle = screen.getByRole('button', { name: /Metrics/i });
    expect(metricsToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(metricsToggle);
    expect(screen.getByText('18.4s')).toBeInTheDocument();
    expect(screen.getByText('7.3 tok/s')).toBeInTheDocument();
    expect(screen.getByText('5.75 GB')).toBeInTheDocument();
    expect(screen.getByText('Repaired JSON')).toBeInTheDocument();
  });

  it('renders calm "None extracted" fallbacks when any Pass 3 output array is empty', () => {
    const emptyMessage: AssistantPass3Message = {
      ...SAMPLE_PASS3_MESSAGE,
      id: 'm_p3_empty',
      output: {
        research_nuggets: [],
        open_questions: [],
        linked_concepts: [],
        counter_perspectives: [],
      },
    };

    render(<Pass3Card message={emptyMessage} />);
    expect(screen.getAllByText('None extracted')).toHaveLength(4);
  });
});
