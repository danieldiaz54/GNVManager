import { useEffect, useRef } from 'react';

interface UseDebouncedAbortableOptions {
  enabled: boolean;
  delayMs?: number;
  deps: ReadonlyArray<unknown>;
  effect: (signal: AbortSignal) => void | Promise<void>;
  onDisabled?: () => void;
}

/**
 * Hook reutilizable para cálculos y búsquedas en vivo con debounce + AbortController automático.
 * Evita peticiones obsoletas fuera de orden y desacopla la cancelación del flujo de cada página.
 */
export function useDebouncedAbortable({
  enabled,
  delayMs = 300,
  deps,
  effect,
  onDisabled,
}: UseDebouncedAbortableOptions): void {
  const effectRef = useRef(effect);
  const onDisabledRef = useRef(onDisabled);

  useEffect(() => {
    effectRef.current = effect;
    onDisabledRef.current = onDisabled;
  });

  useEffect(() => {
    if (!enabled) {
      onDisabledRef.current?.();
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void effectRef.current(controller.signal);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, delayMs, ...deps]);
}
