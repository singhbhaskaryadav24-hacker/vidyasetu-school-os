"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { toast } from "sonner";
import {
  AuthSession,
  SchoolDatabaseSnapshot,
  UserRole,
} from "@/types/school";

interface SchoolContextValue {
  snapshot: SchoolDatabaseSnapshot | null;
  loading: boolean;
  session: AuthSession | null;
  refreshData: (silent?: boolean) => Promise<void>;
  login: (
    role: UserRole,
    identifier: string,
    secret: string
  ) => Promise<AuthSession | null>;
  logout: () => void;
  setActiveStudentId: (studentId: string) => void;
  runAction: <T = Record<string, unknown>>(
    action: string,
    payload?: Record<string, unknown>,
    options?: { silentToast?: string }
  ) => Promise<T | null>;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);
const SESSION_STORAGE_KEY = "vidyasetu_auth_session_v1";
const SESSION_COOKIE_NAME = "vidyasetu_pwa_session";

function writePersistentSession(nextSession: AuthSession | null) {
  try {
    if (nextSession) {
      const encoded = JSON.stringify(nextSession);
      localStorage.setItem(SESSION_STORAGE_KEY, encoded);
      document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
        encoded
      )}; Max-Age=2592000; Path=/; SameSite=Lax`;
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      document.cookie = `${SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax`;
    }
  } catch {
    // ignore storage errors
  }
}

function readPersistentSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AuthSession;
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${SESSION_COOKIE_NAME}=`));
    if (match) {
      const val = decodeURIComponent(match.split("=").slice(1).join("="));
      return JSON.parse(val) as AuthSession;
    }
  } catch {
    // ignore invalid storage
  }
  return null;
}

export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<SchoolDatabaseSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);

  const refreshData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/snapshot", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load school data");
      const data = (await res.json()) as SchoolDatabaseSnapshot;
      setSnapshot(data);
    } catch (err) {
      if (!silent) {
        toast.error(
          err instanceof Error ? err.message : "Could not connect to server"
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const stored = readPersistentSession();
    if (stored) {
      setSession(stored);
    }
    refreshData(false);
  }, [refreshData]);

  const login = useCallback(
    async (role: UserRole, identifier: string, secret: string) => {
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role, identifier, secret }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Login failed");
          return null;
        }
        const nextSession = data.session as AuthSession;
        setSession(nextSession);
        writePersistentSession(nextSession);
        toast.success(`Welcome, ${nextSession.displayName}`);
        await refreshData(true);
        return nextSession;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Login error");
        return null;
      }
    },
    [refreshData]
  );

  const logout = useCallback(() => {
    setSession(null);
    writePersistentSession(null);
    toast.info("Signed out cleanly");
  }, []);

  const setActiveStudentId = useCallback((studentId: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, activeStudentId: studentId };
      writePersistentSession(updated);
      return updated;
    });
  }, []);

  const runAction = useCallback(
    async <T = Record<string, unknown>>(
      action: string,
      payload: Record<string, unknown> = {},
      options?: { silentToast?: string }
    ): Promise<T | null> => {
      try {
        const res = await fetch("/api/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, payload }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Action failed");
          return null;
        }
        await refreshData(true);
        if (options?.silentToast) {
          toast.success(options.silentToast);
        }
        return data as T;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Network error");
        return null;
      }
    },
    [refreshData]
  );

  return (
    <SchoolContext.Provider
      value={{
        snapshot,
        loading,
        session,
        refreshData,
        login,
        logout,
        setActiveStudentId,
        runAction,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
}

export function useSchool() {
  const ctx = useContext(SchoolContext);
  if (!ctx) {
    throw new Error("useSchool must be used inside SchoolProvider");
  }
  return ctx;
}
