import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { PaperLensApiError } from '../api/paperlensClient';
import type {
  AgentHistoryTurn,
  AgentSessionStatePayload,
  AgentStage,
  AssistantAgentMessage,
  AssistantPass1Message,
  AssistantPass2GradeMessage,
  AssistantPass2QuestionMessage,
  AssistantPass3Message,
  CachedPaperMetadata,
  ChatMessage,
  ChatMode,
  Difficulty,
  InFlightOperation,
  InFlightState,
  PaperLensTransport,
  Pass1Response,
  Pass2GradeResponse,
  Pass2QuestionResponse,
  Pass3Response,
  PassNumber,
  PinnedNote,
  StudyNotebook,
  UserAgentMessage,
  UserPass1Message,
  UserPass2AnswerMessage,
  UserPass2QuestionMessage,
  UserPass3Message,
  WorkspaceMode,
  WorkspaceStorageEnvelope,
} from '../types/paperlens';
import { createId } from '../utils/id';
import {
  applyPaperBinding,
  createNotebookWithPaper,
  validatePdfFile,
  validatePdfHeader,
  type PaperAttachmentInput,
} from '../utils/notebook';
import { createEmptyNotebook, loadWorkspace, saveWorkspace } from '../utils/storage';
import { useDrafts } from './DraftsContext';
import { useSettingsConnection } from './SettingsConnectionContext';
import { useUiShell } from './UiShellContext';

export interface PendingPaperReplacement {
  chatId: string;
  paper: PaperAttachmentInput;
}

export interface PendingSectionSwitch {
  chatId: string;
  sectionQuery: string;
}

export type InferenceOperation = Exclude<InFlightOperation, 'upload'>;

export interface ExecuteInferenceOptions<TResult> {
  operation: InferenceOperation;
  chatId?: string;
  optimisticUserMessage?: ChatMessage;
  execute: (transport: PaperLensTransport, signal: AbortSignal) => Promise<TResult>;
  onCommit: (
    notebook: StudyNotebook,
    result: TResult,
    meta: { nowIso: string; optimisticUserMessage?: ChatMessage },
  ) => StudyNotebook;
}

export type ExecuteInferenceResult<TResult> =
  | { ok: true; result: TResult }
  | { ok: false; reason: 'locked' | 'unconfigured' | 'aborted' | 'error' };

export interface WorkspaceNotebookContextValue {
  workspace: WorkspaceStorageEnvelope;
  activeNotebook: StudyNotebook;
  rightDrawerOpen: boolean;
  inFlight: InFlightState | null;
  pendingDeleteChatId: string | null;
  pendingPaperReplacement: PendingPaperReplacement | null;
  pendingSectionSwitch: PendingSectionSwitch | null;

  // Notebook CRUD
  createNotebook: () => StudyNotebook;
  selectNotebook: (chatId: string) => void;
  renameNotebook: (chatId: string, rawTitle: string) => boolean;
  requestDeleteNotebook: (chatId: string) => void;
  cancelDeleteNotebook: () => void;
  confirmDeleteNotebook: () => void;
  updateNotebook: (chatId: string, updater: (nb: StudyNotebook) => StudyNotebook) => void;
  deleteNotebook: (chatId: string) => void;
  setActivePass: (pass: PassNumber) => void;
  setChatMode: (mode: ChatMode) => void;
  cachePaperMetadata: (meta: CachedPaperMetadata) => void;

  // Paper upload, indexed paper selection & replacement
  uploadPaperFiles: (files: FileList | File[], targetChatId?: string) => Promise<void>;
  selectIndexedPaper: (paperId: string, targetChatId?: string) => void;
  resolvePaperReplacement: (choice: 'new_notebook' | 'replace_current' | 'cancel') => void;

  // Section Navigator -> Pass 2 switch & draft guard
  selectSectionForPass2: (sectionQuery: string) => void;
  confirmSectionSwitch: () => void;
  cancelSectionSwitch: () => void;

  // Pass 1, 2, 3 inference & Pinned Notes
  askPass2Question: (
    sectionQuery: string,
    difficulty: Difficulty,
    targetChatId?: string,
  ) => Promise<boolean>;
  submitPass2Answer: (studentAnswer: string, targetChatId?: string) => Promise<boolean>;
  skipPendingQuestion: (targetChatId?: string) => void;
  togglePinGradeMessage: (gradeMessageId: string, targetChatId?: string) => void;
  addPinnedNote: (text: string, targetChatId?: string) => boolean;
  updatePinnedNote: (noteId: string, text: string, targetChatId?: string) => boolean;
  deletePinnedNote: (noteId: string, targetChatId?: string) => void;
  sendPinnedNotesToPass3: () => void;
  runPass3Synthesis: (verifiedStudentNotes: string, targetChatId?: string) => Promise<boolean>;
  sendAgentMessage: (message: string, targetChatId?: string) => Promise<boolean>;
  executeInference: <TResult>(
    options: ExecuteInferenceOptions<TResult>,
  ) => Promise<ExecuteInferenceResult<TResult>>;
  runPass1Triage: (targetChatId?: string) => Promise<boolean>;
  setInFlight: (next: InFlightState | null) => void;
  cancelInFlight: () => void;
}

const WorkspaceNotebookContext = createContext<WorkspaceNotebookContextValue | null>(null);

interface ScopedWorkspaceState {
  mode: WorkspaceMode;
  data: WorkspaceStorageEnvelope;
}

export interface WorkspaceNotebookProviderProps {
  children: ReactNode;
  initialMode: WorkspaceMode;
  initialWorkspace: WorkspaceStorageEnvelope;
  inFlightRef: MutableRefObject<InFlightState | null>;
}

