import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyNotebook } from '../types/paperlens';
import { createEmptyNotebook } from '../utils/storage';
import { ExportDropdown } from './ExportDropdown';

interface CapturedDownload {
  filename: string;
  mimeType: string;
  content: string;
}

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function installDownloadCapture() {
  const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

  const blobsByUrl = new Map<string, Blob>();
  let urlCounter = 0;

  const createObjectUrlMock = vi.fn((blob: Blob) => {
    const url = `blob:export-test-${++urlCounter}`;
    blobsByUrl.set(url, blob);
    return url;
  });
  const revokeObjectUrlMock = vi.fn();

  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: createObjectUrlMock,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: revokeObjectUrlMock,
  });

  const downloads: CapturedDownload[] = [];
  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      const blob = blobsByUrl.get(this.href);
      if (blob) {
        const entry: CapturedDownload = {
          filename: this.download,
          mimeType: blob.type,
          content: '',
        };
        downloads.push(entry);
        void readBlobText(blob).then((text) => {
          entry.content = text;
        });
      }
    });

  return {
    downloads,
    blobsByUrl,
    createObjectUrlMock,
    revokeObjectUrlMock,
    restore() {
      clickSpy.mockRestore();
      if (originalCreate) {
        Object.defineProperty(URL, 'createObjectURL', originalCreate);
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (originalRevoke) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    },
  };
}

function makeNotebook(overrides: Partial<StudyNotebook> = {}): StudyNotebook {
  return {
    ...createEmptyNotebook('2026-04-10T10:00:00.000Z'),
    id: 'nb_dd_1',
    title: 'Attention Is All You Need.pdf',
    ...overrides,
  };
}

describe('ExportDropdown', () => {
  let capture: ReturnType<typeof installDownloadCapture>;

  beforeEach(() => {
    capture = installDownloadCapture();
  });

  afterEach(() => {
    capture.restore();
  });

  it('disables trigger with "Nothing to export yet" tooltip on a completely empty notebook', () => {
    const empty = makeNotebook({
      title: 'New Study Notebook',
      paperId: null,
      filename: null,
      messages: [],
      pinnedNotes: [],
    });

    render(<ExportDropdown notebook={empty} />);

    const trigger = screen.getByRole('button', { name: /Export/i });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAttribute('title', 'Nothing to export yet');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens menu, supports Escape and outside-click dismissal, and downloads .md and .json files', async () => {
    const user = userEvent.setup();
    const notebook = makeNotebook({
      paperId: 'attention_is_all_you_need',
      filename: 'Attention Is All You Need.pdf',
      numChunks: 50,
      pinnedNotes: [
        {
          id: 'note_1',
          text: 'Scaling by 1/sqrt(d_k) prevents softmax saturation.',
          createdAt: '2026-04-10T10:05:00.000Z',
        },
      ],
    });

    render(
      <div>
        <ExportDropdown notebook={notebook} />
        <button type="button">Outside target</button>
      </div>,
    );

    const trigger = screen.getByRole('button', { name: /Export/i });
    expect(trigger).toBeEnabled();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // Open and dismiss with Escape -> restores focus to trigger
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // Open and dismiss with outside click
    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Outside target' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Export Markdown (.md)
    await user.click(trigger);
    await user.click(screen.getByRole('menuitem', { name: /Export Markdown \(\.md\)/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    expect(capture.downloads).toHaveLength(1);
    expect(capture.downloads[0].filename).toBe('attention-is-all-you-need.md');
    expect(capture.downloads[0].mimeType).toBe('text/markdown;charset=utf-8');
    const mdContent = await readBlobText(capture.blobsByUrl.get('blob:export-test-1')!);
    expect(mdContent).toContain('# Attention Is All You Need.pdf');
    expect(mdContent).toContain('Scaling by 1/sqrt(d_k) prevents softmax saturation.');

    // Export JSON (.json)
    await user.click(trigger);
    await user.click(screen.getByRole('menuitem', { name: /Export JSON \(\.json\)/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    expect(capture.downloads).toHaveLength(2);
    expect(capture.downloads[1].filename).toBe('attention-is-all-you-need.json');
    expect(capture.downloads[1].mimeType).toBe('application/json;charset=utf-8');
    const jsonContent = await readBlobText(capture.blobsByUrl.get('blob:export-test-2')!);
    const parsed = JSON.parse(jsonContent);
    expect(parsed.exportVersion).toBe(1);
    expect(parsed.notebook.id).toBe('nb_dd_1');
  });
});
