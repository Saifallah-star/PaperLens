function normalizeNewlines(value: string): string {
  return value.replace(/\r\n/g, '\n');
}

function hasLineSequence(existingLines: readonly string[], candidateLines: readonly string[]): boolean {
  if (candidateLines.length === 0 || candidateLines.length > existingLines.length) {
    return false;
  }

  for (let start = 0; start <= existingLines.length - candidateLines.length; start += 1) {
    let matched = true;
    for (let offset = 0; offset < candidateLines.length; offset += 1) {
      if (existingLines[start + offset] !== candidateLines[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }

  return false;
}

/**
 * Formats pinned notes as `- <note text>` bullet lines and merges them
 * non-destructively into the Pass 3 verified_student_notes draft:
 * - Populates immediately when `currentDraft` is empty or whitespace-only.
 * - Appends only non-duplicate bullet lines separated by a blank line when
 *   unsaved edits already exist.
 */
export function mergePinnedNotesIntoDraft(
  currentDraft: string,
  noteTexts: readonly string[],
): string {
  const seenIncoming = new Set<string>();
  const formattedBullets: string[] = [];

  for (const rawNote of noteTexts) {
    const trimmed = normalizeNewlines(rawNote).trim();
    if (!trimmed) continue;
    const bullet = `- ${trimmed}`;
    if (seenIncoming.has(bullet)) continue;
    seenIncoming.add(bullet);
    formattedBullets.push(bullet);
  }

  if (formattedBullets.length === 0) {
    return currentDraft;
  }

  if (currentDraft.trim().length === 0) {
    return formattedBullets.join('\n');
  }

  const normalizedDraft = normalizeNewlines(currentDraft);
  const existingTrimmedLines = normalizedDraft.split('\n').map((line) => line.trim());

  const additions = formattedBullets.filter((bullet) => {
    const bulletTrimmedLines = bullet.split('\n').map((line) => line.trim());
    return !hasLineSequence(existingTrimmedLines, bulletTrimmedLines);
  });

  if (additions.length === 0) {
    return currentDraft;
  }

  const trimmedTailDraft = normalizedDraft.replace(/\s+$/, '');
  return `${trimmedTailDraft}\n\n${additions.join('\n')}`;
}
