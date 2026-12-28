import { AlertCircle, Check, Clock } from 'lucide-react';

export type AlertVariant = 'error' | 'success' | 'warning';

interface AlertBannerProps {
  variant: AlertVariant;
  message: string;
  className?: string;
}

const VARIANT_CLASSES: Record<AlertVariant, string> = {
  error:
    'bg-[var(--color-alert-red-bg)] border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)]',
  success:
    'bg-[var(--color-alert-green-bg)] border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)]',
  warning:
    'bg-[var(--color-alert-yellow-bg)] border-[var(--color-alert-yellow-border)] text-[var(--color-alert-yellow-text)]',
};

export function AlertBanner({ variant, message, className = '' }: AlertBannerProps) {
  const Icon = variant === 'success' ? Check : variant === 'warning' ? Clock : AlertCircle;
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`p-3 border rounded-md flex items-center gap-2 text-xs font-bold ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
