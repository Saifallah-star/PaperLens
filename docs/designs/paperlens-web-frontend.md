# PaperLens Web Application Frontend Specification

## Problem Statement

Students and junior researchers reading dense academic papers frequently fall back on passive, one-shot LLM summaries that create an illusion of mastery while hiding hallucinated or unverified claims. Although the PaperLens backend already implements Keshav (2007) and Keshav & Ganjali's (2026) **Three-Pass AI** reading methodology—serving structured triage, Socratic comprehension checks, rubric grading, and verified synthesis from a Google Colab Tesla T4 FastAPI server over an `ngrok` HTTPS tunnel—there is currently no web application frontend for students to use it.

Specifically, users lack an interface that:
- Organizes paper reading into persistent, per-paper study notebooks even though the FastAPI backend is stateless with respect to chat history and does not expose conversation endpoints.
- Preserves strict **AI Complementarity** by rendering every extracted claim, grading critique, and research nugget alongside its verbatim PDF quote, verification status (`Verified` vs. `Unverified`), page number, and section reference.
- Guides students cleanly through the three distinct structured passes without offering a fake generic free-form chat that violates the Socratic methodology.
- Handles the real operational constraints of a single-GPU Colab backend: 10–70+ second sequential inference latency (longer if automatic JSON retry triggers), ephemeral `ngrok` HTTPS URLs, `ngrok` browser-warning interstitials, `sections[]` only being returned on PDF upload (not from the indexed papers listing), and graceful offline demo previewing when the Colab runtime is shut down.

---

## Solution

Build the **PaperLens** web application frontend as a calm, minimal, almost-white editorial React + Vite + Tailwind CSS (TypeScript) single-page application housed in a dedicated `frontend/` workspace directory alongside the repository's existing Colab notebooks. The interface blends the familiar conversational workspace of ChatGPT, Claude, and Gemini (collapsible left chat history sidebar, centered reading column, floating bottom pill composer) with the source-grounded study model of NotebookLM (each chat thread acts as an independent study notebook bound to a research paper PDF, accompanied by a collapsible right-hand Sources & Study Notes drawer).

Every interaction maps honestly to the seven existing FastAPI endpoints, enforces a client-side single in-flight execution lock matching the backend's `GPU_LOCK` (with explicit `AbortController` cancellation), persists live notebooks and paper section metadata in `localStorage` cleanly isolated from Demo Mode storage, and supports an offline Demo/Preview mode so evaluators and users can experience the complete Three-Pass workflow even when the Colab tunnel is offline.

---

## User Stories

### Workspace & Study Notebook Management
1. As a student, I want to create a new study chat notebook from the sidebar, so that I can study each research paper in its own isolated thread.
2. As a student, I want each study notebook's title to auto-populate from the uploaded or selected paper's filename (or `paper_id`) until I manually rename it, so that my chat history is immediately recognizable without manual typing.
3. As a student, I want to rename any study notebook from either the sidebar actions (hover/focus on desktop, persistent touch trigger on mobile/tablet) or the top header bar, so that I can organize papers by course, topic, or reading goal.
4. As a student, I want to delete an old study notebook via a confirmed action, so that I can keep my study workspace uncluttered without accidental data loss.
5. As a student, I want my chat history grouped chronologically into `Today` and `Earlier`, so that I can quickly resume recent reading sessions.
6. As a student, I want to search and filter my study notebooks in the sidebar by title or attached paper name, so that I can find a specific paper quickly when my history grows.
7. As a student, I want to see a compact monospace paper badge and a subtle current-pass indicator (`P1`, `P2`, or `P3`) on each sidebar notebook item that has an attached paper, so that I know at a glance which paper is attached and which pass is active.
8. As a student, I want all of my study notebooks, messages, pending Socratic questions, pinned notes, and cached paper sections persisted automatically in browser `localStorage`, so that refreshing or reopening the browser never loses my work even though the backend has no chat-history storage.
9. As a student, I want to collapse the left sidebar on desktop and open it as a slide-over sheet on tablet or mobile, so that I have maximum distraction-free reading width on any screen size.

### Paper Upload, Attachment & Source Navigation
10. As a student starting a new empty chat, I want a clean centered empty state with a drag-and-drop PDF upload card, an indexed-paper picker, and a brief three-step caption explaining Pass 1, Pass 2, and Pass 3, so that I immediately understand how to start studying.
11. As a student, I want to upload a research paper PDF via drag-and-drop, the empty-state picker, the composer paperclip button, or the Sources drawer, so that the backend parses, embeds, and indexes it into FAISS and binds it to my notebook.
12. As a student, I want immediate client-side validation rejecting non-PDF or 0-byte files before upload (plus clear inline error display if the server returns `400` or `422`), so that I get fast, actionable feedback when a file is invalid or contains no extractable text.
13. As a student, I want to pick an already-indexed paper from a selector populated by the backend's indexed papers list (available in both the empty state and the Sources drawer), so that I can start studying papers already stored on Google Drive without re-uploading them.
14. As a student, I want the frontend to cache the `sections[]` and `num_chunks` returned by PDF upload keyed by `paper_id` in `localStorage`, so that even if I re-select that paper in a new notebook later, its section navigator works immediately.
15. As a student who selects an indexed paper whose sections were never cached locally, I want a calm inline hint and manual section query input (with examples like `3.2.1`, `Introduction`, `abstract`), so that I can still run Pass 2 Socratic questioning without being blocked.
16. As a student, I want to view the attached paper chip in the top header bar and inspect full source details (filename, `paper_id`, chunk count when known, and Replace/Attach Paper control) in the collapsible right-hand Sources & Notes drawer, so that my source context is always one click away.
17. As a student replacing a paper in a chat that already has conversation history, I want a clear confirmation choice (either start a new study notebook for the new paper, or update the active paper context with a divider notice while clearing any pending Pass 2 question), so that I do not accidentally mix grading context across two different papers.

