import { formatCitationLabel } from './citation';
import type {
  AssistantPass1Message,
  AssistantPass2GradeMessage,
  AssistantPass2QuestionMessage,
  AssistantPass3Message,
  Citation,
  FiveCsDraft,
  StudyNotebook,
  SystemNoticeMessage,
} from '../types/paperlens';
import { formatPagesLabel, getPass2GradeVerdict } from './pass2';

export interface NotebookJsonExportEnvelope {
  exportVersion: 1;
  exportedAt: string;
  notebook: StudyNotebook;
}

const DEFAULT_EXPORT_SLUG = 'paperlens-notebook';

const FIVE_CS_LABELS: ReadonlyArray<{ key: keyof FiveCsDraft; label: string }> = [
  { key: 'category', label: 'Category' },
  { key: 'context', label: 'Context' },
  { key: 'correctness', label: 'Correctness' },
  { key: 'contributions', label: 'Contributions' },
  { key: 'clarity', label: 'Clarity' },
];

export function isNotebookExportable(notebook: StudyNotebook): boolean {
  return (
    notebook.paperId !== null ||
    notebook.messages.length > 0 ||
    notebook.pinnedNotes.length > 0
  );
}

export function sanitizeExportSlug(title: string): string {
  const withoutPdfExt = title.trim().replace(/\.pdf$/i, '');
  const normalized = withoutPdfExt
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || DEFAULT_EXPORT_SLUG;
}

