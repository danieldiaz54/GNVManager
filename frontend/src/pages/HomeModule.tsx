import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, Database, Box } from 'lucide-react';
import { thermodynamicsService } from '../core/api/thermodynamic.service';
import { StorageService } from '../core/api/storage.service';
import { useAuth } from '../context/AuthContext';

export default function HomeModule() {
  const [profileCount, setProfileCount] = useState<number>(0);
  const [storageCount, setStorageCount] = useState<number>(0);
  const { user } = useAuth();

  useEffect(() => {
    thermodynamicsService.getGasProfiles()
      .then(res => setProfileCount(res.length))
      .catch(() => setProfileCount(0));

    StorageService.getModules()
      .then(res => setStorageCount(res.length))
      .catch(() => setStorageCount(0));
  }, []);

  const timeGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
  };

  const displayName =
    user?.fullName ||
    (user?.username ? user.username.charAt(0).toUpperCase() + user.username.slice(1).replace('_', ' ') : 'Operador');

  const modules = [
    {
      to: '/app/thermodynamics',
      title: 'Consola de Despacho',
      description: 'Cálculos de aforo, balance de transferencia y registro de operaciones.',
      meta: 'Operación diaria',
      icon: LayoutDashboard,
    },
    {
      to: '/app/storage-modules',
      title: 'Almacenamientos',
      description: 'Cascadas estacionarias de planta y módulos de transporte por carretera.',
      meta: `${storageCount} ${storageCount === 1 ? 'equipo' : 'equipos'}`,
      icon: Box,
    },
    {
      to: '/app/gas-profiles',
      title: 'Fuentes de Gas',
      description: 'Catálogo de fuentes de suministro y parámetros físicos de cálculo.',
      meta: `${profileCount} ${profileCount === 1 ? 'fuente' : 'fuentes'}`,
      icon: Database,
    },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 py-4 sm:py-6 px-2 sm:px-4 font-sans">
      <div className="pb-4 border-b border-[var(--color-border)]">
        <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
          {timeGreeting()}, {displayName}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
          Operación de estaciones y control de inventario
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
                  <span className="text-xs font-mono text-[var(--color-text-secondary)] tabular-nums">
                    {mod.meta}
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-accent)]">
                    Abrir
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
