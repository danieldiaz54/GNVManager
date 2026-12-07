import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  icon: LucideIcon;
  count?: number;
  actions?: ReactNode;
}

export function PageHeader({ title, icon: Icon, count, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--color-border)] gap-4">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
          <Icon className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
        </div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
            {title}
          </h1>
          {typeof count === 'number' && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-bold tabular-nums">
              {count}
            </span>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
