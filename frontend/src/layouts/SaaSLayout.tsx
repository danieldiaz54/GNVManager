import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Gauge,
  Truck,
  Building2,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Database,
  Box,
  SlidersHorizontal,
  ChevronDown,
  Users,
  Flame,
  Droplets,
  KeyRound,
} from 'lucide-react';
import GasFlame from '../components/GasFlame';
import { LoadingState, Spinner } from '../components/LoadingState';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useClickOutside } from '../core/hooks/useClickOutside';
import { useEscapeKey } from '../core/hooks/useEscapeKey';
import { formatRoleLabel } from '../core/utils/formatters';

const ChangePasswordModal = lazy(() => import('../components/ChangePasswordModal'));

const PRIMARY_MENU_ITEMS = [{ path: '/app/aforo', label: 'Cálculo de Aforo', icon: Gauge }] as const;

function RouteFallback() {
  return (
    <div className="w-full max-w-7xl mx-auto py-8 px-2 sm:px-4">
      <LoadingState variant="panel" label="Cargando módulo..." />
    </div>
  );
}

export default function SaaSLayout() {
  const {
    user,
    isAdminOrSuper,
    canOperateLoading,
    canOperateUnloading,
    canManageGasAndStorage,
    logout,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [viajesDropdownOpen, setViajesDropdownOpen] = useState(false);
  const [paramDropdownOpen, setParamDropdownOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const viajesDropdownRef = useRef<HTMLDivElement>(null);
  const paramDropdownRef = useRef<HTMLDivElement>(null);

  const viajesMenuItems = useMemo(
    () => [
      ...(canOperateLoading
        ? [{ path: '/app/viajes/cargue', label: 'Cargue', icon: Flame, exact: false }]
        : []),
      ...(canOperateUnloading
        ? [{ path: '/app/viajes/descargue', label: 'Descargue', icon: Droplets, exact: false }]
        : []),
      { path: '/app/viajes', label: 'Historial', icon: Truck, exact: true },
    ],
    [canOperateLoading, canOperateUnloading]
  );

  const paramMenuItems = useMemo(
    () => [
      { path: '/app/estaciones', label: 'Estaciones', icon: Building2 },
      { path: '/app/flota', label: 'Flota UAT', icon: Truck },
      ...(canManageGasAndStorage
        ? [
            { path: '/app/gas-profiles', label: 'Fuentes de Gas', icon: Database },
            { path: '/app/storage-modules', label: 'Almacenamientos', icon: Box },
          ]
        : []),
      { path: '/app/usuarios', label: 'Usuarios', icon: Users },
    ],
    [canManageGasAndStorage]
  );

  const isViajesActive =
    location.pathname === '/app/viajes' || location.pathname.startsWith('/app/viajes/');

  const isParamActive = useMemo(
    () => paramMenuItems.some((item) => location.pathname.startsWith(item.path)),
    [paramMenuItems, location.pathname]
  );

  const roleSubtitle = useMemo(() => {
    if (user?.role === 'OPERATOR') {
      return user.stationName || 'Operador de Estación';
    }
    return formatRoleLabel(user?.role);
  }, [user?.role, user?.stationName]);

  const closeDropdowns = useCallback(() => {
    setViajesDropdownOpen(false);
    setParamDropdownOpen(false);
  }, []);

  const anyDropdownOpen = viajesDropdownOpen || paramDropdownOpen;

  useEffect(() => {
    closeDropdowns();
  }, [location.pathname, closeDropdowns]);

  useClickOutside([viajesDropdownRef, paramDropdownRef], closeDropdowns, anyDropdownOpen);
  useEscapeKey(closeDropdowns, anyDropdownOpen);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setMobileMenuOpen(false);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut, logout]);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--color-canvas)] font-sans">
      {/* 1. Header y Navbar Superior */}
      <header className="h-16 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 sm:px-8 flex items-center justify-between gap-3 z-30">
        {/* Izquierda: Identidad de Marca */}
        <Link
          to="/app/viajes"
          className="flex items-center gap-2.5 shrink-0 hover:opacity-85 transition-opacity"
        >
          <GasFlame size={24} />
          <div className="flex items-center gap-1.5">
            <span className="text-sm sm:text-base font-sans font-bold tracking-tight text-[var(--color-text-primary)]">
              GNV Manager
            </span>
            <span className="inline-block max-md:hidden text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-canvas)] text-[var(--color-text-secondary)] border border-[var(--color-border)]">
              beta 0.4
            </span>
          </div>
        </Link>

        {/* Centro: Navegación Principal Horizontal (Visible en desktop) */}
        <nav className="flex max-md:hidden items-center gap-1 py-1">
          {viajesMenuItems.length === 1 ? (
            <NavLink
              to="/app/viajes"
              className={`
                flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap border
                ${isViajesActive
                  ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                  : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                }
              `}
            >
              <Truck className={`w-4 h-4 stroke-[1.8px] ${isViajesActive ? 'text-[var(--color-accent)]' : ''}`} />
              <span>Historial</span>
            </NavLink>
          ) : (
            <div className="relative" ref={viajesDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setViajesDropdownOpen((prev) => !prev);
                  setParamDropdownOpen(false);
                }}
                className={`
                  flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap border cursor-pointer
                  ${isViajesActive || viajesDropdownOpen
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                  }
                `}
              >
                <Truck className={`w-4 h-4 stroke-[1.8px] ${isViajesActive || viajesDropdownOpen ? 'text-[var(--color-accent)]' : ''}`} />
                <span>Viajes</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${viajesDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {viajesDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-52 rounded-md border border-[var(--color-border)] bg-white dark:bg-[#18181b] shadow-lg py-1 z-50">
                  {viajesMenuItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.exact
                      ? location.pathname === item.path
                      : location.pathname.startsWith(item.path);
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => setViajesDropdownOpen(false)}
                        className={`
                          flex items-center gap-2.5 px-3.5 py-2.5 text-xs transition-colors bg-white dark:bg-[#18181b]
                          ${isActive
                            ? 'text-[var(--color-accent)] font-semibold bg-[var(--color-accent-subtle)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                          }
                        `}
                      >
                        <Icon className="w-4 h-4 stroke-[1.8px] text-[var(--color-accent)] shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {PRIMARY_MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`
                  flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap border
                  ${isActive
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                  }
                `}
              >
                <Icon className={`w-4 h-4 stroke-[1.8px] ${isActive ? 'text-[var(--color-accent)]' : ''}`} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          {/* Dropdown Parametrización (SUPER_ADMIN y ADMIN, 100% sólido opaco) */}
          {isAdminOrSuper && (
            <div className="relative" ref={paramDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setParamDropdownOpen((prev) => !prev);
                  setViajesDropdownOpen(false);
                }}
                className={`
                  flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap border cursor-pointer
                  ${isParamActive || paramDropdownOpen
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                  }
                `}
              >
                <SlidersHorizontal className={`w-4 h-4 stroke-[1.8px] ${isParamActive || paramDropdownOpen ? 'text-[var(--color-accent)]' : ''}`} />
                <span>Parametrización</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${paramDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {paramDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-60 rounded-md border border-[var(--color-border)] bg-white dark:bg-[#18181b] shadow-lg py-1 z-50">
                  {paramMenuItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = location.pathname.startsWith(item.path);
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => setParamDropdownOpen(false)}
                        className={`
                          flex items-center gap-2.5 px-3.5 py-2.5 text-xs transition-colors bg-white dark:bg-[#18181b]
                          ${isActive
                            ? 'text-[var(--color-accent)] font-semibold bg-[var(--color-accent-subtle)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                          }
                        `}
                      >
                        <Icon className="w-4 h-4 stroke-[1.8px] text-[var(--color-accent)] shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Derecha: Acciones, Perfil y Menú Móvil */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Toggle Modo Oscuro / Claro */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 flex items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
            title="Alternar Tema"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 stroke-[1.8px]" />
            ) : (
              <Moon className="w-4 h-4 stroke-[1.8px]" />
            )}
          </button>

          <div className="h-4 w-px bg-[var(--color-border)] max-sm:hidden" />

          {/* Tarjeta de Usuario Compacta */}
          <div className="flex items-center gap-2 pl-0.5 sm:pl-1">
            <div className="w-7 h-7 shrink-0 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-primary)] flex items-center justify-center font-bold text-xs uppercase">
              {(user?.fullName || user?.username || 'U').charAt(0)}
            </div>
            <div className="flex max-sm:hidden flex-col text-left max-w-[120px] lg:max-w-[180px]">
              <p
                className="text-xs font-semibold leading-tight text-[var(--color-text-primary)] truncate"
                title={user?.fullName || user?.username}
              >
                {user?.fullName || user?.username}
              </p>
              <p className="text-[10px] text-[var(--color-text-secondary)] leading-tight truncate">
                {roleSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setChangePasswordOpen(true)}
              className="max-sm:hidden p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
              title="Cambiar Contraseña"
            >
              <KeyRound className="w-4 h-4 stroke-[1.8px]" />
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="max-sm:hidden p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer disabled:opacity-50"
              title="Cerrar Sesión"
            >
              {loggingOut ? (
                <Spinner size="xs" />
              ) : (
                <LogOut className="w-4 h-4 stroke-[1.8px]" />
              )}
            </button>
          </div>

          {/* Botón Hamburguesa */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all duration-300 cursor-pointer"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          >
            <span className="block transform transition-transform duration-300">
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </span>
          </button>
        </div>
      </header>

      {/* Menú Desplegable Móvil */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-5 space-y-4 z-20 shadow-lg anim-drawer">
          <div className="pb-3 border-b border-[var(--color-border)]">
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              {user?.fullName || user?.username}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">{roleSubtitle}</p>
          </div>

          <nav className="flex flex-col gap-1.5">
            <div>
              <span className="block px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Viajes
              </span>
              {viajesMenuItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.exact
                  ? location.pathname === item.path
                  : location.pathname.startsWith(item.path);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`
                      flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors border
                      ${isActive
                        ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                        : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                      }
                    `}
                  >
                    <Icon className={`w-4 h-4 stroke-[1.8px] ${isActive ? 'text-[var(--color-accent)]' : ''}`} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <div className="pt-2 mt-1 border-t border-[var(--color-border)]">
              {PRIMARY_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname.startsWith(item.path);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`
                      flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors border
                      ${isActive
                        ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                        : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                      }
                    `}
                  >
                    <Icon className={`w-4 h-4 stroke-[1.8px] ${isActive ? 'text-[var(--color-accent)]' : ''}`} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            {isAdminOrSuper && (
              <div className="pt-2 mt-1 border-t border-[var(--color-border)]">
                <span className="block px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  Parametrización
                </span>
                {paramMenuItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname.startsWith(item.path);
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`
                        flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors border
                        ${isActive
                          ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-semibold border-[var(--color-accent-border)] shadow-2xs'
                          : 'text-[var(--color-text-secondary)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
                        }
                      `}
                    >
                      <Icon className={`w-4 h-4 stroke-[1.8px] ${isActive ? 'text-[var(--color-accent)]' : ''}`} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </nav>

          <div className="pt-2 border-t border-[var(--color-border)] space-y-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setChangePasswordOpen(true);
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium text-[var(--color-text-primary)] bg-[var(--color-canvas)] border border-[var(--color-border)] cursor-pointer"
            >
              <KeyRound className="w-4 h-4 stroke-[1.8px] text-[var(--color-accent)]" />
              <span>Cambiar Contraseña</span>
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium text-[var(--color-alert-red-text)] bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] cursor-pointer disabled:opacity-50"
            >
              {loggingOut ? (
                <Spinner size="xs" />
              ) : (
                <LogOut className="w-4 h-4 stroke-[1.8px]" />
              )}
              <span>{loggingOut ? 'Cerrando sesión...' : 'Cerrar Sesión'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Área de Contenido Principal */}
      <main
        id="app-main-scroll"
        className="flex-1 overflow-y-auto overflow-x-hidden py-4 sm:py-6 px-3 sm:px-6 lg:px-8 relative"
      >
        <div className="w-full max-w-[1700px] mx-auto">
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      {changePasswordOpen && (
        <Suspense fallback={null}>
          <ChangePasswordModal onClose={() => setChangePasswordOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
