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

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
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
            <Route path="/login" element={<Login />} />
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
              <Route path="estaciones" element={<AdminRoute><StationsFleetModule mode="stations" /></AdminRoute>} />
              <Route path="flota" element={<AdminRoute><StationsFleetModule mode="trailers" /></AdminRoute>} />
              <Route path="usuarios" element={<AdminRoute><UsersModule /></AdminRoute>} />
              <Route path="thermodynamics" element={<AdminRoute><ThermodynamicsModule /></AdminRoute>} />
              <Route path="gas-profiles" element={<AdminRoute><GasProfilesModule /></AdminRoute>} />
              <Route path="storage-modules" element={<AdminRoute><StorageModulesModule /></AdminRoute>} />
              <Route index element={<Navigate to="viajes" replace />} />
            </Route>

            <Route path="/" element={<Navigate to="/app/home" replace />} />
            <Route path="/dashboard" element={<Navigate to="/app/home" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
