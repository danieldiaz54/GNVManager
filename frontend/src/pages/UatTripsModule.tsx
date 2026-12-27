import { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Truck, Droplets, Flame } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui/PageHeader';
import { AlertBanner } from '../components/ui/AlertBanner';
import { TripHistoryTab } from '../components/trips/TripHistoryTab';
import { TripLoadingTab } from '../components/trips/TripLoadingTab';
import { TripUnloadingTab } from '../components/trips/TripUnloadingTab';

type TripTab = 'list' | 'loading' | 'unloading';

interface UatTripsModuleProps {
  initialTab?: TripTab;
}

interface TripRouteState {
  tripId?: string;
  requinteTripId?: string;
  successMsg?: string;
  openBalanceTripId?: string;
}

export default function UatTripsModule({ initialTab = 'list' }: UatTripsModuleProps) {
  const { isSuperAdmin, isAdminOrSuper, canOperateLoading, canOperateUnloading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as TripRouteState | null) ?? null;

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(routeState?.successMsg ?? null);

  useEffect(() => {
    if (initialTab === 'loading' && !canOperateLoading) {
      navigate('/app/viajes', { replace: true });
      return;
    }
    if (initialTab === 'unloading' && !canOperateUnloading) {
      navigate('/app/viajes', { replace: true });
      return;
    }
    setError(null);
    setSuccessMsg(routeState?.successMsg ?? null);
  }, [initialTab, canOperateLoading, canOperateUnloading, navigate, routeState?.successMsg]);

  const handleSuccessNavigate = useCallback(
    (message: string, openBalanceTripId?: string) => {
      navigate('/app/viajes', {
        state: { successMsg: message, openBalanceTripId },
      });
    },
    [navigate]
  );

  const headerTitle =
    initialTab === 'loading'
      ? 'Cargue'
      : initialTab === 'unloading'
      ? 'Descargue'
      : 'Historial';

  const HeaderIcon =
    initialTab === 'loading' ? Flame : initialTab === 'unloading' ? Droplets : Truck;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader title={headerTitle} icon={HeaderIcon} />

      {error && <AlertBanner variant="error" message={error} />}
      {successMsg && <AlertBanner variant="success" message={successMsg} />}

      {initialTab === 'list' && (
        <TripHistoryTab
          isSuperAdmin={isSuperAdmin}
          canLoad={canOperateLoading}
          canUnload={canOperateUnloading}
          initialOpenBalanceTripId={routeState?.openBalanceTripId ?? null}
          onError={setError}
          onSuccess={setSuccessMsg}
        />
      )}

      {initialTab === 'loading' && (
        <TripLoadingTab
          isAdminOrSuper={isAdminOrSuper}
          preselectedRequinteTripId={routeState?.requinteTripId ?? null}
          onError={setError}
          onSuccessNavigate={handleSuccessNavigate}
        />
      )}

      {initialTab === 'unloading' && (
        <TripUnloadingTab
          isAdminOrSuper={isAdminOrSuper}
          preselectedTripId={routeState?.tripId ?? null}
          onError={setError}
          onSuccessNavigate={handleSuccessNavigate}
        />
      )}
    </div>
  );
}
