export type UserRole =
  | "super_admin"
  | "school_admin"
  | "teacher"
  | "parent"
  | "driver"
  | "support_staff";

export interface AuthSession {
  role: UserRole;
  userId: string;
  schoolId: string;
  schoolSlug?: string;
  schoolName?: string;
  displayName: string;
  identifier: string; // email / adminId / mobile
  assignedClassName?: string;
  busId?: string;
  studentIds?: string[];
  activeStudentId?: string;
}

export interface SchoolSettings {
  id: string;
  slug: string;
  school_name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  logo_url: string;
  upi_id: string;
  upi_qr_url: string;
  campus_lat: number;
  campus_lng: number;
  geofence_radius_m: number;
  gate_qr_token: string;
  biometric_api_key?: string;
  school_start_time: string;
  academic_year: string;
  super_admin_email: string;
  super_admin_password: string;
  admin_id: string;
  admin_password: string;
  guide_video_admin: string;
  guide_video_teacher: string;
  guide_video_parent: string;
  guide_video_driver: string;
  saas_upi_id: string;
  saas_payee_name: string;
  plan_tier: PlanTier;
  plan_billing_cycle: "trial" | "complimentary" | "monthly" | "yearly";
  plan_amount: number;
  max_student_limit: number;
  plan_expiry_date: string;
  updated_at: string;
}

export type PlanTier =
  | "free_trial"
  | "complimentary"
  | "starter"
  | "growth"
  | "enterprise";

export type PaidPlanTier = "starter" | "growth" | "enterprise";

export interface SaaSPlanDefinition {
  tier: PaidPlanTier;
  name: string;
  studentRange: string;
  maxStudents: number;
  monthlyPrice: number;
  yearlyPrice: number;
  yearlySavings: number;
  popular?: boolean;
  features: string[];
}

export const SAAS_PLANS: SaaSPlanDefinition[] = [
  {
    tier: "starter",
    name: "Starter Plan",
    studentRange: "0–500 Students",
    maxStudents: 500,
    monthlyPrice: 2999,
    yearlyPrice: 29999,
    yearlySavings: 5989,
    features: [
      "Up to 500 Active Students",
      "All 6 Role Portals & PWA App",
      "Zero-Storage PDF Receipts & ID Cards",
      "Gate QR + 50m GPS Attendance",
    ],
  },
  {
    tier: "growth",
    name: "Growth Plan",
    studentRange: "500–1000 Students",
    maxStudents: 1000,
    monthlyPrice: 3999,
    yearlyPrice: 39999,
    yearlySavings: 7989,
    popular: true,
    features: [
      "Up to 1,000 Active Students",
      "Live OpenStreetMap Bus Tracking",
      "Automated Payroll (Teachers + Drivers + Support)",
      "Bulk CSV Onboarding & UDISE+ Exports",
    ],
  },
  {
    tier: "enterprise",
    name: "Enterprise Plan",
    studentRange: "1000–2000+ Students",
    maxStudents: 2500,
    monthlyPrice: 4999,
    yearlyPrice: 49999,
    yearlySavings: 9989,
    features: [
      "2,000+ Active Students Capacity",
      "Priority Onboarding & Custom Branding",
      "Bulk 500+ Photo Auto-Matcher",
      "Full Recovery Vault & Multi-Session Promotion",
    ],
  },
];

export interface SaaSPaymentRequest {
  id: string;
  receipt_no: string;
  school_name: string;
  requested_tier: PaidPlanTier;
  billing_cycle: "monthly" | "yearly";
  amount_paid: number;
  max_student_limit: number;
  utr_number: string;
  status: "Pending" | "Approved" | "Rejected";
  submitted_by: string;
  approved_at: string | null;
  created_at: string;
}

export interface SchoolClass {
  id: string;
  school_id?: string;
  name: string;
  sort_order: number;
  monthly_tuition_fee: number;
  subjects: string[];
  is_deleted: boolean;
  created_at: string;
}

export interface Teacher {
  id: string;
  school_id?: string;
  employee_code: string;
  full_name: string;
  mobile: string;
  upi_id: string;
  assigned_class_id: string | null;
  assigned_class_name: string;
  monthly_base_salary: number;
  pin: string;
  subject_specialty: string;
  biometric_device_id?: string;
  photo_base64?: string;
  is_deleted: boolean;
  created_at: string;
}

export type TeacherAttendanceStatus =
  | "Present"
  | "Late"
  | "Absent"
  | "Half-Day"
  | "Leave";

export interface TeacherAttendance {
  id: string;
  teacher_id: string;
  attendance_date: string;
  status: TeacherAttendanceStatus;
  check_in_time: string;
  check_out_time: string;
  check_in_lat: number | null;
  check_in_lng: number | null;
  distance_meters: number | null;
  method: "QR" | "GPS" | "Manual" | "Biometric";
  remarks: string;
  created_at: string;
}

