import { NextRequest, NextResponse } from "next/server";
import { getSnapshot } from "@/lib/serverStore";
import { AuthSession } from "@/types/school";

export const dynamic = "force-dynamic";

const SESSION_COOKIE_NAME = "vidyasetu_pwa_session";

function parseSessionCookie(req: NextRequest): AuthSession | null {
  try {
    const raw = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!raw) return null;
    return JSON.parse(decodeURIComponent(raw)) as AuthSession;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const querySchoolSlug = searchParams.get("school")?.trim() || undefined;
    const querySchoolId = searchParams.get("schoolId")?.trim() || undefined;
    const cookieSession = parseSessionCookie(req);

    const isSuperAdmin = cookieSession?.role === "super_admin";
    const isAuthenticatedSchool = Boolean(
      cookieSession && cookieSession.role !== "super_admin" && cookieSession.schoolId
    );

    const snapshot = await getSnapshot({
      schoolId: isSuperAdmin
        ? querySchoolId || cookieSession?.schoolId
        : isAuthenticatedSchool
        ? cookieSession!.schoolId
        : querySchoolId,
      schoolSlug: isAuthenticatedSchool ? undefined : querySchoolSlug,
      authenticated: isSuperAdmin || isAuthenticatedSchool,
      includeSchools: isSuperAdmin,
      includeSecrets: false,
    });

    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed loading data" },
      { status: 500 }
    );
  }
}