export function WorkspaceNotebookProvider({
  children,
  initialMode,
  initialWorkspace,
  inFlightRef,
}: WorkspaceNotebookProviderProps) {
  const {
    settings,
    mode,
    getTransport,
    addIndexedPaper,
    reportStorageNotice,
  } = useSettingsConnection();

  const {
    isDesktop,
    rightDrawerDesktopPref,
    rightDrawerMobileOpen,
    openSettingsModal,
    setChatError,
    setChatNotice,
    clearChatBanners,
  } = useUiShell();

  const {
    pass2AnswerDraftsRef,
    setPass2AnswerDraft,
    setPass3NotesDraft,
    requestSectionQuery,
    requestPass3NotesTransfer,
    clearDrafts,
  } = useDrafts();

  const [scopedWorkspace, setScopedWorkspace] = useState<ScopedWorkspaceState>({
    mode: initialMode,
    data: initialWorkspace,
  });
  const [inFlight, setInFlightState] = useState<InFlightState | null>(null);
  const [pendingDeleteChatId, setPendingDeleteChatId] = useState<string | null>(null);
  const [pendingPaperReplacement, setPendingPaperReplacement] =
    useState<PendingPaperReplacement | null>(null);
  const [pendingSectionSwitch, setPendingSectionSwitch] =
    useState<PendingSectionSwitch | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const workspace = scopedWorkspace.data;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const requestIdRef = useRef(0);

  const setInFlight = useCallback(
    (next: InFlightState | null) => {
      inFlightRef.current = next;
      setInFlightState(next);
    },
    [inFlightRef],
  );

  const setWorkspace = useCallback(
    (updater: (prev: WorkspaceStorageEnvelope) => WorkspaceStorageEnvelope) => {
      setScopedWorkspace((prev) => ({
        mode: prev.mode,
        data: updater(prev.data),
      }));
    },
    [],
  );

  // Switch isolated workspace namespace cleanly whenever Demo Mode toggles
  useEffect(() => {
    if (scopedWorkspace.mode === mode) return;
    const loaded = loadWorkspace(mode);
    if (loaded.recoveryReason) {
      reportStorageNotice(loaded.recoveryReason);
    }
    setScopedWorkspace({ mode, data: loaded.data });
    clearChatBanners();
    clearDrafts();
    setPendingDeleteChatId(null);
    setPendingPaperReplacement(null);
    setPendingSectionSwitch(null);
  }, [mode, scopedWorkspace.mode, clearChatBanners, clearDrafts, reportStorageNotice]);

  // Persist workspace strictly to its matching storage namespace
  useEffect(() => {
    const res = saveWorkspace(scopedWorkspace.mode, scopedWorkspace.data);
    if (!res.ok && res.quotaExceeded && res.error) {
      reportStorageNotice(res.error);
    }
  }, [scopedWorkspace, reportStorageNotice]);

  const createNotebook = useCallback((): StudyNotebook => {
    const fresh = createEmptyNotebook();
    setWorkspace((prev) => ({
      ...prev,
      activeChatId: fresh.id,
      chats: [fresh, ...prev.chats],
    }));
    return fresh;
  }, [setWorkspace]);

  const selectNotebook = useCallback(
    (chatId: string) => {
      setWorkspace((prev) => {
        if (!prev.chats.some((c) => c.id === chatId)) return prev;
        return {
          ...prev,
          activeChatId: chatId,
        };
      });
    },
    [setWorkspace],
  );

  const renameNotebook = useCallback(
    (chatId: string, rawTitle: string): boolean => {
      const trimmed = rawTitle.trim();
      if (!trimmed) {
        return false;
      }
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) =>
          chat.id === chatId
            ? {
                ...chat,
                title: trimmed,
                hasCustomTitle: true,
                updatedAt: nowIso,
              }
            : chat,
        ),
      }));
      return true;
    },
    [setWorkspace],
  );

  const updateNotebook = useCallback(
    (chatId: string, updater: (nb: StudyNotebook) => StudyNotebook) => {
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) => (chat.id === chatId ? updater(chat) : chat)),
      }));
    },
    [setWorkspace],
  );

  const deleteNotebook = useCallback(
    (chatId: string) => {
      if (inFlightRef.current?.chatId === chatId) return;
      setWorkspace((prev) => {
        const remaining = prev.chats.filter((c) => c.id !== chatId);
        if (remaining.length === 0) {
          const fresh = createEmptyNotebook();
          return {
            ...prev,
            activeChatId: fresh.id,
            chats: [fresh],
          };
        }
        const nextActive =
          prev.activeChatId === chatId
            ? [...remaining].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0].id
            : prev.activeChatId;
        return {
          ...prev,
          activeChatId: nextActive,
          chats: remaining,
        };
      });
    },
    [inFlightRef, setWorkspace],
  );

  const requestDeleteNotebook = useCallback(
    (chatId: string) => {
      if (inFlightRef.current?.chatId === chatId) return;
      setPendingDeleteChatId(chatId);
    },
    [inFlightRef],
  );

  const cancelDeleteNotebook = useCallback(() => {
    setPendingDeleteChatId(null);
  }, []);

  const confirmDeleteNotebook = useCallback(() => {
    if (!pendingDeleteChatId) return;
    if (inFlightRef.current?.chatId === pendingDeleteChatId) {
      setPendingDeleteChatId(null);
      return;
    }
    deleteNotebook(pendingDeleteChatId);
    setPendingDeleteChatId(null);
  }, [deleteNotebook, inFlightRef, pendingDeleteChatId]);

  const setActivePass = useCallback(
    (pass: PassNumber) => {
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) =>
          chat.id === prev.activeChatId ? { ...chat, currentPass: pass } : chat,
        ),
      }));
    },
    [setWorkspace],
  );

  const cachePaperMetadata = useCallback(
    (meta: CachedPaperMetadata) => {
      setWorkspace((prev) => ({
        ...prev,
        paperMetadataCache: {
          ...prev.paperMetadataCache,
          [meta.paperId]: meta,
        },
      }));
    },
    [setWorkspace],
  );

  const attachOrPromptPaper = useCallback(
    (chatId: string, paper: PaperAttachmentInput, nowIso = new Date().toISOString()) => {
      const targetChat = workspaceRef.current.chats.find((c) => c.id === chatId);
      if (!targetChat) return;

      if (targetChat.messages.length === 0 || targetChat.paperId === paper.paperId) {
        updateNotebook(chatId, (nb) => applyPaperBinding(nb, paper, { nowIso }));
      } else {
        setPendingPaperReplacement({ chatId, paper });
      }
    },
    [updateNotebook],
  );

  const uploadPaperFiles = useCallback(
    async (files: FileList | File[], targetChatId?: string) => {
      if (inFlightRef.current !== null) return;
      const list = Array.from(files);
      if (list.length === 0) return;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      setChatError(originChatId, null);
      setChatNotice(originChatId, null);

      const file = list[0];
      const validationError = validatePdfFile(file);
      if (validationError) {
        setChatError(originChatId, validationError);
        return;
      }

      if (!settingsRef.current.demoMode && settingsRef.current.baseUrl.trim() === '') {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
        );
        return;
      }

      const transport = getTransport();
      if (!transport) {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before uploading a PDF.',
        );
        return;
      }

      const requestId = ++requestIdRef.current;
      const abortController = new AbortController();
      const lock: InFlightState = {
        requestId,
        chatId: originChatId,
        operation: 'upload',
        startedAt: Date.now(),
        abortController,
      };
      setInFlight(lock);

      const getCurrentInFlightRequestId = () => inFlightRef.current?.requestId ?? null;

      const headerError = await validatePdfHeader(file);
      if (getCurrentInFlightRequestId() !== requestId) {
        return;
      }
      if (headerError) {
        setInFlight(null);
        setChatError(originChatId, headerError);
        return;
      }

      if (list.length > 1) {
        setChatNotice(
          originChatId,
          `Multiple files dropped — processing only "${file.name}".`,
        );
      }

      try {
        const res = await transport.uploadPdf(file, { signal: abortController.signal });
        if (getCurrentInFlightRequestId() !== requestId) {
          return;
        }

        setInFlight(null);

        const nowIso = new Date().toISOString();
        const cachedMeta: CachedPaperMetadata = {
          paperId: res.paper_id,
          filename: res.filename,
          numChunks: res.num_chunks,
          sections: [...res.sections],
          cachedAt: nowIso,
        };

        cachePaperMetadata(cachedMeta);
        addIndexedPaper(res.paper_id);
        attachOrPromptPaper(originChatId, cachedMeta, nowIso);
      } catch (err) {
        if (getCurrentInFlightRequestId() !== requestId) {
          return;
        }
        setInFlight(null);

        if (err instanceof PaperLensApiError && err.code === 'ABORTED') {
          setChatNotice(originChatId, 'Upload cancelled on client.');
          return;
        }

        setChatError(
          originChatId,
          err instanceof Error ? err.message : 'Unable to upload PDF. Please try again.',
        );
      }
    },
    [
      addIndexedPaper,
      attachOrPromptPaper,
      cachePaperMetadata,
      getTransport,
      inFlightRef,
      openSettingsModal,
      setChatError,
      setChatNotice,
      setInFlight,
    ],
  );

  const selectIndexedPaper = useCallback(
    (paperId: string, targetChatId?: string) => {
      if (inFlightRef.current !== null) return;
      const trimmedId = paperId.trim();
      if (!trimmedId) return;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      setChatError(originChatId, null);

      const cached = workspaceRef.current.paperMetadataCache[trimmedId];
      const paper: PaperAttachmentInput = cached
        ? {
            paperId: cached.paperId,
            filename: cached.filename,
            numChunks: cached.numChunks,
            sections: [...cached.sections],
          }
        : {
            paperId: trimmedId,
            filename: trimmedId,
            numChunks: null,
            sections: [],
          };

      attachOrPromptPaper(originChatId, paper);
    },
    [attachOrPromptPaper, inFlightRef, setChatError],
  );

  const resolvePaperReplacement = useCallback(
    (choice: 'new_notebook' | 'replace_current' | 'cancel') => {
      const pending = pendingPaperReplacement;
      setPendingPaperReplacement(null);
      if (!pending || choice === 'cancel') return;

      const nowIso = new Date().toISOString();
      if (choice === 'new_notebook') {
        const fresh = createNotebookWithPaper(pending.paper, nowIso);
        setWorkspace((prev) => ({
          ...prev,
          activeChatId: fresh.id,
          chats: [fresh, ...prev.chats],
        }));
        return;
      }

      updateNotebook(pending.chatId, (nb) =>
        applyPaperBinding(nb, pending.paper, { replaceInPlace: true, nowIso }),
      );
      setPass2AnswerDraft(pending.chatId, '');
    },
    [pendingPaperReplacement, setPass2AnswerDraft, setWorkspace, updateNotebook],
  );

  const applySectionSelectionForPass2 = useCallback(
    (chatId: string, sectionQuery: string) => {
      setPass2AnswerDraft(chatId, '');
      setWorkspace((prev) => ({
        ...prev,
        chats: prev.chats.map((chat) =>
          chat.id === chatId ? { ...chat, currentPass: 2, pendingQuestion: null } : chat,
        ),
      }));
      requestSectionQuery(chatId, sectionQuery);
    },
    [requestSectionQuery, setPass2AnswerDraft, setWorkspace],
  );

  const selectSectionForPass2 = useCallback(
    (sectionQuery: string) => {
      if (inFlightRef.current !== null) return;
      const trimmed = sectionQuery.trim();
      if (!trimmed) return;
      const chatId = workspaceRef.current.activeChatId;
      const targetChat = workspaceRef.current.chats.find((c) => c.id === chatId);
      const currentDraft = pass2AnswerDraftsRef.current[chatId] ?? '';

      if (targetChat?.pendingQuestion !== null && currentDraft.trim().length > 0) {
        setPendingSectionSwitch({ chatId, sectionQuery: trimmed });
        return;
      }

      applySectionSelectionForPass2(chatId, trimmed);
    },
    [applySectionSelectionForPass2, inFlightRef, pass2AnswerDraftsRef],
  );

  const confirmSectionSwitch = useCallback(() => {
    const pending = pendingSectionSwitch;
    setPendingSectionSwitch(null);
    if (!pending || inFlightRef.current !== null) return;
    applySectionSelectionForPass2(pending.chatId, pending.sectionQuery);
  }, [applySectionSelectionForPass2, inFlightRef, pendingSectionSwitch]);

  const cancelSectionSwitch = useCallback(() => {
    setPendingSectionSwitch(null);
  }, []);

  const executeInference = useCallback(
    async <TResult,>(
      options: ExecuteInferenceOptions<TResult>,
    ): Promise<ExecuteInferenceResult<TResult>> => {
      if (inFlightRef.current !== null) {
        return { ok: false, reason: 'locked' };
      }

      const originChatId = options.chatId ?? workspaceRef.current.activeChatId;
      setChatError(originChatId, null);
      setChatNotice(originChatId, null);

      if (!settingsRef.current.demoMode && settingsRef.current.baseUrl.trim() === '') {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before running analysis.',
        );
        return { ok: false, reason: 'unconfigured' };
      }

      const transport = getTransport();
      if (!transport) {
        openSettingsModal(
          'Configure your Colab ngrok URL or enable Demo Mode before running analysis.',
        );
        return { ok: false, reason: 'unconfigured' };
      }

      const requestId = ++requestIdRef.current;
      const abortController = new AbortController();
      const lock: InFlightState = {
        requestId,
        chatId: originChatId,
        operation: options.operation,
        startedAt: Date.now(),
        abortController,
        optimisticUserMessage: options.optimisticUserMessage,
      };
      setInFlight(lock);

      const getCurrentInFlightRequestId = () => inFlightRef.current?.requestId ?? null;

      try {
        const result = await options.execute(transport, abortController.signal);
        if (getCurrentInFlightRequestId() !== requestId) {
          return { ok: false, reason: 'aborted' };
        }

        setInFlight(null);
        const nowIso = new Date().toISOString();
        updateNotebook(originChatId, (nb) =>
          options.onCommit(nb, result, {
            nowIso,
            optimisticUserMessage: options.optimisticUserMessage,
          }),
        );
        return { ok: true, result };
      } catch (err) {
        if (getCurrentInFlightRequestId() !== requestId) {
          return { ok: false, reason: 'aborted' };
        }

        setInFlight(null);

        if (err instanceof PaperLensApiError && err.code === 'ABORTED') {
          setChatNotice(
            originChatId,
            'Request cancelled on client. Note: the Colab GPU may finish the previous run before accepting the next request.',
          );
          return { ok: false, reason: 'aborted' };
        }

        setChatError(
          originChatId,
          err instanceof Error ? err.message : 'Inference request failed. Please try again.',
        );
        return { ok: false, reason: 'error' };
      }
    },
    [
      getTransport,
      inFlightRef,
      openSettingsModal,
      setChatError,
      setChatNotice,
      setInFlight,
      updateNotebook,
    ],
  );

  const runPass1Triage = useCallback(
    async (targetChatId?: string): Promise<boolean> => {
      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const optimisticUserMessage: UserPass1Message = {
        id: createId('u_p1'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass1',
        label: 'Run Pass 1: Triage & Context',
      };

      const outcome = await executeInference({
        operation: 'pass1',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) => transport.runPass1(paperId, { signal }),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantMsg: AssistantPass1Message = {
            id: createId('a_p1'),
            createdAt: nowIso,
            kind: 'assistant_pass1',
            output: response.output,
            metrics: response.metrics,
          };
          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            messages: [...nb.messages, ...appended],
          };
        },
      });

      return outcome.ok;
    },
    [executeInference],
  );

  const askPass2Question = useCallback(
    async (
      sectionQuery: string,
      difficulty: Difficulty,
      targetChatId?: string,
    ): Promise<boolean> => {
      const trimmedQuery = sectionQuery.trim();
      if (!trimmedQuery) return false;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const optimisticUserMessage: UserPass2QuestionMessage = {
        id: createId('u_p2q'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass2_question',
        sectionQuery: trimmedQuery,
        difficulty,
      };

      const outcome = await executeInference({
        operation: 'pass2_question',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) =>
          transport.runPass2Question(
            {
              paper_id: paperId,
              section_query: trimmedQuery,
              difficulty,
            },
            { signal },
          ),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantId = createId('a_p2q');
          const assistantMsg: AssistantPass2QuestionMessage = {
            id: assistantId,
            createdAt: nowIso,
            kind: 'assistant_pass2_question',
            sectionQuery: trimmedQuery,
            sectionMatched: response.section_matched,
            pages: [...response.pages],
            output: response.output,
            metrics: response.metrics,
          };
          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            currentPass: 2,
            pendingQuestion: {
              question: response.output.question,
              sectionQuery: trimmedQuery,
              sectionMatched: response.section_matched,
              pages: [...response.pages],
              difficulty: response.output.difficulty_level,
              messageId: assistantId,
            },
            messages: [...nb.messages, ...appended],
          };
        },
      });

      if (outcome.ok) {
        setPass2AnswerDraft(originChatId, '');
      }

      return outcome.ok;
    },
    [executeInference, setPass2AnswerDraft],
  );

  const submitPass2Answer = useCallback(
    async (studentAnswer: string, targetChatId?: string): Promise<boolean> => {
      const trimmedAnswer = studentAnswer.trim();
      if (!trimmedAnswer) return false;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId || !targetNotebook.pendingQuestion) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const pending = targetNotebook.pendingQuestion;
      const optimisticUserMessage: UserPass2AnswerMessage = {
        id: createId('u_p2a'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass2_answer',
        question: pending.question,
        sectionQuery: pending.sectionQuery,
        studentAnswer: trimmedAnswer,
      };

      const outcome = await executeInference({
        operation: 'pass2_grade',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) =>
          transport.runPass2Grade(
            {
              paper_id: paperId,
              section_query: pending.sectionQuery,
              question: pending.question,
              student_answer: trimmedAnswer,
            },
            { signal },
          ),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantId = createId('a_p2g');
          const assistantMsg: AssistantPass2GradeMessage = {
            id: assistantId,
            createdAt: nowIso,
            kind: 'assistant_pass2_grade',
            question: pending.question,
            sectionQuery: pending.sectionQuery,
            sectionMatched: pending.sectionMatched,
            studentAnswer: trimmedAnswer,
            output: response.output,
            metrics: response.metrics,
          };

          const shouldAutoPin =
            settingsRef.current.autoPinAccurateAnswers &&
            !response.output.is_distorted &&
            response.output.accuracy_score >= 70 &&
            !nb.pinnedNotes.some((n) => n.sourceMessageId === assistantId);

          const nextPinnedNotes: PinnedNote[] = shouldAutoPin
            ? [
                ...nb.pinnedNotes,
                {
                  id: createId('note'),
                  text: trimmedAnswer,
                  sourceMessageId: assistantId,
                  section: pending.sectionMatched,
                  isDistorted: false,
                  createdAt: nowIso,
                },
              ]
            : nb.pinnedNotes;

          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            pendingQuestion: null,
            pinnedNotes: nextPinnedNotes,
            messages: [...nb.messages, ...appended],
          };
        },
      });

      if (outcome.ok) {
        setPass2AnswerDraft(originChatId, '');
      }

      return outcome.ok;
    },
    [executeInference, setPass2AnswerDraft],
  );

  const skipPendingQuestion = useCallback(
    (targetChatId?: string) => {
      if (inFlightRef.current !== null) return;
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      setPass2AnswerDraft(chatId, '');
      updateNotebook(chatId, (nb) => ({
        ...nb,
        pendingQuestion: null,
      }));
    },
    [inFlightRef, setPass2AnswerDraft, updateNotebook],
  );

  const togglePinGradeMessage = useCallback(
    (gradeMessageId: string, targetChatId?: string) => {
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      updateNotebook(chatId, (nb) => {
        const existingIndex = nb.pinnedNotes.findIndex(
          (note) => note.sourceMessageId === gradeMessageId,
        );
        if (existingIndex >= 0) {
          return {
            ...nb,
            updatedAt: nowIso,
            pinnedNotes: nb.pinnedNotes.filter((note) => note.sourceMessageId !== gradeMessageId),
          };
        }

        const gradeMsg = nb.messages.find(
          (msg): msg is AssistantPass2GradeMessage =>
            msg.kind === 'assistant_pass2_grade' && msg.id === gradeMessageId,
        );
        if (!gradeMsg) return nb;

        const text = gradeMsg.studentAnswer.trim();
        if (!text) return nb;

        const newNote: PinnedNote = {
          id: createId('note'),
          text,
          sourceMessageId: gradeMsg.id,
          section: gradeMsg.sectionMatched,
          isDistorted: gradeMsg.output.is_distorted,
          createdAt: nowIso,
        };

        return {
          ...nb,
          updatedAt: nowIso,
          pinnedNotes: [...nb.pinnedNotes, newNote],
        };
      });
    },
    [updateNotebook],
  );

  const addPinnedNote = useCallback(
    (text: string, targetChatId?: string): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      const note: PinnedNote = {
        id: createId('note'),
        text: trimmed,
        createdAt: nowIso,
      };
      updateNotebook(chatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        pinnedNotes: [...nb.pinnedNotes, note],
      }));
      return true;
    },
    [updateNotebook],
  );

  const updatePinnedNote = useCallback(
    (noteId: string, text: string, targetChatId?: string): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      updateNotebook(chatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        pinnedNotes: nb.pinnedNotes.map((note) =>
          note.id === noteId ? { ...note, text: trimmed } : note,
        ),
      }));
      return true;
    },
    [updateNotebook],
  );

  const deletePinnedNote = useCallback(
    (noteId: string, targetChatId?: string) => {
      const chatId = targetChatId ?? workspaceRef.current.activeChatId;
      const nowIso = new Date().toISOString();
      updateNotebook(chatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        pinnedNotes: nb.pinnedNotes.filter((note) => note.id !== noteId),
      }));
    },
    [updateNotebook],
  );

  const sendPinnedNotesToPass3 = useCallback(() => {
    const chatId = workspaceRef.current.activeChatId;
    const targetChat = workspaceRef.current.chats.find((c) => c.id === chatId);
    if (!targetChat || !targetChat.paperId || targetChat.pinnedNotes.length === 0) {
      return;
    }

    const notes = targetChat.pinnedNotes.map((n) => n.text.trim()).filter(Boolean);
    if (notes.length === 0) return;

    // Switch to Pass 3 WITHOUT clearing any active Pass 2 pendingQuestion
    setWorkspace((prev) => ({
      ...prev,
      chats: prev.chats.map((chat) =>
        chat.id === chatId ? { ...chat, currentPass: 3 } : chat,
      ),
    }));
    requestPass3NotesTransfer(chatId, notes);
  }, [requestPass3NotesTransfer, setWorkspace]);

  const runPass3Synthesis = useCallback(
    async (verifiedStudentNotes: string, targetChatId?: string): Promise<boolean> => {
      const trimmedNotes = verifiedStudentNotes.trim();
      if (!trimmedNotes) return false;

      const originChatId = targetChatId ?? workspaceRef.current.activeChatId;
      const targetNotebook = workspaceRef.current.chats.find((c) => c.id === originChatId);
      if (!targetNotebook || !targetNotebook.paperId) {
        return false;
      }

      const paperId = targetNotebook.paperId;
      const optimisticUserMessage: UserPass3Message = {
        id: createId('u_p3'),
        createdAt: new Date().toISOString(),
        kind: 'user_pass3',
        verifiedStudentNotes: trimmedNotes,
      };

      const outcome = await executeInference({
        operation: 'pass3',
        chatId: originChatId,
        optimisticUserMessage,
        execute: (transport, signal) =>
          transport.runPass3Synthesize(
            {
              paper_id: paperId,
              verified_student_notes: trimmedNotes,
            },
            { signal },
          ),
        onCommit: (nb, response, { nowIso, optimisticUserMessage: userTurn }) => {
          const assistantMsg: AssistantPass3Message = {
            id: createId('a_p3'),
            createdAt: nowIso,
            kind: 'assistant_pass3',
            verifiedStudentNotes: trimmedNotes,
            output: response.output,
            metrics: response.metrics,
          };
          const appended = userTurn ? [userTurn, assistantMsg] : [assistantMsg];
          return {
            ...nb,
            updatedAt: nowIso,
            messages: [...nb.messages, ...appended],
          };
        },
      });

      if (outcome.ok) {
        setPass3NotesDraft(originChatId, '');
      }

      return outcome.ok;
    },
    [executeInference, setPass3NotesDraft],
  );

  const sendAgentMessage = useCallback(
    async (rawMessage: string, targetChatId?: string): Promise<boolean> => {
      const trimmed = rawMessage.trim();
      if (!trimmed) return false;
      if (inFlightRef.current !== null) return false;

      const ws = workspaceRef.current;
      const originChatId = targetChatId ?? ws.activeChatId;
      const notebook = ws.chats.find((c) => c.id === originChatId);
      if (!notebook || !notebook.paperId) return false;

      if (!settingsRef.current.demoMode && !settingsRef.current.baseUrl) {
        setChatError(
          originChatId,
          'Configure a backend URL in Backend Settings or enable Demo Mode first.',
        );
        openSettingsModal();
        return false;
      }

      const currentRequestId = ++requestIdRef.current;
      const abortController = new AbortController();
      const nowIso = new Date().toISOString();

      const userMsg: UserAgentMessage = {
        id: createId('u_ag'),
        createdAt: nowIso,
        kind: 'user_agent',
        text: trimmed,
      };
      const assistantMsgId = createId('a_ag');
      const assistantMsg: AssistantAgentMessage = {
        id: assistantMsgId,
        createdAt: nowIso,
        kind: 'assistant_agent',
        isStreaming: true,
        introText: '',
        proseText: '',
        nextStepText: '',
        suggestionChips: [],
      };

      const derivedStage: AgentStage =
        notebook.pendingQuestion !== null
          ? 'awaiting_answer'
          : notebook.stage ??
            (notebook.messages.some((m) => m.kind === 'assistant_pass1') ? 'triaged' : 'uploaded');

      const sessionState: AgentSessionStatePayload = {
        stage: derivedStage,
        last_section: notebook.lastSection ?? null,
        last_chunk_id: notebook.lastChunkId ?? null,
        last_question: notebook.lastQuestion ?? null,
        covered_sections: notebook.coveredSections ?? [],
        pending_question: notebook.pendingQuestion
          ? {
              question: notebook.pendingQuestion.question,
              section_query: notebook.pendingQuestion.sectionQuery,
              difficulty: notebook.pendingQuestion.difficulty,
            }
          : null,
        verified_notes: notebook.pinnedNotes.map((n) => n.text),
      };

      setChatError(originChatId, null);
      setChatNotice(originChatId, null);
      setInFlight({
        requestId: currentRequestId,
        chatId: originChatId,
        operation: 'agent_stream',
        startedAt: Date.now(),
        abortController,
      });

      updateNotebook(originChatId, (nb) => ({
        ...nb,
        updatedAt: nowIso,
        messages: [...nb.messages, userMsg, assistantMsg],
      }));

      const patchAssistant = (updater: (msg: AssistantAgentMessage) => AssistantAgentMessage) => {
        if (inFlightRef.current?.requestId !== currentRequestId) return;
        updateNotebook(originChatId, (nb) => ({
          ...nb,
          messages: nb.messages.map((m) =>
            m.id === assistantMsgId && m.kind === 'assistant_agent' ? updater(m) : m,
          ),
        }));
      };

      const transport = getTransport();
      if (!transport) {
        setInFlight(null);
        setChatError(
          originChatId,
          'Configure a backend URL in Backend Settings or enable Demo Mode first.',
        );
        openSettingsModal();
        return false;
      }
      const history: AgentHistoryTurn[] = notebook.messages
        .map((m): AgentHistoryTurn | null => {
          if (m.kind === 'user_agent') {
            return { role: 'user', content: m.text };
          }
          if (m.kind === 'user_pass2_answer') {
            return { role: 'user', content: m.studentAnswer };
          }
          if (m.kind === 'assistant_agent') {
            const combined = [m.introText, m.proseText, m.nextStepText]
              .map((s) => (s ?? '').trim())
              .filter(Boolean)
              .join('\n');
            if (!combined) return null;
            return { role: 'assistant', content: combined };
          }
          if (m.kind === 'assistant_pass2_question') {
            return { role: 'assistant', content: m.output.question };
          }
          return null;
        })
        .filter((t): t is AgentHistoryTurn => t !== null)
        .slice(-12)
        .map((t) => ({
          role: t.role,
          content: t.content.length > 600 ? `${t.content.slice(0, 597).trimEnd()}...` : t.content,
        }));

      const chatMode: ChatMode = notebook.chatMode ?? 'guided';

      const isStillCurrent = () => inFlightRef.current?.requestId === currentRequestId;
      let receivedAnyContent = false;
      try {
        await transport.streamAgentMessage(
          {
            paper_id: notebook.paperId,
            message: trimmed,
            mode: chatMode,
            history,
            preferred_section: null,
            preferred_difficulty: null,
            session_state: sessionState,
          },
          {
            onMeta(ev) {
              patchAssistant((m) => ({
                ...m,
                intent: ev.intent,
                passType: ev.pass_type,
                isHint: ev.is_hint,
              }));
            },
            onStatus(ev) {
              patchAssistant((m) => ({ ...m, statusLabel: ev.label }));
            },
            onToken(ev) {
              receivedAnyContent = true;
              patchAssistant((m) => {
                if (ev.target === 'intro') {
                  return { ...m, introText: (m.introText ?? '') + ev.delta };
                }
                if (ev.target === 'next_step') {
                  return { ...m, nextStepText: (m.nextStepText ?? '') + ev.delta };
                }
                return { ...m, proseText: (m.proseText ?? '') + ev.delta };
              });
            },
            onCard(ev) {
              if (!isStillCurrent()) return;
              receivedAnyContent = true;
              updateNotebook(originChatId, (nb) => {
                const messages = nb.messages.map((m) =>
                  m.id === assistantMsgId && m.kind === 'assistant_agent'
                    ? {
                        ...m,
                        statusLabel: undefined,
                        cardType: ev.cardType,
                        cardPayload: ev.payload,
                      }
                    : m,
                );
                let pendingQuestion = nb.pendingQuestion;
                let pinnedNotes = nb.pinnedNotes;
                let currentPass = nb.currentPass;
                let lastSection = nb.lastSection ?? null;
                if (ev.cardType === 'pass1') {
                  currentPass = 1;
                  pendingQuestion = null;
                } else if (ev.cardType === 'pass2_question') {
                  const p = ev.payload as Pass2QuestionResponse;
                  currentPass = 2;
                  lastSection = p.section_matched;
                  pendingQuestion = {
                    question: p.output.question,
                    sectionQuery: p.section_matched,
                    sectionMatched: p.section_matched,
                    pages: p.pages,
                    difficulty: p.output.difficulty_level,
                    messageId: assistantMsgId,
                  };
                } else if (ev.cardType === 'pass2_grade') {
                  const p = ev.payload as Pass2GradeResponse;
                  currentPass = 2;
                  pendingQuestion = null;
                  if (
                    settingsRef.current.autoPinAccurateAnswers &&
                    !p.output.is_distorted &&
                    p.output.accuracy_score >= 70 &&
                    !pinnedNotes.some((n) => n.text === trimmed)
                  ) {
                    pinnedNotes = [
                      ...pinnedNotes,
                      {
                        id: createId('pin'),
                        text: trimmed,
                        sourceMessageId: assistantMsgId,
                        section: nb.pendingQuestion?.sectionMatched,
                        isDistorted: false,
                        createdAt: new Date().toISOString(),
                      },
                    ];
                  }
                } else if (ev.cardType === 'pass3') {
                  currentPass = 3;
                }
                void (ev.payload as Pass1Response | Pass3Response);
                return {
                  ...nb,
                  currentPass,
                  pendingQuestion,
                  pinnedNotes,
                  lastSection,
                  messages,
                  updatedAt: new Date().toISOString(),
                };
              });
            },
            onSuggestions(ev) {
              patchAssistant((m) => ({ ...m, suggestionChips: ev.chips }));
            },
            onError(ev) {
              if (!isStillCurrent()) return;
              receivedAnyContent = true;
              patchAssistant((m) => ({
                ...m,
                statusLabel: undefined,
                errorDetail: ev.detail,
                errorCode: ev.code,
              }));
              setChatError(originChatId, ev.detail);
            },
            onDone(ev) {
              if (!isStillCurrent()) return;
              updateNotebook(originChatId, (nb) => ({
                ...nb,
                stage: ev.session_state.stage,
                lastSection: ev.session_state.last_section ?? nb.lastSection ?? null,
                lastChunkId:
                  ev.session_state.last_chunk_id !== undefined
                    ? ev.session_state.last_chunk_id
                    : nb.lastChunkId ?? null,
                lastQuestion:
                  ev.session_state.last_question !== undefined
                    ? ev.session_state.last_question
                    : nb.lastQuestion ?? null,
                coveredSections: ev.session_state.covered_sections,
                messages: nb.messages.map((m) =>
                  m.id === assistantMsgId && m.kind === 'assistant_agent'
                    ? { ...m, isStreaming: false, statusLabel: undefined }
                    : m,
                ),
              }));
            },
          },
          abortController.signal,
        );

        // Ensure streaming flag clears and surface empty HTTP 200 streams explicitly
        if (isStillCurrent()) {
          updateNotebook(originChatId, (nb) => ({
            ...nb,
            messages: nb.messages.map((m) =>
              m.id === assistantMsgId && m.kind === 'assistant_agent'
                ? { ...m, isStreaming: false, statusLabel: undefined }
                : m,
            ),
          }));
          if (!receivedAnyContent) {
            setChatError(
              originChatId,
              'The server returned HTTP 200 with an empty stream. Re-run Cells 8 → 10 → 12 → 14 in Colab or check the Colab output logs.',
            );
          }
        }
        return true;
      } catch (err) {
        if (abortController.signal.aborted) {
          updateNotebook(originChatId, (nb) => ({
            ...nb,
            messages: nb.messages.map((m) =>
              m.id === assistantMsgId && m.kind === 'assistant_agent'
                ? { ...m, isStreaming: false, statusLabel: undefined }
                : m,
            ),
          }));
          return false;
        }
        const message =
          err instanceof PaperLensApiError
            ? err.message
            : 'Unable to stream response from PaperLens backend.';
        updateNotebook(originChatId, (nb) => ({
          ...nb,
          messages: nb.messages.map((m) =>
            m.id === assistantMsgId && m.kind === 'assistant_agent'
              ? { ...m, isStreaming: false, statusLabel: undefined, errorDetail: message }
              : m,
          ),
        }));
        setChatError(originChatId, message);
        return false;
      } finally {
        if (isStillCurrent()) {
          setInFlight(null);
        }
      }
    },
    [
      getTransport,
      inFlightRef,
      openSettingsModal,
      setChatError,
      setChatNotice,
      setInFlight,
      settingsRef,
      updateNotebook,
    ],
  );

  const setChatMode = useCallback(
    (nextMode: ChatMode) => {
      const chatId = workspaceRef.current.activeChatId;
      updateNotebook(chatId, (nb) => ({
        ...nb,
        chatMode: nextMode,
        updatedAt: new Date().toISOString(),
      }));
    },
    [updateNotebook],
  );

  const cancelInFlight = useCallback(() => {
    const current = inFlightRef.current;
    if (!current) return;
    setInFlight(null);
    current.abortController.abort();
    const notice =
      current.operation === 'upload'
        ? 'Upload cancelled on client.'
        : 'Request cancelled on client. Note: the Colab GPU may finish the previous run before accepting the next request.';
    setChatNotice(current.chatId, notice);
  }, [inFlightRef, setChatNotice, setInFlight]);

  const activeNotebook = useMemo(() => {
    return (
      workspace.chats.find((chat) => chat.id === workspace.activeChatId) ?? workspace.chats[0]
    );
  }, [workspace]);

  const rightDrawerOpen = isDesktop
    ? rightDrawerDesktopPref === 'auto'
      ? Boolean(activeNotebook.paperId)
      : rightDrawerDesktopPref === 'open'
    : rightDrawerMobileOpen;

  const value = useMemo<WorkspaceNotebookContextValue>(
    () => ({
      workspace,
      activeNotebook,
      rightDrawerOpen,
      inFlight,
      pendingDeleteChatId,
      pendingPaperReplacement,
      pendingSectionSwitch,
      createNotebook,
      selectNotebook,
      renameNotebook,
      requestDeleteNotebook,
      cancelDeleteNotebook,
      confirmDeleteNotebook,
      updateNotebook,
      deleteNotebook,
      setActivePass,
      setChatMode,
      cachePaperMetadata,
      uploadPaperFiles,
      selectIndexedPaper,
      resolvePaperReplacement,
      selectSectionForPass2,
      confirmSectionSwitch,
      cancelSectionSwitch,
      askPass2Question,
      submitPass2Answer,
      skipPendingQuestion,
      togglePinGradeMessage,
      addPinnedNote,
      updatePinnedNote,
      deletePinnedNote,
      sendPinnedNotesToPass3,
      runPass3Synthesis,
      sendAgentMessage,
      executeInference,
      runPass1Triage,
      setInFlight,
      cancelInFlight,
    }),
    [
      workspace,
      activeNotebook,
      rightDrawerOpen,
      inFlight,
      pendingDeleteChatId,
      pendingPaperReplacement,
      pendingSectionSwitch,
      createNotebook,
      selectNotebook,
      renameNotebook,
      requestDeleteNotebook,
      cancelDeleteNotebook,
      confirmDeleteNotebook,
      updateNotebook,
      deleteNotebook,
      setActivePass,
      setChatMode,
      cachePaperMetadata,
      uploadPaperFiles,
      selectIndexedPaper,
      resolvePaperReplacement,
      selectSectionForPass2,
      confirmSectionSwitch,
      cancelSectionSwitch,
      askPass2Question,
      submitPass2Answer,
      skipPendingQuestion,
      togglePinGradeMessage,
      addPinnedNote,
      updatePinnedNote,
      deletePinnedNote,
      sendPinnedNotesToPass3,
      runPass3Synthesis,
      sendAgentMessage,
      executeInference,
      runPass1Triage,
      setInFlight,
      cancelInFlight,
    ],
  );

  return (
    <WorkspaceNotebookContext.Provider value={value}>
      {children}
    </WorkspaceNotebookContext.Provider>
  );
}

export function useWorkspaceNotebooks(): WorkspaceNotebookContextValue {
  const ctx = useContext(WorkspaceNotebookContext);
  if (!ctx) {
    throw new Error('useWorkspaceNotebooks must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
