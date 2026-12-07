import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gauge, Truck, Building2, Database, Box, Users } from 'lucide-react';
import { thermodynamicsService } from '../core/api/thermodynamic.service';
import { StorageService } from '../core/api/storage.service';
import { StationService } from '../core/api/station.service';
import { TripService } from '../core/api/trip.service';
import { formatUserDisplayName } from '../core/utils/formatters';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/LoadingState';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function HomeModule() {
  const [profileCount, setProfileCount] = useState<number>(0);
  const [storageCount, setStorageCount] = useState<number>(0);
  const [stationCount, setStationCount] = useState<number>(0);
  const [activeTripCount, setActiveTripCount] = useState<number>(0);
  const [loadingCounts, setLoadingCounts] = useState<boolean>(true);
  const {
    user,
    canViewStationsAndFleet,
    canManageGasAndStorage,
    canManageUsers,
  } = useAuth();

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    const tasks: Promise<unknown>[] = [
      TripService.getTrips({ forUnloading: true }, controller.signal)
        .then((res) => {
          if (mounted) setActiveTripCount(res.length);
        })
        .catch(() => {
          if (mounted) setActiveTripCount(0);
        }),
    ];

    if (canManageGasAndStorage) {
      tasks.push(
        thermodynamicsService
          .getGasProfiles()
          .then((res) => {
            if (mounted) setProfileCount(res.length);
          })
          .catch(() => {
            if (mounted) setProfileCount(0);
          }),
        StorageService.getModules()
          .then((res) => {
            if (mounted) setStorageCount(res.length);
          })
          .catch(() => {
            if (mounted) setStorageCount(0);
          })
      );
    }

    if (canViewStationsAndFleet) {
      tasks.push(
        StationService.getStationsSummary()
          .then((res) => {
            if (mounted) setStationCount(res.length);
          })
          .catch(() => {
            if (mounted) setStationCount(0);
          })
      );
    }

    void Promise.all(tasks).finally(() => {
      if (mounted) setLoadingCounts(false);
    });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [canManageGasAndStorage, canViewStationsAndFleet]);

  const displayName = formatUserDisplayName(user?.fullName, user?.username);

  const modules = useMemo(() => {
    const core = [
      {
        to: '/app/viajes',
        title: 'Viajes',
        description:
          'Cargue con requinte unificado en estación madre y descargue llave por llave en estaciones.',
        meta: `${activeTripCount} ${activeTripCount === 1 ? 'viaje abierto' : 'viajes abiertos'}`,
        icon: Truck,
      },
      {
        to: '/app/aforo',
        title: 'Cálculo de Aforo',
        description:
          'Cálculo instantáneo de inventario por manómetros, temperatura y corte diario.',
        meta: user?.stationName || 'En sitio',
        icon: Gauge,
      },
    ];

    const admin = [
      ...(canViewStationsAndFleet
        ? [
            {
              to: '/app/estaciones',
              title: 'Estaciones',
              description:
                'Administración de estaciones madre/hijas y sus baterías físicas ordenadas.',
              meta: `${stationCount} ${stationCount === 1 ? 'estación' : 'estaciones'}`,
              icon: Building2,
            },
            {
              to: '/app/flota',
              title: 'Flota UAT',
              description: 'Registro de placas de tráileres, tubos y capacidades de transporte.',
              meta: 'Tráileres',
              icon: Truck,
            },
          ]
        : []),
      ...(canManageGasAndStorage
        ? [
            {
              to: '/app/gas-profiles',
              title: 'Fuentes de Gas',
              description: 'Catálogo de fuentes de suministro y parámetros físicos de cálculo.',
              meta: `${profileCount} ${profileCount === 1 ? 'fuente' : 'fuentes'}`,
              icon: Database,
            },
            {
              to: '/app/storage-modules',
              title: 'Almacenamientos',
              description: 'Fichas técnicas de cascadas estacionarias y módulos de transporte.',
              meta: `${storageCount} ${storageCount === 1 ? 'equipo' : 'equipos'}`,
              icon: Box,
            },
          ]
        : []),
      ...(canManageUsers
        ? [
            {
              to: '/app/usuarios',
              title: 'Usuarios y Accesos',
              description: 'Gestión de administradores y usuarios asignados por estación.',
              meta: 'Control de accesos',
              icon: Users,
            },
          ]
        : []),
    ];

    return [...core, ...admin];
  }, [
    activeTripCount,
    user?.stationName,
    canViewStationsAndFleet,
    stationCount,
    canManageGasAndStorage,
    profileCount,
    storageCount,
    canManageUsers,
  ]);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 py-4 sm:py-6 px-2 sm:px-4 font-sans">
      <div className="pb-4 border-b border-[var(--color-border)]">
        <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
          {getTimeGreeting()}, {displayName}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
          Operación de estaciones, trazabilidad de viajes UAT y control de inventario físico
        </p>
      </div>

      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md overflow-hidden">
        <div className="px-4 sm:px-5 py-2.5 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex items-center justify-between text-[11px] font-mono uppercase text-[var(--color-text-secondary)]">
          <span>Módulos operativos</span>
          <span>Estado</span>
        </div>

        <div className="divide-y divide-[var(--color-border)]">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.to}
                to={mod.to}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-4 bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div className="p-2 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-accent)] shrink-0">
                    <Icon className="w-4 h-4 stroke-[1.8px]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-sans font-semibold text-[var(--color-text-primary)]">
                      {mod.title}
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pl-11 sm:pl-0">
                  <span className="text-xs font-mono text-[var(--color-text-secondary)] tabular-nums inline-flex items-center gap-1.5">
                    {loadingCounts ? (
                      <Spinner size="xs" className="text-[var(--color-accent)]" />
                    ) : (
                      mod.meta
                    )}
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-accent)]">Abrir</span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
