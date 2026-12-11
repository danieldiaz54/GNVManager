export interface StationOptionItem {
  id: string;
  name: string;
}

interface StationSelectProps {
  label?: string;
  value: string;
  onChange: (stationId: string) => void;
  stations: ReadonlyArray<StationOptionItem>;
  disabled?: boolean;
  allowEmpty?: boolean;
  required?: boolean;
  className?: string;
  selectClassName?: string;
}

/**
 * Selector de estación reutilizable:
 * - Superficie 100% sólida (bg-white dark:bg-[#18181b]) en cada opción.
 * - Cero textos hint en `<option value="" />`.
 */
export function StationSelect({
  label,
  value,
  onChange,
  stations,
  disabled = false,
  allowEmpty = true,
  required = false,
  className = '',
  selectClassName = '',
}: StationSelectProps) {
  return (
    <div className={className}>
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
          {label}
          {required ? ' *' : ''}
        </label>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)] disabled:opacity-75 ${selectClassName}`}
      >
        {allowEmpty && <option value="" className="bg-white dark:bg-[#18181b]" />}
        {stations.map((st) => (
          <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
            {st.name}
          </option>
        ))}
      </select>
    </div>
  );
}
