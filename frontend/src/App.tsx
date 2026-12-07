import { lazy, Suspense } from 'react';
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

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicLoginRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/app/viajes" replace />;
  }
  return <>{children}</>;
}

function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) {
    return <Navigate to="/app/viajes" replace />;
  }
  return <>{children}</>;
}

function AdminOrSuperRoute({ children }: { children: React.ReactNode }) {
  const { isAdminOrSuper } = useAuth();
  if (!isAdminOrSuper) {
    return <Navigate to="/app/viajes" replace />;
  }
  return <>{children}</>;
}

function RouteFallback() {
  return (
    <div className="w-full max-w-7xl mx-auto py-8 px-2 sm:px-4">
      <LoadingState variant="panel" label="Cargando módulo..." />
    </div>
  );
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
                <Route
                  path="home"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <HomeModule />
                    </Suspense>
                  }
                />
                <Route
                  path="aforo"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <AforoCalculatorModule />
                    </Suspense>
                  }
                />
                <Route
                  path="viajes"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <UatTripsModule initialTab="list" />
                    </Suspense>
                  }
                />
                <Route
                  path="viajes/cargue"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <UatTripsModule initialTab="loading" />
                    </Suspense>
                  }
                />
                <Route
                  path="viajes/descargue"
                  element={
                    <Suspense fallback={<RouteFallback />}>
                      <UatTripsModule initialTab="unloading" />
                    </Suspense>
                  }
                />
                <Route
                  path="estaciones"
                  element={
                    <AdminOrSuperRoute>
                      <Suspense fallback={<RouteFallback />}>
                        <StationsFleetModule mode="stations" />
                      </Suspense>
                    </AdminOrSuperRoute>
                  }
                />
                <Route
                  path="flota"
                  element={
                    <AdminOrSuperRoute>
                      <Suspense fallback={<RouteFallback />}>
                        <StationsFleetModule mode="trailers" />
                      </Suspense>
                    </AdminOrSuperRoute>
                  }
                />
                <Route
                  path="usuarios"
                  element={
                    <AdminOrSuperRoute>
                      <Suspense fallback={<RouteFallback />}>
                        <UsersModule />
                      </Suspense>
                    </AdminOrSuperRoute>
                  }
                />
                <Route
                  path="thermodynamics"
                  element={
                    <SuperAdminRoute>
                      <Suspense fallback={<RouteFallback />}>
                        <ThermodynamicsModule />
                      </Suspense>
                    </SuperAdminRoute>
                  }
                />
                <Route
                  path="gas-profiles"
                  element={
                    <SuperAdminRoute>
                      <Suspense fallback={<RouteFallback />}>
                        <GasProfilesModule />
                      </Suspense>
                    </SuperAdminRoute>
                  }
                />
                <Route
                  path="storage-modules"
                  element={
                    <SuperAdminRoute>
                      <Suspense fallback={<RouteFallback />}>
                        <StorageModulesModule />
                      </Suspense>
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
