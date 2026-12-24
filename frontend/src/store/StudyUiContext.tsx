import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  loadStudyPreferences,
  saveStudyPreferences,
  type StudyPreferences,
} from '../components/StudyPreferencesModal';

export interface StudyUiContextValue {
  preferences: StudyPreferences;
  setPreferences: (next: StudyPreferences) => void;
  studyPrefsOpen: boolean;
  openStudyPrefs: () => void;
  closeStudyPrefs: () => void;
  paperLibraryOpen: boolean;
  openPaperLibrary: () => void;
  closePaperLibrary: () => void;
}

const StudyUiContext = createContext<StudyUiContextValue | null>(null);

export function StudyUiProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferencesState] = useState<StudyPreferences>(() =>
    loadStudyPreferences(),
  );
  const [studyPrefsOpen, setStudyPrefsOpen] = useState(false);
  const [paperLibraryOpen, setPaperLibraryOpen] = useState(false);

  const setPreferences = useCallback((next: StudyPreferences) => {
    setPreferencesState(next);
    saveStudyPreferences(next);
  }, []);

  const openStudyPrefs = useCallback(() => setStudyPrefsOpen(true), []);
  const closeStudyPrefs = useCallback(() => setStudyPrefsOpen(false), []);
  const openPaperLibrary = useCallback(() => setPaperLibraryOpen(true), []);
  const closePaperLibrary = useCallback(() => setPaperLibraryOpen(false), []);

  const value = useMemo<StudyUiContextValue>(
    () => ({
      preferences,
      setPreferences,
      studyPrefsOpen,
      openStudyPrefs,
      closeStudyPrefs,
      paperLibraryOpen,
      openPaperLibrary,
      closePaperLibrary,
    }),
    [
      preferences,
      setPreferences,
      studyPrefsOpen,
      openStudyPrefs,
      closeStudyPrefs,
      paperLibraryOpen,
      openPaperLibrary,
      closePaperLibrary,
    ],
  );

  return <StudyUiContext.Provider value={value}>{children}</StudyUiContext.Provider>;
}

const FALLBACK_VALUE: StudyUiContextValue = {
  preferences: { defaultDepth: 'medium', highlightExcerpts: true, includeOpposingViewpoints: true },
  setPreferences: () => {},
  studyPrefsOpen: false,
  openStudyPrefs: () => {},
  closeStudyPrefs: () => {},
  paperLibraryOpen: false,
  openPaperLibrary: () => {},
  closePaperLibrary: () => {},
};

export function useStudyUi(): StudyUiContextValue {
  return useContext(StudyUiContext) ?? FALLBACK_VALUE;
}
