import { ReactNode } from 'react';

export type BadgeTone = 'accent' | 'neutral' | 'green' | 'yellow' | 'red';

const TONE_CLASSES: Record<BadgeTone, string> = {
  accent:
    'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border-[var(--color-accent-border)]',
  neutral:
    'bg-[var(--color-canvas)] text-[var(--color-text-secondary)] border-[var(--color-border)]',
  green:
    'bg-[var(--color-alert-green-bg)] text-[var(--color-alert-green-text)] border-[var(--color-alert-green-border)]',
  yellow:
    'bg-[var(--color-alert-yellow-bg)] text-[var(--color-alert-yellow-text)] border-[var(--color-alert-yellow-border)]',
  red: 'bg-[var(--color-alert-red-bg)] text-[var(--color-alert-red-text)] border-[var(--color-alert-red-border)]',
};

interface StatusBadgeProps {
  tone: BadgeTone;
  children: ReactNode;
  mono?: boolean;
  className?: string;
}

export function StatusBadge({
  tone,
  children,
  mono = true,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-bold rounded border tabular-nums ${
        mono ? 'font-mono' : 'font-sans'
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function VariationBadge({
  status,
  pct,
}: {
  status: 'OK' | 'WARNING' | 'ALERT';
  pct: number;
}) {
  const formatted = pct > 0 ? `+${pct}%` : `${pct}%`;
  if (status === 'OK') {
    return <StatusBadge tone="green" className="text-xs px-2.5 py-1">{formatted} · Dentro de rango</StatusBadge>;
  }
  if (status === 'WARNING') {
    return <StatusBadge tone="yellow" className="text-xs px-2.5 py-1">{formatted} · Margen regulatorio</StatusBadge>;
  }
  return <StatusBadge tone="red" className="text-xs px-2.5 py-1">{formatted} · Fuera de tolerancia</StatusBadge>;
}
