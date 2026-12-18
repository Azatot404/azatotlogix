import { apiFetch } from "./authApi";
import type { UserRole } from "@/types/auth";

export interface AdminUserItem {
  id: string;
  email: string;
  name: string;
  role_id: string;
  role: UserRole;
  created_at?: string;
  updated_at?: string;
}

export interface RoleItem {
  id: string;
  name: string;
  description?: string | null;
}

export type AuthLogEventType = "LOGIN" | "LOGOUT";

export interface UserAuthLogItem {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string | null;
  userRole: UserRole | null;
  eventType: AuthLogEventType;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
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

export async function fetchUsers(): Promise<AdminUserItem[]> {
  const res = await apiFetch("/users", { method: "GET" });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Не удалось загрузить список пользователей"),
    );
  }
  const data = (await res.json()) as { users?: AdminUserItem[] };
  return data.users ?? [];
}

export async function fetchRoles(): Promise<RoleItem[]> {
  const res = await apiFetch("/users/roles", { method: "GET" });
  if (!res.ok) {
    return [
      { id: "role-user", name: "user", description: "Пользователь системы" },
      { id: "role-admin", name: "admin", description: "Администратор системы" },
    ];
  }
  const data = (await res.json()) as { roles?: RoleItem[] };
  return data.roles && data.roles.length > 0
    ? data.roles
    : [
        { id: "role-user", name: "user", description: "Пользователь системы" },
        { id: "role-admin", name: "admin", description: "Администратор системы" },
      ];
}

export async function createUserRequest(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<AdminUserItem> {
  const res = await apiFetch("/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Не удалось создать пользователя"),
    );
  }
  const data = (await res.json()) as { user: AdminUserItem };
  return data.user;
}

export async function updateUserRoleRequest(
  userId: string,
  role: UserRole,
): Promise<AdminUserItem> {
  const res = await apiFetch(`/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Не удалось обновить роль пользователя"),
    );
  }
  const data = (await res.json()) as { user: AdminUserItem };
  return data.user;
}

export async function deleteUserRequest(userId: string): Promise<void> {
  const res = await apiFetch(`/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Не удалось удалить пользователя"),
    );
  }
}

export async function fetchUserAuthLogs(params?: {
  userId?: string;
  eventType?: AuthLogEventType | "";
  limit?: number;
}): Promise<UserAuthLogItem[]> {
  const query = new URLSearchParams();
  if (params?.userId) query.set("userId", params.userId);
  if (params?.eventType) query.set("eventType", params.eventType);
  if (params?.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  const path = qs ? `/users/auth-logs?${qs}` : "/users/auth-logs";
  const res = await apiFetch(path, { method: "GET" });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Не удалось загрузить журнал входов"),
    );
  }
  const data = (await res.json()) as { logs?: UserAuthLogItem[] };
  return data.logs ?? [];
}