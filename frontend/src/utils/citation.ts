import type { Citation } from '../types/paperlens';

export function formatCitationLabel(citation: Citation): string {
  if (!citation.verified) {
    return 'Unverified';
  }
  const parts: string[] = ['Verified'];
  if (citation.page !== null && citation.page !== undefined) {
    parts.push(`p.${citation.page}`);
  }
  if (
    citation.section !== null &&
    citation.section !== undefined &&
    citation.section.trim() !== ''
  ) {
    parts.push(citation.section.trim());
  }
  return parts.join(' · ');
}