### Backend Connection, Status & Offline Demo Mode
18. As a student, I want a discreet Backend Status pill at the bottom of the sidebar showing a live status dot (`Connected`, `Offline`, `Not Configured`, `Checking...`, or `Demo Mode`) plus active GPU and VRAM hint when connected, so that the main reading canvas remains uncluttered while server health is always visible.
19. As a student, I want clicking the Backend Status pill to open a Backend Settings modal where I can enter or update my current Colab `ngrok` HTTPS URL, test the connection, and inspect model name, LoRA adapter, GPU type, allocated VRAM, and cached papers, so that reconnecting after a Colab restart takes seconds.
20. As a student, I want every request to automatically normalize trailing slashes on the base URL and attach the `ngrok-skip-browser-warning: true` header, so that free-tier `ngrok` never breaks JSON parsing with an HTML warning interstitial.
21. As a student or demo reviewer whose Colab GPU runtime is offline, I want a Demo/Mock Preview mode toggle (accessible from Backend Settings and the cold-start unconfigured banner) backed by isolated demo storage, so that I can explore the complete Pass 1, Pass 2, and Pass 3 workflow with realistic source-grounded sample data without corrupting live notebooks or paper caches.
22. As a power user debugging backend latency or failures, I want an optional compact terminal-styled log/metrics block (with a Clear action) inside the Backend Settings modal, so that I can inspect recent health checks and request outcomes while keeping the main reading workspace 100% light and minimal.

### Pass 1: Triage & Context
23. As a student, I want to switch the bottom composer to `Pass 1: Triage` and click `Run Triage` to analyze the attached paper's Abstract, Introduction, and Conclusion, so that I build a bird's-eye mental model before deep reading.
24. As a student, I want Pass 1 results rendered as a crisp editorial card—never raw JSON—with outlined prerequisite tag chips, key claims paired directly with subtly amber-tinted verbatim quote blocks and `Verified` / `Unverified` page and section citation pills, an assumptions bullet list, and a structured Five Cs draft (`Category`, `Context`, `Correctness`, `Contributions`, `Clarity`), so that I can scan and verify every claim against the source PDF.
25. As a student, I want a muted, collapsible Metrics micro-chip beneath each assistant response showing latency (`latency_sec`), throughput (`tokens_per_sec`), peak VRAM (`peak_vram_gb`), and JSON schema validation status (`first_pass_valid`, `post_retry_valid`), so that I can inspect system performance without cluttering my reading flow.

### Pass 2: Socratic Deep Read & Rubric Grading
26. As a student, I want to click any section in the right-hand Section Navigator to switch the composer to `Pass 2: Socratic` Question Mode with `section_query` pre-filled, so that I can drill into specific technical sections effortlessly.
27. As a student, I want to choose a Socratic question difficulty (`easy`, `medium`, or `hard`, defaulting to `medium`) and request a question for a section, so that I can progress from factual recall to methodological critique.
28. As a student, I want the Socratic Examiner's turn to display the matched section name, matched page numbers, and difficulty badge alongside the question in clean, tutor-like typography, so that I know exactly which passage I am being tested on.
29. As a student, I want the bottom composer to automatically switch into Answer Mode whenever a Socratic question is awaiting my response—while still offering a subtle `Skip / New question` action to clear the pending question and ask another—so that answering feels immediate and frictionless.
30. As a student, I want to type my explanation in my own words and submit it for rubric grading, so that the system evaluates my comprehension strictly against retrieved passages.
31. As a student, I want the Pass 2 Rubric Evaluation Card to display my `accuracy_score / 100` with a color-coded progress bar, an explicit status badge (`Accurate`, `Partially Accurate`, `Incomplete`, or `Distortion Detected`), missing points (or a calm `"No major omissions flagged"` message when empty), and the verbatim evidence quote with its `Verified` / `Unverified` citation pill, so that misconceptions and blind spots are immediately visible and verifiable.
32. As a student, I want a `Pin to Pass 3 Notes` toggle button on each rubric grade card (visually muted when `is_distorted === true` to discourage saving inaccurate claims) and an `Auto-pin accurate answers` switch in the Right Drawer for high-accuracy non-distorted answers (`!is_distorted && accuracy_score >= 70`), so that my verified comprehension directly feeds Pass 3 synthesis without auto-promoting incomplete answers.

### Pass 3: Synthesis & Anti-Echo-Chamber Memory
33. As a student, I want to view, edit, add, and delete my Pinned Verified Notes inside the right-hand Sources & Notes drawer, so that I can curate the exact notes I want synthesized.
34. As a student, I want a one-click `Send Notes to Pass 3` action in the drawer and a `Fill pinned notes` chip inside the Pass 3 composer that safely populate or append without silently overwriting unsaved writing, so that I can transfer verified notes effortlessly.
35. As a student, I want Pass 3 synthesis rendered as a structured editorial card featuring Research Nuggets (each pairing a takeaway with its verbatim quote and citation pill), Open Questions, monospace Linked Concepts pills, and an Oak Brown left-bordered Counter-Perspectives list, so that I leave with durable, verified knowledge and explicit anti-echo-chamber critique angles.

