import { lazy, ReactNode, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoadingState } from './components/LoadingState';
import SaaSLayout from './layouts/SaaSLayout';

const Login = lazy(() => import('./pages/Login'));
const HomeModule = lazy(() => import('./pages/HomeModule'));
const AforoCalculatorModule = lazy(() => import('./pages/AforoCalculatorModule'));
const UatTripsModule = lazy(() => import('./pages/UatTripsModule'));
const StationsFleetModule = lazy(() => import('./pages/StationsFleetModule'));
const UsersModule = lazy(() => import('./pages/UsersModule'));
const ThermodynamicsModule = lazy(() => import('./pages/ThermodynamicsModule'));
const GasProfilesModule = lazy(() => import('./pages/GasProfilesModule'));
const StorageModulesModule = lazy(() => import('./pages/StorageModulesModule'));

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicLoginRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/app/viajes" replace />;
  }
  return <>{children}</>;
}

function SuperAdminRoute({ children }: { children: ReactNode }) {
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) {
    return <Navigate to="/app/viajes" replace />;
  }
  return <>{children}</>;
}

function AdminOrSuperRoute({ children }: { children: ReactNode }) {
  const { isAdminOrSuper } = useAuth();
  if (!isAdminOrSuper) {
    return <Navigate to="/app/viajes" replace />;
  }
  return <>{children}</>;
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<LoadingState variant="fullscreen" label="Cargando aplicación..." />}>
            <Routes>
              <Route
                path="/login"
                element={
                  <PublicLoginRoute>
                    <Login />
                  </PublicLoginRoute>
                }
              />
              <Route
                path="/app"
                element={
                  <ProtectedRoute>
                    <SaaSLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="home" element={<HomeModule />} />
                <Route path="aforo" element={<AforoCalculatorModule />} />
                <Route path="viajes" element={<UatTripsModule initialTab="list" />} />
                <Route path="viajes/cargue" element={<UatTripsModule initialTab="loading" />} />
                <Route path="viajes/descargue" element={<UatTripsModule initialTab="unloading" />} />
                <Route
                  path="estaciones"
                  element={
                    <AdminOrSuperRoute>
                      <StationsFleetModule mode="stations" />
                    </AdminOrSuperRoute>
                  }
                />
                <Route
                  path="flota"
                  element={
                    <AdminOrSuperRoute>
                      <StationsFleetModule mode="trailers" />
                    </AdminOrSuperRoute>
                  }
                />
                <Route
                  path="usuarios"
                  element={
                    <AdminOrSuperRoute>
                      <UsersModule />
                    </AdminOrSuperRoute>
                  }
                />
                <Route
                  path="thermodynamics"
                  element={
                    <SuperAdminRoute>
                      <ThermodynamicsModule />
                    </SuperAdminRoute>
                  }
                />
                <Route
                  path="gas-profiles"
                  element={
                    <SuperAdminRoute>
                      <GasProfilesModule />
                    </SuperAdminRoute>
                  }
                />
                <Route
                  path="storage-modules"
                  element={
                    <SuperAdminRoute>
                      <StorageModulesModule />
                    </SuperAdminRoute>
                  }
                />
                <Route index element={<Navigate to="viajes" replace />} />
              </Route>

              <Route path="/" element={<Navigate to="/app/viajes" replace />} />
              <Route path="/dashboard" element={<Navigate to="/app/viajes" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
