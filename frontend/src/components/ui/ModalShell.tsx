import { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEscapeKey } from '../../core/hooks/useEscapeKey';

interface ModalShellProps {
  open: boolean;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  maxWidthClass?: string;
  contentClassName?: string;
  children: ReactNode;
}

/**
 * Contenedor modal 100% sólido (cero transparencias en la tarjeta modal, max-h-[90vh])
 * con cierre seguro mediante Escape y renderizado por portal.
 */
export function ModalShell({
  open,
  onClose,
  closeOnBackdrop = true,
  maxWidthClass = 'max-w-md',
  contentClassName = 'overflow-y-auto',
  children,
}: ModalShellProps) {
  useEscapeKey(() => onClose?.(), open && Boolean(onClose));

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/60 font-sans"
      onClick={closeOnBackdrop && onClose ? onClose : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${maxWidthClass} max-h-[90vh] rounded-lg border border-[var(--color-border)] bg-white dark:bg-[#18181b] shadow-2xl ${contentClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
