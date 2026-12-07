import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Login from './pages/Login';
import SaaSLayout from './layouts/SaaSLayout';
import ThermodynamicsModule from './pages/ThermodynamicsModule';
import GasProfilesModule from './pages/GasProfilesModule';
import StorageModulesModule from './pages/StorageModulesModule';
import AforoCalculatorModule from './pages/AforoCalculatorModule';
import UatTripsModule from './pages/UatTripsModule';
import StationsFleetModule from './pages/StationsFleetModule';
import UsersModule from './pages/UsersModule';
import HomeModule from './pages/HomeModule';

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

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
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
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
