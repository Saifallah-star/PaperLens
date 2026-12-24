import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type {
  AssistantPass2GradeMessage,
  AssistantPass2QuestionMessage,
  InferenceMetrics,
} from '../types/paperlens';
import { Pass2GradeCard } from './Pass2GradeCard';
import { Pass2QuestionCard } from './Pass2QuestionCard';

const BASE_METRICS: InferenceMetrics = {
  first_pass_valid: true,
  post_retry_valid: true,
  latency_sec: 8.4,
  tokens_per_sec: 7.1,
  peak_vram_gb: 5.62,
};

function makeQuestionMessage(
  overrides: Partial<AssistantPass2QuestionMessage> = {},
): AssistantPass2QuestionMessage {
  return {
    id: 'a_p2q_1',
    createdAt: '2026-04-10T10:00:00.000Z',
    kind: 'assistant_pass2_question',
    sectionQuery: '3.2.1',
    sectionMatched: '3.2.1 Scaled Dot-Product Attention',
    pages: [4],
    output: {
      question: 'Why do the authors scale dot products by 1/sqrt(d_k)?',
      difficulty_level: 'medium',
    },
    metrics: BASE_METRICS,
    ...overrides,
  };
}

function makeGradeMessage(
  overrides: Partial<AssistantPass2GradeMessage> = {},
): AssistantPass2GradeMessage {
  return {
    id: 'a_p2g_1',
    createdAt: '2026-04-10T10:05:00.000Z',
    kind: 'assistant_pass2_grade',
    question: 'Why do the authors scale dot products by 1/sqrt(d_k)?',
    sectionQuery: '3.2.1',
    sectionMatched: '3.2.1 Scaled Dot-Product Attention',
    studentAnswer:
      'Dividing by sqrt(d_k) keeps dot-product variance near 1 so softmax does not saturate into tiny gradients.',
    output: {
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
    },
    metrics: BASE_METRICS,
    ...overrides,
  };
}

