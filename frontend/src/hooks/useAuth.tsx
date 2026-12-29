import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authApi } from "@/api/auth";
import { TOKEN_KEY } from "@/api/client";
import type { AuthPayload, User } from "@/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (studentNo: string, password: string) => Promise<User>;
  register: (studentNo: string, nickname: string, password: string) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyAuthPayload(payload: AuthPayload) {
  localStorage.setItem(TOKEN_KEY, payload.access_token);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(token));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const current = localStorage.getItem(TOKEN_KEY);
    if (!current) {
      setLoading(false);
      return;
    }
    try {
      const profile = await authApi.me();
      setUser(profile);
      setToken(current);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    void refreshUser();
    const onUnauthorized = () => {
      if (localStorage.getItem(TOKEN_KEY)) logout();
    };
    window.addEventListener("campusfind:unauthorized", onUnauthorized);
    return () => window.removeEventListener("campusfind:unauthorized", onUnauthorized);
  }, [logout, refreshUser]);

  const login = useCallback(async (studentNo: string, password: string) => {
    const payload = await authApi.login(studentNo, password);
    applyAuthPayload(payload);
    setToken(payload.access_token);
    setUser(payload.user);
    return payload.user;
  }, []);

  const register = useCallback(
    async (studentNo: string, nickname: string, password: string) => {
      const payload = await authApi.register(studentNo, nickname, password);
      applyAuthPayload(payload);
      setToken(payload.access_token);
      setUser(payload.user);
      return payload.user;
    },
    [],
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      isAdmin: user?.role === "admin",
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, token, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
