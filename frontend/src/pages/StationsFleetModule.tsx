import { useAuth } from '../context/AuthContext';
import { StationsPanel } from '../components/stations/StationsPanel';
import { TrailersPanel } from '../components/stations/TrailersPanel';

interface StationsFleetModuleProps {
  mode: 'stations' | 'trailers';
}

export default function StationsFleetModule({ mode }: StationsFleetModuleProps) {
  const { canManageStationsAndFleet } = useAuth();

  if (mode === 'trailers') {
    return <TrailersPanel canManage={canManageStationsAndFleet} />;
  }

  return <StationsPanel canManage={canManageStationsAndFleet} />;
}
