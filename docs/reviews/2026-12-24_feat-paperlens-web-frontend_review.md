# Code Review Report: feat/paperlens-web-frontend

- **Date**: 2026-12-24
- **Base Ref**: `main`
- **HEAD**: `038ca52` (remediated in follow-up commit on `feat/paperlens-web-frontend`)
- **Spec Source**: `docs/designs/paperlens-web-frontend.md` (GitHub Issue #1; Tickets #2, #5, #4, #3, #6, #7)
- **Status**: REMEDIATED (READY FOR RE-REVIEW)

## Executive Summary

- **Standards & Security Findings**: 7 total (0 Blocker, 4 Major, 3 Nit)
- **Spec Findings**: 6 total (0 Blocker, 4 Major, 2 Nit)
- **Worst Standards/Security Finding**: Unvalidated `localStorage` & HTTP JSON deserialization (`storage.ts`, `paperlensClient.ts`) and `baseUrl` accepting embedded credentials/query/hash.
- **Worst Spec Finding**: Read-only `GET /health` disabled during `inFlight` (and mutating `baseUrl`), uploaded Demo Mode papers 404 after reload, missing manual `GET /health` retry on offline notices, and Section Navigator wiping `pendingQuestion`/draft mid-`inFlight`.

---

## Standards & Security Review

### Security Findings

1. **`[MAJOR]` Unvalidated `localStorage` & HTTP JSON deserialization**
   - `frontend/src/utils/storage.ts:144-160, 356-374`:
     ```ts
     Array.isArray(value.pinnedNotes) && Array.isArray(value.messages)
     ...
     paperMetadataCache: parsed.paperMetadataCache as Record<string, CachedPaperMetadata>,
     ```
   - `frontend/src/api/paperlensClient.ts:198`: `const parsed = JSON.parse(rawText) as T;`
   - Tampered `localStorage` or malformed JSON from a remote `baseUrl` passes shallow checks and crashes rendering (e.g., `cached.sections.length` in `PaperPickerPanel.tsx:266`). Validate nested element/response schemas and strip prototype keys before persisting or rendering.

2. **`[MAJOR]` Unbounded PDF upload size & extension-only check**
   - `frontend/src/utils/notebook.ts:23-31`:
     ```ts
     if (!file.name.toLowerCase().endsWith('.pdf')) { ... }
     if (file.size <= 0) { ... }
     return null;
     ```
   - Missing maximum `file.size` limit and `%PDF-` magic-byte check. Oversized or renamed files upload to Colab, risking RAM/VRAM exhaustion or 120s hung requests. Enforce a max byte cap and inspect the `%PDF-` header.

3. **`[MAJOR]` `baseUrl` accepts embedded credentials, query, and hash**
   - `frontend/src/api/paperlensClient.ts:64-70`:
     ```ts
     if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') { ... }
     return trimmed.replace(/\/+$/, '');
     ```
   - Accepts `https://user:pass@host?q=1#frag`, persisting credentials in plaintext `localStorage` (`paperlens.settings.v1`) and breaking `${normalizedBaseUrl}${endpoint}`. Reject non-empty `username`, `password`, `search`, or `hash`.

4. **`[NIT]` Unescaped Markdown/HTML in `.md` export**
   - `frontend/src/utils/exportUtils.ts:204-208, 227-237`:
     ```ts
     output.linked_concepts.map((concept) => `\`${concept}\``).join(', ')
     sections.push(`# ${notebook.title}\n\n${headerMeta.join('\n')}`);
     ```
   - Untrusted paper/LLM text with backticks or raw HTML (`<img onerror=...>`) is interpolated verbatim, risking broken Markdown or XSS in permissive viewers. Escape backticks/newlines and sanitize raw HTML tags.

5. **`[NIT]` Unpinned caret dependency ranges**
   - `frontend/package.json:12-30`: `"lucide-react": "^0.511.0"`, `"react": "^19.1.0"`, etc. No suspicious packages; pin versions or enforce `npm ci` in CI.
   - Verified absent: hardcoded secrets/`.env`, `dangerouslySetInnerHTML`/`eval`, missing `credentials: 'omit'`, path traversal in `download` filenames.

### Documented Standards Violations
- None. `AGENTS.md` and `docs/agents/domain.md` contain no coding-style rules; `GLOSSARY.md` and `docs/adr/` are absent (ignored per `docs/agents/domain.md`).

### Fowler Smells

1. **`[MAJOR]` Divergent Change / Large Module**
   - `frontend/src/store/useWorkspaceStore.tsx:110-209, 1678-1748`:
     ```ts
     export interface WorkspaceContextValue { // 67 fields across 1,761 lines
     ```
   - One provider mixes settings, health checks, upload/CRUD, viewport listeners, modals, drafts, and Pass 1–3 inference; every draft keystroke re-renders all consumers. Split into scoped contexts (settings/transport, workspace/inference, UI/drafts).

2. **`[NIT]` Duplicated Code & Repeated Switches**
   - `crypto.randomUUID` fallback copied in 5 files: `demoClient.ts:56-61`, `paperlensClient.ts:111-116`, `useWorkspaceStore.tsx:104-109`, `notebook.ts:16-21`, `storage.ts:29-34`.
   - Escape/focus-restore/backdrop modal boilerplate copied across 4 modals (`BackendSettingsModal.tsx:76-109`, `ConfirmDeleteModal.tsx:26-54`, `ConfirmDiscardDraftModal.tsx:16-44`, `PaperReplacementModal.tsx:19-47`).
   - Repeated `switch (status)` over `BackendConnectionStatus` in `BackendSettingsModal.tsx:6-45` and `Sidebar.tsx:17-31`. Extract shared helpers/shell.

3. **`[NIT]` Layer Inversion (`utils` → `components`)**
   - `frontend/src/utils/exportUtils.ts:1`: `import { formatCitationLabel } from '../components/CitationPill';`. Move `formatCitationLabel` into `utils/`.

---

## Spec Review (Goldfish & AST Drift Audit)

1. **`[MAJOR]` Read-only `GET /health` disabled during `inFlight` and mutates `baseUrl`**
   - **Spec** (`docs/designs/paperlens-web-frontend.md:148`): "While `inFlight !== null`, disable ... saving a different `baseUrl`. Switching to view other notebooks, reading history, exporting, editing pinned notes, and running read-only `GET /health` remain enabled."
   - **Code**: `frontend/src/components/BackendSettingsModal.tsx:274` sets `disabled={isTesting || (!settings.demoMode && isLocked)}` on `Test Connection`, blocking `GET /health` during live requests. Additionally, `frontend/src/store/useWorkspaceStore.tsx:599-606` (`testConnection`) writes `normalized` into `settings.baseUrl` and `localStorage` instead of staying read-only.

2. **`[MAJOR]` Uploaded Demo Mode papers 404 after reload**
   - **Spec** (`docs/designs/paperlens-web-frontend.md:223-224`): "`GET /papers`: returns `[\"attention_is_all_you_need\", ...anyDemoUploadedPaperIds]`" and "`POST /upload`: ... registers it in the demo session paper list".
   - **Code**: `frontend/src/store/useWorkspaceStore.tsx:349-355` calls `createDemoPaperLensClient({ delayMs: demoDelayMs, onLog: appendLog })` without passing `initialPaperIds` (supported in `frontend/src/api/demoClient.ts:51,119`) from `paperlens.workspace.demo.v1`'s `paperMetadataCache`. After reload, previously uploaded demo papers drop from `GET /papers` and trigger `404` in `requirePaper` (`demoClient.ts:146-154`) on Pass 1/2/3.

3. **`[MAJOR]` Missing manual `GET /health` retry on offline notice**
   - **Spec** (`docs/designs/paperlens-web-frontend.md:124`): "`GET /health` runs automatically once on app mount ... whenever the user clicks `Test Connection` or saves a new `baseUrl` in Backend Settings, and on manual retry from an offline notice."
   - **Code**: `frontend/src/components/PaperPickerPanel.tsx:192-222` renders only a `Backend Settings` button in the offline error box; no inline retry button triggers `GET /health`.

4. **`[MAJOR]` Section Navigator clears `pendingQuestion` and draft while `inFlight !== null`**
   - **Spec** (`docs/designs/paperlens-web-frontend.md:151-153`): "On HTTP error, timeout, or network failure: ... Preserve the user's unsent composer draft (`section_query`, `student_answer`, or `verified_student_notes`) and preserve `pendingQuestion` unchanged so no writing is lost."
   - **Code**: `frontend/src/components/RightDrawerShell.tsx:148-158` keeps section buttons enabled during `inFlight`, and `frontend/src/store/useWorkspaceStore.tsx:997-1010` (`selectSectionForPass2`) lacks an `inFlight` guard. Clicking a section mid-`pass2_grade` wipes `pendingQuestion` and `pass2AnswerDraft` before failure rollback can preserve them.

5. **`[NIT]` Incomplete `localStorage` hydration shape validation**
   - **Spec** (`docs/designs/paperlens-web-frontend.md:162`): "Validate `schemaVersion === 1` and basic structural shape on load."
   - **Code**: `frontend/src/utils/storage.ts:144-160` (`isValidNotebook`) omits `pendingQuestion` and `paperContextStartMessageId`. A stored notebook missing `pendingQuestion` (`undefined`) passes validation and throws in `frontend/src/components/BottomComposer.tsx:523` (`pendingQuestion !== null` evaluates true and reads `pendingQuestion.sectionMatched`).

6. **`[NIT]` Monospace font used outside restricted elements**
   - **Spec** (`docs/designs/paperlens-web-frontend.md:93`): "Monospace font stack (restricted strictly to `paper_id`, section tags, page badges, metrics, linked concept pills, and endpoint settings)"
   - **Code**: `font-mono` is also applied to pass headers, Five Cs labels, score/verdict badges, and system notices (`Pass1Card.tsx:36,148`, `Pass2GradeCard.tsx:41,64,72`, `Pass2QuestionCard.tsx:57,90`, `Pass3Card.tsx:27`, `ChatTimeline.tsx:54`, `UserMessageBubble.tsx:36,48,60`).

---

## Actionable Remediation Checklist

- [x] Validate nested `localStorage` schemas (`pendingQuestion`, `paperContextStartMessageId`, `paperMetadataCache` entries, prototype-key stripping) and HTTP JSON response shapes in `storage.ts` and `paperlensClient.ts`.
- [x] Enforce a max PDF upload byte cap (e.g. `50 MB`) and `%PDF-` header validation before uploading in `notebook.ts` / `WorkspaceNotebookContext.tsx`.
- [x] Reject `baseUrl` values containing embedded credentials (`username`/`password`), query strings (`search`), or fragments (`hash`) in `paperlensClient.ts`.
- [x] Split `useWorkspaceStore.tsx` into focused scoped contexts/modules (`UiShellContext.tsx`, `DraftsContext.tsx`, `SettingsConnectionContext.tsx`, `WorkspaceNotebookContext.tsx`, and thin `useWorkspaceStore.tsx` composer) so keystrokes do not re-render unrelated consumers and module cohesion improves.
- [x] Keep read-only `GET /health` (`Test Connection`) enabled while `inFlight !== null`, and ensure `testConnection` never mutates `settings.baseUrl` during `inFlight` (strictly read-only, separate from `Save URL`).
- [x] Pass persisted Demo Mode `paperMetadataCache` IDs and metadata into `createDemoPaperLensClient({ initialPaperIds, initialPapers })` so uploaded Demo Mode papers survive page reload without 404.
- [x] Add a manual `Retry Connection` (`GET /health`) button on offline notices (`PaperPickerPanel.tsx` and attached-paper offline banner in `App.tsx`).
- [x] Disable Section Navigator triggers and guard `selectSectionForPass2` while `inFlight !== null` so `pendingQuestion` and Answer drafts cannot be wiped mid-request.
- [x] Clean up high-value nits: move `formatCitationLabel` into `utils/citation.ts`, extract shared `createId()` helper in `utils/id.ts`, restrict `font-mono` strictly to spec-allowed elements, and escape backticks/newlines and raw HTML tags in Markdown export (`utils/exportUtils.ts`).

## Remediation Verification

- `npm run typecheck` (`tsc --noEmit`): passed (0 errors)
- `npm test` (`vitest run`): 18 test files passed, 110 tests passed (including targeted regression tests for all remediated findings)
- `npm run build` (`vite build`): passed (clean production bundle)
