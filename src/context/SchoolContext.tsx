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
  schoolSlugParam: string;
  activeSchoolId: string;
  refreshData: (silent?: boolean, overrideSchoolId?: string) => Promise<void>;
  switchManagedSchool: (schoolId: string) => Promise<void>;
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
const MANAGED_SCHOOL_KEY = "vidyasetu_managed_school_id_v1";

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
      localStorage.removeItem(MANAGED_SCHOOL_KEY);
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

function readSchoolSlugFromLocation(): string {
  if (typeof window === "undefined") return "";
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get("school") || "").trim();
  } catch {
    return "";
  }
}

export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<SchoolDatabaseSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolSlugParam, setSchoolSlugParam] = useState("");
  const [activeSchoolId, setActiveSchoolId] = useState("");

  const refreshData = useCallback(
    async (silent = false, overrideSchoolId?: string) => {
      if (!silent) setLoading(true);
      try {
        const slug = readSchoolSlugFromLocation();
        setSchoolSlugParam(slug);

        const storedSession = readPersistentSession();
        let targetId = overrideSchoolId || "";
        if (!targetId && storedSession?.role === "super_admin") {
          targetId =
            localStorage.getItem(MANAGED_SCHOOL_KEY) ||
            storedSession.schoolId ||
            "";
        } else if (!targetId && storedSession?.schoolId) {
          targetId = storedSession.schoolId;
        }

        const qs = new URLSearchParams();
        if (targetId) qs.set("schoolId", targetId);
        if (slug && !storedSession) qs.set("school", slug);

        const url = `/api/snapshot${qs.toString() ? `?${qs.toString()}` : ""}`;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load school data");
        const data = (await res.json()) as SchoolDatabaseSnapshot;
        setSnapshot(data);
        setActiveSchoolId(data.activeSchoolId || data.settings.id);
      } catch (err) {
        if (!silent) {
          toast.error(
            err instanceof Error ? err.message : "Could not connect to server"
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const stored = readPersistentSession();
    if (stored) {
      setSession(stored);
      // Ensure cookie matches localStorage for server API isolation
      writePersistentSession(stored);
      if (stored.schoolId) {
        setActiveSchoolId(stored.schoolId);
      }
    }
    refreshData(false);
  }, [refreshData]);

  const switchManagedSchool = useCallback(
    async (schoolId: string) => {
      try {
        localStorage.setItem(MANAGED_SCHOOL_KEY, schoolId);
      } catch {
        // ignore
      }
      setActiveSchoolId(schoolId);
      await refreshData(true, schoolId);
    },
    [refreshData]
  );

  const login = useCallback(
    async (role: UserRole, identifier: string, secret: string) => {
      try {
        const slug = readSchoolSlugFromLocation();
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role,
            identifier,
            secret,
            schoolSlug: slug || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Login failed");
          return null;
        }
        const nextSession = data.session as AuthSession;
        setActiveSchoolId(nextSession.schoolId);
        writePersistentSession(nextSession);
        if (nextSession.role === "super_admin") {
          try {
            localStorage.setItem(MANAGED_SCHOOL_KEY, nextSession.schoolId);
          } catch {
            // ignore
          }
        }
        await refreshData(true, nextSession.schoolId);
        setSession(nextSession);
        toast.success(`Welcome, ${nextSession.displayName}`);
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
    fetch("/api/auth", { method: "DELETE" }).catch(() => undefined);
    toast.info("Signed out cleanly");
    refreshData(true);
  }, [refreshData]);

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
        const currentTargetSchoolId =
          String(payload.target_school_id || "") ||
          activeSchoolId ||
          snapshot?.settings.id ||
          "";
        const res = await fetch("/api/action", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(currentTargetSchoolId
              ? { "x-school-id": currentTargetSchoolId }
              : {}),
          },
          body: JSON.stringify({ action, payload }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Action failed");
          return null;
        }
        await refreshData(true, currentTargetSchoolId || undefined);
        if (options?.silentToast) {
          toast.success(options.silentToast);
        }
        return data as T;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Network error");
        return null;
      }
    },
    [activeSchoolId, snapshot?.settings.id, refreshData]
  );

  return (
    <SchoolContext.Provider
      value={{
        snapshot,
        loading,
        session,
        schoolSlugParam,
        activeSchoolId,
        refreshData,
        switchManagedSchool,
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
