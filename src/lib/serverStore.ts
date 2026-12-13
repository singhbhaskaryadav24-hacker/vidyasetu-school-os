import fs from "fs";
import path from "path";
import { createInitialSeedSnapshot } from "./seedData";
import { getSupabaseServerClient, isSupabaseConfigured } from "./supabase";
import {
  Bus,
  BusLocation,
  DriverAttendance,
  DriverSalary,
  Exam,
  ExamMark,
  FeePayment,
  Homework,
  Notice,
  SaaSPaymentRequest,
  SchoolClass,
  SchoolDatabaseSnapshot,
  SchoolSettings,
  Student,
  StudentAttendance,
  SupportStaff,
  SupportStaffAttendance,
  SupportStaffSalary,
  Teacher,
  TeacherAttendance,
  TeacherSalary,
} from "@/types/school";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "school-db.json");

let memoryStore: SchoolDatabaseSnapshot | null = null;
let seniorClassesSynced = false;

function getMissingDefaultClasses(
  existingClasses: SchoolClass[],
  defaultClasses: SchoolClass[]
): SchoolClass[] {
  const existingNames = new Set(
    existingClasses.map((c) => c.name.trim().toLowerCase())
  );
  return defaultClasses.filter(
    (c) => !existingNames.has(c.name.trim().toLowerCase())
  );
}

function ensureLocalStore(): SchoolDatabaseSnapshot {
  if (memoryStore) return memoryStore;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw) as SchoolDatabaseSnapshot;
      const seedFallback = createInitialSeedSnapshot();
      parsed.mode = "local-demo";
      parsed.buses = (parsed.buses || []).map((b) => ({
        ...b,
        driver_upi_id: b.driver_upi_id || `${b.driver_mobile}@upi`,
        driver_monthly_salary: Number(b.driver_monthly_salary || 15000),
      }));
      if (!Array.isArray(parsed.driver_attendance)) {
        parsed.driver_attendance = seedFallback.driver_attendance;
      }
      if (!Array.isArray(parsed.driver_salaries)) {
        parsed.driver_salaries = seedFallback.driver_salaries;
      }
      if (!Array.isArray(parsed.support_staff)) {
        parsed.support_staff = seedFallback.support_staff;
      }
      if (!Array.isArray(parsed.support_staff_attendance)) {
        parsed.support_staff_attendance = seedFallback.support_staff_attendance;
      }
      if (!Array.isArray(parsed.support_staff_salaries)) {
        parsed.support_staff_salaries = seedFallback.support_staff_salaries;
      }
      if (!Array.isArray(parsed.saas_payment_requests)) {
        parsed.saas_payment_requests = [];
      }
      parsed.settings = {
        ...seedFallback.settings,
        ...(parsed.settings || {}),
      };
      const missingClasses = getMissingDefaultClasses(
        parsed.classes || [],
        seedFallback.classes
      );
      if (missingClasses.length > 0) {
        parsed.classes = [...(parsed.classes || []), ...missingClasses].sort(
          (a, b) => a.sort_order - b.sort_order
        );
      }
      memoryStore = parsed;
      return memoryStore;
    }
  } catch (err) {
    console.error("Failed reading local store, resetting to seed:", err);
  }
  const seed = createInitialSeedSnapshot();
  memoryStore = seed;
  persistLocalStore(seed);
  return seed;
}

function persistLocalStore(snapshot: SchoolDatabaseSnapshot): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed persisting local store:", err);
  }
}

