import { forwardRef, KeyboardEvent } from 'react';
import { sanitizeDecimalInput, sanitizeIntegerInput } from '../../core/utils/inputSanitizers';

export interface NumericInputProps {
  value: string;
  onChange: (value: string) => void;
  integerOnly?: boolean;
  allowNegative?: boolean;
  unit?: string;
  onEnter?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
}

/**
 * Input numérico industrial desacoplado:
 * - Auto-selección en foco, sin spinners nativos, sin placeholders ni valores por defecto.
 * - Sanitización estricta contra ceros a la izquierda (decimal con signo opcional o entero).
 * - Soporte de tecla Enter (`onEnter`) para captura rápida de campo.
 */
export const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(function NumericInput(
  {
    value,
    onChange,
    integerOnly = false,
    allowNegative = false,
    unit,
    onEnter,
    disabled = false,
    autoFocus = false,
    ariaLabel,
    className = '',
    inputClassName = '',
  },
  ref
) {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && onEnter) {
      e.preventDefault();
      onEnter();
    }
  };

  const handleChange = (raw: string) => {
    onChange(
      integerOnly ? sanitizeIntegerInput(raw) : sanitizeDecimalInput(raw, allowNegative)
    );
  };

  if (unit) {
    return (
      <div
        className={`flex items-center h-10 px-3 border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)] ${className}`}
      >
        <input
          ref={ref}
          type="text"
          inputMode={integerOnly ? 'numeric' : 'decimal'}
          value={value}
          disabled={disabled}
          autoFocus={autoFocus}
          aria-label={ariaLabel}
          onFocus={(e) => e.target.select()}
          onKeyDown={handleKeyDown}
          onChange={(e) => handleChange(e.target.value)}
          className={`w-full bg-transparent text-xs font-mono text-[var(--color-text-primary)] focus:outline-none tabular-nums ${inputClassName}`}
        />
        <span className="text-[11px] font-mono text-[var(--color-text-secondary)] ml-1.5 shrink-0">
          {unit}
        </span>
      </div>
    );
  }

  return (
    <input
      ref={ref}
      type="text"
      inputMode={integerOnly ? 'numeric' : 'decimal'}
      value={value}
      disabled={disabled}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      onFocus={(e) => e.target.select()}
      onKeyDown={handleKeyDown}
      onChange={(e) => handleChange(e.target.value)}
      className={`w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] rounded font-mono tabular-nums focus:outline-none focus:border-[var(--color-accent)] ${className} ${inputClassName}`}
    />
  );
});
