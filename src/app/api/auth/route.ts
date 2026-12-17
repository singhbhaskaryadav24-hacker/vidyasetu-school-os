import { NextRequest, NextResponse } from "next/server";
import {
  getAllSchoolSettings,
  getSnapshot,
} from "@/lib/serverStore";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase";
import { AuthSession, SchoolSettings, UserRole } from "@/types/school";

export const dynamic = "force-dynamic";

const SESSION_COOKIE_NAME = "vidyasetu_pwa_session";

function attachSessionCookie(res: NextResponse, session: AuthSession) {
  res.cookies.set(SESSION_COOKIE_NAME, encodeURIComponent(JSON.stringify(session)), {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
  });
  return res;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role: UserRole;
      identifier?: string;
      secret?: string;
      schoolSlug?: string;
      schoolId?: string;
    };

    const role = body.role;
    const identifier = (body.identifier || "").trim();
    const secret = (body.secret || "").trim();
    const requestedSlug = (body.schoolSlug || "").trim().toLowerCase();
    const requestedId = (body.schoolId || "").trim();

    const sb = isSupabaseConfigured() ? getSupabaseServerClient() : null;
    const allSchools = await getAllSchoolSettings(sb);

    const candidateSchools: SchoolSettings[] = requestedId
      ? allSchools.filter((s) => s.id === requestedId)
      : requestedSlug
      ? allSchools.filter((s) => s.slug.toLowerCase() === requestedSlug)
      : allSchools;

    if (candidateSchools.length === 0) {
      return NextResponse.json(
        { error: "School not found for the provided school link." },
        { status: 404 }
      );
    }

    if (role === "super_admin") {
      const matchedOwnerSchool = allSchools.find(
        (s) =>
          identifier.toLowerCase() === s.super_admin_email.toLowerCase() &&
          secret === s.super_admin_password
      );
      if (!matchedOwnerSchool) {
        return NextResponse.json(
          { error: "Invalid Super Admin email or password." },
          { status: 401 }
        );
      }
      const targetSchool = candidateSchools[0] || matchedOwnerSchool;
      const session: AuthSession = {
        role: "super_admin",
        userId: "super-admin",
        schoolId: targetSchool.id,
        schoolSlug: targetSchool.slug,
        schoolName: targetSchool.school_name,
        displayName: "System Owner (Super Admin)",
        identifier: matchedOwnerSchool.super_admin_email,
      };
      return attachSessionCookie(NextResponse.json({ session }), session);
    }

    if (role === "school_admin") {
      const matchedSchool = candidateSchools.find(
        (s) =>
          identifier.toUpperCase() === s.admin_id.toUpperCase() &&
          secret === s.admin_password
      );
      if (!matchedSchool) {
        return NextResponse.json(
          { error: "Invalid School Admin ID or password." },
          { status: 401 }
        );
      }
      const session: AuthSession = {
        role: "school_admin",
        userId: `school-admin-${matchedSchool.id}`,
        schoolId: matchedSchool.id,
        schoolSlug: matchedSchool.slug,
        schoolName: matchedSchool.school_name,
        displayName: `${matchedSchool.school_name} Admin`,
        identifier: matchedSchool.admin_id,
      };
      return attachSessionCookie(NextResponse.json({ session }), session);
    }

    const cleanMobile = identifier.replace(/\D/g, "").slice(-10);

    for (const school of candidateSchools) {
      const snapshot = await getSnapshot({
        schoolId: school.id,
        authenticated: true,
      });

      if (role === "teacher") {
        const teacher = snapshot.teachers.find(
          (t) =>
            !t.is_deleted &&
            t.mobile.replace(/\D/g, "").slice(-10) === cleanMobile &&
            t.pin === secret
        );
        if (teacher) {
          const session: AuthSession = {
            role: "teacher",
            userId: teacher.id,
            schoolId: school.id,
            schoolSlug: school.slug,
            schoolName: school.school_name,
            displayName: teacher.full_name,
            identifier: teacher.mobile,
            assignedClassName: teacher.assigned_class_name,
          };
          return attachSessionCookie(NextResponse.json({ session }), session);
        }
      }

      if (role === "parent") {
        const matchingStudents = snapshot.students.filter(
          (s) =>
            !s.is_deleted &&
            s.mobile.replace(/\D/g, "").slice(-10) === cleanMobile
        );
        const dobMatched = matchingStudents.find((s) => s.dob === secret);
        if (dobMatched) {
          const session: AuthSession = {
            role: "parent",
            userId: `parent-${school.id}-${cleanMobile}`,
            schoolId: school.id,
            schoolSlug: school.slug,
            schoolName: school.school_name,
            displayName: `Parent of ${dobMatched.student_name}`,
            identifier: cleanMobile,
            studentIds: matchingStudents.map((s) => s.id),
            activeStudentId: dobMatched.id,
          };
          return attachSessionCookie(NextResponse.json({ session }), session);
        }
      }

      if (role === "driver") {
        const bus = snapshot.buses.find(
          (b) =>
            !b.is_deleted &&
            b.driver_mobile.replace(/\D/g, "").slice(-10) === cleanMobile &&
            b.driver_pin === secret
        );
        if (bus) {
          const session: AuthSession = {
            role: "driver",
            userId: bus.id,
            schoolId: school.id,
            schoolSlug: school.slug,
            schoolName: school.school_name,
            displayName: bus.driver_name,
            identifier: bus.driver_mobile,
            busId: bus.id,
          };
          return attachSessionCookie(NextResponse.json({ session }), session);
        }
      }

      if (role === "support_staff") {
        const staff = snapshot.support_staff.find(
          (s) =>
            !s.is_deleted &&
            s.mobile.replace(/\D/g, "").slice(-10) === cleanMobile &&
            s.pin === secret
        );
        if (staff) {
          if (!staff.has_smartphone) {
            return NextResponse.json(
              {
                error:
                  "Smartphone App Login is currently disabled for this staff member. Ask School Admin to toggle 'Has Smartphone' ON.",
              },
              { status: 403 }
            );
          }
          const session: AuthSession = {
            role: "support_staff",
            userId: staff.id,
            schoolId: school.id,
            schoolSlug: school.slug,
            schoolName: school.school_name,
            displayName: staff.full_name,
            identifier: staff.mobile,
          };
          return attachSessionCookie(NextResponse.json({ session }), session);
        }
      }
    }

    const errorMsg: Record<string, string> = {
      teacher: "Invalid Teacher mobile number or 4-digit PIN.",
      parent:
        "No student found matching that Registered Parent Mobile and Date of Birth.",
      driver: "Invalid Driver mobile number or 4-digit PIN.",
      support_staff: "Invalid Support Staff mobile number or 4-digit PIN.",
    };

    return NextResponse.json(
      { error: errorMsg[role] || "Invalid credentials." },
      { status: 401 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication failed" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
  return res;
}
