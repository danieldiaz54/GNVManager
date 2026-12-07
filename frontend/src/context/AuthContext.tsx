import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  ReactNode,
} from 'react';
import {
  AppRole,
  AuthSessionResponse,
  AuthUserDTO,
  authService,
  SessionMetaDTO,
  setupAxiosInterceptors,
} from '../core/api/auth.service';
import SessionTimeoutModal from '../components/SessionTimeoutModal';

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [sessionMeta, setSessionMeta] = useState<SessionMetaDTO | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Monitor de inactividad
  const lastActivityRef = useRef<number>(Date.now());
  const [showIdleWarning, setShowIdleWarning] = useState(false);
  const [warningSecondsLeft, setWarningSecondsLeft] = useState(120);
  const [extending, setExtending] = useState(false);

  const applySession = useCallback((res: AuthSessionResponse) => {
    authService.setToken(res.token);
    setUser(res.user);
    setSessionMeta(res.session);
    setIsAuthenticated(true);
    setSessionNotice(null);
    lastActivityRef.current = Date.now();
    setShowIdleWarning(false);
  }, []);

  const clearLocalSession = useCallback((notice?: string) => {
    authService.setToken(null);
    setIsAuthenticated(false);
    setUser(null);
    setSessionMeta(null);
    setShowIdleWarning(false);
    if (notice) setSessionNotice(notice);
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
    setupAxiosInterceptors();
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

  // Monitor de actividad y temporizadores (Idle 30 min con aviso a los 28 min + Absolute 8h)
  useEffect(() => {
    if (!isAuthenticated) return;

    const idleLimitMs =
      (sessionMeta?.idleTimeoutMinutes ?? 30) * 60 * 1000 || DEFAULT_IDLE_TIMEOUT_MS;
    const absoluteExpiresAtMs = sessionMeta?.absoluteExpiresAt
      ? new Date(sessionMeta.absoluteExpiresAt).getTime()
      : null;

    const recordActivity = () => {
      // Si el aviso ya está visible, el usuario debe pulsar explícitamente "Continuar Sesión"
      if (!showIdleWarning) {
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
        void logout('Tu turno máximo de 8 horas ha finalizado. Inicia sesión nuevamente.');
        return;
      }

      // 2. Verificar inactividad (30 minutos)
      const idleElapsed = now - lastActivityRef.current;
      const idleRemaining = idleLimitMs - idleElapsed;

      if (idleRemaining <= 0) {
        void logout('Tu sesión se cerró automáticamente por inactividad (30 minutos).');
        return;
      }

      if (idleRemaining <= WARNING_WINDOW_MS) {
        setShowIdleWarning(true);
        setWarningSecondsLeft(Math.ceil(idleRemaining / 1000));
      } else if (showIdleWarning) {
        setShowIdleWarning(false);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      window.clearInterval(interval);
    };
  }, [isAuthenticated, sessionMeta, showIdleWarning, logout]);

  const handleExtendSession = async () => {
    try {
      setExtending(true);
      const refreshed = await authService.refresh();
      applySession(refreshed);
    } catch {
      await logout('No fue posible extender tu sesión. Inicia sesión nuevamente.');
    } finally {
      setExtending(false);
    }
  };

  const role: AppRole | null = user?.role ?? null;
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isAdmin = role === 'ADMIN';
  const isAdminOrSuper = isSuperAdmin || isAdmin;
  const isOperator = role === 'OPERATOR';

  const canOperateLoading = isSuperAdmin || (isOperator && user?.stationType === 'MADRE');
  const canOperateUnloading = isSuperAdmin || (isOperator && user?.stationType !== 'MADRE');
  const canSaveAforo = isSuperAdmin || isOperator;
  const canManageStationsAndFleet = isSuperAdmin;
  const canViewStationsAndFleet = isSuperAdmin || isAdmin;
  const canManageUsers = isSuperAdmin || isAdmin;
  const canManageGasAndStorage = isSuperAdmin;

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center font-sans text-xs font-mono text-[var(--color-text-secondary)]">
        Verificando sesión...
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        role,
        isSuperAdmin,
        isAdmin,
        isAdminOrSuper,
        isOperator,
        canOperateLoading,
        canOperateUnloading,
        canSaveAforo,
        canManageStationsAndFleet,
        canViewStationsAndFleet,
        canManageUsers,
        canManageGasAndStorage,
        user,
        sessionMeta,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        login: applySession,
        logout,
      }}
    >
      {children}
      {isAuthenticated && showIdleWarning && (
        <SessionTimeoutModal
          secondsRemaining={warningSecondsLeft}
          onExtend={() => void handleExtendSession()}
          onLogout={() => void logout()}
          extending={extending}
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
