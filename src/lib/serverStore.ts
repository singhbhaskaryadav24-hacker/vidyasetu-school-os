import fs from "fs";
import path from "path";
import { SupabaseClient } from "@supabase/supabase-js";
import {
  buildDefaultClassesForSchool,
  createInitialSeedSnapshot,
  DEFAULT_SCHOOL_ID,
} from "./seedData";
import {
  getSupabaseServerClient,
  getSupabaseTenantServerClient,
  isSupabaseConfigured,
} from "./supabase";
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
  SchoolSummary,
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
const LEGACY_DATA_FILE = path.join(DATA_DIR, "school-db.json");
const MULTI_DATA_FILE = path.join(DATA_DIR, "schools-db.json");

interface LocalMultiStore {
  tenants: Record<string, SchoolDatabaseSnapshot>;
}

let memoryMultiStore: LocalMultiStore | null = null;
const syncedSeniorClassesForSchool = new Set<string>();
let cachedMultiTenantCheck: { ready: boolean; checkedAt: number } | null = null;

export function slugifySchoolName(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || `school-${Date.now()}`;
}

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

function normalizeTenantSnapshot(
  parsed: Partial<SchoolDatabaseSnapshot>,
  schoolId: string
): SchoolDatabaseSnapshot {
  const seedFallback = createInitialSeedSnapshot();
  const settings: SchoolSettings = {
    ...seedFallback.settings,
    ...(parsed.settings || {}),
    id: parsed.settings?.id || schoolId,
    slug:
      parsed.settings?.slug ||
      slugifySchoolName(parsed.settings?.school_name || "vidyasetu-public-academy"),
  };

  const defaultClasses = buildDefaultClassesForSchool(settings.id);
  const existingClasses = Array.isArray(parsed.classes) ? parsed.classes : [];
  const missingClasses = getMissingDefaultClasses(existingClasses, defaultClasses);
  const classes =
    missingClasses.length > 0
      ? [...existingClasses, ...missingClasses].sort(
          (a, b) => a.sort_order - b.sort_order
        )
      : existingClasses;

  return {
    mode: "local-demo",
    activeSchoolId: settings.id,
    multiTenantReady: true,
    settings,
    saas_payment_requests: Array.isArray(parsed.saas_payment_requests)
      ? parsed.saas_payment_requests
      : [],
    classes,
    teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
    teacher_attendance: Array.isArray(parsed.teacher_attendance)
      ? parsed.teacher_attendance
      : [],
    teacher_salaries: Array.isArray(parsed.teacher_salaries)
      ? parsed.teacher_salaries
      : [],
    buses: Array.isArray(parsed.buses) ? parsed.buses : [],
    driver_attendance: Array.isArray(parsed.driver_attendance)
      ? parsed.driver_attendance
      : [],
    driver_salaries: Array.isArray(parsed.driver_salaries)
      ? parsed.driver_salaries
      : [],
    support_staff: Array.isArray(parsed.support_staff)
      ? parsed.support_staff
      : [],
    support_staff_attendance: Array.isArray(parsed.support_staff_attendance)
      ? parsed.support_staff_attendance
      : [],
    support_staff_salaries: Array.isArray(parsed.support_staff_salaries)
      ? parsed.support_staff_salaries
      : [],
    bus_locations: Array.isArray(parsed.bus_locations)
      ? parsed.bus_locations
      : [],
    students: Array.isArray(parsed.students) ? parsed.students : [],
    student_attendance: Array.isArray(parsed.student_attendance)
      ? parsed.student_attendance
      : [],
    fee_payments: Array.isArray(parsed.fee_payments)
      ? parsed.fee_payments
      : [],
    homework: Array.isArray(parsed.homework) ? parsed.homework : [],
    exams: Array.isArray(parsed.exams) ? parsed.exams : [],
    exam_marks: Array.isArray(parsed.exam_marks) ? parsed.exam_marks : [],
    notices: Array.isArray(parsed.notices) ? parsed.notices : [],
  };
}

