import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  ensureLocalMultiStore,
  getActiveSupabaseClient,
  getAllSchoolSettings,
  getLocalMutator as fetchLocalMutator,
  getSnapshot as fetchSnapshot,
  isMultiTenantSchemaReady,
  sanitizeSettings,
  slugifySchoolName,
} from "@/lib/serverStore";
import {
  buildDefaultClassesForSchool,
  createInitialSeedSnapshot,
  DEFAULT_SCHOOL_ID,
} from "@/lib/seedData";
import {
  addDaysISO,
  addMonthsISO,
  calculateHaversineDistanceMeters,
  computeGrade,
  getCurrentHHMM,
  getTodayISO,
} from "@/lib/geo";
import {
  AuthSession,
  Bus,
  DriverAttendance,
  DriverSalary,
  Exam,
  ExamMark,
  FeePayment,
  getPromotedClassName,
  Homework,
  Notice,
  PaidPlanTier,
  PlanTier,
  SAAS_PLANS,
  SaaSPaymentRequest,
  SchoolClass,
  SchoolSettings,
  Student,
  StudentAttendance,
  SupportStaff,
  SupportStaffAttendance,
  SupportStaffSalary,
  Teacher,
  TeacherAttendance,
  TeacherAttendanceStatus,
  TeacherSalary,
} from "@/types/school";

