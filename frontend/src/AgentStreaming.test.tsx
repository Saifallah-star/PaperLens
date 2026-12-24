import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createHttpPaperLensClient } from './api/paperlensClient';
import { App } from './App';

describe('Hybrid Agent Orchestrator & SSE Streaming', () => {
  it('buffers partial SSE frames across chunk boundaries and sends ngrok-skip-browser-warning', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'event: meta\ndata: {"intent":"want_overview_or_summary","pass_type":"pass1","is_hint":false}\n',
      '\nevent: token\ndata: {"target":"intro","delta":"Hello "}\n\nevent: token\n',
      'data: {"target":"next_step","delta":"**Next step:** Read 3.2.1."}\n\n',
      'event: suggestions\ndata: {"chips":["Test me on 3.2.1"]}\n\n',
      'event: done\ndata: {"session_state":{"stage":"triaged","covered_sections":[],"pending_question":null,"verified_notes":[]}}\n\n',
    ];

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      }),
    );

    const client = createHttpPaperLensClient({
      baseUrl: 'https://demo.ngrok-free.dev/',
      fetchImpl: fetchMock,
    });

    const events: string[] = [];
    await client.streamAgentMessage(
      {
        paper_id: 'attention_is_all_you_need',
        message: 'Illustrate this paper',
        session_state: {
          stage: 'no_paper',
          covered_sections: [],
          pending_question: null,
          verified_notes: [],
        },
      },
      {
        onMeta: (e) => events.push(`meta:${e.intent}`),
        onToken: (e) => events.push(`token:${e.target}:${e.delta}`),
        onSuggestions: (e) => events.push(`chips:${e.chips.join(',')}`),
        onDone: (e) => events.push(`done:${e.session_state.stage}`),
      },
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://demo.ngrok-free.dev/agent/message/stream');
    const headers = new Headers(init?.headers);
    expect(headers.get('ngrok-skip-browser-warning')).toBe('true');
    expect(events).toEqual([
      'meta:want_overview_or_summary',
      'token:intro:Hello ',
      'token:next_step:**Next step:** Read 3.2.1.',
      'chips:Test me on 3.2.1',
      'done:triaged',
    ]);
  });

  it('streams coaching intro, Pass 1 card, bold Next step, Pass 2 hint escape hatch, and junk redirect in Demo Mode', async () => {
    const user = userEvent.setup();
    render(<App fetchImpl={vi.fn<typeof fetch>()} demoDelayMs={0} />);

    await user.click(screen.getByRole('button', { name: /Try Offline Demo Mode/i }));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Ask PaperLens coach/i })).toBeInTheDocument();
    });

    // 1. Dynamic coaching flow -> Pass 1 + Next step + chips
    const coachInput = screen.getByRole('textbox', { name: /Ask PaperLens coach/i });
    await user.type(coachInput, 'Can you illustrate this paper to me?');
    await user.click(screen.getByRole('button', { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Can you illustrate this paper to me\?/i)).toBeInTheDocument();
      expect(screen.getByText(/PaperLens skips passive/i)).toBeInTheDocument();
      expect(screen.getByText(/Next step:/i)).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Test me on 3\.2\.1 Scaled Dot-Product Attention/i }),
      ).toBeInTheDocument();
    });

    // 2. Click suggestion chip -> Pass 2 Socratic question
    await user.click(
      screen.getByRole('button', { name: /Test me on 3\.2\.1 Scaled Dot-Product Attention/i }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Pass 2 · Socratic Examiner/i)).toBeInTheDocument();
    });

    // 3. Escape hatch hint during active Pass 2 question (must NOT be graded as distorted)
    await user.type(coachInput, 'What is softmax?');
    await user.click(screen.getByRole('button', { name: /^Send$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Grounded hint · not a verbatim card/i)).toBeInTheDocument();
      expect(screen.queryByText(/Distortion Detected/i)).not.toBeInTheDocument();
    });

    // 4. Junk input -> calm redirect (no fabricated nuggets)
    await user.type(coachInput, 'what the fuck');
    await user.click(screen.getByRole('button', { name: /^Send$/i }));
    await waitFor(() => {
      expect(screen.getByText(/That message does not match the current paper/i)).toBeInTheDocument();
    });
  });
});
