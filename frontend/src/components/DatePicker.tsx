import { useState, useRef, useEffect } from 'react';
import { DayPicker } from 'react-day-picker';
import { es } from 'date-fns/locale';
import { format, parseISO, isValid } from 'date-fns';
import { Calendar, X } from 'lucide-react';
import 'react-day-picker/style.css';

interface DatePickerProps {
  value: string; // YYYY-MM-DD or ''
  onChange: (nextValue: string) => void;
  ariaLabel?: string;
}

export default function DatePicker({ value, onChange, ariaLabel = 'Seleccionar fecha' }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedDate = value ? parseISO(value) : undefined;
  const validSelected = selectedDate && isValid(selectedDate) ? selectedDate : undefined;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSelect = (day: Date | undefined) => {
    if (day) {
      onChange(format(day, 'yyyy-MM-dd'));
    } else {
      onChange('');
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <div className="flex items-center h-10 border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus-within:border-[var(--color-accent)]">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={ariaLabel}
          className="flex-1 h-full px-3 flex items-center justify-between gap-2 text-xs font-mono text-[var(--color-text-primary)] cursor-pointer tabular-nums"
        >
          <span>{validSelected ? format(validSelected, 'dd/MM/yyyy') : ''}</span>
          <Calendar className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
        </button>
        {validSelected && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            aria-label="Limpiar fecha"
            className="h-full px-2.5 border-l border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          className="absolute left-0 top-full mt-1.5 z-50 rounded-md border border-[var(--color-border)] bg-white dark:bg-[#18181b] shadow-lg p-3 text-xs text-[var(--color-text-primary)]"
          style={
            {
              '--rdp-accent-color': 'var(--color-accent)',
              '--rdp-accent-background-color': 'var(--color-accent-subtle)',
            } as React.CSSProperties
          }
        >
          <DayPicker
            mode="single"
            locale={es}
            selected={validSelected}
            onSelect={handleSelect}
            defaultMonth={validSelected}
          />
        </div>
      )}
    </div>
  );
}
