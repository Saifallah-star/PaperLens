import type { Pass2GradeOutput } from '../types/paperlens';

export type Pass2GradeState = 'distorted' | 'accurate' | 'partial' | 'incomplete';

export interface Pass2GradeVerdict {
  state: Pass2GradeState;
  label: string;
  colorVar: string;
  textColorVar: string;
  tintVar: string;
  autoPinEligible: boolean;
  pinMuted: boolean;
}

export function formatPagesLabel(pages: number[]): string | null {
  const uniqueSorted = Array.from(
    new Set(pages.filter((page) => typeof page === 'number' && Number.isFinite(page))),
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) {
    return null;
  }
  if (uniqueSorted.length === 1) {
    return `p. ${uniqueSorted[0]}`;
  }
  return `pp. ${uniqueSorted.join(', ')}`;
}

export function getPass2GradeVerdict(
  output: Pick<Pass2GradeOutput, 'accuracy_score' | 'is_distorted'>,
): Pass2GradeVerdict {
  if (output.is_distorted) {
    return {
      state: 'distorted',
      label: 'Distortion Detected',
      colorVar: 'var(--rust)',
      textColorVar: 'var(--rust-text)',
      tintVar: 'var(--rust-tint)',
      autoPinEligible: false,
      pinMuted: true,
    };
  }

  if (output.accuracy_score >= 70) {
    return {
      state: 'accurate',
      label: 'Accurate',
      colorVar: 'var(--forest)',
      textColorVar: 'var(--forest-text)',
      tintVar: 'var(--forest-tint)',
      autoPinEligible: true,
      pinMuted: false,
    };
  }

  if (output.accuracy_score >= 60) {
    return {
      state: 'partial',
      label: 'Partially Accurate',
      colorVar: 'var(--amber)',
      textColorVar: 'var(--amber-text)',
      tintVar: 'var(--amber-tint)',
      autoPinEligible: false,
      pinMuted: false,
    };
  }

  return {
    state: 'incomplete',
    label: 'Incomplete',
    colorVar: 'var(--rust)',
    textColorVar: 'var(--rust-text)',
    tintVar: 'var(--rust-tint)',
    autoPinEligible: false,
    pinMuted: false,
  };
}

export function clampAccuracyScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}
