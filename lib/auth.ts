"use client";

import { useMaybeData } from "./store";
import type { User } from "./types";

/* Só para a tela. Quem decide o que cada perfil pode fazer é o servidor (app/actions.ts). */

export const MIN_PASSWORD = 6;
export const USERNAME_HINT = "Letras, números, ponto ou traço, sem espaços.";
export const cleanUsername = (v: string) =>
  v.normalize("NFD").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 20);

export const useMaybeUser = (): User | null => useMaybeData()?.me ?? null;

export function useUser(): User {
  const user = useMaybeUser();
  if (!user) throw new Error("useUser precisa de um usuário conectado");
  return user;
}

export const useIsAdmin = () => useMaybeUser()?.role === "admin";