### Latency, Serialization, Cancellation, Errors & Export
36. As a student waiting 10–70+ seconds for single-GPU inference, I want a calm, scroll-free inline pulsing skeleton with a live elapsed seconds timer (e.g., `Analyzing on Tesla T4... 18s`) and an explicit Cancel button, so that I know the system is working and can safely abort on the client if I started the wrong request.
37. As a student, I want outgoing inference requests serialized by a single client-side lock with mutating actions disabled while a request is in flight, so that I never collide with the backend's single-GPU lock or corrupt state with concurrent mutations.
38. As a student who switches to another study notebook while an inference request is still running, I want the response to land cleanly in the notebook that initiated the request without corrupting the notebook I am currently viewing, so that I can review past notes while waiting.
39. As a student encountering a backend error (such as a `404` when `section_query` matches no chunks, a `400` or `422` upload failure, a `500` schema failure, a timeout, or an `ngrok` disconnect), I want the failed optimistic turn rolled back, my typed draft preserved, and the exact parsed FastAPI detail message shown inline in a calm, dismissible rust-accented banner, so that I never lose my writing and know how to recover.
40. As a student finishing a paper, I want an Export dropdown in the top header bar to download my complete study notebook as either structured Markdown (`.md`) or structured JSON (`.json`), so that I can archive my Pass 1 Five Cs, Pass 2 Q&A grades, Pass 3 Research Nuggets, and pinned notes in Obsidian, Notion, or version control.

---

## Implementation Decisions