function persistLocalMultiStore(store: LocalMultiStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(MULTI_DATA_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed persisting local multi-school store:", err);
  }
}

export function ensureLocalMultiStore(): LocalMultiStore {
  if (memoryMultiStore) return memoryMultiStore;

  try {
    if (fs.existsSync(MULTI_DATA_FILE)) {
      const raw = fs.readFileSync(MULTI_DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw) as LocalMultiStore;
      if (parsed && parsed.tenants && Object.keys(parsed.tenants).length > 0) {
        const normalized: Record<string, SchoolDatabaseSnapshot> = {};
        for (const [sid, snap] of Object.entries(parsed.tenants)) {
          normalized[sid] = normalizeTenantSnapshot(snap, sid);
        }
        memoryMultiStore = { tenants: normalized };
        return memoryMultiStore;
      }
    }

    // Migrate legacy single-school local file if present
    if (fs.existsSync(LEGACY_DATA_FILE)) {
      const raw = fs.readFileSync(LEGACY_DATA_FILE, "utf-8");
      const legacy = JSON.parse(raw) as Partial<SchoolDatabaseSnapshot>;
      const sid = legacy.settings?.id || DEFAULT_SCHOOL_ID;
      memoryMultiStore = {
        tenants: {
          [sid]: normalizeTenantSnapshot(legacy, sid),
        },
      };
      persistLocalMultiStore(memoryMultiStore);
      return memoryMultiStore;
    }
  } catch (err) {
    console.error("Failed reading local store, initializing seed:", err);
  }

  const seed = createInitialSeedSnapshot();
  memoryMultiStore = {
    tenants: {
      [seed.settings.id]: seed,
    },
  };
  persistLocalMultiStore(memoryMultiStore);
  return memoryMultiStore;
}

export function getLocalMutator(schoolId = DEFAULT_SCHOOL_ID) {
  const multi = ensureLocalMultiStore();
  if (!multi.tenants[schoolId]) {
    const first = Object.values(multi.tenants)[0] || createInitialSeedSnapshot();
    multi.tenants[schoolId] = first;
  }
  const store = multi.tenants[schoolId];
  return {
    store,
    multi,
    commit: () => persistLocalMultiStore(multi),
  };
}

export async function isMultiTenantSchemaReady(
  sb: SupabaseClient
): Promise<boolean> {
  const nowMs = Date.now();
  if (
    cachedMultiTenantCheck &&
    nowMs - cachedMultiTenantCheck.checkedAt < 60000
  ) {
    return cachedMultiTenantCheck.ready;
  }
  try {
    const [settingsColRes, studentsColRes] = await Promise.all([
      sb.from("school_settings").select("id,slug").limit(1),
      sb.from("students").select("id,school_id").limit(1),
    ]);
    const ready = !settingsColRes.error && !studentsColRes.error;
    cachedMultiTenantCheck = { ready, checkedAt: nowMs };
    return ready;
  } catch {
    cachedMultiTenantCheck = { ready: false, checkedAt: nowMs };
    return false;
  }
}

export function invalidateMultiTenantSchemaCache() {
  cachedMultiTenantCheck = null;
}

export function sanitizeSettings(settings: SchoolSettings): SchoolSettings {
  return {
    ...settings,
    super_admin_password: "••••••••",
    admin_password: "••••••••",
  };
}

function emptySnapshotForSchool(
  mode: "supabase" | "local-demo",
  settings: SchoolSettings,
  multiTenantReady: boolean
): SchoolDatabaseSnapshot {
  return {
    mode,
    activeSchoolId: settings.id,
    multiTenantReady,
    settings: sanitizeSettings(settings),
    saas_payment_requests: [],
    classes: [],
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
    exams: [],
    exam_marks: [],
    notices: [],
  };
}

export interface GetSnapshotOptions {
  schoolId?: string;
  schoolSlug?: string;
  authenticated?: boolean;
  includeSchools?: boolean;
  includeSecrets?: boolean;
}

