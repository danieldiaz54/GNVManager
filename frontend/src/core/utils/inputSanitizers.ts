/**
 * Sanitiza entradas numéricas decimales en texto controlado, permitiendo borrar
 * completamente el campo, evitar ceros a la izquierda innecesarios (05 -> 5) y
 * restringir a un único punto decimal (y signo negativo inicial opcional).
 */
export function sanitizeDecimalInput(raw: string, allowNegative = false): string {
  const isNegative = allowNegative && raw.startsWith('-');
  const unsigned = raw.replace(/-/g, '').replace(/[^0-9.]/g, '');

  const firstDotIndex = unsigned.indexOf('.');
  let normalized =
    firstDotIndex === -1
      ? unsigned
      : unsigned.slice(0, firstDotIndex + 1) + unsigned.slice(firstDotIndex + 1).replace(/\./g, '');

  if (normalized.startsWith('.')) {
    normalized = '0' + normalized;
  }

  if (/^0\d+/.test(normalized)) {
    normalized = normalized.replace(/^0+/, '');
    if (normalized === '' || normalized.startsWith('.')) {
      normalized = '0' + normalized;
    }
  }

  return isNegative ? '-' + normalized : normalized;
}

/**
 * Sanitiza entradas de enteros positivos sin ceros a la izquierda.
 */
export function sanitizeIntegerInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 1 && digits.startsWith('0')) {
    return digits.replace(/^0+/, '') || '0';
  }
  return digits;
}
