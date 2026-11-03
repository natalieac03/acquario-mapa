/**
 * Sessão do usuário: valida em /auth/me, faz login/logout e expõe o prefixo
 * das preferências salvas (UF + id do usuário).
 *
 * - Na demonstração pública não há login: a API devolve 403 em /auth/*, então
 *   nem /auth/me é chamado (senão a tela de login apareceria e falharia).
 * - Chaves salvas de antes do prefixo por usuário não pertencem a ninguém e
 *   são apagadas ao montar.
 * - O logout limpa as preferências do usuário (histórico, favoritos, filtros):
 *   nada fica para quem usar este navegador depois.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ESTADO } from "../config/estado.ts";
import { PUBLIC_DEMO } from "../config/publicDemo";
import {
  limparChavesLegadas,
  limparPrefixo,
  navegador,
  prefixoDeArmazenamento,
} from "../utils/persistentStorage";
import { ApiError, apiRequest } from "./api";
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
  type LoginCredentials,
} from "./context";
import type { AuthenticatedUser, AuthResponse } from "./types";

const AUTH_REQUIRED =
  !PUBLIC_DEMO && import.meta.env.VITE_AUTH_REQUIRED === "true";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    AUTH_REQUIRED ? "loading" : "authenticated",
  );
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    if (!AUTH_REQUIRED) {
      setStatus("authenticated");
      return;
    }

    setStatus("loading");
    setConnectionError(null);
    try {
      const response = await apiRequest<AuthResponse>("/auth/me");
      setUser(response.user);
      setStatus("authenticated");
    } catch (error) {
      setUser(null);
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        setStatus("anonymous");
        return;
      }

      setConnectionError(
        error instanceof Error ? error.message : "A API está indisponível.",
      );
      setStatus("unavailable");
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  useEffect(() => {
    limparChavesLegadas(navegador());
  }, []);

  const storagePrefix = prefixoDeArmazenamento(ESTADO.uf, user?.id ?? null);

  const login = useCallback(async (credentials: LoginCredentials) => {
    const response = await apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    setUser(response.user);
    setConnectionError(null);
    setStatus("authenticated");
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest<{ message: string }>("/auth/logout", { method: "POST" });
    } finally {
      limparPrefixo(navegador(), storagePrefix);
      setUser(null);
      setStatus("anonymous");
    }
  }, [storagePrefix]);

  const value = useMemo<AuthContextValue>(
    () => ({
      required: AUTH_REQUIRED,
      status,
      user,
      connectionError,
      login,
      logout,
      retry: loadSession,
      storagePrefix,
    }),
    [connectionError, loadSession, login, logout, status, storagePrefix, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