export interface TeacherSalary {
  id: string;
  teacher_id: string;
  month_year: string;
  working_days: number;
  present_days: number;
  half_days: number;
  absent_days: number;
  leave_days: number;
  base_salary: number;
  deduction_amount: number;
  net_salary: number;
  payment_status: "Pending" | "Paid";
  payment_mode: string;
  utr_reference: string;
  paid_at: string | null;
  teacher_confirmed: boolean;
  confirmed_at: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface Bus {
  id: string;
  bus_number: string;
  route_name: string;
  stops: string[];
  driver_name: string;
  driver_mobile: string;
  driver_upi_id: string;
  driver_monthly_salary: number;
  driver_pin: string;
  driver_photo_base64?: string;
  is_trip_active: boolean;
  is_deleted: boolean;
  created_at: string;
}

export interface DriverAttendance {
  id: string;
  bus_id: string;
  attendance_date: string;
  status: TeacherAttendanceStatus;
  check_in_time: string;
  check_out_time: string;
  check_in_lat: number | null;
  check_in_lng: number | null;
  distance_meters: number | null;
  method: "TripStart" | "QR" | "GPS" | "Manual" | "Biometric";
  remarks: string;
  created_at: string;
}

export interface DriverSalary {
  id: string;
  bus_id: string;
  month_year: string;
  working_days: number;
  present_days: number;
  half_days: number;
  absent_days: number;
  leave_days: number;
  base_salary: number;
  deduction_amount: number;
  net_salary: number;
  payment_status: "Pending" | "Paid";
  payment_mode: string;
  utr_reference: string;
  paid_at: string | null;
  driver_confirmed: boolean;
  confirmed_at: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface BusLocation {
  id: string;
  bus_id: string;
  latitude: number;
  longitude: number;
  speed_kmh: number;
  trip_status: "Active" | "Completed" | "Idle";
  updated_at: string;
}

export interface Student {
  id: string;
  admission_id: string;
  student_name: string;
  class_id: string | null;
  class_name: string;
  section: string;
  roll_number: number;
  father_name: string;
  mother_name: string;
  mobile: string;
  dob: string;
  gender: "Male" | "Female" | "Other";
  category: "General" | "OBC" | "SC" | "ST" | "EWS";
  aadhaar_last4: string;
  address: string;
  bus_id: string | null;
  blood_group: string;
  biometric_device_id?: string;
  photo_base64?: string;
  admission_date: string;
  is_deleted: boolean;
  created_at: string;
}

export interface StudentAttendance {
  id: string;
  student_id: string;
  class_name: string;
  attendance_date: string;
  status: "Present" | "Absent";
  marked_by_teacher_id: string | null;
  created_at: string;
}

export interface FeePayment {
  id: string;
  receipt_no: string;
  student_id: string;
  months_paid: string[];
  amount_paid: number;
  payment_mode: "Cash" | "UPI" | "Online-UTR";
  utr_number: string;
  verification_status: "Approved" | "Pending" | "Rejected";
  collected_by: string;
  remarks: string;
  payment_date: string;
  is_deleted: boolean;
  created_at: string;
}

export interface Homework {
  id: string;
  class_name: string;
  subject: string;
  title: string;
  instructions: string;
  attachment_base64: string;
  teacher_id: string | null;
  teacher_name: string;
  homework_date: string;
  is_deleted: boolean;
  created_at: string;
}

export interface Exam {
  id: string;
  exam_name: string;
  academic_year: string;
  max_marks_per_subject: number;
  is_published: boolean;
  is_deleted: boolean;
  created_at: string;
}

export interface ExamMark {
  id: string;
  exam_id: string;
  student_id: string;
  class_name: string;
  subject_marks: Record<string, number>;
  total_marks: number;
  max_total_marks: number;
  percentage: number;
  grade: string;
  remarks: string;
  entered_by_teacher_id: string | null;
  updated_at: string;
}

export interface Notice {
  id: string;
  title: string;
  content: string;
  priority: "Urgent" | "Important" | "Normal";
  target_audience: "All" | "Teachers" | "Parents";
  published_by: string;
  is_deleted: boolean;
  created_at: string;
}

export interface SchoolSummary {
  id: string;
  slug: string;
  school_name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  logo_url: string;
  upi_id: string;
  upi_qr_url: string;
  campus_lat: number;
  campus_lng: number;
  geofence_radius_m: number;
  admin_id: string;
  plan_tier: PlanTier;
  plan_billing_cycle: "trial" | "complimentary" | "monthly" | "yearly";
  plan_amount: number;
  max_student_limit: number;
  plan_expiry_date: string;
  student_count: number;
  teacher_count: number;
  bus_count: number;
  settings: SchoolSettings;
}

export interface SchoolDatabaseSnapshot {
  mode: "supabase" | "local-demo";
  activeSchoolId?: string;
  multiTenantReady?: boolean;
  schools?: SchoolSummary[];
  settings: SchoolSettings;
  saas_payment_requests: SaaSPaymentRequest[];
  classes: SchoolClass[];
  teachers: Teacher[];
  teacher_attendance: TeacherAttendance[];
  teacher_salaries: TeacherSalary[];
  buses: Bus[];
  driver_attendance: DriverAttendance[];
  driver_salaries: DriverSalary[];
  support_staff: SupportStaff[];
  support_staff_attendance: SupportStaffAttendance[];
  support_staff_salaries: SupportStaffSalary[];
  bus_locations: BusLocation[];
  students: Student[];
  student_attendance: StudentAttendance[];
  fee_payments: FeePayment[];
  homework: Homework[];
  exams: Exam[];
  exam_marks: ExamMark[];
  notices: Notice[];
}

export interface SupportStaff {
  id: string;
  employee_code: string;
  full_name: string;
  designation: string;
  mobile: string;
  upi_id: string;
  monthly_base_salary: number;
  has_smartphone: boolean;
  pin: string;
  biometric_device_id?: string;
  photo_base64?: string;
  is_deleted: boolean;
  created_at: string;
}

export interface SupportStaffAttendance {
  id: string;
  staff_id: string;
  attendance_date: string;
  status: TeacherAttendanceStatus;
  check_in_time: string;
  check_out_time: string;
  check_in_lat: number | null;
  check_in_lng: number | null;
  distance_meters: number | null;
  method: "QR" | "GPS" | "Manual" | "Biometric";
  remarks: string;
  created_at: string;
}

export interface SupportStaffSalary {
  id: string;
  staff_id: string;
  month_year: string;
  working_days: number;
  present_days: number;
  half_days: number;
  absent_days: number;
  leave_days: number;
  base_salary: number;
  deduction_amount: number;
  net_salary: number;
  payment_status: "Pending" | "Paid";
  payment_mode: string;
  utr_reference: string;
  paid_at: string | null;
  staff_confirmed: boolean;
  confirmed_at: string | null;
  is_deleted: boolean;
  created_at: string;
}

export const CLASS_PROMOTION_LADDER = [
  "Nursery",
  "LKG",
  "UKG",
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "Graduated / Alumni",
] as const;

export const SENIOR_SECONDARY_STREAM_CLASSES = [
  "Class 11 (Science)",
  "Class 11 (Commerce)",
  "Class 11 (Arts)",
  "Class 12 (Science)",
  "Class 12 (Commerce)",
  "Class 12 (Arts)",
] as const;

export const ALL_STANDARD_CLASSES = [
  "Nursery",
  "LKG",
  "UKG",
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 11 (Science)",
  "Class 11 (Commerce)",
  "Class 11 (Arts)",
  "Class 12",
  "Class 12 (Science)",
  "Class 12 (Commerce)",
  "Class 12 (Arts)",
] as const;

export function getClassSortRank(className: string): number {
  const lower = className.trim().toLowerCase();
  const ladder = CLASS_PROMOTION_LADDER as readonly string[];
  const directIdx = ladder.findIndex((c) => c.toLowerCase() === lower);
  if (directIdx >= 0) return directIdx * 10;
  if (lower.startsWith("class 11")) return 13 * 10 + 1;
  if (lower.startsWith("class 12")) return 14 * 10 + 1;
  return 999;
}

export function getPromotedClassName(currentClass: string): string {
  const trimmed = currentClass.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "class 11 (science)") return "Class 12 (Science)";
  if (lower === "class 11 (commerce)") return "Class 12 (Commerce)";
  if (lower === "class 11 (arts)") return "Class 12 (Arts)";
  if (lower.startsWith("class 12")) return "Graduated / Alumni";
  const ladder = CLASS_PROMOTION_LADDER as readonly string[];
  const idx = ladder.findIndex((c) => c.toLowerCase() === lower);
  if (idx >= 0 && idx < ladder.length - 1) {
    return ladder[idx + 1];
  }
  return trimmed;
}

export const ACADEMIC_MONTHS = [
  "Apr 2026",
  "May 2026",
  "Jun 2026",
  "Jul 2026",
  "Aug 2026",
  "Sep 2026",
  "Oct 2026",
  "Nov 2026",
  "Dec 2026",
  "Jan 2027",
  "Feb 2027",
  "Mar 2027",
] as const;
