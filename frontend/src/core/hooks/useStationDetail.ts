import { useState, useEffect, useRef, useCallback } from 'react';
import { StationDTO, StationService } from '../api/station.service';
import { extractApiError, isCanceledError } from '../utils/apiError';

interface UseStationDetailOptions {
  activeBanksOnly?: boolean;
  onLoaded?: (station: StationDTO) => void;
  onError?: (message: string) => void;
}

/**
 * Hook desacoplado y reutilizable para cargar el detalle de una estación bajo demanda
 * con cancelación automática (`AbortController`) y sin duplicar el ciclo de estado.
 */
export function useStationDetail(
  stationId: string,
  options?: UseStationDetailOptions
) {
  const [station, setStation] = useState<StationDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onLoadedRef = useRef(options?.onLoaded);
  const onErrorRef = useRef(options?.onError);

  useEffect(() => {
    onLoadedRef.current = options?.onLoaded;
    onErrorRef.current = options?.onError;
  });

  const activeBanksOnly = Boolean(options?.activeBanksOnly);

  const load = useCallback(
    async (id: string, forceRefresh = false) => {
      abortRef.current?.abort();
      if (!id) {
        setStation(null);
        setLoading(false);
        setError(null);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);

      try {
        const detail = await StationService.getStationById(id, {
          activeBanksOnly,
          forceRefresh,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setStation(detail);
          onLoadedRef.current?.(detail);
        }
      } catch (err: unknown) {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          const msg = extractApiError(err, 'Error cargando el detalle de la estación.');
          setStation(null);
          setError(msg);
          onErrorRef.current?.(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [activeBanksOnly]
  );

  useEffect(() => {
    void load(stationId);
    return () => {
      abortRef.current?.abort();
    };
  }, [stationId, load]);

  return { station, setStation, loading, error, reload: (force = true) => load(stationId, force) };
}
