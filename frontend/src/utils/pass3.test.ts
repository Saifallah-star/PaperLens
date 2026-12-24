import { describe, expect, it } from 'vitest';
import { mergePinnedNotesIntoDraft } from './pass3';

describe('mergePinnedNotesIntoDraft', () => {
  it('populates immediately with "- <note>" bullet lines when draft is empty or whitespace', () => {
    expect(
      mergePinnedNotesIntoDraft('', [
        'Scaling by 1/sqrt(d_k) prevents softmax gradient saturation.',
        'Multi-head attention attends to multiple representation subspaces.',
      ]),
    ).toBe(
      '- Scaling by 1/sqrt(d_k) prevents softmax gradient saturation.\n' +
        '- Multi-head attention attends to multiple representation subspaces.',
    );

    expect(mergePinnedNotesIntoDraft('   \n\t  ', ['  First note  '])).toBe('- First note');
  });

  it('appends non-duplicate lines separated by a blank line when unsaved edits already exist', () => {
    const existing = 'My own synthesis intro paragraph.';
    const merged = mergePinnedNotesIntoDraft(existing, [
      'Dividing by sqrt(d_k) stabilizes dot-product variance.',
      'Positional encodings inject sequence order.',
    ]);

    expect(merged).toBe(
      'My own synthesis intro paragraph.\n\n' +
        '- Dividing by sqrt(d_k) stabilizes dot-product variance.\n' +
        '- Positional encodings inject sequence order.',
    );
  });

  it('skips duplicate lines already in the draft and remains idempotent on repeated merges', () => {
    const first = mergePinnedNotesIntoDraft('Custom draft', ['Note A', 'Note B']);
    expect(first).toBe('Custom draft\n\n- Note A\n- Note B');

    // Repeating with the exact same notes makes no changes
    const second = mergePinnedNotesIntoDraft(first, ['Note A', 'Note B']);
    expect(second).toBe(first);

    // Adding a third note appends only the new non-duplicate bullet after a blank line
    const third = mergePinnedNotesIntoDraft(second, ['Note A', 'Note B', 'Note C']);
    expect(third).toBe('Custom draft\n\n- Note A\n- Note B\n\n- Note C');
  });

  it('deduplicates incoming notes, ignores blank notes, and handles multi-line notes cleanly', () => {
    expect(
      mergePinnedNotesIntoDraft('', ['  ', 'Note A', 'Note A', 'Line 1\nLine 2']),
    ).toBe('- Note A\n- Line 1\nLine 2');

    // Repeating with the multi-line note does not duplicate it
    const existing = '- Note A\n- Line 1\nLine 2';
    expect(mergePinnedNotesIntoDraft(existing, ['Line 1\nLine 2', 'Note B'])).toBe(
      '- Note A\n- Line 1\nLine 2\n\n- Note B',
    );

    // No valid incoming notes returns existing draft unchanged
    expect(mergePinnedNotesIntoDraft('Existing text', ['', '   '])).toBe('Existing text');
  });
});
