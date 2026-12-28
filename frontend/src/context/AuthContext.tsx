import {
  createContext,
  lazy,
  memo,
  Suspense,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import {
  AppRole,
  AuthSessionResponse,
  AuthUserDTO,
  authService,
  SessionMetaDTO,
} from '../core/api/auth.service';
import { LoadingState } from '../components/LoadingState';

const SessionTimeoutModal = lazy(() => import('../components/SessionTimeoutModal'));

export type User = AuthUserDTO;

const DEFAULT_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos
const WARNING_WINDOW_MS = 2 * 60 * 1000; // Aviso 2 minutos antes (minuto 28)

interface AuthContextType {
  isAuthenticated: boolean;
  role: AppRole | null;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isAdminOrSuper: boolean;
  isOperator: boolean;
  canOperateLoading: boolean;
  canOperateUnloading: boolean;
  canSaveAforo: boolean;
  canManageStationsAndFleet: boolean;
  canViewStationsAndFleet: boolean;
  canManageUsers: boolean;
  canManageGasAndStorage: boolean;
  user: User | null;
  sessionMeta: SessionMetaDTO | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (response: AuthSessionResponse) => void;
  logout: (notice?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface IdleSessionMonitorProps {
  sessionMeta: SessionMetaDTO | null;
  sessionEpoch: number;
  onSessionRefreshed: (res: AuthSessionResponse) => void;
  onLogout: (notice?: string) => Promise<void>;
}

/**
 * Monitor de inactividad y turno absoluto aislado fuera de AuthProvider
 * para que la cuenta regresiva por segundo nunca re-renderice el árbol de rutas.
 */
const IdleSessionMonitor = memo(function IdleSessionMonitor({
  sessionMeta,
  sessionEpoch,
  onSessionRefreshed,
  onLogout,
}: IdleSessionMonitorProps) {
  const lastActivityRef = useRef<number>(Date.now());
  const showWarningRef = useRef<boolean>(false);
  const [showIdleWarning, setShowIdleWarning] = useState(false);
  const [warningSecondsLeft, setWarningSecondsLeft] = useState(120);
  const [extending, setExtending] = useState(false);

  // Reiniciar contador local al iniciar o renovar sesión
  useEffect(() => {
    lastActivityRef.current = Date.now();
    showWarningRef.current = false;
    setShowIdleWarning(false);
  }, [sessionEpoch]);

  useEffect(() => {
    const idleLimitMs =
      (sessionMeta?.idleTimeoutMinutes ?? 30) * 60 * 1000 || DEFAULT_IDLE_TIMEOUT_MS;
    const absoluteExpiresAtMs = sessionMeta?.absoluteExpiresAt
      ? new Date(sessionMeta.absoluteExpiresAt).getTime()
      : null;

    const recordActivity = () => {
      // Si el aviso ya está visible, el usuario debe pulsar explícitamente "Continuar Sesión"
      if (!showWarningRef.current) {
        lastActivityRef.current = Date.now();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));

    const interval = window.setInterval(() => {
      const now = Date.now();

      // 1. Verificar límite absoluto de turno (8 horas)
      if (absoluteExpiresAtMs && now >= absoluteExpiresAtMs) {
        void onLogout('Tu turno máximo de 8 horas ha finalizado. Inicia sesión nuevamente.');
        return;
      }

      // 2. Verificar inactividad (30 minutos)
      const idleElapsed = now - lastActivityRef.current;
      const idleRemaining = idleLimitMs - idleElapsed;

      if (idleRemaining <= 0) {
        void onLogout('Tu sesión se cerró automáticamente por inactividad (30 minutos).');
        return;
      }

      if (idleRemaining <= WARNING_WINDOW_MS) {
        showWarningRef.current = true;
        setShowIdleWarning(true);
        setWarningSecondsLeft(Math.ceil(idleRemaining / 1000));
      } else if (showWarningRef.current) {
        showWarningRef.current = false;
        setShowIdleWarning(false);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      window.clearInterval(interval);
    };
  }, [sessionMeta, onLogout]);

  const handleExtendSession = useCallback(async () => {
    try {
      setExtending(true);
      const refreshed = await authService.refresh();
      onSessionRefreshed(refreshed);
    } catch {
      await onLogout('No fue posible extender tu sesión. Inicia sesión nuevamente.');
    } finally {
      setExtending(false);
    }
  }, [onSessionRefreshed, onLogout]);

  if (!showIdleWarning) return null;

  return (
    <Suspense fallback={null}>
      <SessionTimeoutModal
        secondsRemaining={warningSecondsLeft}
        onExtend={() => void handleExtendSession()}
        onLogout={() => void onLogout()}
        extending={extending}
      />
    </Suspense>
  );
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [sessionMeta, setSessionMeta] = useState<SessionMetaDTO | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [sessionEpoch, setSessionEpoch] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((res: AuthSessionResponse) => {
    authService.setToken(res.token);
    setUser(res.user);
    setSessionMeta(res.session);
    setIsAuthenticated(true);
    setSessionNotice(null);
    setSessionEpoch((prev) => prev + 1);
  }, []);

  const clearLocalSession = useCallback((notice?: string) => {
    authService.setToken(null);
    setIsAuthenticated(false);
    setUser(null);
    setSessionMeta(null);
    if (notice) setSessionNotice(notice);
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const logout = useCallback(
    async (notice?: string) => {
      await authService.logout();
      clearLocalSession(notice);
    },
    [clearLocalSession]
  );

  // Hidratación inicial real contra el backend (vía cookie HttpOnly gnv_refresh)
  useEffect(() => {
    let mounted = true;

    const hydrate = async () => {
      try {
        const res = await authService.refresh();
        if (mounted) {
          applySession(res);
        }
      } catch {
        if (mounted) {
          clearLocalSession();
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void hydrate();

    const handleUnauthorized = (ev: Event) => {
      const customEv = ev as CustomEvent<{ code?: string; message?: string }>;
      clearLocalSession(
        customEv.detail?.message || 'Tu sesión ha expirado. Inicia sesión nuevamente.'
      );
    };

    const handleSessionUpdated = (ev: Event) => {
      const customEv = ev as CustomEvent<AuthSessionResponse>;
      if (customEv.detail?.token && customEv.detail?.user) {
        applySession(customEv.detail);
      }
    };

    window.addEventListener('gnv:unauthorized', handleUnauthorized);
    window.addEventListener('gnv:session-updated', handleSessionUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('gnv:unauthorized', handleUnauthorized);
      window.removeEventListener('gnv:session-updated', handleSessionUpdated);
    };
  }, [applySession, clearLocalSession]);

  const contextValue = useMemo<AuthContextType>(() => {
    const role: AppRole | null = user?.role ?? null;
    const isSuperAdmin = role === 'SUPER_ADMIN';
    const isAdmin = role === 'ADMIN';
    const isAdminOrSuper = isSuperAdmin || isAdmin;
    const isOperator = role === 'OPERATOR';

    return {
      isAuthenticated,
      role,
      isSuperAdmin,
      isAdmin,
      isAdminOrSuper,
      isOperator,
      canOperateLoading: isSuperAdmin || (isOperator && user?.stationType === 'MADRE'),
      canOperateUnloading: isSuperAdmin || (isOperator && user?.stationType !== 'MADRE'),
      canSaveAforo: isSuperAdmin || isOperator,
      canManageStationsAndFleet: isSuperAdmin,
      canViewStationsAndFleet: isSuperAdmin || isAdmin,
      canManageUsers: isSuperAdmin || isAdmin,
      canManageGasAndStorage: isSuperAdmin,
      user,
      sessionMeta,
      sessionNotice,
      clearSessionNotice,
      login: applySession,
      logout,
    };
  }, [isAuthenticated, user, sessionMeta, sessionNotice, clearSessionNotice, applySession, logout]);

  if (loading) {
    return <LoadingState variant="fullscreen" label="Verificando sesión..." />;
  }

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
      {isAuthenticated && (
        <IdleSessionMonitor
          sessionMeta={sessionMeta}
          sessionEpoch={sessionEpoch}
          onSessionRefreshed={applySession}
          onLogout={logout}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
}
