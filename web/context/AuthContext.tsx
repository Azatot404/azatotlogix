"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AuthUser } from "@/types/auth";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  fetchCurrentUser,
  getDevBypassUser,
  isFrontendDevBypassEnabled,
  loginRequest,
  logoutRequest,
  registerRequest,
  subscribeAuthExpired,
} from "@/services/authApi";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (
    name: string,
    email: string,
    password: string,
  ) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PUBLIC_AUTH_PATHS = ["/login", "/register"];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const bypass = isFrontendDevBypassEnabled();
  const [user, setUser] = useState<AuthUser | null>(() =>
    bypass ? getDevBypassUser() : null,
  );
  const [loading, setLoading] = useState<boolean>(!bypass);
  const redirectingRef = useRef(false);

  useEffect(() => {
    if (!PUBLIC_AUTH_PATHS.some((p) => pathname.startsWith(p))) {
      redirectingRef.current = false;
    }
  }, [pathname]);

  useEffect(() => {
    if (bypass) return;

    return subscribeAuthExpired(() => {
      setUser(null);
      setLoading(false);

      const isPublicAuthPage = PUBLIC_AUTH_PATHS.some((p) =>
        pathname.startsWith(p),
      );
      if (isPublicAuthPage || redirectingRef.current) return;

      redirectingRef.current = true;
      const search =
        typeof window !== "undefined" ? window.location.search : "";
      const currentFullPath = `${pathname || "/"}${search}`;
      const params = new URLSearchParams();
      params.set("reason", "session_expired");
      if (currentFullPath && currentFullPath !== "/") {
        params.set("redirect", currentFullPath);
      }
      const loginUrl = `/login?${params.toString()}`;

      router.replace(loginUrl);
    });
  }, [bypass, pathname, router]);

  const refreshUser = useCallback(async () => {
    try {
      const current = await fetchCurrentUser();
      setUser(current ?? (bypass ? getDevBypassUser() : null));
    } catch {
      setUser(bypass ? getDevBypassUser() : null);
    }
  }, [bypass]);

  // Синхронизация входа/выхода между открытыми вкладками
  useEffect(() => {
    if (bypass || typeof window === "undefined") return;

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ACCESS_TOKEN_STORAGE_KEY) return;
      if (event.newValue) {
        void refreshUser();
      } else {
        setUser(null);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [bypass, refreshUser]);

  useEffect(() => {
    if (bypass) {
      return;
    }

    let active = true;
    (async () => {
      try {
        const current = await fetchCurrentUser();
        if (active) setUser(current);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [bypass]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await loginRequest(email, password);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const data = await registerRequest(name, email, password);
      setUser(data.user);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await logoutRequest();
    setUser(bypass ? getDevBypassUser() : null);
  }, [bypass]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === "admin",
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth должен использоваться внутри AuthProvider");
  }
  return ctx;
}