function buildSettingsRow(raw: Partial<SchoolSettings>): SchoolSettings {
  const fallback = createInitialSeedSnapshot().settings;
  return {
    ...fallback,
    ...raw,
    slug:
      raw.slug ||
      slugifySchoolName(raw.school_name || fallback.school_name),
  };
}

export async function getAllSchoolSettings(
  sb: SupabaseClient | null
): Promise<SchoolSettings[]> {
  if (!sb) {
    const multi = ensureLocalMultiStore();
    return Object.values(multi.tenants).map((t) => t.settings);
  }
  const { data, error } = await sb
    .from("school_settings")
    .select("*")
    .order("updated_at", { ascending: true });
  if (error || !data || data.length === 0) {
    return [createInitialSeedSnapshot().settings];
  }
  return (data as Partial<SchoolSettings>[]).map(buildSettingsRow);
}

function getLocalSnapshot(options: GetSnapshotOptions = {}): SchoolDatabaseSnapshot {
  const {
    schoolId,
    schoolSlug,
    authenticated = true,
    includeSchools = false,
    includeSecrets = true,
  } = options;
  const multi = ensureLocalMultiStore();
  const allTenants = Object.values(multi.tenants);
  const matched =
    (schoolId && multi.tenants[schoolId]) ||
    (schoolSlug &&
      allTenants.find(
        (t) =>
          t.settings.slug?.toLowerCase() === schoolSlug.trim().toLowerCase()
      )) ||
    multi.tenants[DEFAULT_SCHOOL_ID] ||
    allTenants[0];

  if (!authenticated) {
    return emptySnapshotForSchool("local-demo", matched.settings, true);
  }

  const base: SchoolDatabaseSnapshot = {
    ...matched,
    mode: "local-demo",
    activeSchoolId: matched.settings.id,
    multiTenantReady: true,
    settings: includeSecrets
      ? matched.settings
      : sanitizeSettings(matched.settings),
  };

  if (includeSchools) {
    base.schools = allTenants.map((t) => ({
      id: t.settings.id,
      slug: t.settings.slug,
      school_name: t.settings.school_name,
      tagline: t.settings.tagline,
      address: t.settings.address,
      phone: t.settings.phone,
      email: t.settings.email,
      logo_url: t.settings.logo_url,
      upi_id: t.settings.upi_id,
      upi_qr_url: t.settings.upi_qr_url,
      campus_lat: Number(t.settings.campus_lat),
      campus_lng: Number(t.settings.campus_lng),
      geofence_radius_m: Number(t.settings.geofence_radius_m),
      admin_id: t.settings.admin_id,
      plan_tier: t.settings.plan_tier,
      plan_billing_cycle: t.settings.plan_billing_cycle,
      plan_amount: Number(t.settings.plan_amount),
      max_student_limit: Number(t.settings.max_student_limit),
      plan_expiry_date: t.settings.plan_expiry_date,
      student_count: t.students.filter((s) => !s.is_deleted).length,
      teacher_count: t.teachers.filter((tr) => !tr.is_deleted).length,
      bus_count: t.buses.filter((b) => !b.is_deleted).length,
      settings: sanitizeSettings(t.settings),
    }));
  }
  return base;
}

