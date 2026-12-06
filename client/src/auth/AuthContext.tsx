import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createApi, type Api } from '../api';
import type { User } from '../api/types';

const TOKEN_KEY = 'taskpilot.token';

// sessionStorage keeps the demo simple (cleared when the tab closes). It is readable by any script
// on the page, so a production app would prefer an httpOnly, SameSite cookie instead.
function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the session simply won't survive a reload */
  }
}

interface AuthState {
  user: User | null;
  /** True only while restoring a saved session on first load. */
  loading: boolean;
  api: Api;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readToken);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => readToken() !== null);
  const api = useMemo(() => createApi(token), [token]);

  const logout = useCallback(() => {
    writeToken(null);
    setToken(null);
    setUser(null);
  }, []);

  // Validate a restored token against the server; drop it if expired or revoked.
  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    api
      .me()
      .then(({ user }) => !cancelled && setUser(user))
      .catch(() => !cancelled && logout())
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token, api, logout]);

  const startSession = useCallback((session: { token: string; user: User }) => {
    writeToken(session.token);
    setToken(session.token);
    setUser(session.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => startSession(await createApi(null).login(email, password)),
    [startSession],
  );
  const register = useCallback(
    async (name: string, email: string, password: string) => startSession(await createApi(null).register(name, email, password)),
    [startSession],
  );

  const value = useMemo<AuthState>(
    () => ({ user, loading, api, login, register, logout }),
    [user, loading, api, login, register, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
