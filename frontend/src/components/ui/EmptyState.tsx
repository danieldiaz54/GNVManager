import { ReactNode } from 'react';

interface EmptyStateProps {
  message: string;
  action?: ReactNode;
  dashed?: boolean;
  className?: string;
}

export function EmptyState({
  message,
  action,
  dashed = true,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`py-12 px-4 text-center text-xs font-mono text-[var(--color-text-secondary)] rounded-lg bg-[var(--color-surface)] border ${
        dashed ? 'border-dashed' : ''
      } border-[var(--color-border)] space-y-2 ${className}`}
    >
      <p>{message}</p>
      {action}
    </div>
  );
}