function getNextAdmissionSeq(students: Student[]): number {
  let maxSeq = students.length;
  for (const s of students) {
    const m = s.admission_id.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq + 1;
}

function computePayrollMetrics(
  baseSalary: number,
  workingDays: number,
  logs: Array<{ status: TeacherAttendanceStatus }>
) {
  const absentDays = logs.filter((l) => l.status === "Absent").length;
  const halfDays = logs.filter((l) => l.status === "Half-Day").length;
  const leaveDays = logs.filter((l) => l.status === "Leave").length;
  const explicitPresent = logs.filter(
    (l) => l.status === "Present" || l.status === "Late"
  ).length;

  const deductionUnits = absentDays + halfDays * 0.5;
  const presentDays =
    logs.length > 0 ? Math.max(0, workingDays - deductionUnits) : workingDays;
  const perDay = baseSalary / workingDays;
  const deductionAmount = Math.round(perDay * deductionUnits);
  const netSalary = Math.max(0, Math.round(baseSalary - deductionAmount));

  return {
    present_days:
      explicitPresent > 0 ? Math.max(explicitPresent, presentDays) : presentDays,
    half_days: halfDays,
    absent_days: absentDays,
    leave_days: leaveDays,
    deduction_amount: deductionAmount,
    net_salary: netSalary,
  };
}

export const dynamic = "force-dynamic";

type SoftDeleteTable =
  | "students"
  | "teachers"
  | "buses"
  | "support_staff"
  | "fee_payments"
  | "notices"
  | "homework"
  | "classes";

function parseCookieSession(req: NextRequest): AuthSession | null {
  try {
    const raw = req.cookies.get("vidyasetu_pwa_session")?.value;
    if (!raw) return null;
    return JSON.parse(decodeURIComponent(raw)) as AuthSession;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action: string;
      payload?: Record<string, unknown>;
    };
    const { action, payload = {} } = body;
    const cookieSession = parseCookieSession(req);
    const headerSchoolId = req.headers.get("x-school-id")?.trim();
    const isSuperAdmin = cookieSession?.role === "super_admin";

    // Strict tenant isolation: school roles are ALWAYS locked to their own session schoolId.
    const schoolId = isSuperAdmin
      ? String(
          payload.target_school_id ||
            headerSchoolId ||
            cookieSession?.schoolId ||
            DEFAULT_SCHOOL_ID
        )
      : cookieSession?.schoolId || headerSchoolId || DEFAULT_SCHOOL_ID;

    const sb = await getActiveSupabaseClient(schoolId);
    const mtReady = sb ? await isMultiTenantSchemaReady(sb) : false;
    const getSnapshot = () =>
      fetchSnapshot({ schoolId, authenticated: true });
    const getLocalMutator = () => fetchLocalMutator(schoolId);
    const withSchool = <T extends object>(row: T): T & { school_id?: string } =>
      mtReady ? { ...row, school_id: schoolId } : row;
    const withSchoolArray = <T extends object>(
      rows: T[]
    ): Array<T & { school_id?: string }> =>
      mtReady ? rows.map((r) => ({ ...r, school_id: schoolId })) : rows;
    const eqSchool = <T extends { eq: (col: string, val: unknown) => T }>(
      q: T
    ): T => (mtReady ? q.eq("school_id", schoolId) : q);
    const now = new Date().toISOString();

    if (action === "CREATE_SCHOOL") {
      if (!isSuperAdmin) {
        return NextResponse.json(
          { error: "Only Platform Owner HQ can create new schools." },
          { status: 403 }
        );
      }
      const schoolName = String(payload.school_name || "").trim();
      const adminId = String(payload.admin_id || "").trim();
      const adminPassword = String(payload.admin_password || "").trim();
      const upiId = String(payload.upi_id || "").trim();
      if (!schoolName || !adminId || !adminPassword || !upiId) {
        return NextResponse.json(
          {
            error:
              "School Name, UPI ID, Admin ID, and Admin Password are required.",
          },
          { status: 400 }
        );
      }

      const existingSchools = await getAllSchoolSettings(sb);
      const baseSlug = slugifySchoolName(
        String(payload.slug || schoolName)
      );
      let uniqueSlug = baseSlug;
      let suffix = 2;
      while (
        existingSchools.some(
          (s) => s.slug.toLowerCase() === uniqueSlug.toLowerCase()
        )
      ) {
        uniqueSlug = `${baseSlug}-${suffix}`;
        suffix += 1;
      }

      const ownerBase = existingSchools[0] || createInitialSeedSnapshot().settings;
      const newSchoolId = randomUUID();
      const today = getTodayISO();
      const planTier = (payload.plan_tier as PlanTier) || "free_trial";
      const planCycle =
        (payload.plan_billing_cycle as
          | "trial"
          | "complimentary"
          | "monthly"
          | "yearly") || (planTier === "free_trial" ? "trial" : "monthly");
      const newSettings: SchoolSettings = {
        id: newSchoolId,
        slug: uniqueSlug,
        school_name: schoolName,
        tagline: String(
          payload.tagline || "Empowering Young Minds for Tomorrow"
        ).trim(),
        address: String(payload.address || "").trim(),
        phone: String(payload.phone || "").trim(),
        email: String(payload.email || "").trim(),
        logo_url: String(payload.logo_url || "").trim(),
        upi_id: upiId,
        upi_qr_url: String(payload.upi_qr_url || "").trim(),
        campus_lat: Number(payload.campus_lat ?? 26.8467),
        campus_lng: Number(payload.campus_lng ?? 80.9462),
        geofence_radius_m: Number(payload.geofence_radius_m ?? 50),
        gate_qr_token: `GATE-${uniqueSlug.slice(0, 12).toUpperCase()}-${randomUUID()
          .slice(0, 6)
          .toUpperCase()}`,
        biometric_api_key: `VS-BIO-${randomUUID().slice(0, 8).toUpperCase()}`,
        school_start_time: String(payload.school_start_time || "08:00"),
        academic_year: String(payload.academic_year || "2026-27"),
        super_admin_email: ownerBase.super_admin_email,
        super_admin_password: ownerBase.super_admin_password,
        admin_id: adminId,
        admin_password: adminPassword,
        guide_video_admin: String(payload.guide_video_admin || ""),
        guide_video_teacher: String(payload.guide_video_teacher || ""),
        guide_video_parent: String(payload.guide_video_parent || ""),
        guide_video_driver: String(payload.guide_video_driver || ""),
        saas_upi_id: ownerBase.saas_upi_id,
        saas_payee_name: ownerBase.saas_payee_name,
        plan_tier: planTier,
        plan_billing_cycle: planCycle,
        plan_amount: Number(payload.plan_amount ?? 0),
        max_student_limit: Number(payload.max_student_limit ?? 500),
        plan_expiry_date: String(
          payload.plan_expiry_date || addDaysISO(today, 30)
        ),
        updated_at: now,
      };

      const defaultClasses = buildDefaultClassesForSchool(newSchoolId);
      const defaultExams: Exam[] = [
        {
          id: randomUUID(),
          exam_name: "Half Yearly",
          academic_year: newSettings.academic_year,
          max_marks_per_subject: 100,
          is_published: true,
          is_deleted: false,
          created_at: now,
        },
        {
          id: randomUUID(),
          exam_name: "Unit Test 1",
          academic_year: newSettings.academic_year,
          max_marks_per_subject: 100,
          is_published: true,
          is_deleted: false,
          created_at: now,
        },
      ];

      if (sb) {
        if (!mtReady) {
          return NextResponse.json(
            {
              error:
                "Supabase Multi-Tenant migration required first: please run the updated supabase_schema.sql in your Supabase SQL Editor.",
            },
            { status: 400 }
          );
        }
        const rootSb = await getActiveSupabaseClient();
        if (!rootSb) {
          throw new Error("Supabase unavailable.");
        }
        const { error: schoolErr } = await rootSb
          .from("school_settings")
          .insert(newSettings);
        if (schoolErr) throw schoolErr;

        await rootSb
          .from("classes")
          .insert(defaultClasses.map((c) => ({ ...c, school_id: newSchoolId })));
        await rootSb
          .from("exams")
          .insert(defaultExams.map((ex) => ({ ...ex, school_id: newSchoolId })));
      } else {
        const multi = ensureLocalMultiStore();
        const seedSnap = createInitialSeedSnapshot();
        multi.tenants[newSchoolId] = {
          ...seedSnap,
          activeSchoolId: newSchoolId,
          settings: newSettings,
          saas_payment_requests: [],
          classes: defaultClasses,
          teachers: [],
          teacher_attendance: [],
          teacher_salaries: [],
          buses: [],
          driver_attendance: [],
          driver_salaries: [],
          support_staff: [],
          support_staff_attendance: [],
          support_staff_salaries: [],
          bus_locations: [],
          students: [],
          student_attendance: [],
          fee_payments: [],
          homework: [],
          exams: defaultExams,
          exam_marks: [],
          notices: [],
        };
        fetchLocalMutator(newSchoolId).commit();
      }

      return NextResponse.json({
        ok: true,
        school: sanitizeSettings(newSettings),
      });
    }

    if (action === "UPDATE_SETTINGS") {
      const current = await getSnapshot();
      const updates: Record<string, unknown> = {
        ...payload,
        updated_at: now,
      };
      delete updates.target_school_id;
      if (updates.slug) {
        updates.slug = slugifySchoolName(String(updates.slug));
      }
      if (updates.super_admin_password === "••••••••" || !updates.super_admin_password) {
        delete updates.super_admin_password;
      }
      if (updates.admin_password === "••••••••" || !updates.admin_password) {
        delete updates.admin_password;
      }

      if (sb) {
        const { error } = await sb
          .from("school_settings")
          .update(updates)
          .eq("id", current.settings.id);
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.settings = {
          ...store.settings,
          ...(updates as Partial<typeof store.settings>),
        };
        commit();
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "UPSERT_CLASS") {
      const id = (payload.id as string) || randomUUID();
      const name = String(payload.name || "").trim();
      if (!name) {
        return NextResponse.json({ error: "Class name is required." }, { status: 400 });
      }
      const record: SchoolClass = {
        id,
        name,
        sort_order: Number(payload.sort_order ?? 15),
        monthly_tuition_fee: Number(payload.monthly_tuition_fee ?? 1500),
        subjects: Array.isArray(payload.subjects)
          ? (payload.subjects as string[]).map((s) => s.trim()).filter(Boolean)
          : ["English", "Mathematics", "Hindi", "Science", "Social Studies"],
        is_deleted: false,
        created_at: now,
      };

      if (sb) {
        const { error } = await sb.from("classes").upsert(withSchool(record), {
          onConflict: mtReady ? "school_id,name" : "id",
        });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.classes.findIndex((c) => c.id === id);
        if (idx >= 0) store.classes[idx] = { ...store.classes[idx], ...record };
        else store.classes.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, id });
    }

    if (action === "UPSERT_TEACHER") {
      const snapshot = await getSnapshot();
      const id = (payload.id as string) || randomUUID();
      const existing = snapshot.teachers.find((t) => t.id === id);
      const assignedClassName = String(payload.assigned_class_name || "");
      const matchedClass = snapshot.classes.find(
        (c) => c.name === assignedClassName && !c.is_deleted
      );
      const nextNum = 101 + snapshot.teachers.length;
      const mobile = String(payload.mobile || "").replace(/\D/g, "").slice(-10);
      if (mobile.length !== 10) {
        return NextResponse.json(
          { error: "Teacher mobile number must be exactly 10 digits." },
          { status: 400 }
        );
      }

      const record: Teacher = {
        id,
        employee_code:
          existing?.employee_code ||
          String(payload.employee_code || `TCH-${nextNum}`),
        full_name: String(payload.full_name || "").trim(),
        mobile,
        upi_id: String(payload.upi_id || `${mobile}@upi`).trim(),
        assigned_class_id: matchedClass?.id || null,
        assigned_class_name: assignedClassName,
        monthly_base_salary: Number(payload.monthly_base_salary || 18000),
        pin: String(payload.pin || "1234").trim(),
        subject_specialty: String(payload.subject_specialty || "All Subjects").trim(),
        biometric_device_id: String(
          payload.biometric_device_id ?? existing?.biometric_device_id ?? ""
        ).trim(),
        photo_base64: String(payload.photo_base64 ?? existing?.photo_base64 ?? ""),
        is_deleted: false,
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb.from("teachers").upsert(withSchool(record), { onConflict: "id" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.teachers.findIndex((t) => t.id === id);
        if (idx >= 0) store.teachers[idx] = record;
        else store.teachers.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, teacher: record });
    }

    if (action === "MARK_TEACHER_ATTENDANCE") {
      const snapshot = await getSnapshot();
      const teacherId = String(payload.teacher_id || "");
      const attendanceDate = String(payload.attendance_date || getTodayISO());
      const method = (payload.method as "QR" | "GPS" | "Manual") || "GPS";
      const mode = (payload.mode as "check_in" | "check_out" | "override") || "check_in";

      if (!teacherId) {
        return NextResponse.json({ error: "Teacher ID required." }, { status: 400 });
      }

      let distanceMeters: number | null = null;
      const lat = payload.lat != null ? Number(payload.lat) : null;
      const lng = payload.lng != null ? Number(payload.lng) : null;

      if (method !== "Manual") {
        if (method === "QR") {
          const qrToken = String(payload.qr_token || "").trim();
          if (qrToken !== snapshot.settings.gate_qr_token) {
            return NextResponse.json(
              { error: "Invalid School Gate QR token. Please scan the official Gate QR." },
              { status: 400 }
            );
          }
        }
        if (lat == null || lng == null) {
          return NextResponse.json(
            { error: "GPS coordinates are required for campus attendance." },
            { status: 400 }
          );
        }
        distanceMeters = calculateHaversineDistanceMeters(
          lat,
          lng,
          snapshot.settings.campus_lat,
          snapshot.settings.campus_lng
        );
        const radius = snapshot.settings.geofence_radius_m || 50;
        if (distanceMeters > radius) {
          return NextResponse.json(
            {
              error: `Outside ${radius}m Campus Geofence! You are ${distanceMeters}m away from school gate.`,
              distanceMeters,
            },
            { status: 403 }
          );
        }
      }

      const existing = snapshot.teacher_attendance.find(
        (a) => a.teacher_id === teacherId && a.attendance_date === attendanceDate
      );
      const currentHHMM = getCurrentHHMM();
      const startTime = snapshot.settings.school_start_time || "08:00";
      const autoStatus: TeacherAttendanceStatus =
        currentHHMM > startTime ? "Late" : "Present";

      const record = {
        id: existing?.id || randomUUID(),
        teacher_id: teacherId,
        attendance_date: attendanceDate,
        status:
          mode === "override"
            ? ((payload.status as TeacherAttendanceStatus) || "Present")
            : existing?.status || autoStatus,
        check_in_time:
          mode === "check_out"
            ? existing?.check_in_time || currentHHMM
            : mode === "override"
            ? String(payload.check_in_time || existing?.check_in_time || currentHHMM)
            : existing?.check_in_time || currentHHMM,
        check_out_time:
          mode === "check_out"
            ? currentHHMM
            : String(payload.check_out_time ?? existing?.check_out_time ?? ""),
        check_in_lat: lat ?? existing?.check_in_lat ?? null,
        check_in_lng: lng ?? existing?.check_in_lng ?? null,
        distance_meters: distanceMeters ?? existing?.distance_meters ?? null,
        method,
        remarks: String(
          payload.remarks ??
            (mode === "check_out"
              ? `Checked out at ${currentHHMM}`
              : existing?.remarks || `${method} verified (${distanceMeters ?? 0}m)`)
        ),
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb
          .from("teacher_attendance")
          .upsert(withSchool(record), { onConflict: "teacher_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.teacher_attendance.findIndex(
          (a) => a.teacher_id === teacherId && a.attendance_date === attendanceDate
        );
        if (idx >= 0) store.teacher_attendance[idx] = record;
        else store.teacher_attendance.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, attendance: record, distanceMeters });
    }

    if (action === "MARK_DRIVER_ATTENDANCE") {
      const snapshot = await getSnapshot();
      const busId = String(payload.bus_id || "");
      const attendanceDate = String(payload.attendance_date || getTodayISO());
      const method =
        (payload.method as "TripStart" | "QR" | "GPS" | "Manual") || "QR";
      const mode =
        (payload.mode as "check_in" | "check_out" | "override") || "check_in";

      if (!busId) {
        return NextResponse.json({ error: "Bus / Driver ID required." }, { status: 400 });
      }

      let distanceMeters: number | null = null;
      const lat = payload.lat != null ? Number(payload.lat) : null;
      const lng = payload.lng != null ? Number(payload.lng) : null;

      if (method === "QR" || method === "GPS") {
        if (method === "QR") {
          const qrToken = String(payload.qr_token || "").trim();
          if (qrToken !== snapshot.settings.gate_qr_token) {
            return NextResponse.json(
              { error: "Invalid School Gate QR token. Please scan the official Gate QR." },
              { status: 400 }
            );
          }
        }
        if (lat == null || lng == null) {
          return NextResponse.json(
            { error: "GPS coordinates are required for Gate QR / campus attendance." },
            { status: 400 }
          );
        }
        distanceMeters = calculateHaversineDistanceMeters(
          lat,
          lng,
          snapshot.settings.campus_lat,
          snapshot.settings.campus_lng
        );
        const radius = snapshot.settings.geofence_radius_m || 50;
        if (distanceMeters > radius) {
          return NextResponse.json(
            {
              error: `Outside ${radius}m Campus Geofence! You are ${distanceMeters}m away from school gate.`,
              distanceMeters,
            },
            { status: 403 }
          );
        }
      }

      const existing = snapshot.driver_attendance.find(
        (a) => a.bus_id === busId && a.attendance_date === attendanceDate
      );
      const currentHHMM = getCurrentHHMM();
      const record: DriverAttendance = {
        id: existing?.id || randomUUID(),
        bus_id: busId,
        attendance_date: attendanceDate,
        status:
          mode === "override"
            ? ((payload.status as TeacherAttendanceStatus) || "Present")
            : existing?.status || "Present",
        check_in_time:
          mode === "check_out"
            ? existing?.check_in_time || currentHHMM
            : mode === "override"
            ? String(payload.check_in_time || existing?.check_in_time || currentHHMM)
            : existing?.check_in_time || currentHHMM,
        check_out_time:
          mode === "check_out"
            ? currentHHMM
            : String(payload.check_out_time ?? existing?.check_out_time ?? ""),
        check_in_lat: lat ?? existing?.check_in_lat ?? null,
        check_in_lng: lng ?? existing?.check_in_lng ?? null,
        distance_meters: distanceMeters ?? existing?.distance_meters ?? null,
        method,
        remarks: String(
          payload.remarks ??
            (mode === "check_out"
              ? `Checked out at ${currentHHMM}`
              : existing?.remarks || `${method} verified (${distanceMeters ?? 0}m)`)
        ),
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb
          .from("driver_attendance")
          .upsert(withSchool(record), { onConflict: "bus_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.driver_attendance.findIndex(
          (a) => a.bus_id === busId && a.attendance_date === attendanceDate
        );
        if (idx >= 0) store.driver_attendance[idx] = record;
        else store.driver_attendance.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, attendance: record, distanceMeters });
    }

    if (action === "UPSERT_SUPPORT_STAFF") {
      const snapshot = await getSnapshot();
      const id = (payload.id as string) || randomUUID();
      const existing = snapshot.support_staff.find((s) => s.id === id);
      const mobile = String(payload.mobile || "").replace(/\D/g, "").slice(-10);
      if (mobile.length !== 10) {
        return NextResponse.json(
          { error: "Support Staff mobile number must be exactly 10 digits." },
          { status: 400 }
        );
      }
      const nextNum = 101 + snapshot.support_staff.length;
      const record: SupportStaff = {
        id,
        employee_code:
          existing?.employee_code ||
          String(payload.employee_code || `SUP-${nextNum}`),
        full_name: String(payload.full_name || "").trim(),
        designation: String(payload.designation || "Security Guard").trim(),
        mobile,
        upi_id: String(payload.upi_id || `${mobile}@upi`).trim(),
        monthly_base_salary: Number(
          payload.monthly_base_salary ?? existing?.monthly_base_salary ?? 12000
        ),
        has_smartphone: Boolean(payload.has_smartphone ?? existing?.has_smartphone ?? false),
        pin: String(payload.pin || existing?.pin || "1234").trim(),
        biometric_device_id: String(
          payload.biometric_device_id ?? existing?.biometric_device_id ?? ""
        ).trim(),
        photo_base64: String(payload.photo_base64 ?? existing?.photo_base64 ?? ""),
        is_deleted: false,
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb
          .from("support_staff")
          .upsert(withSchool(record), { onConflict: "id" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.support_staff.findIndex((s) => s.id === id);
        if (idx >= 0) store.support_staff[idx] = record;
        else store.support_staff.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, staff: record });
    }

    if (action === "MARK_SUPPORT_STAFF_ATTENDANCE") {
      const snapshot = await getSnapshot();
      const staffId = String(payload.staff_id || "");
      const attendanceDate = String(payload.attendance_date || getTodayISO());
      const method = (payload.method as "QR" | "GPS" | "Manual") || "Manual";
      const mode =
        (payload.mode as "check_in" | "check_out" | "override") || "override";

      if (!staffId) {
        return NextResponse.json({ error: "Support Staff ID required." }, { status: 400 });
      }

      let distanceMeters: number | null = null;
      const lat = payload.lat != null ? Number(payload.lat) : null;
      const lng = payload.lng != null ? Number(payload.lng) : null;

      if (method !== "Manual") {
        if (method === "QR") {
          const qrToken = String(payload.qr_token || "").trim();
          if (qrToken !== snapshot.settings.gate_qr_token) {
            return NextResponse.json(
              { error: "Invalid School Gate QR token. Please scan the official Gate QR." },
              { status: 400 }
            );
          }
        }
        if (lat == null || lng == null) {
          return NextResponse.json(
            { error: "GPS coordinates are required for campus attendance." },
            { status: 400 }
          );
        }
        distanceMeters = calculateHaversineDistanceMeters(
          lat,
          lng,
          snapshot.settings.campus_lat,
          snapshot.settings.campus_lng
        );
        const radius = snapshot.settings.geofence_radius_m || 50;
        if (distanceMeters > radius) {
          return NextResponse.json(
            {
              error: `Outside ${radius}m Campus Geofence! You are ${distanceMeters}m away from school gate.`,
              distanceMeters,
            },
            { status: 403 }
          );
        }
      }

      const existing = snapshot.support_staff_attendance.find(
        (a) => a.staff_id === staffId && a.attendance_date === attendanceDate
      );
      const currentHHMM = getCurrentHHMM();
      const startTime = snapshot.settings.school_start_time || "08:00";
      const autoStatus: TeacherAttendanceStatus =
        currentHHMM > startTime ? "Late" : "Present";

      const record: SupportStaffAttendance = {
        id: existing?.id || randomUUID(),
        staff_id: staffId,
        attendance_date: attendanceDate,
        status:
          mode === "override"
            ? ((payload.status as TeacherAttendanceStatus) || "Present")
            : existing?.status || autoStatus,
        check_in_time:
          mode === "check_out"
            ? existing?.check_in_time || currentHHMM
            : mode === "override"
            ? String(payload.check_in_time || existing?.check_in_time || currentHHMM)
            : existing?.check_in_time || currentHHMM,
        check_out_time:
          mode === "check_out"
            ? currentHHMM
            : String(payload.check_out_time ?? existing?.check_out_time ?? ""),
        check_in_lat: lat ?? existing?.check_in_lat ?? null,
        check_in_lng: lng ?? existing?.check_in_lng ?? null,
        distance_meters: distanceMeters ?? existing?.distance_meters ?? null,
        method,
        remarks: String(
          payload.remarks ??
            (mode === "check_out"
              ? `Checked out at ${currentHHMM}`
              : existing?.remarks || `${method} marked (${distanceMeters ?? 0}m)`)
        ),
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb
          .from("support_staff_attendance")
          .upsert(withSchool(record), { onConflict: "staff_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.support_staff_attendance.findIndex(
          (a) => a.staff_id === staffId && a.attendance_date === attendanceDate
        );
        if (idx >= 0) store.support_staff_attendance[idx] = record;
        else store.support_staff_attendance.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, attendance: record, distanceMeters });
    }

    if (action === "GENERATE_PAYROLL") {
      const snapshot = await getSnapshot();
      const monthYear = String(payload.month_year || "").trim(); // YYYY-MM
      const workingDays = Number(payload.working_days || 26);
      if (!monthYear) {
        return NextResponse.json({ error: "Month/Year required." }, { status: 400 });
      }

      const activeTeachers = snapshot.teachers.filter((t) => !t.is_deleted);
      const generatedTeachers: TeacherSalary[] = [];

      for (const teacher of activeTeachers) {
        const logs = snapshot.teacher_attendance.filter(
          (a) =>
            a.teacher_id === teacher.id && a.attendance_date.startsWith(monthYear)
        );
        const metrics = computePayrollMetrics(
          teacher.monthly_base_salary,
          workingDays,
          logs
        );
        const existing = snapshot.teacher_salaries.find(
          (s) => s.teacher_id === teacher.id && s.month_year === monthYear
        );

        generatedTeachers.push({
          id: existing?.id || randomUUID(),
          teacher_id: teacher.id,
          month_year: monthYear,
          working_days: workingDays,
          ...metrics,
          base_salary: teacher.monthly_base_salary,
          payment_status: existing?.payment_status || "Pending",
          payment_mode: existing?.payment_mode || "",
          utr_reference: existing?.utr_reference || "",
          paid_at: existing?.paid_at || null,
          teacher_confirmed: existing?.teacher_confirmed || false,
          confirmed_at: existing?.confirmed_at || null,
          is_deleted: false,
          created_at: existing?.created_at || now,
        });
      }

      const activeBuses = snapshot.buses.filter((b) => !b.is_deleted);
      const generatedDrivers: DriverSalary[] = [];

      for (const bus of activeBuses) {
        const baseSalary = Number(bus.driver_monthly_salary || 15000);
        const logs = snapshot.driver_attendance.filter(
          (a) => a.bus_id === bus.id && a.attendance_date.startsWith(monthYear)
        );
        const metrics = computePayrollMetrics(baseSalary, workingDays, logs);
        const existing = snapshot.driver_salaries.find(
          (s) => s.bus_id === bus.id && s.month_year === monthYear
        );

        generatedDrivers.push({
          id: existing?.id || randomUUID(),
          bus_id: bus.id,
          month_year: monthYear,
          working_days: workingDays,
          ...metrics,
          base_salary: baseSalary,
          payment_status: existing?.payment_status || "Pending",
          payment_mode: existing?.payment_mode || "",
          utr_reference: existing?.utr_reference || "",
          paid_at: existing?.paid_at || null,
          driver_confirmed: existing?.driver_confirmed || false,
          confirmed_at: existing?.confirmed_at || null,
          is_deleted: false,
          created_at: existing?.created_at || now,
        });
      }

      const activeSupport = snapshot.support_staff.filter((s) => !s.is_deleted);
      const generatedSupport: SupportStaffSalary[] = [];

      for (const st of activeSupport) {
        const baseSalary = Number(st.monthly_base_salary || 12000);
        const logs = snapshot.support_staff_attendance.filter(
          (a) => a.staff_id === st.id && a.attendance_date.startsWith(monthYear)
        );
        const metrics = computePayrollMetrics(baseSalary, workingDays, logs);
        const existing = snapshot.support_staff_salaries.find(
          (s) => s.staff_id === st.id && s.month_year === monthYear
        );

        generatedSupport.push({
          id: existing?.id || randomUUID(),
          staff_id: st.id,
          month_year: monthYear,
          working_days: workingDays,
          ...metrics,
          base_salary: baseSalary,
          payment_status: existing?.payment_status || "Pending",
          payment_mode: existing?.payment_mode || "",
          utr_reference: existing?.utr_reference || "",
          paid_at: existing?.paid_at || null,
          staff_confirmed: existing?.staff_confirmed || false,
          confirmed_at: existing?.confirmed_at || null,
          is_deleted: false,
          created_at: existing?.created_at || now,
        });
      }

      if (sb) {
        if (generatedTeachers.length > 0) {
          const { error } = await sb
            .from("teacher_salaries")
            .upsert(withSchoolArray(generatedTeachers), { onConflict: "teacher_id,month_year" });
          if (error) throw error;
        }
        if (generatedDrivers.length > 0) {
          const { error } = await sb
            .from("driver_salaries")
            .upsert(withSchoolArray(generatedDrivers), { onConflict: "bus_id,month_year" });
          if (error) throw error;
        }
        if (generatedSupport.length > 0) {
          const { error } = await sb
            .from("support_staff_salaries")
            .upsert(withSchoolArray(generatedSupport), { onConflict: "staff_id,month_year" });
          if (error) throw error;
        }
      } else {
        const { store, commit } = getLocalMutator();
        for (const item of generatedTeachers) {
          const idx = store.teacher_salaries.findIndex(
            (s) =>
              s.teacher_id === item.teacher_id && s.month_year === item.month_year
          );
          if (idx >= 0) store.teacher_salaries[idx] = item;
          else store.teacher_salaries.push(item);
        }
        for (const item of generatedDrivers) {
          const idx = store.driver_salaries.findIndex(
            (s) => s.bus_id === item.bus_id && s.month_year === item.month_year
          );
          if (idx >= 0) store.driver_salaries[idx] = item;
          else store.driver_salaries.push(item);
        }
        for (const item of generatedSupport) {
          const idx = store.support_staff_salaries.findIndex(
            (s) => s.staff_id === item.staff_id && s.month_year === item.month_year
          );
          if (idx >= 0) store.support_staff_salaries[idx] = item;
          else store.support_staff_salaries.push(item);
        }
        commit();
      }
      return NextResponse.json({
        ok: true,
        count:
          generatedTeachers.length +
          generatedDrivers.length +
          generatedSupport.length,
        teacherCount: generatedTeachers.length,
        driverCount: generatedDrivers.length,
        supportCount: generatedSupport.length,
      });
    }

    if (action === "MARK_SALARY_PAID") {
      const salaryId = String(payload.salary_id || "");
      const staffType =
        (payload.staff_type as "teacher" | "driver" | "support_staff") ||
        "teacher";
      const paymentMode = String(payload.payment_mode || "UPI");
      const utrReference = String(payload.utr_reference || "").trim();
      const table =
        staffType === "driver"
          ? "driver_salaries"
          : staffType === "support_staff"
          ? "support_staff_salaries"
          : "teacher_salaries";

      if (sb) {
        const { error } = await eqSchool(
          sb
            .from(table)
            .update({
              payment_status: "Paid",
              payment_mode: paymentMode,
              utr_reference: utrReference,
              paid_at: now,
            })
            .eq("id", salaryId)
        );
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const list =
          staffType === "driver"
            ? store.driver_salaries
            : staffType === "support_staff"
            ? store.support_staff_salaries
            : store.teacher_salaries;
        const item = list.find((s) => s.id === salaryId);
        if (!item) {
          return NextResponse.json({ error: "Salary record not found." }, { status: 404 });
        }
        item.payment_status = "Paid";
        item.payment_mode = paymentMode;
        item.utr_reference = utrReference;
        item.paid_at = now;
        commit();
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "CONFIRM_SALARY_RECEIVED") {
      const salaryId = String(payload.salary_id || "");
      const staffType =
        (payload.staff_type as "teacher" | "driver" | "support_staff") ||
        "teacher";
      const table =
        staffType === "driver"
          ? "driver_salaries"
          : staffType === "support_staff"
          ? "support_staff_salaries"
          : "teacher_salaries";

      if (sb) {
        const updateField =
          staffType === "driver"
            ? { driver_confirmed: true, confirmed_at: now }
            : staffType === "support_staff"
            ? { staff_confirmed: true, confirmed_at: now }
            : { teacher_confirmed: true, confirmed_at: now };
        const { error } = await eqSchool(
          sb
            .from(table)
            .update(updateField)
            .eq("id", salaryId)
        );
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        if (staffType === "driver") {
          const item = store.driver_salaries.find((s) => s.id === salaryId);
          if (item) {
            item.driver_confirmed = true;
            item.confirmed_at = now;
            commit();
          }
        } else if (staffType === "support_staff") {
          const item = store.support_staff_salaries.find((s) => s.id === salaryId);
          if (item) {
            item.staff_confirmed = true;
            item.confirmed_at = now;
            commit();
          }
        } else {
          const item = store.teacher_salaries.find((s) => s.id === salaryId);
          if (item) {
            item.teacher_confirmed = true;
            item.confirmed_at = now;
            commit();
          }
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "UPSERT_BUS") {
      const snapshot = await getSnapshot();
      const id = (payload.id as string) || randomUUID();
      const existing = snapshot.buses.find((b) => b.id === id);
      const driverMobile = String(payload.driver_mobile || "")
        .replace(/\D/g, "")
        .slice(-10);
      if (driverMobile.length !== 10) {
        return NextResponse.json(
          { error: "Driver mobile must be 10 digits." },
          { status: 400 }
        );
      }

      const stopsRaw = payload.stops;
      const stops = Array.isArray(stopsRaw)
        ? (stopsRaw as string[]).map((s) => s.trim()).filter(Boolean)
        : String(stopsRaw || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

      const record: Bus = {
        id,
        bus_number: String(payload.bus_number || "").trim().toUpperCase(),
        route_name: String(payload.route_name || "").trim(),
        stops,
        driver_name: String(payload.driver_name || "").trim(),
        driver_mobile: driverMobile,
        driver_upi_id: String(payload.driver_upi_id || `${driverMobile}@upi`).trim(),
        driver_monthly_salary: Number(payload.driver_monthly_salary ?? existing?.driver_monthly_salary ?? 15000),
        driver_pin: String(payload.driver_pin || "1234").trim(),
        driver_photo_base64: String(
          payload.driver_photo_base64 ?? existing?.driver_photo_base64 ?? ""
        ),
        is_trip_active: existing?.is_trip_active ?? false,
        is_deleted: false,
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb.from("buses").upsert(withSchool(record), { onConflict: "id" });
        if (error) throw error;
        await sb.from("bus_locations").upsert(
          withSchool({
            bus_id: id,
            latitude: snapshot.settings.campus_lat,
            longitude: snapshot.settings.campus_lng,
            speed_kmh: 0,
            trip_status: record.is_trip_active ? "Active" : "Idle",
            updated_at: now,
          }),
          { onConflict: "bus_id" }
        );
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.buses.findIndex((b) => b.id === id);
        if (idx >= 0) store.buses[idx] = record;
        else store.buses.push(record);
        const locIdx = store.bus_locations.findIndex((l) => l.bus_id === id);
        if (locIdx < 0) {
          store.bus_locations.push({
            id: randomUUID(),
            bus_id: id,
            latitude: store.settings.campus_lat,
            longitude: store.settings.campus_lng,
            speed_kmh: 0,
            trip_status: "Idle",
            updated_at: now,
          });
        }
        commit();
      }
      return NextResponse.json({ ok: true, bus: record });
    }

    if (action === "UPDATE_BUS_TRIP") {
      const snapshot = await getSnapshot();
      const busId = String(payload.bus_id || "");
      const tripAction = String(payload.trip_action || "ping"); // start | ping | end
      const lat =
        payload.latitude != null
          ? Number(payload.latitude)
          : snapshot.settings.campus_lat;
      const lng =
        payload.longitude != null
          ? Number(payload.longitude)
          : snapshot.settings.campus_lng;
      const speedKmh = Number(payload.speed_kmh || 0);

      const isActive = tripAction === "start" || tripAction === "ping";
      const tripStatus =
        tripAction === "end" ? "Completed" : "Active";
      const today = getTodayISO();
      const currentHHMM = getCurrentHHMM();
      const existingDriverAtt = snapshot.driver_attendance.find(
        (a) => a.bus_id === busId && a.attendance_date === today
      );

      let autoDriverAtt: DriverAttendance | null = null;
      if (tripAction === "start") {
        autoDriverAtt = {
          id: existingDriverAtt?.id || randomUUID(),
          bus_id: busId,
          attendance_date: today,
          status: existingDriverAtt?.status || "Present",
          check_in_time: existingDriverAtt?.check_in_time || currentHHMM,
          check_out_time: existingDriverAtt?.check_out_time || "",
          check_in_lat: existingDriverAtt?.check_in_lat ?? lat,
          check_in_lng: existingDriverAtt?.check_in_lng ?? lng,
          distance_meters: existingDriverAtt?.distance_meters ?? null,
          method: existingDriverAtt?.method || "TripStart",
          remarks: existingDriverAtt?.remarks || "Auto-marked on Trip Start",
          created_at: existingDriverAtt?.created_at || now,
        };
      } else if (tripAction === "end" && existingDriverAtt) {
        autoDriverAtt = {
          ...existingDriverAtt,
          check_out_time: currentHHMM,
          remarks: `${existingDriverAtt.remarks || "Trip completed"} (Out ${currentHHMM})`,
        };
      }

      if (sb) {
        await eqSchool(
          sb
            .from("buses")
            .update({ is_trip_active: isActive })
            .eq("id", busId)
        );
        const { error } = await sb.from("bus_locations").upsert(
          withSchool({
            bus_id: busId,
            latitude: lat,
            longitude: lng,
            speed_kmh: isActive ? speedKmh : 0,
            trip_status: tripStatus,
            updated_at: now,
          }),
          { onConflict: "bus_id" }
        );
        if (error) throw error;
        if (autoDriverAtt) {
          const { error: attErr } = await sb
            .from("driver_attendance")
            .upsert(withSchool(autoDriverAtt), { onConflict: "bus_id,attendance_date" });
          if (attErr) throw attErr;
        }
      } else {
        const { store, commit } = getLocalMutator();
        const bus = store.buses.find((b) => b.id === busId);
        if (bus) bus.is_trip_active = isActive;
        const locIdx = store.bus_locations.findIndex((l) => l.bus_id === busId);
        const locRecord = {
          id: locIdx >= 0 ? store.bus_locations[locIdx].id : randomUUID(),
          bus_id: busId,
          latitude: lat,
          longitude: lng,
          speed_kmh: isActive ? speedKmh : 0,
          trip_status: tripStatus as "Active" | "Completed" | "Idle",
          updated_at: now,
        };
        if (locIdx >= 0) store.bus_locations[locIdx] = locRecord;
        else store.bus_locations.push(locRecord);
        if (autoDriverAtt) {
          const attIdx = store.driver_attendance.findIndex(
            (a) => a.bus_id === busId && a.attendance_date === today
          );
          if (attIdx >= 0) store.driver_attendance[attIdx] = autoDriverAtt;
          else store.driver_attendance.push(autoDriverAtt);
        }
        commit();
      }
      return NextResponse.json({
        ok: true,
        is_trip_active: isActive,
        driver_attendance: autoDriverAtt,
      });
    }

    if (action === "UPSERT_STUDENT") {
      const snapshot = await getSnapshot();
      const id = (payload.id as string) || randomUUID();
      const existing = snapshot.students.find((s) => s.id === id);
      const activeStudentCount = snapshot.students.filter(
        (s) => !s.is_deleted
      ).length;
      const maxLimit = Number(snapshot.settings.max_student_limit || 500);
      if (!existing && maxLimit < 999999 && activeStudentCount >= maxLimit) {
        return NextResponse.json(
          {
            error: `Student limit reached (${activeStudentCount} / ${maxLimit}). Please open the Plan tab to upgrade your subscription.`,
          },
          { status: 403 }
        );
      }
      const className = String(payload.class_name || "Class 1");
      const matchedClass = snapshot.classes.find(
        (c) => c.name === className && !c.is_deleted
      );
      const mobile = String(payload.mobile || "").replace(/\D/g, "").slice(-10);
      if (mobile.length !== 10) {
        return NextResponse.json(
          { error: "Parent mobile number must be 10 digits." },
          { status: 400 }
        );
      }

      const nextSeq = getNextAdmissionSeq(snapshot.students);
      const admissionId =
        existing?.admission_id ||
        String(
          payload.admission_id ||
            `SCH-2026-${String(nextSeq).padStart(3, "0")}`
        );

      const record: Student = {
        id,
        admission_id: admissionId,
        student_name: String(payload.student_name || "").trim(),
        class_id: matchedClass?.id || null,
        class_name: className,
        section: String(payload.section || "A").trim(),
        roll_number: Number(
          payload.roll_number ||
            snapshot.students.filter((s) => s.class_name === className && !s.is_deleted)
              .length + 1
        ),
        father_name: String(payload.father_name || "").trim(),
        mother_name: String(payload.mother_name || "").trim(),
        mobile,
        dob: String(payload.dob || "2017-01-01"),
        gender: (payload.gender as "Male" | "Female" | "Other") || "Male",
        category:
          (payload.category as "General" | "OBC" | "SC" | "ST" | "EWS") ||
          "General",
        aadhaar_last4: String(payload.aadhaar_last4 || "").replace(/\D/g, "").slice(-4),
        address: String(payload.address || "").trim(),
        bus_id: (payload.bus_id as string) || null,
        blood_group: String(payload.blood_group || "O+"),
        biometric_device_id: String(
          payload.biometric_device_id ?? existing?.biometric_device_id ?? ""
        ).trim(),
        photo_base64: String(payload.photo_base64 ?? existing?.photo_base64 ?? ""),
        admission_date: existing?.admission_date || getTodayISO(),
        is_deleted: false,
        created_at: existing?.created_at || now,
      };

      if (sb) {
        const { error } = await sb.from("students").upsert(withSchool(record), { onConflict: "id" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.students.findIndex((s) => s.id === id);
        if (idx >= 0) store.students[idx] = record;
        else store.students.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, student: record });
    }

    if (action === "BULK_IMPORT_STUDENTS") {
      const snapshot = await getSnapshot();
      const rows = (payload.rows as Array<Record<string, string>>) || [];
      if (!rows.length) {
        return NextResponse.json({ error: "No rows provided." }, { status: 400 });
      }
      const activeStudentCount = snapshot.students.filter(
        (s) => !s.is_deleted
      ).length;
      const maxLimit = Number(snapshot.settings.max_student_limit || 500);
      if (maxLimit < 999999 && activeStudentCount + rows.length > maxLimit) {
        return NextResponse.json(
          {
            error: `Importing ${rows.length} student(s) would exceed your plan limit (${activeStudentCount} / ${maxLimit}). Upgrade in the Plan tab first.`,
          },
          { status: 403 }
        );
      }

      let seq = getNextAdmissionSeq(snapshot.students);
      const newStudents: Student[] = [];
      for (const r of rows) {
        const className = String(r.class || "").trim();
        const matchedClass = snapshot.classes.find(
          (c) => c.name.toLowerCase() === className.toLowerCase() && !c.is_deleted
        );
        const admissionId = `SCH-2026-${String(seq).padStart(3, "0")}`;
        seq += 1;

        newStudents.push({
          id: randomUUID(),
          admission_id: admissionId,
          student_name: String(r.student_name || "").trim(),
          class_id: matchedClass?.id || null,
          class_name: matchedClass?.name || className,
          section: "A",
          roll_number:
            snapshot.students.filter(
              (s) => s.class_name === (matchedClass?.name || className) && !s.is_deleted
            ).length +
            newStudents.filter(
              (s) => s.class_name === (matchedClass?.name || className)
            ).length +
            1,
          father_name: String(r.father_name || "").trim(),
          mother_name: "",
          mobile: String(r.mobile || "").replace(/\D/g, "").slice(-10),
          dob: String(r.dob || "").trim(),
          gender: (r.gender as "Male" | "Female" | "Other") || "Male",
          category:
            (r.category as "General" | "OBC" | "SC" | "ST" | "EWS") || "General",
          aadhaar_last4: String(r.aadhaar_last4 || "").trim(),
          address: "",
          bus_id: null,
          blood_group: "O+",
          photo_base64: "",
          admission_date: getTodayISO(),
          is_deleted: false,
          created_at: now,
        });
      }

      if (sb) {
        const { error } = await sb.from("students").insert(withSchoolArray(newStudents));
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.students.push(...newStudents);
        commit();
      }
      return NextResponse.json({ ok: true, importedCount: newStudents.length, students: newStudents });
    }

    if (action === "BULK_UPDATE_STUDENT_PHOTOS") {
      const updates =
        (payload.updates as Array<{ id: string; photo_base64: string }>) || [];
      if (!updates.length) {
        return NextResponse.json({ error: "No photo updates provided." }, { status: 400 });
      }
      let updatedCount = 0;
      if (sb) {
        for (const item of updates) {
          const { error } = await eqSchool(
            sb
              .from("students")
              .update({ photo_base64: item.photo_base64 })
              .eq("id", item.id)
          );
          if (!error) updatedCount += 1;
        }
      } else {
        const { store, commit } = getLocalMutator();
        for (const item of updates) {
          const st = store.students.find((s) => s.id === item.id);
          if (st) {
            st.photo_base64 = item.photo_base64;
            updatedCount += 1;
          }
        }
        commit();
      }
      return NextResponse.json({ ok: true, updatedCount });
    }

    if (action === "PROMOTE_SESSION_CLASSES") {
      const snapshot = await getSnapshot();
      const newAcademicYear = String(payload.new_academic_year || "").trim();
      if (!newAcademicYear) {
        return NextResponse.json(
          { error: "New Academic Year is required." },
          { status: 400 }
        );
      }

      const activeStudents = snapshot.students.filter((s) => !s.is_deleted);
      const promotedUpdates: Array<{
        id: string;
        class_name: string;
        class_id: string | null;
      }> = [];
      let graduatedCount = 0;

      for (const st of activeStudents) {
        const nextClass = getPromotedClassName(st.class_name);
        if (nextClass === "Graduated / Alumni") {
          graduatedCount += 1;
        }
        const matchedClass = snapshot.classes.find(
          (c) => c.name.toLowerCase() === nextClass.toLowerCase() && !c.is_deleted
        );
        promotedUpdates.push({
          id: st.id,
          class_name: nextClass,
          class_id: matchedClass?.id || null,
        });
      }

      if (sb) {
        await sb
          .from("school_settings")
          .update({ academic_year: newAcademicYear, updated_at: now })
          .eq("id", snapshot.settings.id);
        for (const u of promotedUpdates) {
          await eqSchool(
            sb
              .from("students")
              .update({ class_name: u.class_name, class_id: u.class_id })
              .eq("id", u.id)
          );
        }
      } else {
        const { store, commit } = getLocalMutator();
        store.settings.academic_year = newAcademicYear;
        store.settings.updated_at = now;
        for (const u of promotedUpdates) {
          const st = store.students.find((s) => s.id === u.id);
          if (st) {
            st.class_name = u.class_name;
            st.class_id = u.class_id;
          }
        }
        commit();
      }
      return NextResponse.json({
        ok: true,
        promotedCount: promotedUpdates.length,
        graduatedCount,
        newAcademicYear,
      });
    }

    if (action === "SUBMIT_STUDENT_ATTENDANCE") {
      const className = String(payload.class_name || "");
      const attendanceDate = String(payload.attendance_date || getTodayISO());
      const teacherId = (payload.teacher_id as string) || null;
      const entries =
        (payload.entries as Array<{ student_id: string; status: "Present" | "Absent" }>) ||
        [];

      const records = entries.map((e) => ({
        id: randomUUID(),
        student_id: e.student_id,
        class_name: className,
        attendance_date: attendanceDate,
        status: e.status,
        marked_by_teacher_id: teacherId,
        created_at: now,
      }));

      if (sb) {
        const { error } = await sb
          .from("student_attendance")
          .upsert(withSchoolArray(records), { onConflict: "student_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        for (const rec of records) {
          const idx = store.student_attendance.findIndex(
            (a) =>
              a.student_id === rec.student_id &&
              a.attendance_date === rec.attendance_date
          );
          if (idx >= 0) store.student_attendance[idx] = rec;
          else store.student_attendance.push(rec);
        }
        commit();
      }
      return NextResponse.json({ ok: true, count: records.length });
    }

    if (action === "RECORD_FEE_PAYMENT") {
      const snapshot = await getSnapshot();
      const studentId = String(payload.student_id || "");
      const monthsPaid = (payload.months_paid as string[]) || [];
      const amountPaid = Number(payload.amount_paid || 0);
      const paymentMode =
        (payload.payment_mode as "Cash" | "UPI" | "Online-UTR") || "Cash";
      const utrNumber = String(payload.utr_number || "").trim();

      if (!studentId || !monthsPaid.length || amountPaid <= 0) {
        return NextResponse.json(
          { error: "Student, months, and valid amount are required." },
          { status: 400 }
        );
      }

      if (paymentMode === "Online-UTR" && !/^\d{12}$/.test(utrNumber)) {
        return NextResponse.json(
          { error: "UTR / Transaction Reference must be exactly 12 digits." },
          { status: 400 }
        );
      }

      const seq = snapshot.fee_payments.length + 1;
      const receiptNo = `RCP-2026-${String(seq).padStart(4, "0")}`;
      const record: FeePayment = {
        id: randomUUID(),
        receipt_no: receiptNo,
        student_id: studentId,
        months_paid: monthsPaid,
        amount_paid: amountPaid,
        payment_mode: paymentMode,
        utr_number: utrNumber,
        verification_status:
          paymentMode === "Online-UTR" ? "Pending" : "Approved",
        collected_by: String(
          payload.collected_by ||
            (paymentMode === "Online-UTR" ? "Parent Online" : "Office Clerk")
        ),
        remarks: String(payload.remarks || ""),
        payment_date: getTodayISO(),
        is_deleted: false,
        created_at: now,
      };

      if (sb) {
        const { error } = await sb.from("fee_payments").insert(withSchool(record));
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.fee_payments.unshift(record);
        commit();
      }
      return NextResponse.json({ ok: true, payment: record });
    }

    if (action === "VERIFY_FEE_PAYMENT") {
      const paymentId = String(payload.payment_id || "");
      const status = (payload.status as "Approved" | "Rejected") || "Approved";
      if (sb) {
        const { error } = await eqSchool(
          sb
            .from("fee_payments")
            .update({
              verification_status: status,
              collected_by:
                status === "Approved" ? "Verified by Office Clerk" : "Rejected by Office",
            })
            .eq("id", paymentId)
        );
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const item = store.fee_payments.find((f) => f.id === paymentId);
        if (item) {
          item.verification_status = status;
          item.collected_by =
            status === "Approved" ? "Verified by Office Clerk" : "Rejected by Office";
          commit();
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "CREATE_HOMEWORK") {
      const hwId = randomUUID();
      let attachmentUrl = String(payload.attachment_base64 || "");

      // Upload compressed image to Supabase Storage under school-isolated path homework/${schoolId}/...
      if (sb && attachmentUrl.startsWith("data:image/")) {
        try {
          const match = attachmentUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (match) {
            const contentType = match[1];
            const ext = contentType.includes("png")
              ? "png"
              : contentType.includes("webp")
              ? "webp"
              : "jpg";
            const fileBuffer = Buffer.from(match[2], "base64");
            const storagePath = `homework/${schoolId}/${hwId}.${ext}`;
            const { error: uploadErr } = await sb.storage
              .from("school-assets")
              .upload(storagePath, fileBuffer, { contentType, upsert: true });
            if (!uploadErr) {
              const { data: pubData } = sb.storage
                .from("school-assets")
                .getPublicUrl(storagePath);
              if (pubData?.publicUrl) {
                attachmentUrl = pubData.publicUrl;
              }
            }
          }
        } catch (storageErr) {
          console.warn("Storage upload fallback to compressed data URL:", storageErr);
        }
      }

      const record: Homework = {
        id: hwId,
        class_name: String(payload.class_name || ""),
        subject: String(payload.subject || ""),
        title: String(payload.title || "").trim(),
        instructions: String(payload.instructions || "").trim(),
        attachment_base64: attachmentUrl,
        teacher_id: (payload.teacher_id as string) || null,
        teacher_name: String(payload.teacher_name || ""),
        homework_date: String(payload.homework_date || getTodayISO()),
        is_deleted: false,
        created_at: now,
      };

      if (sb) {
        const { error } = await sb.from("homework").insert(withSchool(record));
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.homework.unshift(record);
        commit();
      }
      return NextResponse.json({ ok: true, homework: record });
    }

    if (action === "CLEANUP_OLD_HOMEWORK") {
      const cutoffDate = addDaysISO(getTodayISO(), -7);
      const snapshot = await getSnapshot();
      const expired = snapshot.homework.filter(
        (h) => h.homework_date < cutoffDate && Boolean(h.attachment_base64)
      );
      let cleanedCount = 0;

      if (sb) {
        try {
          const folder = `homework/${schoolId}`;
          const { data: files } = await sb.storage
            .from("school-assets")
            .list(folder, { limit: 200 });
          if (files && files.length > 0) {
            const cutoffMs = Date.now() - 7 * 86400000;
            const oldPaths = files
              .filter(
                (f) =>
                  f.created_at && new Date(f.created_at).getTime() < cutoffMs
              )
              .map((f) => `${folder}/${f.name}`);
            if (oldPaths.length > 0) {
              await sb.storage.from("school-assets").remove(oldPaths);
              cleanedCount += oldPaths.length;
            }
          }
          // Also invoke SQL RPC if present
          await sb.rpc("cleanup_old_homework_media");
        } catch {
          // ignore if storage/rpc unavailable
        }
        for (const h of expired) {
          await eqSchool(
            sb
              .from("homework")
              .update({ attachment_base64: "" })
              .eq("id", h.id)
          );
          cleanedCount += 1;
        }
      } else {
        const { store, commit } = getLocalMutator();
        for (const h of store.homework) {
          if (h.homework_date < cutoffDate && h.attachment_base64) {
            h.attachment_base64 = "";
            cleanedCount += 1;
          }
        }
        commit();
      }
      return NextResponse.json({ ok: true, cleanedCount, cutoffDate });
    }

    if (action === "REGENERATE_BIOMETRIC_KEY") {
      const newKey = `VS-BIO-${randomUUID().slice(0, 8).toUpperCase()}`;
      if (sb) {
        const { error } = await sb
          .from("school_settings")
          .update({ biometric_api_key: newKey, updated_at: now })
          .eq("id", schoolId);
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.settings.biometric_api_key = newKey;
        store.settings.updated_at = now;
        commit();
      }
      return NextResponse.json({ ok: true, biometric_api_key: newKey });
    }

    if (action === "IMPORT_BIOMETRIC_ATTENDANCE") {
      const snapshot = await getSnapshot();
      const rows =
        (payload.rows as Array<{
          biometric_id: string;
          date: string;
          punch_time: string;
          status?: string;
        }>) || [];
      if (!rows.length) {
        return NextResponse.json(
          { error: "No biometric rows provided." },
          { status: 400 }
        );
      }

      const startTime = snapshot.settings.school_start_time || "08:00";
      const teacherUpserts: TeacherAttendance[] = [];
      const supportUpserts: SupportStaffAttendance[] = [];
      const studentUpserts: StudentAttendance[] = [];
      const unmatchedIds: string[] = [];

      for (const r of rows) {
        const bioId = String(r.biometric_id || "").trim();
        const dateISO = String(r.date || getTodayISO()).trim();
        const punchTime = String(r.punch_time || "08:00").trim().slice(0, 5);
        if (!bioId) continue;

        const norm = bioId.toLowerCase();
        const explicitStatus = r.status as TeacherAttendanceStatus | undefined;
        const staffStatus: TeacherAttendanceStatus =
          explicitStatus &&
          ["Present", "Late", "Absent", "Half-Day", "Leave"].includes(explicitStatus)
            ? explicitStatus
            : punchTime > startTime
            ? "Late"
            : "Present";

        const t = snapshot.teachers.find(
          (item) =>
            !item.is_deleted &&
            ((item.biometric_device_id &&
              item.biometric_device_id.trim().toLowerCase() === norm) ||
              item.employee_code.trim().toLowerCase() === norm)
        );
        if (t) {
          teacherUpserts.push({
            id: randomUUID(),
            teacher_id: t.id,
            attendance_date: dateISO,
            status: staffStatus,
            check_in_time: punchTime,
            check_out_time: "",
            check_in_lat: null,
            check_in_lng: null,
            distance_meters: null,
            method: "Biometric",
            remarks: `Biometric CSV (#${bioId}) at ${punchTime}`,
            created_at: now,
          });
          continue;
        }

        const stf = snapshot.support_staff.find(
          (item) =>
            !item.is_deleted &&
            ((item.biometric_device_id &&
              item.biometric_device_id.trim().toLowerCase() === norm) ||
              item.employee_code.trim().toLowerCase() === norm)
        );
        if (stf) {
          supportUpserts.push({
            id: randomUUID(),
            staff_id: stf.id,
            attendance_date: dateISO,
            status: staffStatus,
            check_in_time: punchTime,
            check_out_time: "",
            check_in_lat: null,
            check_in_lng: null,
            distance_meters: null,
            method: "Biometric",
            remarks: `Biometric CSV (#${bioId}) at ${punchTime}`,
            created_at: now,
          });
          continue;
        }

        const stu = snapshot.students.find(
          (item) =>
            !item.is_deleted &&
            ((item.biometric_device_id &&
              item.biometric_device_id.trim().toLowerCase() === norm) ||
              item.admission_id.trim().toLowerCase() === norm)
        );
        if (stu) {
          studentUpserts.push({
            id: randomUUID(),
            student_id: stu.id,
            class_name: stu.class_name,
            attendance_date: dateISO,
            status: explicitStatus === "Absent" ? "Absent" : "Present",
            marked_by_teacher_id: null,
            created_at: now,
          });
          continue;
        }

        unmatchedIds.push(bioId);
      }

      if (sb) {
        if (teacherUpserts.length > 0) {
          const { error } = await sb
            .from("teacher_attendance")
            .upsert(withSchoolArray(teacherUpserts), {
              onConflict: "teacher_id,attendance_date",
            });
          if (error) throw error;
        }
        if (supportUpserts.length > 0) {
          const { error } = await sb
            .from("support_staff_attendance")
            .upsert(withSchoolArray(supportUpserts), {
              onConflict: "staff_id,attendance_date",
            });
          if (error) throw error;
        }
        if (studentUpserts.length > 0) {
          const { error } = await sb
            .from("student_attendance")
            .upsert(withSchoolArray(studentUpserts), {
              onConflict: "student_id,attendance_date",
            });
          if (error) throw error;
        }
      } else {
        const { store, commit } = getLocalMutator();
        for (const rec of teacherUpserts) {
          const idx = store.teacher_attendance.findIndex(
            (a) =>
              a.teacher_id === rec.teacher_id &&
              a.attendance_date === rec.attendance_date
          );
          if (idx >= 0) store.teacher_attendance[idx] = rec;
          else store.teacher_attendance.push(rec);
        }
        for (const rec of supportUpserts) {
          const idx = store.support_staff_attendance.findIndex(
            (a) =>
              a.staff_id === rec.staff_id &&
              a.attendance_date === rec.attendance_date
          );
          if (idx >= 0) store.support_staff_attendance[idx] = rec;
          else store.support_staff_attendance.push(rec);
        }
        for (const rec of studentUpserts) {
          const idx = store.student_attendance.findIndex(
            (a) =>
              a.student_id === rec.student_id &&
              a.attendance_date === rec.attendance_date
          );
          if (idx >= 0) store.student_attendance[idx] = rec;
          else store.student_attendance.push(rec);
        }
        commit();
      }

      const matchedCount =
        teacherUpserts.length + supportUpserts.length + studentUpserts.length;
      return NextResponse.json({
        ok: true,
        matchedCount,
        teacherCount: teacherUpserts.length,
        supportCount: supportUpserts.length,
        studentCount: studentUpserts.length,
        unmatchedIds,
      });
    }

    if (action === "CREATE_EXAM") {
      const record: Exam = {
        id: randomUUID(),
        exam_name: String(payload.exam_name || "").trim(),
        academic_year: String(payload.academic_year || "2026-27"),
        max_marks_per_subject: Number(payload.max_marks_per_subject || 100),
        is_published: Boolean(payload.is_published ?? true),
        is_deleted: false,
        created_at: now,
      };
      if (sb) {
        const { error } = await sb.from("exams").insert(withSchool(record));
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.exams.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, exam: record });
    }

    if (action === "SAVE_EXAM_MARKS") {
      const snapshot = await getSnapshot();
      const examId = String(payload.exam_id || "");
      const studentId = String(payload.student_id || "");
      const className = String(payload.class_name || "");
      const subjectMarks = (payload.subject_marks as Record<string, number>) || {};
      const remarks = String(payload.remarks || "Good progress");
      const teacherId = (payload.teacher_id as string) || null;
      const exam = snapshot.exams.find((e) => e.id === examId);
      const maxPerSub = exam?.max_marks_per_subject || 100;

      const subjects = Object.keys(subjectMarks);
      const totalMarks = subjects.reduce(
        (acc, k) => acc + Number(subjectMarks[k] || 0),
        0
      );
      const maxTotalMarks = Math.max(100, subjects.length * maxPerSub);
      const percentage = Math.round((totalMarks / maxTotalMarks) * 10000) / 100;
      const grade = computeGrade(percentage);

      const record: ExamMark = {
        id: randomUUID(),
        exam_id: examId,
        student_id: studentId,
        class_name: className,
        subject_marks: subjectMarks,
        total_marks: totalMarks,
        max_total_marks: maxTotalMarks,
        percentage,
        grade,
        remarks,
        entered_by_teacher_id: teacherId,
        updated_at: now,
      };

      if (sb) {
        const { error } = await sb
          .from("exam_marks")
          .upsert(withSchool(record), { onConflict: "exam_id,student_id" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const idx = store.exam_marks.findIndex(
          (m) => m.exam_id === examId && m.student_id === studentId
        );
        if (idx >= 0) store.exam_marks[idx] = { ...record, id: store.exam_marks[idx].id };
        else store.exam_marks.push(record);
        commit();
      }
      return NextResponse.json({ ok: true, mark: record });
    }

    if (action === "CREATE_NOTICE") {
      const record: Notice = {
        id: randomUUID(),
        title: String(payload.title || "").trim(),
        content: String(payload.content || "").trim(),
        priority: (payload.priority as "Urgent" | "Important" | "Normal") || "Normal",
        target_audience:
          (payload.target_audience as "All" | "Teachers" | "Parents") || "All",
        published_by: String(payload.published_by || "Principal Office"),
        is_deleted: false,
        created_at: now,
      };
      if (sb) {
        const { error } = await sb.from("notices").insert(withSchool(record));
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.notices.unshift(record);
        commit();
      }
      return NextResponse.json({ ok: true, notice: record });
    }

    if (action === "SOFT_DELETE" || action === "RESTORE_RECORD") {
      const table = payload.table as SoftDeleteTable;
      const id = String(payload.id || "");
      const allowed: SoftDeleteTable[] = [
        "students",
        "teachers",
        "buses",
        "support_staff",
        "fee_payments",
        "notices",
        "homework",
        "classes",
      ];
      if (!allowed.includes(table) || !id) {
        return NextResponse.json({ error: "Invalid soft-delete target." }, { status: 400 });
      }
      const isDeleted = action === "SOFT_DELETE";
      if (sb) {
        const { error } = await eqSchool(
          sb
            .from(table)
            .update({ is_deleted: isDeleted })
            .eq("id", id)
        );
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const list = store[table] as Array<{ id: string; is_deleted: boolean }>;
        const target = list.find((item) => item.id === id);
        if (target) {
          target.is_deleted = isDeleted;
          commit();
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "SUBMIT_SAAS_PLAN_PAYMENT") {
      const snapshot = await getSnapshot();
      const tier = payload.requested_tier as PaidPlanTier;
      const cycle = payload.billing_cycle as "monthly" | "yearly";
      const utr = String(payload.utr_number || "").trim();
      const plan = SAAS_PLANS.find((p) => p.tier === tier);
      if (!plan || (cycle !== "monthly" && cycle !== "yearly")) {
        return NextResponse.json({ error: "Invalid subscription plan." }, { status: 400 });
      }
      if (!/^\d{12}$/.test(utr)) {
        return NextResponse.json(
          { error: "UTR / Transaction Reference must be exactly 12 digits." },
          { status: 400 }
        );
      }

      const seq = (snapshot.saas_payment_requests || []).length + 1;
      const reqRecord: SaaSPaymentRequest = {
        id: randomUUID(),
        receipt_no: `SUB-2026-${String(seq).padStart(4, "0")}`,
        school_name: snapshot.settings.school_name,
        requested_tier: tier,
        billing_cycle: cycle,
        amount_paid: cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice,
        max_student_limit: plan.maxStudents,
        utr_number: utr,
        status: "Pending",
        submitted_by: String(payload.submitted_by || "School Principal"),
        approved_at: null,
        created_at: now,
      };

      if (sb) {
        const { error } = await sb
          .from("saas_payment_requests")
          .insert(withSchool(reqRecord));
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.saas_payment_requests.unshift(reqRecord);
        commit();
      }
      return NextResponse.json({ ok: true, request: reqRecord });
    }

    if (action === "APPROVE_SAAS_PAYMENT" || action === "REJECT_SAAS_PAYMENT") {
      const snapshot = await getSnapshot();
      const requestId = String(payload.request_id || "");
      const target = (snapshot.saas_payment_requests || []).find(
        (r) => r.id === requestId
      );
      if (!target) {
        return NextResponse.json({ error: "Payment request not found." }, { status: 404 });
      }

      if (action === "REJECT_SAAS_PAYMENT") {
        if (sb) {
          const { error } = await eqSchool(
            sb
              .from("saas_payment_requests")
              .update({ status: "Rejected" })
              .eq("id", requestId)
          );
          if (error) throw error;
        } else {
          const { store, commit } = getLocalMutator();
          const item = store.saas_payment_requests.find((r) => r.id === requestId);
          if (item) {
            item.status = "Rejected";
            commit();
          }
        }
        return NextResponse.json({ ok: true });
      }

      const today = getTodayISO();
      const currentExpiry = snapshot.settings.plan_expiry_date || today;
      const baseDate = currentExpiry > today ? currentExpiry : today;
      const newExpiry =
        target.billing_cycle === "yearly"
          ? addMonthsISO(baseDate, 12)
          : addMonthsISO(baseDate, 1);

      const settingsUpdates = {
        plan_tier: target.requested_tier,
        plan_billing_cycle: target.billing_cycle,
        plan_amount: target.amount_paid,
        max_student_limit: target.max_student_limit,
        plan_expiry_date: newExpiry,
        updated_at: now,
      };

      if (sb) {
        await eqSchool(
          sb
            .from("saas_payment_requests")
            .update({ status: "Approved", approved_at: now })
            .eq("id", requestId)
        );
        const { error } = await sb
          .from("school_settings")
          .update(settingsUpdates)
          .eq("id", snapshot.settings.id);
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        const item = store.saas_payment_requests.find((r) => r.id === requestId);
        if (item) {
          item.status = "Approved";
          item.approved_at = now;
        }
        store.settings = { ...store.settings, ...settingsUpdates };
        commit();
      }
      return NextResponse.json({ ok: true, newExpiry });
    }

    if (action === "SUPER_ADMIN_UPDATE_SUBSCRIPTION") {
      const snapshot = await getSnapshot();
      const today = getTodayISO();
      const mode = String(payload.mode || "custom"); // custom | add_months | complimentary | trial_days | revoke

      let updates: Partial<typeof snapshot.settings> = { updated_at: now };

      if (mode === "trial_days") {
        const days = Number(payload.days || 14);
        updates = {
          ...updates,
          plan_tier: "free_trial",
          plan_billing_cycle: "trial",
          plan_amount: 0,
          max_student_limit: Number(payload.max_student_limit || 500),
          plan_expiry_date: addDaysISO(today, days),
        };
      } else if (mode === "add_months") {
        const months = Number(payload.months || 1);
        const currentExp = snapshot.settings.plan_expiry_date || today;
        const base = currentExp > today ? currentExp : today;
        updates = {
          ...updates,
          plan_expiry_date: addMonthsISO(base, months),
        };
      } else if (mode === "complimentary") {
        const customExpiry = String(payload.plan_expiry_date || "").trim();
        const months = Number(payload.months || 1);
        const currentExp = snapshot.settings.plan_expiry_date || today;
        const base = currentExp > today ? currentExp : today;
        updates = {
          ...updates,
          plan_tier: "complimentary",
          plan_billing_cycle: "complimentary",
          plan_amount: 0,
          max_student_limit: Number(payload.max_student_limit || 500),
          plan_expiry_date: customExpiry || addMonthsISO(base, months),
        };
      } else if (mode === "revoke") {
        updates = {
          ...updates,
          plan_expiry_date: addDaysISO(today, -1),
        };
      } else {
        updates = {
          ...updates,
          plan_tier: (payload.plan_tier as PlanTier) || snapshot.settings.plan_tier,
          plan_billing_cycle:
            (payload.plan_billing_cycle as
              | "trial"
              | "complimentary"
              | "monthly"
              | "yearly") || snapshot.settings.plan_billing_cycle,
          plan_amount: Number(payload.plan_amount ?? snapshot.settings.plan_amount),
          max_student_limit: Number(
            payload.max_student_limit ?? snapshot.settings.max_student_limit
          ),
          plan_expiry_date: String(
            payload.plan_expiry_date || snapshot.settings.plan_expiry_date
          ),
        };
      }

      if (sb) {
        const { error } = await sb
          .from("school_settings")
          .update(updates)
          .eq("id", snapshot.settings.id);
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator();
        store.settings = { ...store.settings, ...updates };
        commit();
      }
      return NextResponse.json({ ok: true, settings: updates });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    console.error("API action error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed" },
      { status: 500 }
    );
  }
}
