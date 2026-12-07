import { RefObject, useEffect, useRef } from 'react';

/**
 * Listener de clic fuera de uno o varios contenedores, montado únicamente cuando `enabled` es true.
 */
export function useClickOutside(
  refs: RefObject<HTMLElement | null> | ReadonlyArray<RefObject<HTMLElement | null>>,
  handler: () => void,
  enabled = true
): void {
  const handlerRef = useRef(handler);
  const refsRef = useRef(refs);

  useEffect(() => {
    handlerRef.current = handler;
    refsRef.current = refs;
  });

  useEffect(() => {
    if (!enabled) return;

    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const current = refsRef.current;
      const refList = Array.isArray(current) ? current : [current];
      const isInside = refList.some((r) => r.current && r.current.contains(target));
      if (!isInside) {
        handlerRef.current();
      }
    };

    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [enabled]);
}
