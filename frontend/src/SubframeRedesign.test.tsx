import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('Subframe PaperLens UI Redesign — All Screens & Interactive Buttons', () => {
  it('renders clean Screen 04 empty state, opens Study Preferences modal (05) with working toggles & saves, and opens Backend Settings via link', async () => {
    const user = userEvent.setup();
    render(<App fetchImpl={vi.fn<typeof fetch>()} demoDelayMs={0} />);

    // Exact Screen 04 empty state copy & dropzone (no redundant stacked boxes)
    expect(
      screen.getByRole('heading', { name: /Read deeply before you summarize/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Choose PDF/i })).toBeInTheDocument();
    expect(screen.getByText(/Stage 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Stage 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Stage 3/i)).toBeInTheDocument();

    // Open Study Preferences modal (Screen 05) from top header
    const prefsButtons = screen.getAllByRole('button', { name: /Study Preferences/i });
    await user.click(prefsButtons[0]);

    expect(screen.getByRole('dialog', { name: /Study Preferences/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Deep Dive/i }));
    const excerptSwitch = screen.getByRole('switch', {
      name: /Highlight exact paper excerpts/i,
    });
    expect(excerptSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(excerptSwitch);
    expect(excerptSwitch).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByRole('button', { name: /Save Preferences/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Study Preferences/i })).not.toBeInTheDocument();
    });

    const saved = JSON.parse(window.localStorage.getItem('paperlens.studyPrefs.v1') || '{}');
    expect(saved.defaultDepth).toBe('hard');
    expect(saved.highlightExcerpts).toBe(false);
    expect(saved.includeOpposingViewpoints).toBe(true);
  });

  it('supports collapsed 64px rail hover tooltip (01B), expanding sidebar (02), Paper Library modal, Demo Mode, Overview/Q&A/Notes header tabs, and Sources drawer tabs (03)', async () => {
    const user = userEvent.setup();
    render(<App fetchImpl={vi.fn<typeof fetch>()} demoDelayMs={0} />);

    // Collapse sidebar to 64px icon rail (Screen 01 / 01B)
    await user.click(screen.getByRole('button', { name: /Collapse sidebar/i }));
    const expandBtn = screen.getByRole('button', { name: /Open sidebar/i });
    await user.hover(expandBtn);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Open sidebar');

    // Expand back to open sidebar (Screen 02)
    await user.click(expandBtn);
    expect(screen.getByRole('button', { name: /New study chat/i })).toBeInTheDocument();

    // Open Paper Library modal from sidebar
    await user.click(screen.getByRole('button', { name: /^Paper Library$/i }));
    expect(screen.getByRole('dialog', { name: /Paper Library/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Paper Library/i })).not.toBeInTheDocument();

    // Enable Demo Mode from clean empty-state link
    await user.click(screen.getByRole('button', { name: /Try Demo Mode/i }));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Ask PaperLens coach/i })).toBeInTheDocument();
    });

    // Header center segmented switcher (Overview / Guided Q&A / Study Notes)
    expect(screen.getByRole('button', { name: /^Overview$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Guided Q&A$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Study Notes$/i })).toBeInTheDocument();

    // Ask for Overview -> Pass 1 Card with Helpful Background, Collapse excerpt, Five Cs, Suggested next step
    const input = screen.getByRole('textbox', { name: /Ask PaperLens coach/i });
    await user.type(input, 'Can you walk me through this paper?');
    await user.click(screen.getByRole('button', { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Helpful Background/i)).toBeInTheDocument();
      expect(screen.getByText(/Five Cs Snapshot/i)).toBeInTheDocument();
      expect(screen.getByText(/Suggested next step/i)).toBeInTheDocument();
    });

    // Toggle Collapse / Expand excerpt
    const collapseBtn = screen.getAllByRole('button', { name: /Collapse excerpt/i })[0];
    await user.click(collapseBtn);
    expect(screen.getAllByRole('button', { name: /Expand excerpt/i }).length).toBeGreaterThan(0);

    // Sources & Notes drawer tabs (Passages / Five Cs / Notes / Export)
    expect(screen.getByRole('button', { name: /Sources open/i })).toBeInTheDocument();
    const drawer = within(screen.getByRole('complementary', { name: /Sources and Study Notes drawer/i }));
    await user.click(drawer.getByRole('button', { name: /^Five Cs$/i }));
    await user.click(drawer.getByRole('button', { name: /^Notes \(/i }));
    await user.click(drawer.getByRole('button', { name: /^Export$/i }));
    expect(drawer.getByRole('button', { name: /Export Markdown/i })).toBeInTheDocument();
  });
});
