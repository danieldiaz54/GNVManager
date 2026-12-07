import { useCallback, useRef } from 'react';

/**
 * Hook desacoplado para captura rápida por teclado (tecla Enter avanza al siguiente campo
 * o dispara el envío al llegar al último campo) reduciendo clics en operación de campo.
 */
export function useEnterNavigation() {
  const refs = useRef<Map<string, HTMLElement | null>>(new Map());

  const registerField = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) {
        refs.current.set(key, el);
      } else {
        refs.current.delete(key);
      }
    },
    []
  );

  const focusField = useCallback((key: string) => {
    const el = refs.current.get(key);
    if (el) {
      el.focus();
      if (el instanceof HTMLInputElement) {
        el.select();
      }
    }
  }, []);

  const focusNextOrRun = useCallback(
    (orderedKeys: ReadonlyArray<string>, currentKey: string, onEnd?: () => void) => {
      const idx = orderedKeys.indexOf(currentKey);
      if (idx >= 0 && idx < orderedKeys.length - 1) {
        const nextKey = orderedKeys[idx + 1];
        if (nextKey) {
          focusField(nextKey);
          return;
        }
      }
      onEnd?.();
    },
    [focusField]
  );

  return { registerField, focusField, focusNextOrRun };
}
