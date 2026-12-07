import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService, setupAxiosInterceptors } from '../core/api/auth.service';

export interface User {
  id?: string;
  username: string;
  fullName?: string | null;
  role?: string;
  stationId?: string | null;
  stationName?: string | null;
  stationType?: string | null;
}

interface AuthContextType {
  isAuthenticated: boolean;
  isAdmin: boolean;
  user: User | null;
  login: (token: string, user: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setupAxiosInterceptors();

    const token = authService.getToken();
    const currentUser = authService.getUser() as User | null;

    if (token && currentUser) {
      setIsAuthenticated(true);
      setUser(currentUser);
    }
    setLoading(false);

    const handleUnauthorized = () => {
      setIsAuthenticated(false);
      setUser(null);
    };

    window.addEventListener('gnv:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('gnv:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = (_token: string, userData: User) => {
    setIsAuthenticated(true);
    setUser(userData);
  };

  const logout = () => {
    authService.logout();
    setIsAuthenticated(false);
    setUser(null);
  };

  const isAdmin = Boolean(user?.role && user.role.toUpperCase() === 'ADMIN');

  if (loading) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated, isAdmin, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
}
