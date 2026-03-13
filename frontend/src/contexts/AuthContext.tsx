import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import type { User, Restaurant } from '../types';
import { api, getToken, setToken, clearToken, RegisterInput } from '../api/client';

interface AuthState {
  user: User | null;
  restaurant: Restaurant | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        setRestaurant(res.restaurant);
      })
      .catch(() => {
        clearToken();
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    setToken(res.token);
    setUser(res.user);
    setRestaurant(res.restaurant);
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await api.register(input);
    setToken(res.token);
    setUser(res.user);
    setRestaurant(res.restaurant);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setRestaurant(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, restaurant, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
