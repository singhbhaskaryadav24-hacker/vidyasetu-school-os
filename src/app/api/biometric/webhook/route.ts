import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  getActiveSupabaseClient,
  getLocalMutator,
  getSnapshot,
  isMultiTenantSchemaReady,
} from "@/lib/serverStore";
import { getCurrentHHMM, getTodayISO } from "@/lib/geo";
import {
  StudentAttendance,
  SupportStaffAttendance,
  TeacherAttendance,
  TeacherAttendanceStatus,
} from "@/types/school";

export const dynamic = "force-dynamic";

function parseTimestampToDateAndTime(rawTs?: string): {
  dateISO: string;
  timeHHMM: string;
} {
  if (!rawTs || !rawTs.trim()) {
    return { dateISO: getTodayISO(), timeHHMM: getCurrentHHMM() };
  }
  const trimmed = rawTs.trim();
  const isoMatch = trimmed.match(/(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
  if (isoMatch) {
    return { dateISO: isoMatch[1], timeHHMM: isoMatch[2] };
  }
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return { dateISO: `${y}-${m}-${day}`, timeHHMM: `${hh}:${mm}` };
  }
  return { dateISO: getTodayISO(), timeHHMM: getCurrentHHMM() };
}

export async function POST(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const schoolId = String(
      body.school_id || url.searchParams.get("school_id") || ""
    ).trim();
    const deviceUserId = String(
      body.device_user_id || body.user_id || body.pin || ""
    ).trim();
    const apiKey = String(
      body.api_key ||
        req.headers.get("x-api-key") ||
        url.searchParams.get("api_key") ||
        ""
    ).trim();
    const rawTimestamp = String(body.timestamp || "");

    if (!schoolId || !deviceUserId || !apiKey) {
      return NextResponse.json(
        {
          error:
            "school_id, device_user_id, and api_key are required fields.",
        },
        { status: 400 }
      );
    }

    const snapshot = await getSnapshot({ schoolId, authenticated: true });
    if (snapshot.settings.id !== schoolId) {
      return NextResponse.json(
        { error: "Invalid school_id for biometric webhook." },
        { status: 404 }
      );
    }

    const expectedKey = snapshot.settings.biometric_api_key || "VS-BIO-2026-KEY";
    if (apiKey !== expectedKey) {
      return NextResponse.json(
        { error: "Invalid Biometric API key for this school." },
        { status: 401 }
      );
    }

    const { dateISO, timeHHMM } = parseTimestampToDateAndTime(rawTimestamp);
    const startTime = snapshot.settings.school_start_time || "08:00";
    const staffStatus: TeacherAttendanceStatus =
      timeHHMM > startTime ? "Late" : "Present";
    const normalizedId = deviceUserId.toLowerCase();

    const sb = await getActiveSupabaseClient(schoolId);
    const mtReady = sb ? await isMultiTenantSchemaReady(sb) : false;
    const withSchool = <T extends object>(row: T): T & { school_id?: string } =>
      mtReady ? { ...row, school_id: schoolId } : row;
    const now = new Date().toISOString();

    // 1. Check Teachers in this school_id
    const teacher = snapshot.teachers.find(
      (t) =>
        !t.is_deleted &&
        ((t.biometric_device_id &&
          t.biometric_device_id.trim().toLowerCase() === normalizedId) ||
          t.employee_code.trim().toLowerCase() === normalizedId)
    );
    if (teacher) {
      const existing = snapshot.teacher_attendance.find(
        (a) => a.teacher_id === teacher.id && a.attendance_date === dateISO
      );
      const record: TeacherAttendance = {
        id: existing?.id || randomUUID(),
        teacher_id: teacher.id,
        attendance_date: dateISO,
        status: existing?.status || staffStatus,
        check_in_time: existing?.check_in_time || timeHHMM,
        check_out_time: existing?.check_in_time ? timeHHMM : "",
        check_in_lat: existing?.check_in_lat ?? null,
        check_in_lng: existing?.check_in_lng ?? null,
        distance_meters: existing?.distance_meters ?? null,
        method: "Biometric",
        remarks: `Biometric Machine Punch (#${deviceUserId}) at ${timeHHMM}`,
        created_at: existing?.created_at || now,
      };
      if (sb) {
        const { error } = await sb
          .from("teacher_attendance")
          .upsert(withSchool(record), { onConflict: "teacher_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator(schoolId);
        const idx = store.teacher_attendance.findIndex(
          (a) => a.teacher_id === teacher.id && a.attendance_date === dateISO
        );
        if (idx >= 0) store.teacher_attendance[idx] = record;
        else store.teacher_attendance.push(record);
        commit();
      }
      return NextResponse.json({
        ok: true,
        matchedType: "teacher",
        name: teacher.full_name,
        status: record.status,
        date: dateISO,
        time: timeHHMM,
      });
    }

    // 2. Check Support Staff in this school_id
    const staff = snapshot.support_staff.find(
      (s) =>
        !s.is_deleted &&
        ((s.biometric_device_id &&
          s.biometric_device_id.trim().toLowerCase() === normalizedId) ||
          s.employee_code.trim().toLowerCase() === normalizedId)
    );
    if (staff) {
      const existing = snapshot.support_staff_attendance.find(
        (a) => a.staff_id === staff.id && a.attendance_date === dateISO
      );
      const record: SupportStaffAttendance = {
        id: existing?.id || randomUUID(),
        staff_id: staff.id,
        attendance_date: dateISO,
        status: existing?.status || staffStatus,
        check_in_time: existing?.check_in_time || timeHHMM,
        check_out_time: existing?.check_in_time ? timeHHMM : "",
        check_in_lat: existing?.check_in_lat ?? null,
        check_in_lng: existing?.check_in_lng ?? null,
        distance_meters: existing?.distance_meters ?? null,
        method: "Biometric",
        remarks: `Biometric Machine Punch (#${deviceUserId}) at ${timeHHMM}`,
        created_at: existing?.created_at || now,
      };
      if (sb) {
        const { error } = await sb
          .from("support_staff_attendance")
          .upsert(withSchool(record), { onConflict: "staff_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator(schoolId);
        const idx = store.support_staff_attendance.findIndex(
          (a) => a.staff_id === staff.id && a.attendance_date === dateISO
        );
        if (idx >= 0) store.support_staff_attendance[idx] = record;
        else store.support_staff_attendance.push(record);
        commit();
      }
      return NextResponse.json({
        ok: true,
        matchedType: "support_staff",
        name: staff.full_name,
        status: record.status,
        date: dateISO,
        time: timeHHMM,
      });
    }

    // 3. Check Students in this school_id
    const student = snapshot.students.find(
      (st) =>
        !st.is_deleted &&
        ((st.biometric_device_id &&
          st.biometric_device_id.trim().toLowerCase() === normalizedId) ||
          st.admission_id.trim().toLowerCase() === normalizedId)
    );
    if (student) {
      const record: StudentAttendance = {
        id: randomUUID(),
        student_id: student.id,
        class_name: student.class_name,
        attendance_date: dateISO,
        status: "Present",
        marked_by_teacher_id: null,
        created_at: now,
      };
      if (sb) {
        const { error } = await sb
          .from("student_attendance")
          .upsert(withSchool(record), { onConflict: "student_id,attendance_date" });
        if (error) throw error;
      } else {
        const { store, commit } = getLocalMutator(schoolId);
        const idx = store.student_attendance.findIndex(
          (a) => a.student_id === student.id && a.attendance_date === dateISO
        );
        if (idx >= 0) store.student_attendance[idx] = record;
        else store.student_attendance.push(record);
        commit();
      }
      return NextResponse.json({
        ok: true,
        matchedType: "student",
        name: student.student_name,
        status: "Present",
        date: dateISO,
        time: timeHHMM,
      });
    }

    return NextResponse.json(
      {
        error: `No active Teacher, Support Staff, or Student matched Biometric ID "${deviceUserId}" in this school.`,
      },
      { status: 404 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Biometric webhook failed" },
      { status: 500 }
    );
  }
}