export async function getSnapshot(): Promise<SchoolDatabaseSnapshot> {
  const sb = getSupabaseServerClient();
  if (!sb) {
    return ensureLocalStore();
  }

  try {
    const [
      settingsRes,
      saasReqRes,
      classesRes,
      teachersRes,
      teacherAttRes,
      salariesRes,
      busesRes,
      driverAttRes,
      driverSalRes,
      supportStaffRes,
      supportAttRes,
      supportSalRes,
      busLocRes,
      studentsRes,
      studentAttRes,
      feesRes,
      homeworkRes,
      examsRes,
      marksRes,
      noticesRes,
    ] = await Promise.all([
      sb.from("school_settings").select("*").limit(1).maybeSingle(),
      sb.from("saas_payment_requests").select("*").order("created_at", { ascending: false }),
      sb.from("classes").select("*").order("sort_order", { ascending: true }),
      sb.from("teachers").select("*").order("created_at", { ascending: true }),
      sb.from("teacher_attendance").select("*").order("attendance_date", { ascending: false }),
      sb.from("teacher_salaries").select("*").order("month_year", { ascending: false }),
      sb.from("buses").select("*").order("created_at", { ascending: true }),
      sb.from("driver_attendance").select("*").order("attendance_date", { ascending: false }),
      sb.from("driver_salaries").select("*").order("month_year", { ascending: false }),
      sb.from("support_staff").select("*").order("created_at", { ascending: true }),
      sb.from("support_staff_attendance").select("*").order("attendance_date", { ascending: false }),
      sb.from("support_staff_salaries").select("*").order("month_year", { ascending: false }),
      sb.from("bus_locations").select("*"),
      sb.from("students").select("*").order("admission_id", { ascending: true }),
      sb.from("student_attendance").select("*").order("attendance_date", { ascending: false }),
      sb.from("fee_payments").select("*").order("created_at", { ascending: false }),
      sb.from("homework").select("*").order("created_at", { ascending: false }),
      sb.from("exams").select("*").order("created_at", { ascending: true }),
      sb.from("exam_marks").select("*"),
      sb.from("notices").select("*").order("created_at", { ascending: false }),
    ]);

    if (settingsRes.error || classesRes.error) {
      throw new Error(
        settingsRes.error?.message ||
          classesRes.error?.message ||
          "Supabase schema not initialized yet"
      );
    }

    const fallback = createInitialSeedSnapshot();
    let mappedClasses = ((classesRes.data as SchoolClass[]) || []).map((c) => ({
      ...c,
      monthly_tuition_fee: Number(c.monthly_tuition_fee),
    }));
    const missingRemoteClasses = getMissingDefaultClasses(
      mappedClasses,
      fallback.classes
    );
    if (missingRemoteClasses.length > 0 && !seniorClassesSynced) {
      seniorClassesSynced = true;
      const { error: upsertErr } = await sb
        .from("classes")
        .upsert(missingRemoteClasses, { onConflict: "name" });
      if (!upsertErr) {
        mappedClasses = [...mappedClasses, ...missingRemoteClasses].sort(
          (a, b) => a.sort_order - b.sort_order
        );
      }
    }

    return {
      mode: "supabase",
      settings: {
        ...fallback.settings,
        ...((settingsRes.data as Partial<SchoolSettings>) || {}),
      },
      saas_payment_requests: (
        (saasReqRes.data as SaaSPaymentRequest[]) || []
      ).map((r) => ({
        ...r,
        amount_paid: Number(r.amount_paid),
      })),
      classes: mappedClasses,
      teachers: ((teachersRes.data as Teacher[]) || []).map((t) => ({
        ...t,
        monthly_base_salary: Number(t.monthly_base_salary),
      })),
      teacher_attendance: (teacherAttRes.data as TeacherAttendance[]) || [],
      teacher_salaries: ((salariesRes.data as TeacherSalary[]) || []).map((s) => ({
        ...s,
        present_days: Number(s.present_days),
        base_salary: Number(s.base_salary),
        deduction_amount: Number(s.deduction_amount),
        net_salary: Number(s.net_salary),
      })),
      buses: ((busesRes.data as Bus[]) || []).map((b) => ({
        ...b,
        driver_upi_id: b.driver_upi_id || `${b.driver_mobile}@upi`,
        driver_monthly_salary: Number(b.driver_monthly_salary || 15000),
      })),
      driver_attendance: (driverAttRes.data as DriverAttendance[]) || [],
      driver_salaries: ((driverSalRes.data as DriverSalary[]) || []).map((s) => ({
        ...s,
        present_days: Number(s.present_days),
        base_salary: Number(s.base_salary),
        deduction_amount: Number(s.deduction_amount),
        net_salary: Number(s.net_salary),
      })),
      support_staff: ((supportStaffRes.data as SupportStaff[]) || []).map((st) => ({
        ...st,
        monthly_base_salary: Number(st.monthly_base_salary || 12000),
      })),
      support_staff_attendance:
        (supportAttRes.data as SupportStaffAttendance[]) || [],
      support_staff_salaries: (
        (supportSalRes.data as SupportStaffSalary[]) || []
      ).map((s) => ({
        ...s,
        present_days: Number(s.present_days),
        base_salary: Number(s.base_salary),
        deduction_amount: Number(s.deduction_amount),
        net_salary: Number(s.net_salary),
      })),
      bus_locations: ((busLocRes.data as BusLocation[]) || []).map((l) => ({
        ...l,
        latitude: Number(l.latitude),
        longitude: Number(l.longitude),
        speed_kmh: Number(l.speed_kmh || 0),
      })),
      students: (studentsRes.data as Student[]) || [],
      student_attendance: (studentAttRes.data as StudentAttendance[]) || [],
      fee_payments: ((feesRes.data as FeePayment[]) || []).map((f) => ({
        ...f,
        amount_paid: Number(f.amount_paid),
      })),
      homework: (homeworkRes.data as Homework[]) || [],
      exams: (examsRes.data as Exam[]) || [],
      exam_marks: ((marksRes.data as ExamMark[]) || []).map((m) => ({
        ...m,
        total_marks: Number(m.total_marks),
        max_total_marks: Number(m.max_total_marks),
        percentage: Number(m.percentage),
      })),
      notices: (noticesRes.data as Notice[]) || [],
    };
  } catch (err) {
    console.error("Supabase read failed, falling back to local store:", err);
    return ensureLocalStore();
  }
}