export async function getSnapshot(
  options: GetSnapshotOptions = {}
): Promise<SchoolDatabaseSnapshot> {
  const {
    schoolId,
    schoolSlug,
    authenticated = true,
    includeSchools = false,
    includeSecrets = true,
  } = options;

  const sb = getSupabaseServerClient();
  if (!sb || !isSupabaseConfigured()) {
    return getLocalSnapshot(options);
  }

  try {
    const multiTenantReady = await isMultiTenantSchemaReady(sb);
    const { data: settingsListRaw, error: settingsListErr } = await sb
      .from("school_settings")
      .select("*");

    if (settingsListErr) {
      throw new Error(settingsListErr.message);
    }

    const allSettings = ((settingsListRaw as Partial<SchoolSettings>[]) || []).map(
      buildSettingsRow
    );
    const fallbackSettings = createInitialSeedSnapshot().settings;
    const targetSettings =
      (schoolId && allSettings.find((s) => s.id === schoolId)) ||
      (schoolSlug &&
        allSettings.find(
          (s) => s.slug.toLowerCase() === schoolSlug.trim().toLowerCase()
        )) ||
      allSettings.find((s) => s.id === DEFAULT_SCHOOL_ID) ||
      allSettings[0] ||
      fallbackSettings;

    if (!authenticated) {
      return emptySnapshotForSchool(
        "supabase",
        targetSettings,
        multiTenantReady
      );
    }

    const resolvedSchoolId = targetSettings.id;
    const tenantSb = multiTenantReady
      ? getSupabaseTenantServerClient(resolvedSchoolId) || sb
      : sb;

    const q = <T extends ReturnType<typeof tenantSb.from>>(
      table: string
    ) => {
      const builder = tenantSb.from(table).select("*");
      return multiTenantReady ? builder.eq("school_id", resolvedSchoolId) : builder;
    };

    const [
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
      q("saas_payment_requests").order("created_at", { ascending: false }),
      q("classes").order("sort_order", { ascending: true }),
      q("teachers").order("created_at", { ascending: true }),
      q("teacher_attendance").order("attendance_date", { ascending: false }),
      q("teacher_salaries").order("month_year", { ascending: false }),
      q("buses").order("created_at", { ascending: true }),
      q("driver_attendance").order("attendance_date", { ascending: false }),
      q("driver_salaries").order("month_year", { ascending: false }),
      q("support_staff").order("created_at", { ascending: true }),
      q("support_staff_attendance").order("attendance_date", { ascending: false }),
      q("support_staff_salaries").order("month_year", { ascending: false }),
      q("bus_locations"),
      q("students").order("admission_id", { ascending: true }),
      q("student_attendance").order("attendance_date", { ascending: false }),
      q("fee_payments").order("created_at", { ascending: false }),
      q("homework").order("created_at", { ascending: false }),
      q("exams").order("created_at", { ascending: true }),
      q("exam_marks"),
      q("notices").order("created_at", { ascending: false }),
    ]);

    if (classesRes.error) {
      throw new Error(classesRes.error.message);
    }

    let mappedClasses = ((classesRes.data as SchoolClass[]) || []).map((c) => ({
      ...c,
      monthly_tuition_fee: Number(c.monthly_tuition_fee),
    }));

    const defaultClasses = buildDefaultClassesForSchool(resolvedSchoolId);
    const missingRemoteClasses = getMissingDefaultClasses(
      mappedClasses,
      defaultClasses
    );
    if (
      missingRemoteClasses.length > 0 &&
      !syncedSeniorClassesForSchool.has(resolvedSchoolId)
    ) {
      syncedSeniorClassesForSchool.add(resolvedSchoolId);
      const rowsToUpsert = multiTenantReady
        ? missingRemoteClasses.map((c) => ({ ...c, school_id: resolvedSchoolId }))
        : missingRemoteClasses.map((c) => {
            const copy = { ...c };
            delete copy.school_id;
            return copy;
          });
      const conflictCols = multiTenantReady ? "school_id,name" : "name";
      const { error: upsertErr } = await tenantSb
        .from("classes")
        .upsert(rowsToUpsert, { onConflict: conflictCols });
      if (!upsertErr) {
        mappedClasses = [...mappedClasses, ...rowsToUpsert].sort(
          (a, b) => a.sort_order - b.sort_order
        );
      }
    }

    let schoolsSummary: SchoolSummary[] | undefined;
    if (includeSchools) {
      if (multiTenantReady) {
        const [allStudRes, allTchRes, allBusRes] = await Promise.all([
          sb.from("students").select("school_id,is_deleted"),
          sb.from("teachers").select("school_id,is_deleted"),
          sb.from("buses").select("school_id,is_deleted"),
        ]);
        const studRows = (allStudRes.data as Array<{ school_id: string; is_deleted: boolean }>) || [];
        const tchRows = (allTchRes.data as Array<{ school_id: string; is_deleted: boolean }>) || [];
        const busRows = (allBusRes.data as Array<{ school_id: string; is_deleted: boolean }>) || [];

        schoolsSummary = allSettings.map((s) => ({
          id: s.id,
          slug: s.slug,
          school_name: s.school_name,
          tagline: s.tagline,
          address: s.address,
          phone: s.phone,
          email: s.email,
          logo_url: s.logo_url,
          upi_id: s.upi_id,
          upi_qr_url: s.upi_qr_url,
          campus_lat: Number(s.campus_lat),
          campus_lng: Number(s.campus_lng),
          geofence_radius_m: Number(s.geofence_radius_m),
          admin_id: s.admin_id,
          plan_tier: s.plan_tier,
          plan_billing_cycle: s.plan_billing_cycle,
          plan_amount: Number(s.plan_amount),
          max_student_limit: Number(s.max_student_limit),
          plan_expiry_date: s.plan_expiry_date,
          student_count: studRows.filter((r) => r.school_id === s.id && !r.is_deleted).length,
          teacher_count: tchRows.filter((r) => r.school_id === s.id && !r.is_deleted).length,
          bus_count: busRows.filter((r) => r.school_id === s.id && !r.is_deleted).length,
          settings: sanitizeSettings(s),
        }));
      } else {
        const s = targetSettings;
        schoolsSummary = [
          {
            id: s.id,
            slug: s.slug,
            school_name: s.school_name,
            tagline: s.tagline,
            address: s.address,
            phone: s.phone,
            email: s.email,
            logo_url: s.logo_url,
            upi_id: s.upi_id,
            upi_qr_url: s.upi_qr_url,
            campus_lat: Number(s.campus_lat),
            campus_lng: Number(s.campus_lng),
            geofence_radius_m: Number(s.geofence_radius_m),
            admin_id: s.admin_id,
            plan_tier: s.plan_tier,
            plan_billing_cycle: s.plan_billing_cycle,
            plan_amount: Number(s.plan_amount),
            max_student_limit: Number(s.max_student_limit),
            plan_expiry_date: s.plan_expiry_date,
            student_count: ((studentsRes.data as Student[]) || []).filter((r) => !r.is_deleted).length,
            teacher_count: ((teachersRes.data as Teacher[]) || []).filter((r) => !r.is_deleted).length,
            bus_count: ((busesRes.data as Bus[]) || []).filter((r) => !r.is_deleted).length,
            settings: sanitizeSettings(s),
          },
        ];
      }
    }

    return {
      mode: "supabase",
      activeSchoolId: resolvedSchoolId,
      multiTenantReady,
      schools: schoolsSummary,
      settings: includeSecrets ? targetSettings : sanitizeSettings(targetSettings),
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
    return getLocalSnapshot(options);
  }
}

let cachedReadyCheck: { ok: boolean; checkedAt: number } | null = null;

export async function getActiveSupabaseClient(schoolId?: string) {
  const sb = getSupabaseServerClient();
  if (!sb || !isSupabaseConfigured()) return null;
  const nowMs = Date.now();
  if (cachedReadyCheck && nowMs - cachedReadyCheck.checkedAt < 15000) {
    if (!cachedReadyCheck.ok) return null;
    if (!schoolId) return sb;
    const mt = await isMultiTenantSchemaReady(sb);
    return mt ? getSupabaseTenantServerClient(schoolId) || sb : sb;
  }
  try {
    const { error } = await sb.from("school_settings").select("id").limit(1);
    const ok = !error;
    cachedReadyCheck = { ok, checkedAt: nowMs };
    if (!ok) return null;
    if (!schoolId) return sb;
    const mt = await isMultiTenantSchemaReady(sb);
    return mt ? getSupabaseTenantServerClient(schoolId) || sb : sb;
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

  ensureLocalMultiStore();
  return {
    ok: true,
    mode: "local-demo",
    latencyMs: Date.now() - start,
    message: "Local persistent demo store active (configure .env.local for Supabase)",
  };
}
