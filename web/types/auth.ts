export type UserRole = "admin" | "user" | string;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken?: string;
}