describe('Pass2QuestionCard', () => {
  it('renders matched section, single page (p. X), difficulty badge, tutor question, and collapsible metrics', async () => {
    const user = userEvent.setup();
    render(<Pass2QuestionCard message={makeQuestionMessage({ pages: [4] })} />);

    expect(screen.getByText('3.2.1 Scaled Dot-Product Attention')).toBeInTheDocument();
    expect(screen.getByText('p. 4')).toBeInTheDocument();
    expect(screen.getByText(/medium/i)).toBeInTheDocument();
    expect(
      screen.getByText('Why do the authors scale dot products by 1/sqrt(d_k)?'),
    ).toBeInTheDocument();

    const metricsBtn = screen.getByRole('button', { name: /Metrics/i });
    expect(metricsBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(metricsBtn);
    expect(screen.getByText('8.4s')).toBeInTheDocument();
    expect(screen.getByText('1st-pass JSON')).toBeInTheDocument();
  });

  it('sorts multiple pages ascending as pp. X, Y and omits page chip when pages array is empty', () => {
    const { rerender } = render(
      <Pass2QuestionCard
        message={makeQuestionMessage({
          pages: [6, 4, 5, 4],
          output: { question: 'Multi-page question?', difficulty_level: 'hard' },
        })}
      />,
    );

    expect(screen.getByText('pp. 4, 5, 6')).toBeInTheDocument();
    expect(screen.getByText(/hard/i)).toBeInTheDocument();

    rerender(
      <Pass2QuestionCard
        message={makeQuestionMessage({
          pages: [],
          output: { question: 'No page metadata question?', difficulty_level: 'easy' },
        })}
      />,
    );

    expect(screen.queryByText(/^pp?\.\s*\d/)).not.toBeInTheDocument();
    expect(screen.getByText(/easy/i)).toBeInTheDocument();
  });
});

describe('Pass2GradeCard', () => {
  it('renders Accurate (>= 70, not distorted) with forest bar, empty missing_points placeholder, citation pill, and pin toggle', async () => {
    const user = userEvent.setup();
    const onTogglePin = vi.fn();
    const msg = makeGradeMessage();

    const { rerender } = render(
      <Pass2GradeCard message={msg} isPinned={false} onTogglePin={onTogglePin} />,
    );

    expect(screen.getByText('88 / 100')).toBeInTheDocument();
    expect(screen.getByText('Accurate')).toBeInTheDocument();

    const bar = screen.getByRole('progressbar', { name: /Accuracy score/i });
    expect(bar).toHaveAttribute('aria-valuenow', '88');

    expect(screen.getByText('No major omissions flagged')).toBeInTheDocument();
    expect(
      screen.getByText(/To counteract this effect, we scale the dot products by 1\/sqrt\(dk\)\./i),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Verified · p.4 · 3.2.1 Scaled Dot-Product Attention'),
    ).toBeInTheDocument();

    const pinBtn = screen.getByRole('button', { name: /Pin to Pass 3 Notes/i });
    expect(pinBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(pinBtn);
    expect(onTogglePin).toHaveBeenCalledWith('a_p2g_1');

    rerender(<Pass2GradeCard message={msg} isPinned={true} onTogglePin={onTogglePin} />);
    const pinnedBtn = screen.getByRole('button', { name: /Pinned ✓/i });
    expect(pinnedBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders Partially Accurate (60-69), Incomplete (< 60), and Distortion Detected (is_distorted === true, muted pin with caution tooltip)', async () => {
    const user = userEvent.setup();
    const onTogglePin = vi.fn();

    const { rerender } = render(
      <Pass2GradeCard
        message={makeGradeMessage({
          output: {
            accuracy_score: 64,
            is_distorted: false,
            missing_points: ['Mention vanishing softmax gradients at high d_k.'],
            verbatim_evidence: 'The dot products grow large in magnitude.',
            citation: { verified: true, page: 4, section: '3.2.1' },
          },
        })}
        isPinned={false}
        onTogglePin={onTogglePin}
      />,
    );

    expect(screen.getByText('64 / 100')).toBeInTheDocument();
    expect(screen.getByText('Partially Accurate')).toBeInTheDocument();
    expect(
      screen.getByText('Mention vanishing softmax gradients at high d_k.'),
    ).toBeInTheDocument();

    rerender(
      <Pass2GradeCard
        message={makeGradeMessage({
          output: {
            accuracy_score: 42,
            is_distorted: false,
            missing_points: ['Missing variance derivation.'],
            verbatim_evidence: 'Unverified excerpt.',
            citation: { verified: false, page: null, section: null },
          },
        })}
        isPinned={false}
        onTogglePin={onTogglePin}
      />,
    );

    expect(screen.getByText('42 / 100')).toBeInTheDocument();
    expect(screen.getByText('Incomplete')).toBeInTheDocument();
    expect(screen.getByText('Unverified')).toBeInTheDocument();

    // Even if accuracy_score is high, is_distorted === true MUST take precedence
    rerender(
      <Pass2GradeCard
        message={makeGradeMessage({
          id: 'a_p2g_distorted',
          output: {
            accuracy_score: 75,
            is_distorted: true,
            missing_points: ['Dot products are divided, not multiplied.'],
            verbatim_evidence: 'We scale the dot products by 1/sqrt(dk).',
            citation: { verified: true, page: 4, section: '3.2.1' },
          },
        })}
        isPinned={false}
        onTogglePin={onTogglePin}
      />,
    );

    expect(screen.getByText('75 / 100')).toBeInTheDocument();
    expect(screen.getByText('Distortion Detected')).toBeInTheDocument();

    const distortedPinBtn = screen.getByRole('button', { name: /Pin to Pass 3 Notes/i });
    expect(distortedPinBtn).toHaveAttribute('title', expect.stringMatching(/caution|distortion/i));
    await user.click(distortedPinBtn);
    expect(onTogglePin).toHaveBeenCalledWith('a_p2g_distorted');
  });
});
