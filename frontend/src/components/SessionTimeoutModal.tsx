import { useState } from 'react';
import { Clock, LogOut, RefreshCw } from 'lucide-react';
import { Spinner } from './LoadingState';
import { ModalShell } from './ui/ModalShell';

interface SessionTimeoutModalProps {
  secondsRemaining: number;
  onExtend: () => void;
  onLogout: () => void;
  extending?: boolean;
}

export default function SessionTimeoutModal({
  secondsRemaining,
  onExtend,
  onLogout,
  extending = false,
}: SessionTimeoutModalProps) {
  const [loggingOut, setLoggingOut] = useState(false);

  const safeSeconds = Math.max(0, Math.ceil(secondsRemaining));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const handleLogoutClick = () => {
    if (loggingOut || extending) return;
    setLoggingOut(true);
    onLogout();
  };

  return (
    <ModalShell
      open
      closeOnBackdrop={false}
      maxWidthClass="max-w-md"
      contentClassName="overflow-y-auto p-6 space-y-5"
    >
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-lg bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)] shrink-0">
          <Clock className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Sesión próxima a cerrarse por inactividad
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
            No se ha detectado actividad reciente. Por seguridad, tu sesión se cerrará automáticamente en:
          </p>
        </div>
      </div>

      <div className="py-3 px-4 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)] text-center">
        <span className="text-2xl font-mono font-bold text-[var(--color-accent)] tabular-nums">
          {formatted}
        </span>
      </div>

      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
        <button
          type="button"
          disabled={loggingOut || extending}
          onClick={handleLogoutClick}
          className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
        >
          {loggingOut ? <Spinner size="xs" /> : <LogOut className="w-3.5 h-3.5" />}
          {loggingOut ? 'Cerrando...' : 'Cerrar Sesión'}
        </button>
        <button
          type="button"
          disabled={extending || loggingOut}
          onClick={onExtend}
          className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
        >
          {extending ? <Spinner size="xs" /> : <RefreshCw className="w-3.5 h-3.5" />}
          {extending ? 'Renovando...' : 'Continuar Sesión'}
        </button>
      </div>
    </ModalShell>
  );
}
