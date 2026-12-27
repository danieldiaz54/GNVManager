import { useState } from 'react';
import { KeyRound, X, Check } from 'lucide-react';
import { authService } from '../core/api/auth.service';
import { extractApiError } from '../core/utils/apiError';
import { Spinner } from './LoadingState';
import { ModalShell } from './ui/ModalShell';
import { AlertBanner } from './ui/AlertBanner';

interface ChangePasswordModalProps {
  onClose: () => void;
}

export default function ChangePasswordModal({ onClose }: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSuccess(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Todos los campos son obligatorios.');
      return;
    }
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    try {
      setSaving(true);
      const res = await authService.changePassword(currentPassword, newPassword);
      setSuccess(
        res.revokedOtherSessions > 0
          ? `${res.message} Se cerraron ${res.revokedOtherSessions} sesión(es) en otros dispositivos.`
          : res.message
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo actualizar la contraseña.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell open onClose={onClose} maxWidthClass="max-w-md" contentClassName="overflow-y-auto p-6 space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-4 h-4 text-[var(--color-accent)]" />
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Cambiar Contraseña
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {error && <AlertBanner variant="error" message={error} />}
      {success && <AlertBanner variant="success" message={success} />}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Contraseña Actual *
          </label>
          <input
            type="password"
            autoFocus
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Nueva Contraseña (mín. 8 caracteres) *
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Confirmar Nueva Contraseña *
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded cursor-pointer w-full sm:w-auto"
          >
            Cerrar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
          >
            {saving ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
            {saving ? 'Guardando...' : 'Actualizar Contraseña'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
