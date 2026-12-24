import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { mergePinnedNotesIntoDraft } from '../utils/pass3';

export interface RequestedSectionQuery {
  chatId: string;
  sectionQuery: string;
  seq: number;
}

export interface RequestedPass3NotesTransfer {
  chatId: string;
  notes: string[];
  seq: number;
}

export interface DraftsContextValue {
  pass2AnswerDrafts: Record<string, string>;
  pass3NotesDrafts: Record<string, string>;
  pass2AnswerDraftsRef: RefObject<Record<string, string>>;
  requestedSectionQuery: RequestedSectionQuery | null;
  requestedPass3NotesTransfer: RequestedPass3NotesTransfer | null;
  setPass2AnswerDraft: (chatId: string, draft: string) => void;
  setPass3NotesDraft: (chatId: string, draft: string) => void;
  mergePass3NotesDraft: (chatId: string, notes: readonly string[]) => void;
  requestSectionQuery: (chatId: string, sectionQuery: string) => void;
  requestPass3NotesTransfer: (chatId: string, notes: string[]) => void;
  clearDrafts: () => void;
}

const DraftsContext = createContext<DraftsContextValue | null>(null);

export function DraftsProvider({ children }: { children: ReactNode }) {
  const [pass2AnswerDrafts, setPass2AnswerDrafts] = useState<Record<string, string>>({});
  const [pass3NotesDrafts, setPass3NotesDrafts] = useState<Record<string, string>>({});
  const [requestedSectionQuery, setRequestedSectionQuery] =
    useState<RequestedSectionQuery | null>(null);
  const [requestedPass3NotesTransfer, setRequestedPass3NotesTransfer] =
    useState<RequestedPass3NotesTransfer | null>(null);

  const pass2AnswerDraftsRef = useRef(pass2AnswerDrafts);
  pass2AnswerDraftsRef.current = pass2AnswerDrafts;

  const sectionSeqRef = useRef(0);
  const pass3TransferSeqRef = useRef(0);

  const setPass2AnswerDraft = useCallback((chatId: string, draft: string) => {
    setPass2AnswerDrafts((prev) => {
      if ((prev[chatId] ?? '') === draft) return prev;
      if (draft === '') {
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: draft };
    });
  }, []);

  const setPass3NotesDraft = useCallback((chatId: string, draft: string) => {
    setPass3NotesDrafts((prev) => {
      if ((prev[chatId] ?? '') === draft) return prev;
      if (draft === '') {
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: draft };
    });
  }, []);

  const mergePass3NotesDraft = useCallback((chatId: string, notes: readonly string[]) => {
    setPass3NotesDrafts((prev) => {
      const current = prev[chatId] ?? '';
      const merged = mergePinnedNotesIntoDraft(current, notes);
      if (merged === current) return prev;
      return { ...prev, [chatId]: merged };
    });
  }, []);

  const requestSectionQuery = useCallback((chatId: string, sectionQuery: string) => {
    setRequestedSectionQuery({
      chatId,
      sectionQuery,
      seq: ++sectionSeqRef.current,
    });
  }, []);

  const requestPass3NotesTransfer = useCallback((chatId: string, notes: string[]) => {
    setRequestedPass3NotesTransfer({
      chatId,
      notes,
      seq: ++pass3TransferSeqRef.current,
    });
  }, []);

  const clearDrafts = useCallback(() => {
    setPass2AnswerDrafts({});
    setPass3NotesDrafts({});
    setRequestedSectionQuery(null);
    setRequestedPass3NotesTransfer(null);
  }, []);

  const value = useMemo<DraftsContextValue>(
    () => ({
      pass2AnswerDrafts,
      pass3NotesDrafts,
      pass2AnswerDraftsRef,
      requestedSectionQuery,
      requestedPass3NotesTransfer,
      setPass2AnswerDraft,
      setPass3NotesDraft,
      mergePass3NotesDraft,
      requestSectionQuery,
      requestPass3NotesTransfer,
      clearDrafts,
    }),
    [
      pass2AnswerDrafts,
      pass3NotesDrafts,
      requestedSectionQuery,
      requestedPass3NotesTransfer,
      setPass2AnswerDraft,
      setPass3NotesDraft,
      mergePass3NotesDraft,
      requestSectionQuery,
      requestPass3NotesTransfer,
      clearDrafts,
    ],
  );

  return <DraftsContext.Provider value={value}>{children}</DraftsContext.Provider>;
}

export function useDrafts(): DraftsContextValue {
  const ctx = useContext(DraftsContext);
  if (!ctx) {
    throw new Error('useDrafts must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
