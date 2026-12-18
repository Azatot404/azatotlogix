import type { AuthResponse, AuthUser, UserRole } from "@/types/auth";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api";

export const ACCESS_TOKEN_STORAGE_KEY = "azatotlogix_access_token";

let memoryAccessToken: string | null = null;

type AuthExpiredListener = () => void;
const authExpiredListeners = new Set<AuthExpiredListener>();

export function subscribeAuthExpired(listener: AuthExpiredListener): () => void {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
}

function notifyAuthExpired(): void {
  if (isFrontendDevBypassEnabled()) return;
  for (const listener of authExpiredListeners) {
    try {
      listener();
    } catch {
      // Игнорируем ошибки отдельных подписчиков
    }
  }
}

export function isFrontendDevBypassEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    String(process.env.NEXT_PUBLIC_DEV_AUTH_BYPASS).toLowerCase() === "true"
  );
}

export function getDevBypassUser(): AuthUser {
  const rawRole = process.env.NEXT_PUBLIC_DEV_USER_ROLE;
  const role: UserRole =
    rawRole === "admin" || rawRole === "user" ? rawRole : "admin";

  return {
    id:
      process.env.NEXT_PUBLIC_DEV_USER_ID?.trim() ||
      "00000000-0000-0000-0000-000000000001",
    email:
      process.env.NEXT_PUBLIC_DEV_USER_EMAIL?.trim() || "dev@azatotlogix.local",
    name: process.env.NEXT_PUBLIC_DEV_USER_NAME?.trim() || "Dev User",
    role,
  };
}

export function getAccessToken(): string | null {
  if (typeof window !== "undefined") {
    const saved =
      window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) ||
      window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (saved) {
      memoryAccessToken = saved;
      return saved;
    }
    memoryAccessToken = null;
    return null;
  }
  return memoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token;
  if (typeof window !== "undefined") {
    if (token) {
      window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    }
    window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function runWithRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request("azatotlogix_auth_refresh", fn);
  }
  return fn();
}

export async function refreshAccessToken(
  failedToken?: string | null,
): Promise<string | null> {
  if (isFrontendDevBypassEnabled()) {
    return null;
  }

  // Если другая вкладка уже обновила токен, просто используем новый
  const currentStored = getAccessToken();
  if (failedToken && currentStored && currentStored !== failedToken) {
    return currentStored;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = runWithRefreshLock(async () => {
    const latestStored = getAccessToken();
    if (failedToken && latestStored && latestStored !== failedToken) {
      return latestStored;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });

      if (res.status === 401 || res.status === 403) {
        setAccessToken(null);
        notifyAuthExpired();
        return null;
      }

      if (!res.ok) {
        // Временная ошибка сервера (5xx и т.д.) — не сбрасываем сессию пользователя
        return null;
      }

      const data = (await res.json()) as AuthResponse;
      const nextToken = data.accessToken ?? null;
      if (nextToken) {
        setAccessToken(nextToken);
        return nextToken;
      }
      return null;
    } catch {
      // Сетевой сбой / перезапуск сервера — не выкидываем пользователя на /login
      return null;
    } finally {
      refreshPromise = null;
    }
  });

  return refreshPromise;
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  retryOnUnauthorized = true,
): Promise<Response> {
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const headers = new Headers(init.headers);

  const hasBody = init.body !== undefined && init.body !== null;
  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;

  if (hasBody && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  if (
    response.status === 401 &&
    !isFrontendDevBypassEnabled()
  ) {
    if (retryOnUnauthorized) {
      const newToken = await refreshAccessToken(token);
      if (newToken) {
        const retryHeaders = new Headers(init.headers);
        if (hasBody && !isFormData && !retryHeaders.has("Content-Type")) {
          retryHeaders.set("Content-Type", "application/json");
        }
        retryHeaders.set("Authorization", `Bearer ${newToken}`);
        const retryResponse = await fetch(url, {
          ...init,
          headers: retryHeaders,
          credentials: "include",
        });

        if (retryResponse.status === 401) {
          setAccessToken(null);
          notifyAuthExpired();
        }
        return retryResponse;
      }
    } else {
      setAccessToken(null);
      notifyAuthExpired();
    }
  }

  return response;
}

async function parseErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = await res.json();
    return data?.error || data?.message || fallback;
  } catch {
    return fallback;
  }
}

export async function loginRequest(
  email: string,
  password: string,
): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Неверный email или пароль"));
  }

  const data = (await res.json()) as AuthResponse;
  if (data.accessToken) {
    setAccessToken(data.accessToken);
  }
  return data;
}

export async function registerRequest(
  name: string,
  email: string,
  password: string,
): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Ошибка регистрации"));
  }

  const data = (await res.json()) as AuthResponse;
  if (data.accessToken) {
    setAccessToken(data.accessToken);
  }
  return data;
}

export async function logoutRequest(): Promise<void> {
  try {
    const token = getAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers,
    });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (isFrontendDevBypassEnabled()) {
    try {
      const res = await apiFetch("/auth/me", { method: "GET" }, false);
      if (res.ok) {
        const data = (await res.json()) as { user?: AuthUser };
        if (data?.user) {
          return data.user;
        }
      }
    } catch {
      // Если бэкенд недоступен или ещё не настроен — используем локального дев-пользователя
    }
    return getDevBypassUser();
  }

  const res = await apiFetch("/auth/me", { method: "GET" }, true);
  if (res.status === 401 || res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Не удалось получить профиль пользователя"),
    );
  }
  const data = (await res.json()) as { user: AuthUser };
  return data.user ?? null;
}