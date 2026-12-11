import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Trash2, Flame, Droplets } from 'lucide-react';
import { StationService, StationSummaryDTO } from '../../core/api/station.service';
import { TripService, UatTripDTO } from '../../core/api/trip.service';
import { extractApiError, isCanceledError } from '../../core/utils/apiError';
import { formatDate, formatLocalDateISO } from '../../core/utils/formatters';
import DatePicker from '../DatePicker';
import { LoadingState, Spinner } from '../LoadingState';
import { StationSelect } from '../ui/StationSelect';
import { StatusBadge } from '../ui/StatusBadge';
import { EmptyState } from '../ui/EmptyState';
import { TripBalancePanel } from './TripBalancePanel';

interface TripHistoryTabProps {
  isSuperAdmin: boolean;
  canLoad: boolean;
  canUnload: boolean;
  initialOpenBalanceTripId?: string | null;
  onError: (message: string | null) => void;
  onSuccess: (message: string | null) => void;
}

export function TripHistoryTab({
  isSuperAdmin,
  canLoad,
  canUnload,
  initialOpenBalanceTripId,
  onError,
  onSuccess,
}: TripHistoryTabProps) {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<UatTripDTO[]>([]);
  const [stations, setStations] = useState<StationSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('');
  const [originStationFilter, setOriginStationFilter] = useState('');

  const [selectedTripDetail, setSelectedTripDetail] = useState<UatTripDTO | null>(null);
  const [loadingBalanceId, setLoadingBalanceId] = useState<string | null>(null);
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null);
  const balanceAbortRef = useRef<AbortController | null>(null);

  const handleOpenBalance = useCallback(
    async (tripId: string) => {
      balanceAbortRef.current?.abort();
      const controller = new AbortController();
      balanceAbortRef.current = controller;

      try {
        onError(null);
        setLoadingBalanceId(tripId);
        const detail = await TripService.getTripById(tripId, controller.signal);
        if (!controller.signal.aborted) {
          setSelectedTripDetail(detail);
        }
      } catch (err: unknown) {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          onError(extractApiError(err, 'No se pudo cargar el balance consolidado del viaje.'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingBalanceId((curr) => (curr === tripId ? null : curr));
        }
      }
    },
    [onError]
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        const [trp, st] = await Promise.all([
          TripService.getTrips(undefined, controller.signal),
          StationService.getStationsSummary(),
        ]);
        if (!active) return;
        setTrips(trp);
        setStations(st);
        onError(null);
      } catch (err: unknown) {
        if (active && !isCanceledError(err)) {
          onError(extractApiError(err, 'Error cargando historial de viajes UAT.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
      balanceAbortRef.current?.abort();
    };
  }, [onError]);

  useEffect(() => {
    if (initialOpenBalanceTripId) {
      void handleOpenBalance(initialOpenBalanceTripId);
    }
  }, [initialOpenBalanceTripId, handleOpenBalance]);

  const originStationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of stations) {
      if (s.stationType === 'MADRE') map.set(s.id, s.name);
    }
    for (const t of trips) {
      if (t.originStation?.id && t.originStation?.name) {
        map.set(t.originStation.id, t.originStation.name);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [stations, trips]);

  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      if (originStationFilter && t.originStationId !== originStationFilter) {
        return false;
      }
      if (dateFilter && formatLocalDateISO(t.startedAt) !== dateFilter) {
        return false;
      }
      return true;
    });
  }, [trips, originStationFilter, dateFilter]);

  const handleDeleteTrip = async (trip: UatTripDTO) => {
    if (deletingTripId) return;
    if (!window.confirm(`¿Eliminar viaje remisión ${trip.remisionNumber} (${trip.trailer.plate})?`)) {
      return;
    }
    onError(null);
    onSuccess(null);
    setDeletingTripId(trip.id);
    try {
      await TripService.deleteTrip(trip.id);
      setTrips((prev) => prev.filter((item) => item.id !== trip.id));
      if (selectedTripDetail?.id === trip.id) setSelectedTripDetail(null);
      onSuccess(`Viaje remisión #${trip.remisionNumber} eliminado.`);
    } catch (err: unknown) {
      onError(extractApiError(err, 'No se pudo eliminar el viaje.'));
    } finally {
      setDeletingTripId(null);
    }
  };

  const hasFilters = Boolean(dateFilter || originStationFilter);

  return (
    <div className="space-y-5">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
            Fecha
          </label>
          <DatePicker
            value={dateFilter}
            onChange={setDateFilter}
            ariaLabel="Filtrar por fecha"
          />
        </div>

        <StationSelect
          label="Estación de Origen"
          value={originStationFilter}
          onChange={setOriginStationFilter}
          stations={originStationOptions}
        />

        {hasFilters && (
          <div>
            <button
              type="button"
              onClick={() => {
                setDateFilter('');
                setOriginStationFilter('');
              }}
              className="h-10 px-3 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer w-full sm:w-auto"
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingState variant="panel" label="Cargando viajes UAT..." />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          message={
            hasFilters
              ? 'No hay viajes registrados para este filtro.'
              : 'No hay viajes registrados aún.'
          }
        />
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Remisión</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Fecha</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Placa UAT</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Origen</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Destino 1</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Destino 2</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">
                    Medido Torre (m³)
                  </th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">
                    Cargado Est. (m³)
                  </th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">
                    Descargado UAT (m³)
                  </th>
                  <th className="py-3 px-4 font-bold text-center whitespace-nowrap">Estado</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] tabular-nums">
                {filteredTrips.map((trip) => (
                  <tr key={trip.id} className="hover:bg-[var(--color-surface-hover)]">
                    <td className="py-3 px-4 font-mono font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                      #{trip.remisionNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                      {formatDate(trip.startedAt)}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[var(--color-accent)] whitespace-nowrap">
                      {trip.trailer.plate}
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-primary)] whitespace-nowrap">
                      {trip.originStation.name}
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                      {trip.unloadingStops[0]?.station?.name || '—'}
                    </td>
                    <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                      {trip.unloadingStops[1]?.station?.name || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                      {trip.totalMeteredVolumeSm3 > 0
                        ? trip.totalMeteredVolumeSm3.toFixed(1)
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                      {trip.totalCalculatedLoadedSm3.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--color-accent)] whitespace-nowrap">
                      {trip.totalUnloadedUatSm3.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <StatusBadge tone={trip.status === 'CERRADO' ? 'neutral' : 'accent'}>
                        {trip.status}
                      </StatusBadge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {canLoad && trip.status === 'ABIERTO' && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate('/app/viajes/cargue', {
                                state: { requinteTripId: trip.id },
                              })
                            }
                            className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
                            title="Agregar Requinte"
                          >
                            <Flame className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canUnload && trip.status !== 'CERRADO' && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate('/app/viajes/descargue', {
                                state: { tripId: trip.id },
                              })
                            }
                            className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
                            title="Registrar Descargue"
                          >
                            <Droplets className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={loadingBalanceId === trip.id}
                          onClick={() => void handleOpenBalance(trip.id)}
                          className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] cursor-pointer disabled:opacity-60"
                          title="Ver Balance del Viaje"
                        >
                          {loadingBalanceId === trip.id ? (
                            <Spinner size="xs" className="text-[var(--color-accent)]" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            disabled={deletingTripId !== null}
                            onClick={() => void handleDeleteTrip(trip)}
                            className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] cursor-pointer disabled:opacity-50"
                            title="Eliminar Viaje"
                          >
                            {deletingTripId === trip.id ? (
                              <Spinner size="xs" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedTripDetail && selectedTripDetail.balance && (
        <TripBalancePanel
          trip={selectedTripDetail}
          onClose={() => setSelectedTripDetail(null)}
        />
      )}
    </div>
  );
}
