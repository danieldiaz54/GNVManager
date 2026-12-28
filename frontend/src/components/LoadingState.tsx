import { Loader2 } from 'lucide-react';

type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg';

const SPINNER_SIZES: Record<SpinnerSize, string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-7 h-7',
};

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
}

export function Spinner({ size = 'sm', className = '' }: SpinnerProps) {
  return (
    <Loader2
      aria-hidden="true"
      className={`${SPINNER_SIZES[size]} animate-spin shrink-0 ${className}`}
    />
  );
}

interface LoadingStateProps {
  label?: string;
  variant?: 'inline' | 'panel' | 'fullscreen';
}

export function LoadingState({
  label = 'Cargando...',
  variant = 'panel',
}: LoadingStateProps) {
  if (variant === 'fullscreen') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen bg-[var(--color-canvas)] flex flex-col items-center justify-center gap-3 px-4 font-sans"
      >
        <div className="p-3 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
          <Spinner size="lg" className="text-[var(--color-accent)]" />
        </div>
        <span className="text-xs font-mono text-[var(--color-text-secondary)]">
          {label}
        </span>
      </div>
    );
  }

  if (variant === 'inline') {
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 text-xs font-mono text-[var(--color-text-secondary)]"
      >
        <Spinner size="xs" className="text-[var(--color-accent)]" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="py-12 px-4 flex flex-col items-center justify-center gap-2.5 border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)]"
    >
      <Spinner size="md" className="text-[var(--color-accent)]" />
      <span className="text-xs font-mono text-[var(--color-text-secondary)]">
        {label}
      </span>
    </div>
  );
}
