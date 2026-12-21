import { sharingRequest } from "./client";

export interface AuthSession {
  user: { id: string; email: string; emailConfirmed: boolean } | null;
  configured: boolean;
}

export function getSession(): Promise<AuthSession> {
  return sharingRequest<AuthSession>("/api/auth/session");
}

export function login(email: string, password: string): Promise<AuthSession> {
  return sharingRequest<AuthSession>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export function signUp(email: string, password: string): Promise<{ verificationRequired: boolean }> {
  return sharingRequest<{ verificationRequired: boolean }>("/api/auth/signup", { method: "POST", body: JSON.stringify({ email, password }) });
}

export function logout(): Promise<void> {
  return sharingRequest<void>("/api/auth/logout", { method: "POST" });
}
