import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sun, Moon } from 'lucide-react';
import GasFlame from '../components/GasFlame';
import { Spinner } from '../components/LoadingState';
import { AlertBanner } from '../components/ui/AlertBanner';
import { authService } from '../core/api/auth.service';
import { extractApiError } from '../core/utils/apiError';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setIsLoading(true);
    setError('');
    clearSessionNotice();

    try {
      const response = await authService.login(username, password);
      login(response);
      navigate('/app/viajes', { replace: true });
    } catch (err: unknown) {
      setError(extractApiError(err, 'Credenciales inválidas'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] flex flex-col items-center justify-center p-6 font-sans relative">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute top-6 right-6 p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
        title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-7 text-center">
          <div className="mb-4">
            <GasFlame size={40} className="w-10 h-10" />
          </div>
          <h1 className="text-2xl font-sans font-semibold tracking-tight text-[var(--color-text-primary)]">
            GNV Manager
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Ingresa tus credenciales para acceder al sistema
          </p>
        </div>

        <div className="ui-card shadow-none">
          {sessionNotice && !error && (
            <AlertBanner variant="warning" message={sessionNotice} className="mb-5 font-medium" />
          )}

          {error && <AlertBanner variant="error" message={error} className="mb-5 font-medium" />}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
                Usuario
              </label>
              <input
                type="text"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="ui-input text-sm"
                autoComplete="username"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
                Contraseña
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="ui-input text-sm"
                autoComplete="current-password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full mt-2 ui-button text-sm inline-flex items-center justify-center gap-2 ${
                isLoading ? 'opacity-75 cursor-not-allowed' : ''
              }`}
            >
              {isLoading && <Spinner size="sm" />}
              <span>{isLoading ? 'Autenticando...' : 'Iniciar Sesión'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