function escapeHtmlTags(text: string): string {
  return text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sanitizeMarkdownText(text: string): string {
  return escapeHtmlTags(text.replace(/\r\n?/g, '\n')).replace(/`/g, '\\`');
}

function sanitizeMarkdownInline(text: string): string {
  return sanitizeMarkdownText(text).replace(/\n+/g, ' ').trim();
}

function formatMarkdownCodeSpan(text: string): string {
  const cleaned = escapeHtmlTags(text.replace(/\r?\n+/g, ' ').trim());
  const backtickRuns = cleaned.match(/`+/g);
  if (!backtickRuns) {
    return `\`${cleaned}\``;
  }
  const maxRun = backtickRuns.reduce((max, run) => Math.max(max, run.length), 0);
  const fence = '`'.repeat(maxRun + 1);
  const needsPadding =
    cleaned.startsWith('`') ||
    cleaned.endsWith('`') ||
    cleaned.startsWith(' ') ||
    cleaned.endsWith(' ');
  return needsPadding ? `${fence} ${cleaned} ${fence}` : `${fence}${cleaned}${fence}`;
}

function formatBlockquoteWithCitation(
  quote: string,
  citation: Citation,
  indent = '',
): string {
  const trimmedQuote = quote.trim();
  const quoteLines = trimmedQuote
    ? sanitizeMarkdownText(trimmedQuote).split('\n')
    : ['(No verbatim quote provided)'];
  const formattedQuote = quoteLines.map((line) => `${indent}> ${line}`).join('\n');
  const citationTag = `[${sanitizeMarkdownInline(formatCitationLabel(citation))}]`;
  return `${formattedQuote}\n${indent}> — ${citationTag}`;
}

function formatPass1Run(message: AssistantPass1Message, subHeadingPrefix: string): string {
  const { output } = message;
  const parts: string[] = [];

  parts.push(`${subHeadingPrefix} Prerequisites`);
  if (output.prerequisites.length > 0) {
    parts.push(output.prerequisites.map((item) => `- ${sanitizeMarkdownInline(item)}`).join('\n'));
  } else {
    parts.push('*None extracted*');
  }

  parts.push(`${subHeadingPrefix} Key Claims & Verbatim Evidence`);
  if (output.claims_with_quotes.length > 0) {
    const claims = output.claims_with_quotes.map((entry, idx) => {
      const blockquote = formatBlockquoteWithCitation(entry.verbatim_quote, entry.citation, '   ');
      return `${idx + 1}. ${sanitizeMarkdownInline(entry.claim)}\n\n${blockquote}`;
    });
    parts.push(claims.join('\n\n'));
  } else {
    parts.push('*None extracted*');
  }

  parts.push(`${subHeadingPrefix} Assumptions`);
  if (output.assumptions.length > 0) {
    parts.push(output.assumptions.map((item) => `- ${sanitizeMarkdownInline(item)}`).join('\n'));
  } else {
    parts.push('*None extracted*');
  }

  parts.push(`${subHeadingPrefix} Five Cs Draft`);
  const fiveCsLines = FIVE_CS_LABELS.map(({ key, label }) => {
    const value = output.five_cs_draft[key]?.trim();
    return `- **${label}:** ${value ? sanitizeMarkdownInline(value) : '*None extracted*'}`;
  });
  parts.push(fiveCsLines.join('\n'));

  return parts.join('\n\n');
}

interface Pass2ExportItem {
  questionMsg?: AssistantPass2QuestionMessage;
  gradeMsg?: AssistantPass2GradeMessage;
}

function pairPass2Messages(notebook: StudyNotebook): Pass2ExportItem[] {
  const items: Pass2ExportItem[] = [];
  let minMatchIndex = 0;

  for (const msg of notebook.messages) {
    if (msg.kind === 'system_notice') {
      minMatchIndex = items.length;
    } else if (msg.kind === 'assistant_pass2_question') {
      items.push({ questionMsg: msg });
    } else if (msg.kind === 'assistant_pass2_grade') {
      let matchedIndex = -1;
      for (let i = items.length - 1; i >= minMatchIndex; i -= 1) {
        const candidate = items[i];
        if (
          candidate.questionMsg &&
          !candidate.gradeMsg &&
          candidate.questionMsg.output.question === msg.question
        ) {
          matchedIndex = i;
          break;
        }
      }

      if (matchedIndex >= 0) {
        items[matchedIndex].gradeMsg = msg;
      } else {
        items.push({ gradeMsg: msg });
      }
    }
  }

  return items;
}

function formatPass2Item(item: Pass2ExportItem, index: number): string {
  const { questionMsg, gradeMsg } = item;
  const parts: string[] = [`### Question ${index + 1}`];

  const section = sanitizeMarkdownInline(
    questionMsg?.sectionMatched ||
      gradeMsg?.sectionMatched ||
      questionMsg?.sectionQuery ||
      gradeMsg?.sectionQuery ||
      'Unknown section',
  );
  const pagesLabel = questionMsg ? formatPagesLabel(questionMsg.pages) : null;
  const metaLines: string[] = [
    `- **Section:** ${pagesLabel ? `${section} (${pagesLabel})` : section}`,
  ];
  if (questionMsg) {
    metaLines.push(`- **Difficulty:** ${questionMsg.output.difficulty_level}`);
  }
  parts.push(metaLines.join('\n'));

  const questionText = sanitizeMarkdownInline(
    questionMsg?.output.question ?? gradeMsg?.question ?? '',
  );
  parts.push(`**Question:** ${questionText}`);

  if (gradeMsg) {
    const verdict = getPass2GradeVerdict(gradeMsg.output);
    parts.push(`**Your Answer:** ${sanitizeMarkdownInline(gradeMsg.studentAnswer)}`);
    parts.push(`**Score:** ${gradeMsg.output.accuracy_score}/100 — **${verdict.label}**`);

    if (gradeMsg.output.missing_points.length > 0) {
      const missingBullets = gradeMsg.output.missing_points
        .map((point) => `- ${sanitizeMarkdownInline(point)}`)
        .join('\n');
      parts.push(`**Missing Points:**\n${missingBullets}`);
    } else {
      parts.push('**Missing Points:** No major omissions flagged');
    }

    const evidenceBlock = formatBlockquoteWithCitation(
      gradeMsg.output.verbatim_evidence,
      gradeMsg.output.citation,
    );
    parts.push(`**Verbatim Evidence:**\n\n${evidenceBlock}`);
  } else {
    parts.push('*Status: Unanswered / Skipped*');
  }

  return parts.join('\n\n');
}

function formatPass3Run(message: AssistantPass3Message, subHeadingPrefix: string): string {
  const { output } = message;
  const parts: string[] = [];

  parts.push(`${subHeadingPrefix} Research Nuggets`);
  if (output.research_nuggets.length > 0) {
    const nuggets = output.research_nuggets.map((nugget, idx) => {
      const blockquote = formatBlockquoteWithCitation(
        nugget.verbatim_quote,
        nugget.citation,
        '   ',
      );
      return `${idx + 1}. ${sanitizeMarkdownInline(nugget.takeaway)}\n\n${blockquote}`;
    });
    parts.push(nuggets.join('\n\n'));
  } else {
    parts.push('*None extracted*');
  }

  parts.push(`${subHeadingPrefix} Open Questions`);
  if (output.open_questions.length > 0) {
    parts.push(output.open_questions.map((q) => `- ${sanitizeMarkdownInline(q)}`).join('\n'));
  } else {
    parts.push('*None extracted*');
  }

  parts.push(`${subHeadingPrefix} Linked Concepts`);
  if (output.linked_concepts.length > 0) {
    parts.push(output.linked_concepts.map((concept) => formatMarkdownCodeSpan(concept)).join(', '));
  } else {
    parts.push('*None extracted*');
  }

  parts.push(`${subHeadingPrefix} Counter-Perspectives`);
  if (output.counter_perspectives.length > 0) {
    parts.push(
      output.counter_perspectives.map((item) => `- ${sanitizeMarkdownInline(item)}`).join('\n'),
    );
  } else {
    parts.push('*None extracted*');
  }

  return parts.join('\n\n');
}

export function exportNotebookToMarkdown(
  notebook: StudyNotebook,
  exportedAt: string = new Date().toISOString(),
): string {
  const sections: string[] = [];

  // Title & Metadata Header
  const headerMeta: string[] = [`- **Exported:** ${sanitizeMarkdownInline(exportedAt)}`];
  if (notebook.paperId !== null) {
    headerMeta.push(
      `- **Paper:** ${sanitizeMarkdownInline(notebook.filename ?? notebook.paperId)}`,
    );
    headerMeta.push(`- **Paper ID:** ${formatMarkdownCodeSpan(notebook.paperId)}`);
    if (notebook.numChunks !== null) {
      headerMeta.push(`- **Chunks:** ${notebook.numChunks}`);
    }
  }
  sections.push(`# ${sanitizeMarkdownInline(notebook.title)}\n\n${headerMeta.join('\n')}`);

  // Pass 1: Triage & Context
  const pass1Runs = notebook.messages.filter(
    (msg): msg is AssistantPass1Message => msg.kind === 'assistant_pass1',
  );
  if (pass1Runs.length > 0) {
    if (pass1Runs.length === 1) {
      sections.push(`## Pass 1: Triage & Context\n\n${formatPass1Run(pass1Runs[0], '###')}`);
    } else {
      const renderedRuns = pass1Runs.map(
        (run, idx) => `### Run ${idx + 1}\n\n${formatPass1Run(run, '####')}`,
      );
      sections.push(`## Pass 1: Triage & Context\n\n${renderedRuns.join('\n\n')}`);
    }
  }

  // Pass 2: Socratic Deep Read
  const pass2Items = pairPass2Messages(notebook);
  if (pass2Items.length > 0) {
    const renderedItems = pass2Items.map((item, idx) => formatPass2Item(item, idx));
    sections.push(`## Pass 2: Socratic Deep Read\n\n${renderedItems.join('\n\n')}`);
  }

  // Pinned Verified Notes
  if (notebook.pinnedNotes.length > 0) {
    const bullets = notebook.pinnedNotes
      .map((note) => `- ${sanitizeMarkdownInline(note.text)}`)
      .join('\n');
    sections.push(`## Pinned Verified Notes\n\n${bullets}`);
  }

  // Pass 3: Synthesis & Memory
  const pass3Runs = notebook.messages.filter(
    (msg): msg is AssistantPass3Message => msg.kind === 'assistant_pass3',
  );
  if (pass3Runs.length > 0) {
    if (pass3Runs.length === 1) {
      sections.push(`## Pass 3: Synthesis & Memory\n\n${formatPass3Run(pass3Runs[0], '###')}`);
    } else {
      const renderedRuns = pass3Runs.map(
        (run, idx) => `### Run ${idx + 1}\n\n${formatPass3Run(run, '####')}`,
      );
      sections.push(`## Pass 3: Synthesis & Memory\n\n${renderedRuns.join('\n\n')}`);
    }
  }

  // Session Notes (system_notice entries)
  const notices = notebook.messages.filter(
    (msg): msg is SystemNoticeMessage => msg.kind === 'system_notice',
  );
  if (notices.length > 0) {
    const noticeLines = notices
      .map(
        (notice) =>
          `- ${formatMarkdownCodeSpan(notice.createdAt)} — ${sanitizeMarkdownInline(notice.text)}`,
      )
      .join('\n');
    sections.push(`## Session Notes\n\n${noticeLines}`);
  }

  return `${sections.join('\n\n')}\n`;
}

export function exportNotebookToJson(
  notebook: StudyNotebook,
  exportedAt: string = new Date().toISOString(),
): string {
  const envelope: NotebookJsonExportEnvelope = {
    exportVersion: 1,
    exportedAt,
    notebook,
  };
  return JSON.stringify(envelope, null, 2);
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }
}