export function getLocalMutator() {
  const store = ensureLocalStore();
  return {
    store,
    commit: () => persistLocalStore(store),
  };
}

let cachedReadyCheck: { ok: boolean; checkedAt: number } | null = null;

export async function getActiveSupabaseClient() {
  const sb = getSupabaseServerClient();
  if (!sb || !isSupabaseConfigured()) return null;
  const nowMs = Date.now();
  if (cachedReadyCheck && nowMs - cachedReadyCheck.checkedAt < 15000) {
    return cachedReadyCheck.ok ? sb : null;
  }
  try {
    const { error } = await sb.from("school_settings").select("id").limit(1);
    const ok = !error;
    cachedReadyCheck = { ok, checkedAt: nowMs };
    return ok ? sb : null;
  } catch {
    cachedReadyCheck = { ok: false, checkedAt: nowMs };
    return null;
  }
}

export async function checkDbHealth(): Promise<{
  ok: boolean;
  mode: "supabase" | "local-demo";
  latencyMs: number;
  message: string;
}> {
  const start = Date.now();
  const sb = getSupabaseServerClient();
  if (sb && isSupabaseConfigured()) {
    try {
      const rpcRes = await sb.rpc("ping_db");
      if (!rpcRes.error) {
        return {
          ok: true,
          mode: "supabase",
          latencyMs: Date.now() - start,
          message: "Supabase PostgreSQL SELECT 1 healthy",
        };
      }
      // Fallback lightweight select if ping_db RPC wasn't created yet
      const { error } = await sb.from("school_settings").select("id").limit(1);
      if (!error) {
        return {
          ok: true,
          mode: "supabase",
          latencyMs: Date.now() - start,
          message: "Supabase PostgreSQL query healthy",
        };
      }
      return {
        ok: false,
        mode: "supabase",
        latencyMs: Date.now() - start,
        message: error.message,
      };
    } catch (e) {
      return {
        ok: false,
        mode: "supabase",
        latencyMs: Date.now() - start,
        message: e instanceof Error ? e.message : "Supabase connection error",
      };
    }
  }

  ensureLocalStore();
  return {
    ok: true,
    mode: "local-demo",
    latencyMs: Date.now() - start,
    message: "Local persistent demo store active (configure .env.local for Supabase)",
  };
}
