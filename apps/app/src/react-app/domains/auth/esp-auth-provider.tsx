/** @jsxImportSource react */
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  espAuthLogout,
  espAuthStart,
  espAuthStatus,
  subscribeEspAuthChanged,
} from "../../../app/lib/desktop";

export type EspAuthStatus = "checking" | "signed_out" | "authorizing" | "signed_in" | "error";

type EspAuthContextValue = {
  status: EspAuthStatus;
  userId: string | null;
  expiresAt: number | null;
  error: string | null;
  isSignedIn: boolean;
  refresh: () => Promise<void>;
  start: () => ReturnType<typeof espAuthStart>;
  logout: () => Promise<void>;
};

const EspAuthContext = createContext<EspAuthContextValue | undefined>(undefined);

export function EspAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<EspAuthStatus>("checking");
  const [userId, setUserId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const snapshot = await espAuthStatus();
      setStatus(snapshot.status);
      setUserId(snapshot.userId);
      setExpiresAt(snapshot.expiresAt);
      setError(snapshot.error ?? null);
    } catch (nextError) {
      setStatus("error");
      setUserId(null);
      setExpiresAt(null);
      setError(nextError instanceof Error ? nextError.message : "无法读取认证状态。");
    }
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeEspAuthChanged(() => void refresh());
  }, [refresh]);

  const start = useCallback(async () => {
    const result = await espAuthStart();
    setStatus("authorizing");
    setError(null);
    return result;
  }, []);

  const logout = useCallback(async () => {
    await espAuthLogout();
    await refresh();
  }, [refresh]);

  const value = useMemo<EspAuthContextValue>(() => ({
    status,
    userId,
    expiresAt,
    error,
    isSignedIn: status === "signed_in",
    refresh,
    start,
    logout,
  }), [error, expiresAt, logout, refresh, start, status, userId]);

  return <EspAuthContext.Provider value={value}>{children}</EspAuthContext.Provider>;
}

export function useEspAuth(): EspAuthContextValue {
  const value = use(EspAuthContext);
  if (!value) throw new Error("useEspAuth must be used within EspAuthProvider");
  return value;
}
