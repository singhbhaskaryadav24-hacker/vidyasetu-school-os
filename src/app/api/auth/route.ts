import { NextRequest, NextResponse } from "next/server";
import { getSnapshot } from "@/lib/serverStore";
import { AuthSession, UserRole } from "@/types/school";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role: UserRole;
      identifier?: string;
      secret?: string;
    };

    const role = body.role;
    const identifier = (body.identifier || "").trim();
    const secret = (body.secret || "").trim();
    const snapshot = await getSnapshot();

    if (role === "super_admin") {
      const ok =
        identifier.toLowerCase() ===
          snapshot.settings.super_admin_email.toLowerCase() &&
        secret === snapshot.settings.super_admin_password;
      if (!ok) {
        return NextResponse.json(
          { error: "Invalid Super Admin email or password." },
          { status: 401 }
        );
      }
      const session: AuthSession = {
        role: "super_admin",
        userId: "super-admin",
        displayName: "System Owner (Super Admin)",
        identifier: snapshot.settings.super_admin_email,
      };
      return NextResponse.json({ session });
    }

    if (role === "school_admin") {
      const ok =
        identifier.toUpperCase() === snapshot.settings.admin_id.toUpperCase() &&
        secret === snapshot.settings.admin_password;
      if (!ok) {
        return NextResponse.json(
          { error: "Invalid School Admin ID or password." },
          { status: 401 }
        );
      }
      const session: AuthSession = {
        role: "school_admin",
        userId: "school-admin",
        displayName: "Principal / School Office",
        identifier: snapshot.settings.admin_id,
      };
      return NextResponse.json({ session });
    }

    if (role === "teacher") {
      const cleanMobile = identifier.replace(/\D/g, "").slice(-10);
      const teacher = snapshot.teachers.find(
        (t) =>
          !t.is_deleted &&
          t.mobile.replace(/\D/g, "").slice(-10) === cleanMobile &&
          t.pin === secret
      );
      if (!teacher) {
        return NextResponse.json(
          { error: "Invalid Teacher mobile number or 4-digit PIN." },
          { status: 401 }
        );
      }
      const session: AuthSession = {
        role: "teacher",
        userId: teacher.id,
        displayName: teacher.full_name,
        identifier: teacher.mobile,
        assignedClassName: teacher.assigned_class_name,
      };
      return NextResponse.json({ session });
    }

    if (role === "parent") {
      const cleanMobile = identifier.replace(/\D/g, "").slice(-10);
      const matchingStudents = snapshot.students.filter(
        (s) =>
          !s.is_deleted &&
          s.mobile.replace(/\D/g, "").slice(-10) === cleanMobile
      );
      const dobMatched = matchingStudents.find((s) => s.dob === secret);
      if (!dobMatched) {
        return NextResponse.json(
          {
            error:
              "No student found matching that Registered Parent Mobile and Date of Birth.",
          },
          { status: 401 }
        );
      }
      const session: AuthSession = {
        role: "parent",
        userId: `parent-${cleanMobile}`,
        displayName: `Parent of ${dobMatched.student_name}`,
        identifier: cleanMobile,
        studentIds: matchingStudents.map((s) => s.id),
        activeStudentId: dobMatched.id,
      };
      return NextResponse.json({ session });
    }

    if (role === "driver") {
      const cleanMobile = identifier.replace(/\D/g, "").slice(-10);
      const bus = snapshot.buses.find(
        (b) =>
          !b.is_deleted &&
          b.driver_mobile.replace(/\D/g, "").slice(-10) === cleanMobile &&
          b.driver_pin === secret
      );
      if (!bus) {
        return NextResponse.json(
          { error: "Invalid Driver mobile number or 4-digit PIN." },
          { status: 401 }
        );
      }
      const session: AuthSession = {
        role: "driver",
        userId: bus.id,
        displayName: bus.driver_name,
        identifier: bus.driver_mobile,
        busId: bus.id,
      };
      return NextResponse.json({ session });
    }

    if (role === "support_staff") {
      const cleanMobile = identifier.replace(/\D/g, "").slice(-10);
      const staff = snapshot.support_staff.find(
        (s) =>
          !s.is_deleted &&
          s.mobile.replace(/\D/g, "").slice(-10) === cleanMobile &&
          s.pin === secret
      );
      if (!staff) {
        return NextResponse.json(
          { error: "Invalid Support Staff mobile number or 4-digit PIN." },
          { status: 401 }
        );
      }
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
        displayName: `${staff.full_name} (${staff.designation})`,
        identifier: staff.mobile,
      };
      return NextResponse.json({ session });
    }

    return NextResponse.json({ error: "Unsupported role." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication failed." },
      { status: 500 }
    );
  }
}
