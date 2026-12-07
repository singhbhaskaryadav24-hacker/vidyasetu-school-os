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
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        setSession(JSON.parse(raw) as AuthSession);
      }
    } catch {
      // ignore invalid storage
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
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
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
    localStorage.removeItem(SESSION_STORAGE_KEY);
    toast.info("Signed out cleanly");
  }, []);

  const setActiveStudentId = useCallback((studentId: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, activeStudentId: studentId };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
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
