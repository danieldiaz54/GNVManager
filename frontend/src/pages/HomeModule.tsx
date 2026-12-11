import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Truck } from 'lucide-react';
import loginBg from '../assets/login-bg.jpg';
import { TripService, UatTripDTO } from '../core/api/trip.service';
import { formatUserDisplayName } from '../core/utils/formatters';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/LoadingState';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

const STATUS_LABELS: Record<string, string> = {
  ABIERTO: 'Abierto',
  DESPACHADO: 'Despachado',
  CERRADO: 'Cerrado',
};

export default function HomeModule() {
  const [activeTrips, setActiveTrips] = useState<UatTripDTO[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const { user } = useAuth();

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    TripService.getTrips({ forUnloading: true }, controller.signal)
      .then((res) => {
        if (mounted) setActiveTrips(res);
      })
      .catch(() => {
        if (mounted) setActiveTrips([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  const displayName = formatUserDisplayName(user?.fullName, user?.username);

  const metrics = useMemo(() => {
    const total = activeTrips.length;
    const inUnloading = activeTrips.filter((t) => t.status === 'DESPACHADO').length;
    const open = total - inUnloading;
    const totalLoadedSm3 = activeTrips.reduce(
      (acc, t) => acc + (t.totalCalculatedLoadedSm3 || 0),
      0
    );
    return { total, open, inUnloading, totalLoadedSm3 };
  }, [activeTrips]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      {/* Hero dividido 60/40 adaptable al tema */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-[var(--color-text-primary)] tracking-tight">
              {getTimeGreeting()}, {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
              Resumen operativo en tiempo real
            </p>
          </div>

          <div>
            <Link
              to="/app/viajes"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white rounded transition-colors w-full sm:w-auto"
            >
              <Truck className="w-4 h-4" />
              <span>Ir a Viajes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="md:col-span-5 relative min-h-[150px] md:min-h-[180px] border-t md:border-t-0 md:border-l border-[var(--color-border)]">
          <img
            src={loginBg}
            alt="Operación GNV"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        </div>
      </div>

      {/* Barra compacta de métricas de viajes activos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md px-4 py-3">
          <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Viajes Activos
          </span>
          <span className="mt-1 block text-lg font-mono font-bold text-[var(--color-text-primary)]">
            {loading ? <Spinner size="xs" className="text-[var(--color-accent)]" /> : metrics.total}
          </span>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md px-4 py-3">
          <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            En Ruta / Abiertos
          </span>
          <span className="mt-1 block text-lg font-mono font-bold text-[var(--color-text-primary)]">
            {loading ? <Spinner size="xs" className="text-[var(--color-accent)]" /> : metrics.open}
          </span>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md px-4 py-3">
          <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            En Descargue
          </span>
          <span className="mt-1 block text-lg font-mono font-bold text-[var(--color-accent)]">
            {loading ? (
              <Spinner size="xs" className="text-[var(--color-accent)]" />
            ) : (
              metrics.inUnloading
            )}
          </span>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md px-4 py-3">
          <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Volumen en Operación
          </span>
          <span className="mt-1 block text-lg font-mono font-bold text-[var(--color-text-primary)]">
            {loading ? (
              <Spinner size="xs" className="text-[var(--color-accent)]" />
            ) : (
              `${metrics.totalLoadedSm3.toFixed(1)} m³`
            )}
          </span>
        </div>
      </div>

      {/* Tabla ligera de viajes en curso */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex items-center justify-between">
          <span className="text-[11px] font-mono uppercase text-[var(--color-text-secondary)]">
            Viajes en curso
          </span>
          <Link
            to="/app/viajes"
            className="text-xs font-semibold text-[var(--color-accent)] hover:underline"
          >
            Ver todos
          </Link>
        </div>

        {loading ? (
          <div className="p-8 flex justify-center">
            <Spinner size="sm" className="text-[var(--color-accent)]" />
          </div>
        ) : activeTrips.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--color-text-secondary)]">
            No hay viajes activos en este momento.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[10px] font-mono uppercase text-[var(--color-text-secondary)] bg-[var(--color-canvas)]">
                  <th className="py-2.5 px-4">Remisión</th>
                  <th className="py-2.5 px-4">Origen</th>
                  <th className="py-2.5 px-4">Tráiler</th>
                  <th className="py-2.5 px-4">Estado</th>
                  <th className="py-2.5 px-4 text-right">Cargado</th>
                  <th className="py-2.5 px-4 text-right">Descargado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {activeTrips.slice(0, 8).map((trip) => (
                  <tr
                    key={trip.id}
                    className="hover:bg-[var(--color-surface-hover)] transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                      {trip.remisionNumber}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--color-text-primary)] whitespace-nowrap">
                      {trip.originStation?.name ?? '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                      {trip.trailer?.plate ?? '—'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                        {STATUS_LABELS[trip.status] ?? trip.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[var(--color-text-primary)] whitespace-nowrap">
                      {trip.totalCalculatedLoadedSm3.toFixed(1)} m³
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                      {trip.totalUnloadedUatSm3.toFixed(1)} m³
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
