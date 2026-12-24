import type { StudyNotebook, SystemNoticeMessage } from '../types/paperlens';
import { createId } from './id';
import { createEmptyNotebook } from './storage';

export const MAX_PDF_FILE_SIZE_BYTES = 50 * 1024 * 1024;

export interface PaperAttachmentInput {
  paperId: string;
  filename: string;
  numChunks: number | null;
  sections: string[];
}

export interface GroupedNotebooks {
  today: StudyNotebook[];
  earlier: StudyNotebook[];
}

export function validatePdfFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return `"${file.name}" is not a PDF file. Please select a .pdf research paper.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty (0 bytes). Choose a readable PDF file.`;
  }
  if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 50 MB maximum PDF upload limit. Choose a smaller PDF file.`;
  }
  return null;
}

async function readLeadingBytes(file: File, byteCount: number): Promise<string> {
  const slice = file.slice(0, byteCount);
  if (typeof slice.arrayBuffer === 'function') {
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  }
  if (typeof slice.text === 'function') {
    return slice.text();
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          const bytes = new Uint8Array(reader.result);
          resolve(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
        } else {
          resolve(typeof reader.result === 'string' ? reader.result : '');
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error('Unable to read file header.'));
      reader.readAsArrayBuffer(slice);
    });
  }
  return '';
}

export async function validatePdfHeader(file: File): Promise<string | null> {
  try {
    const header = await readLeadingBytes(file, 5);
    if (!header.startsWith('%PDF-')) {
      return `"${file.name}" is not a valid PDF document (missing %PDF- file header).`;
    }
    return null;
  } catch {
    return `Unable to read "${file.name}" to verify its PDF header.`;
  }
}

function isSameLocalDay(iso: string, now: Date): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export function filterAndGroupNotebooks(
  chats: StudyNotebook[],
  query: string,
  now: Date = new Date(),
): GroupedNotebooks {
  const needle = query.trim().toLowerCase();

  const matching = [...chats]
    .filter((chat) => {
      if (!needle) return true;
      const inTitle = chat.title.toLowerCase().includes(needle);
      const inFilename = (chat.filename ?? '').toLowerCase().includes(needle);
      const inPaperId = (chat.paperId ?? '').toLowerCase().includes(needle);
      return inTitle || inFilename || inPaperId;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const today: StudyNotebook[] = [];
  const earlier: StudyNotebook[] = [];

  for (const chat of matching) {
    if (isSameLocalDay(chat.updatedAt, now)) {
      today.push(chat);
    } else {
      earlier.push(chat);
    }
  }

  return { today, earlier };
}

export function getCompletedPassCount(notebook: StudyNotebook): number {
  let startIndex = 0;
  if (notebook.paperContextStartMessageId !== null) {
    const idx = notebook.messages.findIndex((m) => m.id === notebook.paperContextStartMessageId);
    startIndex = idx >= 0 ? idx + 1 : 0;
  }

  let pass1 = false;
  let pass2 = false;
  let pass3 = false;

  for (let i = startIndex; i < notebook.messages.length; i += 1) {
    const kind = notebook.messages[i].kind;
    if (kind === 'assistant_pass1') pass1 = true;
    else if (kind === 'assistant_pass2_grade') pass2 = true;
    else if (kind === 'assistant_pass3') pass3 = true;
  }

  return Number(pass1) + Number(pass2) + Number(pass3);
}

export function formatPaperChipLabel(filename: string, completedPasses: number): string {
  if (completedPasses <= 0) return filename;
  return `${filename} · ${completedPasses} ${completedPasses === 1 ? 'pass' : 'passes'}`;
}

export function applyPaperBinding(
  notebook: StudyNotebook,
  paper: PaperAttachmentInput,
  options: { replaceInPlace?: boolean; noticeId?: string; nowIso?: string } = {},
): StudyNotebook {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const displayTitle = paper.filename || paper.paperId;
  const nextTitle = notebook.hasCustomTitle ? notebook.title : displayTitle;

  if (options.replaceInPlace) {
    const noticeId = options.noticeId ?? createId('notice');
    const notice: SystemNoticeMessage = {
      id: noticeId,
      createdAt: nowIso,
      kind: 'system_notice',
      text: `Switched active paper to ${displayTitle}`,
    };
    return {
      ...notebook,
      title: nextTitle,
      updatedAt: nowIso,
      paperId: paper.paperId,
      filename: displayTitle,
      numChunks: paper.numChunks,
      sections: [...paper.sections],
      pendingQuestion: null,
      paperContextStartMessageId: noticeId,
      messages: [...notebook.messages, notice],
    };
  }

  return {
    ...notebook,
    title: nextTitle,
    updatedAt: nowIso,
    paperId: paper.paperId,
    filename: displayTitle,
    numChunks: paper.numChunks,
    sections: [...paper.sections],
  };
}

export function createNotebookWithPaper(
  paper: PaperAttachmentInput,
  nowIso: string = new Date().toISOString(),
): StudyNotebook {
  const fresh = createEmptyNotebook(nowIso);
  return applyPaperBinding(fresh, paper, { nowIso });
}