### 1. Repository Workspace, Tooling Stack & Verification Gates
- **Subproject Location:** Scaffold the entire web frontend inside a dedicated `frontend/` workspace directory at the repository root so existing Python Colab notebooks (`PaperLens.ipynb`, `serve_paperlens_api.ipynb`, `train_qlora_unsloth.ipynb`) and `docs/` remain untouched.
- **Tooling Stack:** React 19 + TypeScript (strict mode) + Vite + Tailwind CSS v4 (`@tailwindcss/vite` with CSS custom properties for design tokens), managed with `npm` (matching the repository environment's Node + `npm` toolchain).
- **Deployment Model & CORS Constraint:** Pure client-side SPA communicating directly over HTTPS with the Colab-hosted FastAPI server (which configures `CORSMiddleware` with `allow_origins=["*"]`, `allow_credentials=True`, `allow_methods=["*"]`, `allow_headers=["*"]`). All browser `fetch` calls MUST set `credentials: 'omit'` because the backend uses no cookies or auth sessions and omitting credentials guarantees clean cross-origin behavior.
- **Definition-of-Done Verification Commands (run inside `frontend/`):**
  - `npm run typecheck` (`tsc --noEmit`) passes with zero errors.
  - `npm test` (Vitest + React Testing Library) passes with zero failures.
  - `npm run build` (`vite build`) produces a clean production bundle with zero errors.

### 2. Visual System, Branding & Restraint Rules
- **Wordmark:** Rendered in HTML/CSS as `Paper` in Oak Brown (`#9A6338`) concatenated directly with `Lens` in Deep Forest Green (`#2F5D50`), font-weight `800`, letter-spacing `-0.02em`, without gradients or decorative icons beside the text.
- **Typography:**
  - UI & prose font stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif`.
  - Monospace font stack (restricted strictly to `paper_id`, section tags, page badges, metrics, linked concept pills, and endpoint settings): `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- **Color Tokens (CSS Custom Properties):**
  - Neutrals (90%+ of visible surface area): `--bg: #FFFDF9` (almost-white primary page and chat canvas), `--surface: #FFFFFF` (elevated cards, floating composer pill, drawer, modals), `--sidebar-bg: #F8F6F2` (left sidebar and right-aligned user message bubbles), `--border: #E8E2D8` (1px hairline borders and dividers), `--text: #2E2219` (Espresso Ink primary text), `--muted: #6B5A4C` (secondary labels, timestamps, metadata).
  - Minimal brand accents: `--forest: #2F5D50` (primary CTAs, active Pass pill, `Lens` wordmark, `Verified` citation pills, high-accuracy bar), `--forest-dark: #1F4037` (button hover and strong verdict headings), `--oak: #9A6338` (`Paper` wordmark, subtle warm label accents, and Pass 3 Counter-Perspectives left border).
  - Strict semantic accents (small pills, thin progress bars, and subtle quote highlights only—never full-bleed dark or saturated card fills): `--amber: #D9A441` (verbatim quote block tint `rgba(217, 164, 65, 0.10)`–`0.16`, `Unverified` citation pills, medium-score cues), `--rust: #A64B35` (`is_distorted === true`, low-score cues, HTTP/connection errors).
  - Optional dark forest terminal tokens (`#1B2E28` background, `#2F5D50` border, `#F3E5C8` text) are strictly confined to the optional connection/metrics log block inside the Backend Settings modal.
- **Shape & Elevation:** 1px solid `--border` hairlines, 12px–16px radius on cards, 20px radius on the floating bottom composer, 999px pill radius on compact tags/segmented controls. Floating elements (composer, popovers, modals) use a single soft warm shadow (`0 4px 20px rgba(46, 34, 25, 0.05)`). No dark full-bleed cards, heavy drop shadows, rainbow badges, or decorative gradients.

### 3. Responsive Layout & Accessibility Architecture
- **Desktop (`>= 1024px`):** Three-region flex shell:
  1. Left Collapsible Sidebar (~260px–280px, `--sidebar-bg`, right hairline border). Collapses smoothly, exposing a sidebar toggle button in the top header bar.
  2. Center Column (flex-1, `--bg`): Minimal top header bar + scrollable centered reading stream (max-width `780px`–`820px`) + bottom floating phase-aware composer anchored over a gentle `--bg` gradient fade.
  3. Right Collapsible Drawer (Sources & Study Notes, ~300px, `--surface`, left hairline border). Toggleable from the top header bar; defaults open on desktop when a paper is attached (respecting manual user toggle) and defaults closed below `1024px`.
- **Tablet & Mobile (`< 1024px`):** Single-column centered chat stream; both the Left Sidebar and Right Sources Drawer render as slide-over sheets over a dimmed backdrop, dismissible via backdrop click, close button, or `Escape` key.
- **Touch & Keyboard Accessibility:**
  - Sidebar notebook actions (rename, delete) reveal on hover/focus-within on fine-pointer desktop devices (`@media (hover: hover)`), and render a persistent compact action menu trigger (minimum 36px touch target) on coarse-pointer devices and viewports `< 1024px`.
  - All modals (Backend Settings, Delete Confirmation, Paper Replacement Confirmation) implement `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape`/backdrop dismissal, and focus restoration to the invoking control on close.
  - In-flight status skeletons announce updates via `aria-live="polite"`, and inline error banners announce via `role="alert"`.

### 4. Exact Backend API Contract, Fetch Lifecycle & Transport Rules
The API client module owns all communication with the 7 FastAPI endpoints and enforces:
- **Base URL Normalization:** Trim whitespace and strip all trailing `/` characters before joining route paths. Reject non-`http(s)://` URLs with an inline validation error in Backend Settings.
- **Required Header on Every Request:** `ngrok-skip-browser-warning: true`, plus `credentials: 'omit'`.
- **Upload Framing:** `POST /upload` submits `FormData` with field name `file` and NEVER manually sets a `Content-Type` header so the browser attaches the multipart boundary automatically.
- **Timeout Policy:**
  - `GET /health` and `GET /papers`: 15 seconds.
  - `POST /upload`: 120 seconds (covers column-aware PDF parsing + CPU `bge-small-en-v1.5` embedding + FAISS save on Google Drive).
  - `POST /pass1/analyze`, `POST /pass2/question`, `POST /pass2/grade`, `POST /pass3/synthesize`: 240 seconds (safely accommodates 10–70+ second single-GPU Tesla T4 inference plus automatic JSON retry/repair when triggered).
- **Content-Type Guard (`ngrok` Interstitial Detection):** Verify `application/json` (or safely catch JSON parse errors); if a `200 OK` returns HTML instead of JSON, surface a clear error explaining that an `ngrok` interstitial or invalid endpoint URL was reached.
- **Error Extraction:** Parse FastAPI's `{ "detail": string }` error body; if `detail` is a FastAPI/Pydantic validation array (`[{ loc, msg, type }]`), join the human-readable `msg` strings. Map network/CORS failures to a concise offline notice directing the user to Backend Settings or Demo Mode.
- **Fetch Lifecycle for `GET /health` and `GET /papers`:**
  - `GET /health` runs automatically once on app mount when `baseUrl !== ""` and `!demoMode`, whenever the user clicks `Test Connection` or saves a new `baseUrl` in Backend Settings, and on manual retry from an offline notice. No periodic background polling loop runs automatically.
  - Sidebar Backend Status pill states: `Demo Mode` (`demoMode === true`), `Not Configured` (`!demoMode && baseUrl === ""`), `Checking...`, `Connected` (with GPU & VRAM hint, e.g., `Tesla T4 · 5.33 GB`), or `Offline`.
  - `GET /papers` runs automatically whenever `GET /health` succeeds (and immediately when entering Demo Mode), plus on manual refresh inside the indexed-paper picker. The indexed-paper picker is accessible in both the Empty State card (`"Or pick an indexed paper"`) and the Right Drawer's `Replace / Attach Paper` controls, rendering clear loading, empty (`"No indexed papers found"`), and offline/unconfigured states.
- **Endpoint Inventory & Contracts:**
  1. `GET /health` -> `200`: `{ status: string, model: string, adapter: string, gpu: string, vram_allocated_gb: number, cached_papers: string[] }`.
  2. `GET /papers` -> `200`: `{ papers: string[] }` (returns `paper_id` strings only; never returns `sections[]`).
  3. `POST /upload` (`multipart/form-data`, `file: File` ending in `.pdf`) -> `200`: `{ paper_id: string, filename: string, num_chunks: number, sections: string[] }`. Errors: `400` (non-PDF), `422` (no extractable text).
  4. `POST /pass1/analyze` (`{ paper_id: string }`) -> `200`: `{ output: Pass1Output, metrics: InferenceMetrics }`. Errors: `404`, `500`.
     - `Pass1Output`: `{ prerequisites: string[], claims_with_quotes: { claim: string, verbatim_quote: string, citation: Citation }[], assumptions: string[], five_cs_draft: { category: string, context: string, correctness: string, contributions: string, clarity: string } }`.
  5. `POST /pass2/question` (`{ paper_id: string, section_query: string, difficulty: "easy" | "medium" | "hard" }`) -> `200`: `{ section_matched: string, pages: number[], output: Pass2QuestionOutput, metrics: InferenceMetrics }`. Errors: `404` (paper missing or no chunks match `section_query`), `500`.
     - `Pass2QuestionOutput`: `{ question: string, difficulty_level: "easy" | "medium" | "hard" }`.
  6. `POST /pass2/grade` (`{ paper_id: string, section_query: string, question: string, student_answer: string }`) -> `200`: `{ output: Pass2GradeOutput, metrics: InferenceMetrics }`. Errors: `404`, `500`.
     - `Pass2GradeOutput`: `{ accuracy_score: number, is_distorted: boolean, missing_points: string[], verbatim_evidence: string, citation: Citation }`.
  7. `POST /pass3/synthesize` (`{ paper_id: string, verified_student_notes: string }`) -> `200`: `{ output: Pass3Output, metrics: InferenceMetrics }`. Errors: `404`, `500`.
     - `Pass3Output`: `{ research_nuggets: { takeaway: string, verbatim_quote: string, citation: Citation }[], open_questions: string[], linked_concepts: string[], counter_perspectives: string[] }`.
- **Shared Embedded Types:**
  - `Citation`: `{ verified: boolean, page: number | null, section: string | null }` (backend returns `page: null, section: null` when `verified` is `false`).
  - `InferenceMetrics`: `{ first_pass_valid: boolean, post_retry_valid: boolean, latency_sec: number, tokens_per_sec: number, peak_vram_gb: number }`.
  - `ConnectionLogEntry`: `{ id: string, timestamp: string, method: "GET" | "POST", endpoint: string, status: number | null, latencyMs: number, ok: boolean, detail?: string }`.

### 5. Concurrency, In-Flight State Machine, Failure Rollback & Cancellation
- **Single In-Flight Lock:** Maintain one application-wide lock record `inFlight: { requestId: number, chatId: string, operation: "upload" | "pass1" | "pass2_question" | "pass2_grade" | "pass3", startedAt: number, abortController: AbortController, optimisticUserMessage?: ChatMessage } | null`.
- **Disabled Controls While Locked:** While `inFlight !== null`, disable all Pass 1/2/3 submit buttons, paper upload/attach/replace triggers (including indexed-paper selection), deleting the `inFlight.chatId` notebook, toggling Demo Mode, and saving a different `baseUrl`. Switching to view other notebooks, reading history, exporting, editing pinned notes, and running read-only `GET /health` remain enabled.
- **Origin-Chat Scoping & Stale Guard:** The inline waiting skeleton (with live 1-second elapsed timer, e.g., `Analyzing on Tesla T4... 18s`, `Analyzing paper... 18s`, or `Simulating Demo response... 1s`, plus a `Cancel` button) renders strictly inside `inFlight.chatId`. Every completion handler verifies `requestId === inFlight?.requestId`; stale responses are discarded. On success, the optimistic user turn (if applicable) and assistant turn commit exclusively to `inFlight.chatId`, and `inFlight` clears.
- **Failure Rollback & Input Preservation:** On HTTP error, timeout, or network failure:
  1. Release `inFlight` immediately.
  2. Roll back the optimistic pending user turn (never persist failed attempts into `messages[]`).
  3. Preserve the user's unsent composer draft (`section_query`, `student_answer`, or `verified_student_notes`) and preserve `pendingQuestion` unchanged so no writing is lost.
  4. Store an ephemeral (non-persisted) per-chat error object `chatErrors[originChatId]` rendered as a calm, dismissible `--rust` inline banner (`role="alert"`) directly above the composer when viewing that notebook.
- **Client-Side Cancellation:** Clicking `Cancel` on the inline waiting skeleton calls `abortController.abort()`, immediately releases `inFlight`, rolls back the optimistic user turn, preserves composer draft and `pendingQuestion`, and displays a dismissible muted notice (`"Request cancelled on client. Note: the Colab GPU may finish the previous run before accepting the next request."`).

### 6. Client-Side State, Storage Isolation & Persistence Model (`localStorage`)
- **Explicit Isolated Storage Keys:**
  - `paperlens.settings.v1`: `{ schemaVersion: 1, baseUrl: string, demoMode: boolean, autoPinAccurateAnswers: boolean, recentLogs: ConnectionLogEntry[] }` (`recentLogs` capped at 20 entries, clearable from Backend Settings).
  - `paperlens.workspace.live.v1`: `{ schemaVersion: 1, activeChatId: string, paperMetadataCache: Record<string, CachedPaperMetadata>, chats: StudyNotebook[] }`.
  - `paperlens.workspace.demo.v1`: Identical envelope dedicated strictly to Demo Mode so synthetic `attention_is_all_you_need` metadata and demo notebooks never collide with or corrupt live Colab paper caches or notebooks.
- **Hydration & Recovery:** Validate `schemaVersion === 1` and basic structural shape on load. If JSON is corrupted or `schemaVersion` is unsupported, cleanly reset that namespace to defaults and display a non-blocking dismissible notice. Guard every write against `QuotaExceededError` so the session continues functioning in-memory with a subtle warning.
- **Cold-Start Behavior:** When a workspace initializes empty (e.g., first launch with `baseUrl === ""` and `demoMode === false`), automatically create one active notebook titled `"New Study Notebook"` (`hasCustomTitle: false`, `paperId: null`, `currentPass: 1`). When `!demoMode && baseUrl === ""`, the Empty State renders a calm inline setup bar with two clear actions: **Connect Colab Backend** (opens Backend Settings) and **Try Offline Demo Mode** (enables Demo Mode immediately). Attempting to upload a PDF while unconfigured opens Backend Settings with an inline hint instead of issuing a broken network request.
- **Cached Paper Metadata (`CachedPaperMetadata`):** `{ paperId: string, filename: string, numChunks: number | null, sections: string[], cachedAt: string }`. Populated on every successful `POST /upload` and consulted whenever a user attaches a paper from `GET /papers`.
- **Study Notebook Schema (`StudyNotebook`):**
  - Identity: `id: string`, `title: string`, `hasCustomTitle: boolean`, `createdAt: string`, `updatedAt: string`.
  - Paper binding: `paperId: string | null`, `filename: string | null`, `numChunks: number | null`, `sections: string[]`, `paperContextStartMessageId: string | null` (marks the boundary after an in-place paper replacement for derived pass counts).
  - Active composer pass: `currentPass: 1 | 2 | 3` (defaults to `1`; displayed as `P1`/`P2`/`P3` in the sidebar only when `paperId !== null`).
  - Derived completed passes (computed, never duplicated): Inspect messages after `paperContextStartMessageId` (or all messages if `null`): Pass 1 completed iff an `assistant_pass1` exists; Pass 2 completed iff an `assistant_pass2_grade` exists; Pass 3 completed iff an `assistant_pass3` exists. Header paper chip renders `<filename>` (0 passes), `<filename> · 1 pass`, or `<filename> · <N> passes`.
  - Socratic state: `pendingQuestion: { question: string, sectionQuery: string, sectionMatched: string, pages: number[], difficulty: "easy" | "medium" | "hard", messageId: string } | null`.
  - Pinned memory: `pinnedNotes: { id: string, text: string, sourceMessageId?: string, section?: string, isDistorted?: boolean, createdAt: string }[]`.
  - Conversation timeline (`messages: ChatMessage[]`) — discriminated union with shared `{ id: string, createdAt: string }`:
    1. `user_pass1`: `{ kind: "user_pass1", label: string }`
    2. `assistant_pass1`: `{ kind: "assistant_pass1", output: Pass1Output, metrics: InferenceMetrics }`
    3. `user_pass2_question`: `{ kind: "user_pass2_question", sectionQuery: string, difficulty: "easy" | "medium" | "hard" }`
    4. `assistant_pass2_question`: `{ kind: "assistant_pass2_question", sectionQuery: string, sectionMatched: string, pages: number[], output: Pass2QuestionOutput, metrics: InferenceMetrics }`
    5. `user_pass2_answer`: `{ kind: "user_pass2_answer", question: string, sectionQuery: string, studentAnswer: string }`
    6. `assistant_pass2_grade`: `{ kind: "assistant_pass2_grade", question: string, sectionQuery: string, sectionMatched: string, studentAnswer: string, output: Pass2GradeOutput, metrics: InferenceMetrics }`
    7. `user_pass3`: `{ kind: "user_pass3", verifiedStudentNotes: string }`
    8. `assistant_pass3`: `{ kind: "assistant_pass3", verifiedStudentNotes: string, output: Pass3Output, metrics: InferenceMetrics }`
    9. `system_notice`: `{ kind: "system_notice", text: string }`
- **Chronological Grouping, Search, Rename & Deletion:**
  - Sidebar sorts descending by `updatedAt`, filters case-insensitively across `title`, `filename`, and `paperId`, and partitions into `Today` (same local calendar day) and `Earlier`.
  - Rename trims whitespace on submit/blur; empty input reverts to the previous title. Non-empty manual rename sets `hasCustomTitle = true`.
  - Deleting a notebook requires modal confirmation. Deleting the active notebook immediately focuses the next most recently updated notebook, or creates a fresh `"New Study Notebook"` if none remain.
- **Paper Replacement Rule:**
  - If the active notebook has `messages.length === 0`, attaching/replacing a paper immediately updates the paper binding (and updates `title` to the filename or `paper_id` if `hasCustomTitle === false`).
  - If `messages.length > 0`, attaching a different paper opens a confirmation modal offering: (a) **Start New Notebook with this Paper** (recommended; leaves the current notebook untouched), or (b) **Replace Paper in Current Notebook** (updates binding, clears `pendingQuestion = null`, appends a `system_notice` divider `"Switched active paper to <filename>"`, sets `paperContextStartMessageId` to that notice's `id`, and updates `title` only if `hasCustomTitle === false`).

### 7. Detailed Pass Component, Composer & Validation Behavior
- **Strict Methodology Honesty:** The composer NEVER exposes an ungrounded free-form chat input or calls any non-existent `/chat` endpoint.
- **PDF & Text Input Validation:**
  - File upload (picker or drag-and-drop scoped to the Empty State card and Sources Drawer dropzone) accepts a single file (if multiple files are dropped, processes the first and shows a calm inline notice). Rejects files whose name does not end in `.pdf` (case-insensitive) or whose `size === 0` before making any network call.
  - All text submissions (`section_query`, `student_answer`, `verified_student_notes`, manual pinned note) trim whitespace; submit buttons stay disabled while trimmed input is empty.
- **Composer Modes & State Transitions:**
  - **No Paper Attached:** Pass controls are visibly muted/disabled with a calm prompt to upload or pick a paper; the left paperclip/`+ PDF` button remains active.
  - **Pass 1 (`Triage`):** Concise label (`"Extract prerequisites, verbatim claims, assumptions & Five Cs draft"`) + primary `Run Triage` button (`POST /pass1/analyze`).
  - **Pass 2 (`Socratic`):**
    - *Question Mode* (`pendingQuestion === null`): Inline `section_query` combo input/dropdown (suggestions from cached `sections[]`, always permitting free-text substring entry), difficulty toggle (`easy` | `medium` | `hard`, default `medium`), and `Ask Question` button (`POST /pass2/question`).
    - *Answer Mode* (`pendingQuestion !== null`): Contextual banner referencing `pendingQuestion.sectionMatched`, multi-line textarea (`"Explain in your own words without checking the summary..."`), `Skip / New question` button, and `Submit Answer` button (`POST /pass2/grade`).
    - *Deterministic `Skip / New question` & Section Navigator Rules:* Clicking `Skip / New question` sets `pendingQuestion = null` permanently (leaving the unanswered question visible in the chat stream) and switches to Question Mode. Clicking a section in the Right Drawer's Section Navigator switches to Pass 2 Question Mode, sets `pendingQuestion = null`, and pre-fills `section_query` (if the student has non-empty unsaved draft text in the Answer textarea, asks confirmation before discarding the draft).
  - **Pass 3 (`Synthesize`):** Multi-line textarea for `verified_student_notes`, one-click `Fill pinned notes` chip (visible when `pinnedNotes.length > 0`), and `Synthesize Nuggets` button (`POST /pass3/synthesize`).
  - **Deterministic `Fill pinned notes` & `Send Notes to Pass 3` Rule:** Formats pinned notes as `- <note text>` lines. Clicking either control populates the Pass 3 textarea immediately if empty, or **appends** non-duplicate lines separated by a blank line if the textarea already contains unsaved text (never silently overwrites). `Send Notes to Pass 3` (in the Right Drawer, disabled when `pinnedNotes.length === 0`) also switches the composer tab to Pass 3 and focuses the textarea without clearing any active Pass 2 `pendingQuestion`.
- **Pass 2 Rubric Score, Badge & Pinning Matrix:**
  - `is_distorted === true` -> Progress bar `--rust`, status badge `Distortion Detected` (`--rust`), `Pin to Pass 3 Notes` visually muted with caution tooltip (never auto-pinned; manual click still toggles pin if the user explicitly insists).
  - `is_distorted === false && accuracy_score >= 70` -> Progress bar `--forest`, status badge `Accurate` (`--forest`); eligible for auto-pinning when `autoPinAccurateAnswers === true`.
  - `is_distorted === false && accuracy_score >= 60 && accuracy_score <= 69` -> Progress bar `--amber`, status badge `Partially Accurate` (`--amber`); unmuted manual pin button, not auto-pinned.
  - `is_distorted === false && accuracy_score < 60` -> Progress bar `--rust`, status badge `Incomplete` (`--rust`); unmuted manual pin button, not auto-pinned.
  - **Toggle Location & Sync:** The `Auto-pin accurate answers` switch lives directly in the **Pinned Verified Notes** section header inside the Right Drawer. Each grade card computes its pinned state by checking whether `pinnedNotes` contains an entry with `sourceMessageId === gradeMessage.id`—toggling cleanly between `Pin to Pass 3 Notes` and `Pinned ✓` without duplicates, staying in sync if deleted from the drawer, and preserving `sourceMessageId` when edited in the drawer.
- **Citation Pill, Page Formatting, Empty-Array & Metrics Rules:**
  - Citation pill: `Verified` (`--forest` monospace) with `· p.<page>` (when `page !== null`) and `· <section>` (when `section !== null`); `Unverified` (`--amber` monospace) when `verified === false`.
  - Pass 2A `pages: number[]`: sorted ascending; omitted if empty, `p. 4` for single page, `pp. 4, 5` for multiple pages.
  - Empty arrays: `missing_points` renders `"No major omissions flagged"`; empty Pass 1/Pass 3 arrays (`prerequisites`, `claims_with_quotes`, `assumptions`, `research_nuggets`, `open_questions`, `linked_concepts`, `counter_perspectives`) render a calm muted `"None extracted"` placeholder.
  - Collapsible Metrics micro-chip (collapsed by default under every assistant turn): shows `latency_sec`, `tokens_per_sec`, `peak_vram_gb`, and schema badge (`1st-pass JSON` when `first_pass_valid`, `Repaired JSON` when `!first_pass_valid && post_retry_valid`, `Schema Warning` otherwise).

### 8. Offline Demo / Mock Preview Mode
- Implemented behind the exact same API client interface as the live HTTP transport, toggled from Backend Settings or the cold-start unconfigured banner, backed by its isolated `paperlens.workspace.demo.v1` storage namespace.
- **First-Enable Experience:** When `paperlens.workspace.demo.v1` is empty, automatically seeds one ready-to-use demo notebook attached to `attention_is_all_you_need` (`Attention Is All You Need.pdf`, 50 chunks, sections: `Abstract`, `1 Introduction`, `3.2.1 Scaled Dot-Product Attention`, `5 Training`, `6 Results`, `7 Conclusion`) so evaluators can run Pass 1, Pass 2, and Pass 3 immediately.
- **Mock Endpoint Behavior:**
  - `GET /health`: returns healthy mock Tesla T4 metadata (`Qwen/Qwen2.5-7B-Instruct`, `qwen7b-paperlens-v1`, `5.33 GB`, cached demo papers).
  - `GET /papers`: returns `["attention_is_all_you_need", ...anyDemoUploadedPaperIds]`.
  - `POST /upload`: validates `.pdf` extension (`400` otherwise) and non-empty file (`422` otherwise), derives `paper_id` via lowercase alphanumeric/underscore slug, registers it in the demo session paper list, and returns `{ paper_id, filename, num_chunks: 42, sections: ["Abstract", "1 Introduction", "2 Background", "3 Methodology", "4 Experiments", "5 Conclusion"] }`.
  - `POST /pass1/analyze`, `POST /pass2/question`, `POST /pass2/grade`, `POST /pass3/synthesize`: return realistic, schema-compliant responses after a short ~600ms delay (respecting `AbortController` cancellation), including both `Verified` and `Unverified` citations, deterministic Pass 2 distortion detection (flagging answers mentioning `"multiply"` or `"larger"` for scaled dot-product attention as distorted, and grading answers referencing `"divide"` or `"gradient"` as accurate `>= 70`), and `404` when `section_query` matches no known section substring.
- Displays a distinct `Demo Mode` pill in the sidebar footer so users never confuse simulated outputs with live GPU inference.

### 9. Session Export Specification
- Header Export dropdown is disabled (`"Nothing to export yet"`) when the active notebook has no attached paper, no messages, and no pinned notes; enabled otherwise.
- **Export Markdown (`.md`):** Structured study document containing:
  - Title, export timestamp, and attached paper metadata (`filename`, `paper_id`, `num_chunks` when known).
  - `## Pass 1: Triage & Context` (omitted if none; numbered `### Run N` subheadings when multiple Pass 1 runs exist): Prerequisites, Claims with blockquoted `verbatim_quote` and `[Verified · p.<page> · <section>]` / `[Unverified]`, Assumptions, and Five Cs draft.
  - `## Pass 2: Socratic Deep Read` (omitted if none): Pairs each question with its grade card (section, difficulty, question, student answer, accuracy score, status badge, missing points, verbatim evidence + citation), explicitly marking skipped/unanswered questions as `*Status: Unanswered / Skipped*`.
  - `## Pinned Verified Notes` (omitted if empty): Bulleted list of curated notes.
  - `## Pass 3: Synthesis & Memory` (omitted if none; numbered `### Run N` subheadings when multiple runs exist): Research Nuggets with quotes & citations, Open Questions, Linked Concepts, Counter-Perspectives.
  - `## Session Notes` (omitted if none): Timestamped `system_notice` entries (e.g., in-place paper switches).
- **Export JSON (`.json`):** Pretty-printed `{ exportVersion: 1, exportedAt, notebook }` preserving full chronological message fidelity, paper metadata, and pinned notes.
- Filenames are sanitized lowercase slugs derived from the notebook title (fallback `paperlens-notebook`) plus `.md` or `.json`.

---

## Testing Decisions

### Testing Philosophy
Tests must verify **external observable behavior from the user's perspective**—never internal React state shapes, hook implementation details, CSS class names, or private helper plumbing. Every test should assert what a user sees, clicks, types, receives over the wire, persists across reload, or downloads.

### Test Seams
1. **Primary Seam (Preferred High-Level Seam): HTTP Network Boundary + Real Application Tree + Browser `localStorage`**
   - Mount the complete PaperLens workspace shell with a stubbed HTTP transport layer (intercepting `fetch` requests or injecting a mock transport adapter at the API boundary) and real `localStorage`.
   - Drive every end-to-end user workflow via accessible DOM interactions (Testing Library queries by role, label, placeholder, and visible text) and verify:
     - Outgoing HTTP request URLs (trailing slash stripped), `ngrok-skip-browser-warning: true` header, `credentials: 'omit'`, multipart `FormData` upload (no manual `Content-Type`), and exact JSON request bodies for all 7 endpoints.
     - Cold-start flow (unconfigured banner -> Backend Settings or Demo Mode), PDF upload validation, indexed paper selection from `GET /papers`, and `sections[]` caching across notebooks.
     - Full Three-Pass lifecycle: Pass 1 Triage rendering (claims, verbatim quotes, `Verified` vs. `Unverified` pills, Five Cs, collapsible metrics), Pass 2 Question generation & auto-switch to Answer mode, `Skip / New question` clearing `pendingQuestion`, Pass 2 Grade rendering for accurate (`>= 70`, auto-pinned), partially accurate (`60–69`, not auto-pinned), incomplete (`< 60`, not auto-pinned), and distorted (`is_distorted === true`, `--rust` warning, muted pin) answers, and Pass 3 Synthesis with non-destructive `Fill pinned notes` / `Send Notes to Pass 3` and Counter-Perspectives.
     - Client-side single in-flight lock disabling concurrent submissions and destructive actions, `Cancel` aborting cleanly with draft preservation, failure rollback preserving typed inputs and `pendingQuestion`, and origin-chat scoping when switching notebooks mid-request.
     - Error recovery for `400`, `404`, `422`, `500`, network failure, and non-JSON `ngrok` interstitial responses.
     - Persistence across full unmount/remount (`localStorage` reload) and clean storage isolation between live mode and Demo Mode.
2. **Secondary Pure-Logic Seam (Narrow Unit Coverage)**
   - Fast deterministic unit tests for high-combinatorial pure modules where DOM mounting adds no signal:
     - Session export serializers (Markdown and JSON output structure, multi-run numbering, skipped Pass 2 questions, paper-replacement notices, citation formatting, filename sanitization).
     - Base URL normalizer and FastAPI error payload parser (string `detail`, Pydantic validation array `detail`, HTML interstitial fallback).
     - `localStorage` hydration, corrupted-JSON recovery, and unsupported `schemaVersion` reset.

### Prior Art
This repository currently contains Python Jupyter notebooks (`PaperLens.ipynb`, `serve_paperlens_api.ipynb`, `train_qlora_unsloth.ipynb`) with an end-to-end HTTP smoke test in `serve_paperlens_api.ipynb` that verifies all four inference endpoints through `ngrok`. There is no existing JavaScript or TypeScript test suite; this feature establishes the frontend test baseline inside `frontend/` using Vitest + React Testing Library + `@testing-library/user-event` + jsdom.

---

## Out of Scope

- Any modifications to the FastAPI backend (`serve_paperlens_api.ipynb`), QLoRA model weights, FAISS vector store, or Colab notebook scripts.
- Generic free-form conversational Q&A (`/chat`) or passive one-shot full-paper summarization.
- User authentication, accounts, multi-device cloud synchronization, or real-time multi-user collaboration.
- In-browser rendered PDF document viewer with coordinate-based canvas highlighting (citations reference verbatim text, page number, and section metadata only).
- LaTeX math typesetting engine (backend prompts explicitly enforce plain-text math).
- Native mobile applications (iOS/Android companion app noted in the project README is separate from this responsive web frontend).
- Multi-paper cross-document synthesis within a single notebook (each notebook binds to one active paper at a time).

---

## Further Notes

- **Backend Gap Handled Explicitly:** `GET /papers` on the Colab FastAPI server returns only `{ "papers": ["paper_id", ...] }`, whereas `POST /upload` returns `{ paper_id, filename, num_chunks, sections }`. Caching `sections[]` and `num_chunks` per `paper_id` in `localStorage` and offering a calm manual `section_query` fallback for uncached indexed papers eliminates a major integration surprise.
- **Ephemeral Tunnel Ergonomics:** Because free-tier Colab + `ngrok` assigns a fresh public HTTPS URL on each notebook restart, keeping the Backend Settings trigger one click away in the sidebar footer (with immediate `Test Connection` feedback and URL persistence) ensures smooth daily and live-demo operation.
- **Project Documentation & Tracking Context:** Issues and specs are tracked in GitHub Issues (`Saifallah-star/PaperLens`) using the canonical five-role triage vocabulary configured in `docs/agents/`. Domain glossary (`GLOSSARY.md`) and ADRs (`docs/adr/`) will be populated lazily via `/domain-modeling` as terms or architectural decisions evolve.
