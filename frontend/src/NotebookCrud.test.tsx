import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  LIVE_WORKSPACE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  createEmptyNotebook,
} from './utils/storage';

function seedLiveWorkspace(
  chats: ReturnType<typeof createEmptyNotebook>[],
  activeChatId: string,
) {
  window.localStorage.setItem(
    LIVE_WORKSPACE_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      activeChatId,
      paperMetadataCache: {},
      chats,
    }),
  );
}

describe('Study Notebook CRUD, search, grouping, inline rename & confirmed deletion', () => {
  it('groups notebooks into Today and Earlier, creates new notebooks, filters by title/filename/paperId, and persists across reload', async () => {
    const user = userEvent.setup();
    const todayIso = new Date().toISOString();
    const earlierDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

    const nbToday = {
      ...createEmptyNotebook(todayIso),
      id: 'nb_today',
      title: 'Attention Reading Notes',
      hasCustomTitle: true,
      paperId: 'attention_is_all_you_need',
      filename: 'Attention Is All You Need.pdf',
      currentPass: 2 as const,
      updatedAt: todayIso,
    };
    const nbEarlier = {
      ...createEmptyNotebook(earlierDate),
      id: 'nb_earlier',
      title: 'Residual Networks',
      hasCustomTitle: true,
      paperId: 'resnet_he_2015',
      filename: 'Deep_Residual_Learning.pdf',
      currentPass: 1 as const,
      updatedAt: earlierDate,
    };

    seedLiveWorkspace([nbToday, nbEarlier], nbToday.id);

    const fetchMock = vi.fn<typeof fetch>();
    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    expect(within(nav).getByText('Today')).toBeInTheDocument();
    expect(within(nav).getByText('Earlier')).toBeInTheDocument();
    expect(within(nav).getByText('attention_is_all_you_need')).toBeInTheDocument();
    expect(within(nav).getByText('P2')).toBeInTheDocument();
    expect(within(nav).getByText('resnet_he_2015')).toBeInTheDocument();
    expect(within(nav).getByText('P1')).toBeInTheDocument();

    // Filter by paperId
    const searchInput = screen.getByRole('searchbox', { name: /Search notebooks/i });
    await user.type(searchInput, 'resnet_he');
    expect(within(nav).getByText('Residual Networks')).toBeInTheDocument();
    expect(within(nav).queryByText('Attention Reading Notes')).not.toBeInTheDocument();

    // Filter by filename
    await user.clear(searchInput);
    await user.type(searchInput, 'All You Need');
    expect(within(nav).getByText('Attention Reading Notes')).toBeInTheDocument();
    expect(within(nav).queryByText('Residual Networks')).not.toBeInTheDocument();

    // No match state
    await user.clear(searchInput);
    await user.type(searchInput, 'nonexistent_xyz');
    expect(within(nav).getByText(/No notebooks match/i)).toBeInTheDocument();

    // Clear search and create a new notebook
    await user.clear(searchInput);
    await user.click(screen.getByRole('button', { name: /New Study Notebook/i }));

    expect(screen.getByRole('heading', { name: /New Study Notebook/i })).toBeInTheDocument();

    // Verify persistence across unmount/remount
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    expect(screen.getByRole('heading', { name: /New Study Notebook/i })).toBeInTheDocument();
    const navAfter = screen.getByRole('navigation', { name: /Study notebooks/i });
    expect(within(navAfter).getByText('Attention Reading Notes')).toBeInTheDocument();
    expect(within(navAfter).getByText('Residual Networks')).toBeInTheDocument();
  });

  it('supports inline rename in both Sidebar and TopHeaderBar, sets hasCustomTitle, trims whitespace, and reverts empty renames', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();

    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    // Rename from TopHeaderBar
    await user.click(screen.getByRole('button', { name: /Rename notebook/i }));
    const headerInput = screen.getByRole('textbox', { name: /Edit notebook title/i });
    await user.clear(headerInput);
    await user.type(headerInput, '   CS224N Transformer Review   {Enter}');

    expect(
      screen.getByRole('heading', { name: 'CS224N Transformer Review' }),
    ).toBeInTheDocument();

    // Empty rename in header reverts cleanly
    await user.click(screen.getByRole('button', { name: /Rename notebook/i }));
    const headerInputAgain = screen.getByRole('textbox', { name: /Edit notebook title/i });
    await user.clear(headerInputAgain);
    await user.type(headerInputAgain, '   {Enter}');
    expect(
      screen.getByRole('heading', { name: 'CS224N Transformer Review' }),
    ).toBeInTheDocument();

    // Rename from Sidebar inline action
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    await user.click(
      within(nav).getByRole('button', { name: /Rename CS224N Transformer Review/i }),
    );
    const sidebarInput = within(nav).getByRole('textbox', { name: /Rename notebook title/i });
    await user.clear(sidebarInput);
    await user.type(sidebarInput, 'Updated From Sidebar{Enter}');

    expect(screen.getByRole('heading', { name: 'Updated From Sidebar' })).toBeInTheDocument();

    // Verify hasCustomTitle persisted to localStorage
    const saved = JSON.parse(window.localStorage.getItem(LIVE_WORKSPACE_STORAGE_KEY) || '{}');
    expect(saved.chats[0].title).toBe('Updated From Sidebar');
    expect(saved.chats[0].hasCustomTitle).toBe(true);

    // Reload and verify renamed title survives
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    expect(screen.getByRole('heading', { name: 'Updated From Sidebar' })).toBeInTheDocument();
  });

  it('requires modal confirmation to delete notebooks, restores focus on cancel, falls back to next recent or creates fresh empty notebook', async () => {
    const user = userEvent.setup();
    const older = {
      ...createEmptyNotebook('2026-04-08T10:00:00.000Z'),
      id: 'nb_older',
      title: 'Older Notebook',
      hasCustomTitle: true,
      updatedAt: '2026-04-08T10:00:00.000Z',
    };
    const newer = {
      ...createEmptyNotebook('2026-04-10T10:00:00.000Z'),
      id: 'nb_newer',
      title: 'Newer Notebook',
      hasCustomTitle: true,
      updatedAt: '2026-04-10T10:00:00.000Z',
    };
    seedLiveWorkspace([newer, older], newer.id);

    const fetchMock = vi.fn<typeof fetch>();
    const { unmount } = render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    const deleteNewerBtn = within(nav).getByRole('button', { name: /Delete Newer Notebook/i });
    await user.click(deleteNewerBtn);

    const dialog = screen.getByRole('dialog', { name: /Delete Study Notebook/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Escape cancels and restores focus to triggering button
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleteNewerBtn).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Newer Notebook' })).toBeInTheDocument();

    // Open again and confirm deletion -> falls back to Older Notebook
    await user.click(deleteNewerBtn);
    const confirmDialog = screen.getByRole('dialog', { name: /Delete Study Notebook/i });
    await user.click(within(confirmDialog).getByRole('button', { name: /^Delete Notebook$/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Older Notebook' })).toBeInTheDocument();
    expect(within(nav).queryByText('Newer Notebook')).not.toBeInTheDocument();

    // Delete the last remaining notebook -> creates a fresh "New Study Notebook"
    await user.click(within(nav).getByRole('button', { name: /Delete Older Notebook/i }));
    const confirmLast = screen.getByRole('dialog', { name: /Delete Study Notebook/i });
    await user.click(within(confirmLast).getByRole('button', { name: /^Delete Notebook$/i }));

    expect(screen.getByRole('heading', { name: 'New Study Notebook' })).toBeInTheDocument();
    expect(within(nav).queryByText('Older Notebook')).not.toBeInTheDocument();

    // Verify persisted state after reload
    unmount();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);
    expect(screen.getByRole('heading', { name: 'New Study Notebook' })).toBeInTheDocument();
  });

  it('exposes a persistent touch-accessible sidebar action menu trigger for rename and delete', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();
    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    const actionsTrigger = within(nav).getByRole('button', {
      name: /More actions for New Study Notebook/i,
    });
    expect(actionsTrigger).toBeInTheDocument();

    await user.click(actionsTrigger);
    const menu = within(nav).getByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: /Rename/i }));

    const renameInput = within(nav).getByRole('textbox', { name: /Rename notebook title/i });
    await user.clear(renameInput);
    await user.type(renameInput, 'Renamed Via Touch Menu{Enter}');
    expect(screen.getByRole('heading', { name: 'Renamed Via Touch Menu' })).toBeInTheDocument();
  });

  it('disables deleting the notebook that currently owns an in-flight upload request', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        baseUrl: 'https://live.ngrok-free.dev',
        demoMode: false,
        autoPinAccurateAnswers: true,
        recentLogs: [],
      }),
    );

    let resolveUpload!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            model: 'Qwen/Qwen2.5-7B-Instruct',
            adapter: 'qwen7b-paperlens-v1',
            gpu: 'Tesla T4',
            vram_allocated_gb: 5.33,
            cached_papers: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.endsWith('/papers')) {
        return new Response(JSON.stringify({ papers: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/upload')) {
        return new Promise<Response>((resolve) => {
          resolveUpload = resolve;
        });
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    });

    render(<App fetchImpl={fetchMock} demoDelayMs={0} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Backend status: Connected/i })).toBeInTheDocument();
    });

    const fileInput = screen.getByLabelText(/Upload PDF file/i);
    const pdf = new File(['%PDF-1.4 content'], 'attention.pdf', { type: 'application/pdf' });
    await user.upload(fileInput, pdf);

    // While upload is in flight, deleting the active notebook must be disabled
    const nav = screen.getByRole('navigation', { name: /Study notebooks/i });
    const deleteBtn = within(nav).getByRole('button', { name: /Delete New Study Notebook/i });
    expect(deleteBtn).toBeDisabled();

    // Resolve upload cleanly
    resolveUpload(
      new Response(
        JSON.stringify({
          paper_id: 'attention',
          filename: 'attention.pdf',
          num_chunks: 10,
          sections: ['Abstract'],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'attention.pdf' })).toBeInTheDocument();
    });
  });
});
