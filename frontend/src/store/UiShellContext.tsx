import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type RightDrawerDesktopPreference = 'auto' | 'open' | 'closed';

export interface UiShellContextValue {
  isDesktop: boolean;
  sidebarOpen: boolean;
  mobileSidebarOpen: boolean;
  rightDrawerDesktopPref: RightDrawerDesktopPreference;
  rightDrawerMobileOpen: boolean;
  settingsModalOpen: boolean;
  settingsModalHint: string | null;
  chatErrors: Record<string, string>;
  chatNotices: Record<string, string>;
  setSidebarOpen: (open: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setRightDrawerOpen: (open: boolean) => void;
  openSettingsModal: (hint?: string | null) => void;
  closeSettingsModal: () => void;
  setChatError: (chatId: string, message: string | null) => void;
  setChatNotice: (chatId: string, message: string | null) => void;
  clearChatBanners: () => void;
}

const UiShellContext = createContext<UiShellContextValue | null>(null);

function getIsDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof window.matchMedia === 'function') {
    const mql = window.matchMedia('(min-width: 1024px)');
    if (typeof mql?.matches === 'boolean') {
      return mql.matches;
    }
  }
  return window.innerWidth >= 1024;
}

export function UiShellProvider({ children }: { children: ReactNode }) {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => getIsDesktopViewport());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [rightDrawerDesktopPref, setRightDrawerDesktopPref] =
    useState<RightDrawerDesktopPreference>('auto');
  const [rightDrawerMobileOpen, setRightDrawerMobileOpen] = useState(false);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsModalHint, setSettingsModalHint] = useState<string | null>(null);
  const [chatErrors, setChatErrors] = useState<Record<string, string>>({});
  const [chatNotices, setChatNotices] = useState<Record<string, string>>({});

  const isDesktopRef = useRef(isDesktop);
  isDesktopRef.current = isDesktop;

  // Track responsive viewport breakpoint (< 1024px vs >= 1024px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleViewportChange = () => {
      const nextDesktop = getIsDesktopViewport();
      setIsDesktop(nextDesktop);
      if (nextDesktop) {
        setMobileSidebarOpen(false);
        setRightDrawerMobileOpen(false);
      }
    };

    window.addEventListener('resize', handleViewportChange);

    let mql: MediaQueryList | null = null;
    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(min-width: 1024px)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleViewportChange);
      }
    }

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleViewportChange);
      }
    };
  }, []);

  const setRightDrawerOpen = useCallback((open: boolean) => {
    if (isDesktopRef.current) {
      setRightDrawerDesktopPref(open ? 'open' : 'closed');
    } else {
      setRightDrawerMobileOpen(open);
    }
  }, []);

  const openSettingsModal = useCallback((hint: string | null = null) => {
    setSettingsModalHint(hint);
    setSettingsModalOpen(true);
  }, []);

  const closeSettingsModal = useCallback(() => {
    setSettingsModalOpen(false);
    setSettingsModalHint(null);
  }, []);

  const setChatError = useCallback((chatId: string, message: string | null) => {
    setChatErrors((prev) => {
      if (message === null) {
        if (!(chatId in prev)) return prev;
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: message };
    });
  }, []);

  const setChatNotice = useCallback((chatId: string, message: string | null) => {
    setChatNotices((prev) => {
      if (message === null) {
        if (!(chatId in prev)) return prev;
        const { [chatId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [chatId]: message };
    });
  }, []);

  const clearChatBanners = useCallback(() => {
    setChatErrors({});
    setChatNotices({});
  }, []);

  const value = useMemo<UiShellContextValue>(
    () => ({
      isDesktop,
      sidebarOpen,
      mobileSidebarOpen,
      rightDrawerDesktopPref,
      rightDrawerMobileOpen,
      settingsModalOpen,
      settingsModalHint,
      chatErrors,
      chatNotices,
      setSidebarOpen,
      setMobileSidebarOpen,
      setRightDrawerOpen,
      openSettingsModal,
      closeSettingsModal,
      setChatError,
      setChatNotice,
      clearChatBanners,
    }),
    [
      isDesktop,
      sidebarOpen,
      mobileSidebarOpen,
      rightDrawerDesktopPref,
      rightDrawerMobileOpen,
      settingsModalOpen,
      settingsModalHint,
      chatErrors,
      chatNotices,
      setRightDrawerOpen,
      openSettingsModal,
      closeSettingsModal,
      setChatError,
      setChatNotice,
      clearChatBanners,
    ],
  );

  return <UiShellContext.Provider value={value}>{children}</UiShellContext.Provider>;
}

export function useUiShell(): UiShellContextValue {
  const ctx = useContext(UiShellContext);
  if (!ctx) {
    throw new Error('useUiShell must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
