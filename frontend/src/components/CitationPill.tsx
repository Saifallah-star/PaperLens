import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Citation } from '../types/paperlens';
import { formatCitationLabel } from '../utils/citation';

export { formatCitationLabel };

export interface CitationPillProps {
  citation: Citation;
}

export function CitationPill({ citation }: CitationPillProps) {
  const label = formatCitationLabel(citation);

  if (citation.verified) {
    return (
      <span
        className="inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium"
        style={{
          backgroundColor: 'var(--forest-tint)',
          borderColor: 'var(--forest)',
          color: 'var(--forest-text)',
        }}
        title="Quote verified verbatim in the attached PDF"
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium"
      style={{
        backgroundColor: 'var(--amber-tint)',
        borderColor: 'var(--amber)',
        color: 'var(--amber-text)',
      }}
      title="Quote could not be verified verbatim in the attached PDF"
    >
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}
