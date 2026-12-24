import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Citation } from '../types/paperlens';

export interface CitationPillProps {
  citation: Citation;
}

export function formatCitationLabel(citation: Citation): string {
  if (!citation.verified) {
    return 'Unverified';
  }
  const parts: string[] = ['Verified'];
  if (citation.page !== null && citation.page !== undefined) {
    parts.push(`p.${citation.page}`);
  }
  if (citation.section !== null && citation.section !== undefined && citation.section.trim() !== '') {
    parts.push(citation.section.trim());
  }
  return parts.join(' · ');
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
          color: 'var(--forest)',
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
        color: 'var(--amber)',
      }}
      title="Quote could not be verified verbatim in the attached PDF"
    >
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}
