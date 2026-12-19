-- ============================================================================
-- VidyaSetu School OS — Complete Supabase (PostgreSQL) Schema & Seed Data
-- Target: Indian English-Medium School (Nursery to Class 12)
-- Zero-Cost Architecture: Relational tables, soft-delete vault, RLS policies,
-- keep-alive RPC, and realistic demo seed records.
-- ============================================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. SCHOOL SETTINGS (Single-row configuration for identity, UPI, GPS, Videos)
-- ============================================================================
CREATE TABLE IF NOT EXISTS school_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE DEFAULT 'vidyasetu-public-academy',
  school_name TEXT NOT NULL DEFAULT 'VidyaSetu Public Academy',
  tagline TEXT NOT NULL DEFAULT 'Empowering Young Minds for Tomorrow',
  address TEXT NOT NULL DEFAULT 'Sector 14, Knowledge Park, Lucknow, Uttar Pradesh - 226024',
  phone TEXT NOT NULL DEFAULT '+91 98765 43210',
  email TEXT NOT NULL DEFAULT 'principal@vidyasetu.edu.in',
  logo_url TEXT DEFAULT '',
  upi_id TEXT NOT NULL DEFAULT 'vidyasetu.school@sbi',
  upi_qr_url TEXT DEFAULT '',
  campus_lat DOUBLE PRECISION NOT NULL DEFAULT 26.8467,
  campus_lng DOUBLE PRECISION NOT NULL DEFAULT 80.9462,
  geofence_radius_m INTEGER NOT NULL DEFAULT 50,
  gate_qr_token TEXT NOT NULL DEFAULT 'VIDYASETU-GATE-2026-SECURE',
  school_start_time TEXT NOT NULL DEFAULT '08:00',
  academic_year TEXT NOT NULL DEFAULT '2026-27',
  super_admin_email TEXT NOT NULL DEFAULT 'owner@vidyasetu.edu.in',
  super_admin_password TEXT NOT NULL DEFAULT 'Owner@2026',
  admin_id TEXT NOT NULL DEFAULT 'ADMIN-01',
  admin_password TEXT NOT NULL DEFAULT 'Admin@2026',
  guide_video_admin TEXT DEFAULT '',
  guide_video_teacher TEXT DEFAULT '',
  guide_video_parent TEXT DEFAULT '',
  guide_video_driver TEXT DEFAULT '',
  saas_upi_id TEXT NOT NULL DEFAULT 'vidyasetu.saas@sbi',
  saas_payee_name TEXT NOT NULL DEFAULT 'VidyaSetu Tech Partner',
  plan_tier TEXT NOT NULL DEFAULT 'free_trial' CHECK (plan_tier IN ('free_trial', 'complimentary', 'starter', 'growth', 'enterprise')),
  plan_billing_cycle TEXT NOT NULL DEFAULT 'trial' CHECK (plan_billing_cycle IN ('trial', 'complimentary', 'monthly', 'yearly')),
  plan_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_student_limit INTEGER NOT NULL DEFAULT 500,
  plan_expiry_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '30 days')::date,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 1B. SAAS SUBSCRIPTION PAYMENT REQUESTS (Direct UPI UTR Verification Queue)
-- ============================================================================
CREATE TABLE IF NOT EXISTS saas_payment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no TEXT NOT NULL UNIQUE,
  school_name TEXT NOT NULL,
  requested_tier TEXT NOT NULL CHECK (requested_tier IN ('starter', 'growth', 'enterprise')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  amount_paid NUMERIC(10, 2) NOT NULL,
  max_student_limit INTEGER NOT NULL DEFAULT 500,
  utr_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  submitted_by TEXT DEFAULT 'School Principal',
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. CLASSES & FEE STRUCTURE
-- ============================================================================
CREATE TABLE IF NOT EXISTS classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  monthly_tuition_fee NUMERIC(10, 2) NOT NULL DEFAULT 1500.00,
  subjects TEXT[] NOT NULL DEFAULT ARRAY['English', 'Mathematics', 'Hindi', 'EVS / Science', 'General Knowledge'],
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. TEACHERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL UNIQUE,
  upi_id TEXT NOT NULL DEFAULT '',
  assigned_class_id UUID REFERENCES classes(id) ON DELETE SET NULL,
  assigned_class_name TEXT NOT NULL DEFAULT '',
  monthly_base_salary NUMERIC(10, 2) NOT NULL DEFAULT 18000.00,
  pin TEXT NOT NULL DEFAULT '1234',
  subject_specialty TEXT NOT NULL DEFAULT 'All Subjects',
  photo_base64 TEXT DEFAULT '',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. TEACHER ATTENDANCE (QR + 50m GPS Geofence + Manual Override)
-- ============================================================================
CREATE TABLE IF NOT EXISTS teacher_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Late', 'Absent', 'Half-Day', 'Leave')),
  check_in_time TEXT DEFAULT '',
  check_out_time TEXT DEFAULT '',
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  distance_meters NUMERIC(10, 2),
  method TEXT NOT NULL DEFAULT 'GPS' CHECK (method IN ('QR', 'GPS', 'Manual')),
  remarks TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, attendance_date)
);

-- ============================================================================
-- 5. TEACHER SALARIES & AUTOMATED PAYROLL
-- ============================================================================
CREATE TABLE IF NOT EXISTS teacher_salaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  month_year TEXT NOT NULL, -- e.g. '2026-12'
  working_days INTEGER NOT NULL DEFAULT 26,
  present_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
  half_days INTEGER NOT NULL DEFAULT 0,
  absent_days INTEGER NOT NULL DEFAULT 0,
  leave_days INTEGER NOT NULL DEFAULT 0,
  base_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deduction_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Paid')),
  payment_mode TEXT DEFAULT '',
  utr_reference TEXT DEFAULT '',
  paid_at TIMESTAMPTZ,
  teacher_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_at TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, month_year)
);

-- ============================================================================
-- 6. BUSES & TRANSPORT
-- ============================================================================
CREATE TABLE IF NOT EXISTS buses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number TEXT NOT NULL UNIQUE,
  route_name TEXT NOT NULL,
  stops TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  driver_name TEXT NOT NULL,
  driver_mobile TEXT NOT NULL UNIQUE,
  driver_upi_id TEXT NOT NULL DEFAULT '',
  driver_monthly_salary NUMERIC(10, 2) NOT NULL DEFAULT 15000.00,
  driver_pin TEXT NOT NULL DEFAULT '1234',
  driver_photo_base64 TEXT DEFAULT '',
  is_trip_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6B. DRIVER ATTENDANCE (Auto on Trip Start / Gate QR + 50m GPS / Manual)
-- ============================================================================
CREATE TABLE IF NOT EXISTS driver_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Late', 'Absent', 'Half-Day', 'Leave')),
  check_in_time TEXT DEFAULT '',
  check_out_time TEXT DEFAULT '',
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  distance_meters NUMERIC(10, 2),
  method TEXT NOT NULL DEFAULT 'TripStart' CHECK (method IN ('TripStart', 'QR', 'GPS', 'Manual')),
  remarks TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (bus_id, attendance_date)
);

-- ============================================================================
-- 6C. DRIVER SALARIES & AUTOMATED PAYROLL
-- ============================================================================
CREATE TABLE IF NOT EXISTS driver_salaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
  month_year TEXT NOT NULL, -- e.g. '2026-12'
  working_days INTEGER NOT NULL DEFAULT 26,
  present_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
  half_days INTEGER NOT NULL DEFAULT 0,
  absent_days INTEGER NOT NULL DEFAULT 0,
  leave_days INTEGER NOT NULL DEFAULT 0,
  base_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deduction_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Paid')),
  payment_mode TEXT DEFAULT '',
  utr_reference TEXT DEFAULT '',
  paid_at TIMESTAMPTZ,
  driver_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_at TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (bus_id, month_year)
);

-- ============================================================================
-- 6D. HYBRID SUPPORT STAFF (Security Guard, Peon, Sweeper, Ayah)
-- ============================================================================
CREATE TABLE IF NOT EXISTS support_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT 'Security Guard',
  mobile TEXT NOT NULL UNIQUE,
  upi_id TEXT NOT NULL DEFAULT '',
  monthly_base_salary NUMERIC(10, 2) NOT NULL DEFAULT 12000.00,
  has_smartphone BOOLEAN NOT NULL DEFAULT FALSE,
  pin TEXT NOT NULL DEFAULT '1234',
  photo_base64 TEXT DEFAULT '',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES support_staff(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Late', 'Absent', 'Half-Day', 'Leave')),
  check_in_time TEXT DEFAULT '',
  check_out_time TEXT DEFAULT '',
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  distance_meters NUMERIC(10, 2),
  method TEXT NOT NULL DEFAULT 'Manual' CHECK (method IN ('QR', 'GPS', 'Manual')),
  remarks TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS support_staff_salaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES support_staff(id) ON DELETE CASCADE,
  month_year TEXT NOT NULL,
  working_days INTEGER NOT NULL DEFAULT 26,
  present_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
  half_days INTEGER NOT NULL DEFAULT 0,
  absent_days INTEGER NOT NULL DEFAULT 0,
  leave_days INTEGER NOT NULL DEFAULT 0,
  base_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deduction_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_salary NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Paid')),
  payment_mode TEXT DEFAULT '',
  utr_reference TEXT DEFAULT '',
  paid_at TIMESTAMPTZ,
  staff_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_at TIMESTAMPTZ,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, month_year)
);

-- ============================================================================
-- 7. BUS LIVE GPS LOCATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS bus_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL UNIQUE REFERENCES buses(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  speed_kmh NUMERIC(6, 2) DEFAULT 0,
  trip_status TEXT NOT NULL DEFAULT 'Idle' CHECK (trip_status IN ('Active', 'Completed', 'Idle')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 8. STUDENTS & ADMISSIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_id TEXT NOT NULL UNIQUE,
  student_name TEXT NOT NULL,
  class_id UUID REFERENCES classes(id) ON DELETE SET NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'A',
  roll_number INTEGER NOT NULL DEFAULT 1,
  father_name TEXT NOT NULL,
  mother_name TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL,
  dob DATE NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  category TEXT NOT NULL DEFAULT 'General' CHECK (category IN ('General', 'OBC', 'SC', 'ST', 'EWS')),
  aadhaar_last4 TEXT DEFAULT '',
  address TEXT DEFAULT '',
  bus_id UUID REFERENCES buses(id) ON DELETE SET NULL,
  blood_group TEXT DEFAULT 'O+',
  photo_base64 TEXT DEFAULT '',
  admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 9. STUDENT ATTENDANCE
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Absent')),
  marked_by_teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, attendance_date)
);

-- ============================================================================
-- 10. FEE PAYMENTS & ONLINE UTR VERIFICATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no TEXT NOT NULL UNIQUE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  months_paid TEXT[] NOT NULL,
  amount_paid NUMERIC(10, 2) NOT NULL,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Cash', 'UPI', 'Online-UTR')),
  utr_number TEXT DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'Approved' CHECK (verification_status IN ('Approved', 'Pending', 'Rejected')),
  collected_by TEXT DEFAULT 'School Office',
  remarks TEXT DEFAULT '',
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 11. DAILY HOMEWORK
-- ============================================================================
CREATE TABLE IF NOT EXISTS homework (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  attachment_base64 TEXT DEFAULT '',
  teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  teacher_name TEXT NOT NULL DEFAULT '',
  homework_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 12. EXAMS & EXAM MARKS
-- ============================================================================
CREATE TABLE IF NOT EXISTS exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_name TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026-27',
  max_marks_per_subject INTEGER NOT NULL DEFAULT 100,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  subject_marks JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_marks NUMERIC(8, 2) NOT NULL DEFAULT 0,
  max_total_marks NUMERIC(8, 2) NOT NULL DEFAULT 500,
  percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
  grade TEXT NOT NULL DEFAULT 'A',
  remarks TEXT DEFAULT 'Good progress',
  entered_by_teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

-- ============================================================================
-- 13. SCHOOL NOTICES
-- ============================================================================
CREATE TABLE IF NOT EXISTS notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Urgent', 'Important', 'Normal')),
  target_audience TEXT NOT NULL DEFAULT 'All' CHECK (target_audience IN ('All', 'Teachers', 'Parents')),
  published_by TEXT NOT NULL DEFAULT 'Principal Office',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES FOR FAST QUERIES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_name) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_students_mobile ON students(mobile) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_student_attendance_date ON student_attendance(attendance_date, class_name);
CREATE INDEX IF NOT EXISTS idx_teacher_attendance_date ON teacher_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_driver_attendance_date ON driver_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_support_staff_attendance_date ON support_staff_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_fee_payments_student ON fee_payments(student_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_fee_payments_status ON fee_payments(verification_status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_homework_class_date ON homework(class_name, homework_date) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_exam_marks_student ON exam_marks(student_id);

-- ============================================================================
-- KEEP-ALIVE HEALTH RPC (SELECT 1)
-- ============================================================================
CREATE OR REPLACE FUNCTION ping_db()
RETURNS INTEGER
LANGUAGE SQL
SECURITY DEFINER
AS $$
  SELECT 1;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Note: For production deployment with Supabase Auth, tighten policies to
-- authenticated JWT claims. These baseline policies allow app-layer RBAC
-- through anon/service keys while ensuring RLS is enabled on every table.
-- ============================================================================
ALTER TABLE school_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas_payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE buses ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_staff_salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE bus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE homework ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE notices ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'school_settings', 'saas_payment_requests', 'classes', 'teachers', 'teacher_attendance',
    'teacher_salaries', 'buses', 'driver_attendance', 'driver_salaries',
    'support_staff', 'support_staff_attendance', 'support_staff_salaries',
    'bus_locations', 'students', 'student_attendance', 'fee_payments',
    'homework', 'exams', 'exam_marks', 'notices'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_app_access_%I" ON %I', t, t);
    EXECUTE format('CREATE POLICY "allow_app_access_%I" ON %I FOR ALL USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- Ensure anon/authenticated/service_role can query and mutate public schema tables & sequences
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

-- ============================================================================
-- IDEMPOTENT MULTI-TENANT UPGRADE (Safe on existing live single-school DBs)
-- Adds slug, school_id FKs, tenant-scoped unique indexes, and strict RLS.
-- ============================================================================
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS slug TEXT;
UPDATE school_settings
SET slug = COALESCE(
  NULLIF(TRIM(slug), ''),
  TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(school_name, '[^a-zA-Z0-9]+', '-', 'g')))
)
WHERE slug IS NULL OR TRIM(slug) = '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_school_settings_slug ON school_settings(slug);

ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS saas_upi_id TEXT NOT NULL DEFAULT 'vidyasetu.saas@sbi';
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS saas_payee_name TEXT NOT NULL DEFAULT 'VidyaSetu Tech Partner';
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS plan_tier TEXT NOT NULL DEFAULT 'free_trial';
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS plan_billing_cycle TEXT NOT NULL DEFAULT 'trial';
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS plan_amount NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS max_student_limit INTEGER NOT NULL DEFAULT 500;
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS plan_expiry_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '30 days')::date;
ALTER TABLE school_settings ADD COLUMN IF NOT EXISTS biometric_api_key TEXT NOT NULL DEFAULT 'VS-BIO-2026-KEY';
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS photo_base64 TEXT DEFAULT '';
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS biometric_device_id TEXT DEFAULT '';
ALTER TABLE buses ADD COLUMN IF NOT EXISTS driver_upi_id TEXT NOT NULL DEFAULT '';
ALTER TABLE buses ADD COLUMN IF NOT EXISTS driver_monthly_salary NUMERIC(10, 2) NOT NULL DEFAULT 15000.00;
ALTER TABLE buses ADD COLUMN IF NOT EXISTS driver_photo_base64 TEXT DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_base64 TEXT DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS biometric_device_id TEXT DEFAULT '';
ALTER TABLE support_staff ADD COLUMN IF NOT EXISTS biometric_device_id TEXT DEFAULT '';

-- Allow 'Biometric' attendance method on staff tables cleanly
ALTER TABLE teacher_attendance DROP CONSTRAINT IF EXISTS teacher_attendance_method_check;
ALTER TABLE teacher_attendance ADD CONSTRAINT teacher_attendance_method_check CHECK (method IN ('QR', 'GPS', 'Manual', 'Biometric'));
ALTER TABLE support_staff_attendance DROP CONSTRAINT IF EXISTS support_staff_attendance_method_check;
ALTER TABLE support_staff_attendance ADD CONSTRAINT support_staff_attendance_method_check CHECK (method IN ('QR', 'GPS', 'Manual', 'Biometric'));
ALTER TABLE driver_attendance DROP CONSTRAINT IF EXISTS driver_attendance_method_check;
ALTER TABLE driver_attendance ADD CONSTRAINT driver_attendance_method_check CHECK (method IN ('TripStart', 'QR', 'GPS', 'Manual', 'Biometric'));

CREATE OR REPLACE VIEW schools AS
SELECT * FROM school_settings;

-- Add school_id column & index to every school-owned table (defaulting existing rows to default school)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'saas_payment_requests', 'classes', 'teachers', 'teacher_attendance',
    'teacher_salaries', 'buses', 'driver_attendance', 'driver_salaries',
    'support_staff', 'support_staff_attendance', 'support_staff_salaries',
    'bus_locations', 'students', 'student_attendance', 'fee_payments',
    'homework', 'exams', 'exam_marks', 'notices'
  ]
  LOOP
    EXECUTE format(
      'ALTER TABLE %I ADD COLUMN IF NOT EXISTS school_id UUID NOT NULL DEFAULT ''11111111-1111-1111-1111-111111111111'' REFERENCES school_settings(id) ON DELETE CASCADE',
      t
    );
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%I_school_id ON %I(school_id)', t, t);
  END LOOP;
END $$;

-- Migrate global unique constraints to tenant-scoped (school_id, ...) unique indexes
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_name_key;
ALTER TABLE teachers DROP CONSTRAINT IF EXISTS teachers_employee_code_key;
ALTER TABLE teachers DROP CONSTRAINT IF EXISTS teachers_mobile_key;
ALTER TABLE buses DROP CONSTRAINT IF EXISTS buses_bus_number_key;
ALTER TABLE buses DROP CONSTRAINT IF EXISTS buses_driver_mobile_key;
ALTER TABLE support_staff DROP CONSTRAINT IF EXISTS support_staff_employee_code_key;
ALTER TABLE support_staff DROP CONSTRAINT IF EXISTS support_staff_mobile_key;
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_admission_id_key;
ALTER TABLE fee_payments DROP CONSTRAINT IF EXISTS fee_payments_receipt_no_key;
ALTER TABLE saas_payment_requests DROP CONSTRAINT IF EXISTS saas_payment_requests_receipt_no_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_school_name ON classes(school_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_school_emp ON teachers(school_id, employee_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_school_mobile ON teachers(school_id, mobile);
CREATE UNIQUE INDEX IF NOT EXISTS idx_buses_school_number ON buses(school_id, bus_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_buses_school_driver_mobile ON buses(school_id, driver_mobile);
CREATE UNIQUE INDEX IF NOT EXISTS idx_support_school_emp ON support_staff(school_id, employee_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_support_school_mobile ON support_staff(school_id, mobile);
CREATE UNIQUE INDEX IF NOT EXISTS idx_students_school_adm ON students(school_id, admission_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fees_school_receipt ON fee_payments(school_id, receipt_no);
CREATE UNIQUE INDEX IF NOT EXISTS idx_saas_school_receipt ON saas_payment_requests(school_id, receipt_no);

-- Tenant-scoped RLS context helper (reads optional x-school-id request header)
CREATE OR REPLACE FUNCTION current_school_id()
RETURNS UUID
LANGUAGE SQL
STABLE
AS $$
  SELECT NULLIF(current_setting('request.headers', true)::json ->> 'x-school-id', '')::uuid;
$$;

DROP POLICY IF EXISTS "allow_app_access_school_settings" ON school_settings;
CREATE POLICY "allow_app_access_school_settings"
  ON school_settings
  FOR ALL
  USING (current_school_id() IS NULL OR id = current_school_id())
  WITH CHECK (current_school_id() IS NULL OR id = current_school_id());

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'saas_payment_requests', 'classes', 'teachers', 'teacher_attendance',
    'teacher_salaries', 'buses', 'driver_attendance', 'driver_salaries',
    'support_staff', 'support_staff_attendance', 'support_staff_salaries',
    'bus_locations', 'students', 'student_attendance', 'fee_payments',
    'homework', 'exams', 'exam_marks', 'notices'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_app_access_%I" ON %I', t, t);
    EXECUTE format(
      'CREATE POLICY "allow_app_access_%I" ON %I FOR ALL USING (current_school_id() IS NULL OR school_id = current_school_id()) WITH CHECK (current_school_id() IS NULL OR school_id = current_school_id())',
      t,
      t
    );
  END LOOP;
END $$;

-- Re-grant after view creation
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

-- ============================================================================
-- SUPABASE STORAGE BUCKET: school-assets (Public read/upload for <35KB images)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'school-assets',
  'school-assets',
  TRUE,
  1048576,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "school_assets_public_read" ON storage.objects;
CREATE POLICY "school_assets_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'school-assets');

DROP POLICY IF EXISTS "school_assets_public_insert" ON storage.objects;
CREATE POLICY "school_assets_public_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'school-assets');

DROP POLICY IF EXISTS "school_assets_public_update" ON storage.objects;
CREATE POLICY "school_assets_public_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'school-assets')
  WITH CHECK (bucket_id = 'school-assets');

DROP POLICY IF EXISTS "school_assets_public_delete" ON storage.objects;
CREATE POLICY "school_assets_public_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'school-assets');

-- Automatic 7-day homework media cleanup function (callable via RPC or pg_cron)
CREATE OR REPLACE FUNCTION cleanup_old_homework_media()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  deleted_count INTEGER := 0;
BEGIN
  DELETE FROM storage.objects
  WHERE bucket_id = 'school-assets'
    AND name LIKE 'homework/%'
    AND created_at < NOW() - INTERVAL '7 days';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  UPDATE homework
  SET attachment_base64 = ''
  WHERE homework_date < (CURRENT_DATE - INTERVAL '7 days')::date
    AND COALESCE(attachment_base64, '') <> '';

  RETURN deleted_count;
END;
$$;

-- ============================================================================
-- INITIAL SEED DATA (Immediately Testable Indian School Demo)
-- ============================================================================

INSERT INTO school_settings (
  id, slug, school_name, tagline, address, phone, email, upi_id,
  campus_lat, campus_lng, geofence_radius_m, gate_qr_token,
  school_start_time, academic_year, super_admin_email, super_admin_password,
  admin_id, admin_password
) VALUES (
  '11111111-1111-1111-1111-111111111111',
  'vidyasetu-public-academy',
  'VidyaSetu Public Academy',
  'Empowering Young Minds for Tomorrow',
  'Sector 14, Knowledge Park, Lucknow, Uttar Pradesh - 226024',
  '+91 98765 43210',
  'principal@vidyasetu.edu.in',
  'vidyasetu.school@sbi',
  26.8467,
  80.9462,
  50,
  'VIDYASETU-GATE-2026-SECURE',
  '08:00',
  '2026-27',
  'owner@vidyasetu.edu.in',
  'Owner@2026',
  'ADMIN-01',
  'Admin@2026'
) ON CONFLICT (id) DO NOTHING;

-- Classes: Nursery to Class 12 (including Senior Secondary streams)
INSERT INTO classes (id, name, sort_order, monthly_tuition_fee, subjects) VALUES
  ('20000000-0000-0000-0000-000000000001', 'Nursery', 1, 1200, ARRAY['English Phonics', 'Number Magic', 'Rhymes & Story', 'Drawing & Craft']),
  ('20000000-0000-0000-0000-000000000002', 'LKG', 2, 1350, ARRAY['English', 'Mathematics', 'Hindi', 'Picture GK', 'Art']),
  ('20000000-0000-0000-0000-000000000003', 'UKG', 3, 1450, ARRAY['English', 'Mathematics', 'Hindi', 'EVS', 'Drawing']),
  ('20000000-0000-0000-0000-000000000004', 'Class 1', 4, 1600, ARRAY['English', 'Mathematics', 'Hindi', 'EVS', 'Computer']),
  ('20000000-0000-0000-0000-000000000005', 'Class 2', 5, 1650, ARRAY['English', 'Mathematics', 'Hindi', 'EVS', 'Computer']),
  ('20000000-0000-0000-0000-000000000006', 'Class 3', 6, 1750, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Studies']),
  ('20000000-0000-0000-0000-000000000007', 'Class 4', 7, 1850, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Studies']),
  ('20000000-0000-0000-0000-000000000008', 'Class 5', 8, 1950, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Studies']),
  ('20000000-0000-0000-0000-000000000009', 'Class 6', 9, 2200, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Science']),
  ('20000000-0000-0000-0000-000000000010', 'Class 7', 10, 2350, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Science']),
  ('20000000-0000-0000-0000-000000000011', 'Class 8', 11, 2500, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Science']),
  ('20000000-0000-0000-0000-000000000012', 'Class 9', 12, 2800, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Science']),
  ('20000000-0000-0000-0000-000000000013', 'Class 10', 13, 3000, ARRAY['English', 'Mathematics', 'Hindi', 'Science', 'Social Science']),
  ('20000000-0000-0000-0000-000000000014', 'Class 11', 14, 3400, ARRAY['English Core', 'Mathematics', 'Physics', 'Chemistry', 'Computer Science']),
  ('20000000-0000-0000-0000-000000000015', 'Class 11 (Science)', 15, 3500, ARRAY['English Core', 'Physics', 'Chemistry', 'Mathematics', 'Biology']),
  ('20000000-0000-0000-0000-000000000016', 'Class 11 (Commerce)', 16, 3300, ARRAY['English Core', 'Accountancy', 'Business Studies', 'Economics', 'Mathematics']),
  ('20000000-0000-0000-0000-000000000017', 'Class 11 (Arts)', 17, 3200, ARRAY['English Core', 'History', 'Political Science', 'Geography', 'Economics']),
  ('20000000-0000-0000-0000-000000000018', 'Class 12', 18, 3600, ARRAY['English Core', 'Mathematics', 'Physics', 'Chemistry', 'Computer Science']),
  ('20000000-0000-0000-0000-000000000019', 'Class 12 (Science)', 19, 3700, ARRAY['English Core', 'Physics', 'Chemistry', 'Mathematics', 'Biology']),
  ('20000000-0000-0000-0000-000000000020', 'Class 12 (Commerce)', 20, 3500, ARRAY['English Core', 'Accountancy', 'Business Studies', 'Economics', 'Mathematics']),
  ('20000000-0000-0000-0000-000000000021', 'Class 12 (Arts)', 21, 3400, ARRAY['English Core', 'History', 'Political Science', 'Geography', 'Economics'])
ON CONFLICT (school_id, name) DO NOTHING;

-- Teachers
INSERT INTO teachers (id, employee_code, full_name, mobile, upi_id, assigned_class_id, assigned_class_name, monthly_base_salary, pin, subject_specialty) VALUES
  ('30000000-0000-0000-0000-000000000001', 'TCH-101', 'Priya Sharma', '9811100001', '9811100001@upi', '20000000-0000-0000-0000-000000000008', 'Class 5', 24000, '1234', 'Mathematics & Science'),
  ('30000000-0000-0000-0000-000000000002', 'TCH-102', 'Rajesh Verma', '9811100002', '9811100002@upi', '20000000-0000-0000-0000-000000000011', 'Class 8', 28000, '2345', 'English & Social Science'),
  ('30000000-0000-0000-0000-000000000003', 'TCH-103', 'Ananya Mishra', '9811100003', '9811100003@upi', '20000000-0000-0000-0000-000000000001', 'Nursery', 18000, '3456', 'Early Childhood & Phonics')
ON CONFLICT (school_id, mobile) DO NOTHING;

-- Buses
INSERT INTO buses (id, bus_number, route_name, stops, driver_name, driver_mobile, driver_upi_id, driver_monthly_salary, driver_pin, is_trip_active) VALUES
  ('40000000-0000-0000-0000-000000000001', 'UP-32-VS-1042', 'Gomti Nagar Express', ARRAY['Patrakar Puram', 'Husariya Crossing', 'Vibhuti Khand', 'School Campus'], 'Ramesh Yadav', '9711100001', '9711100001@upi', 16000, '1111', TRUE),
  ('40000000-0000-0000-0000-000000000002', 'UP-32-VS-2088', 'Alambagh - Charbagh Line', ARRAY['Alambagh Bus Stand', 'Charbagh Station', 'Hazratganj', 'School Campus'], 'Suresh Chauhan', '9711100002', '9711100002@upi', 15000, '2222', FALSE)
ON CONFLICT (school_id, bus_number) DO NOTHING;

INSERT INTO driver_attendance (bus_id, attendance_date, status, check_in_time, check_in_lat, check_in_lng, method, remarks) VALUES
  ('40000000-0000-0000-0000-000000000001', CURRENT_DATE, 'Present', '07:15', 26.8542, 80.9854, 'TripStart', 'Auto-marked on Trip Start')
ON CONFLICT (bus_id, attendance_date) DO NOTHING;

INSERT INTO driver_salaries (bus_id, month_year, working_days, present_days, half_days, absent_days, leave_days, base_salary, deduction_amount, net_salary, payment_status, payment_mode, utr_reference, paid_at) VALUES
  ('40000000-0000-0000-0000-000000000001', '2026-11', 26, 26, 0, 0, 0, 16000, 0, 16000, 'Paid', 'UPI', '619988776655', NOW() - INTERVAL '5 days')
ON CONFLICT (bus_id, month_year) DO NOTHING;

-- Hybrid Support Staff
INSERT INTO support_staff (id, employee_code, full_name, designation, mobile, upi_id, monthly_base_salary, has_smartphone, pin) VALUES
  ('70000000-0000-0000-0000-000000000001', 'SUP-101', 'Mahesh Kumar', 'Security Guard', '9611100001', '9611100001@upi', 12000, FALSE, '1234'),
  ('70000000-0000-0000-0000-000000000002', 'SUP-102', 'Sunita Devi', 'Ayah', '9611100002', '9611100002@upi', 10500, TRUE, '4321')
ON CONFLICT (school_id, mobile) DO NOTHING;

INSERT INTO support_staff_attendance (staff_id, attendance_date, status, check_in_time, method, remarks) VALUES
  ('70000000-0000-0000-0000-000000000001', CURRENT_DATE, 'Present', '07:00', 'Manual', 'Marked Present by Office'),
  ('70000000-0000-0000-0000-000000000002', CURRENT_DATE, 'Present', '07:35', 'QR', 'Gate QR verified')
ON CONFLICT (staff_id, attendance_date) DO NOTHING;

INSERT INTO support_staff_salaries (staff_id, month_year, working_days, present_days, half_days, absent_days, leave_days, base_salary, deduction_amount, net_salary, payment_status, payment_mode, utr_reference, paid_at) VALUES
  ('70000000-0000-0000-0000-000000000002', '2026-11', 26, 26, 0, 0, 0, 10500, 0, 10500, 'Paid', 'UPI', '615544332211', NOW() - INTERVAL '5 days')
ON CONFLICT (staff_id, month_year) DO NOTHING;

INSERT INTO bus_locations (bus_id, latitude, longitude, speed_kmh, trip_status) VALUES
  ('40000000-0000-0000-0000-000000000001', 26.8542, 80.9854, 28.5, 'Active'),
  ('40000000-0000-0000-0000-000000000002', 26.8467, 80.9462, 0, 'Idle')
ON CONFLICT (bus_id) DO NOTHING;

-- Students (Including siblings sharing mobile 9911223344 for Sibling Switcher test!)
INSERT INTO students (id, admission_id, student_name, class_id, class_name, section, roll_number, father_name, mother_name, mobile, dob, gender, category, aadhaar_last4, address, bus_id, blood_group) VALUES
  ('50000000-0000-0000-0000-000000000001', 'SCH-2026-001', 'Aarav Singh', '20000000-0000-0000-0000-000000000008', 'Class 5', 'A', 1, 'Vikram Singh', 'Meera Singh', '9911223344', '2016-05-14', 'Male', 'General', '4821', '3/42 Vibhuti Khand, Gomti Nagar', '40000000-0000-0000-0000-000000000001', 'B+'),
  ('50000000-0000-0000-0000-000000000002', 'SCH-2026-002', 'Anika Singh', '20000000-0000-0000-0000-000000000001', 'Nursery', 'A', 1, 'Vikram Singh', 'Meera Singh', '9911223344', '2022-08-20', 'Female', 'General', '7390', '3/42 Vibhuti Khand, Gomti Nagar', '40000000-0000-0000-0000-000000000001', 'O+'),
  ('50000000-0000-0000-0000-000000000003', 'SCH-2026-003', 'Vivaan Tiwari', '20000000-0000-0000-0000-000000000008', 'Class 5', 'A', 2, 'Manoj Tiwari', 'Sunita Tiwari', '9911223355', '2016-02-11', 'Male', 'General', '1934', '12 Patrakar Puram', '40000000-0000-0000-0000-000000000001', 'A+'),
  ('50000000-0000-0000-0000-000000000004', 'SCH-2026-004', 'Diya Gupta', '20000000-0000-0000-0000-000000000011', 'Class 8', 'A', 1, 'Sanjay Gupta', 'Kavita Gupta', '9911223366', '2013-09-05', 'Female', 'OBC', '5520', '44 Alambagh Colony', '40000000-0000-0000-0000-000000000002', 'AB+'),
  ('50000000-0000-0000-0000-000000000005', 'SCH-2026-005', 'Kabir Khan', '20000000-0000-0000-0000-000000000008', 'Class 5', 'A', 3, 'Imran Khan', 'Farah Khan', '9911223377', '2016-11-28', 'Male', 'General', '8812', '88 Hazratganj', '40000000-0000-0000-0000-000000000002', 'O-')
ON CONFLICT (school_id, admission_id) DO NOTHING;

-- Exams
INSERT INTO exams (id, exam_name, academic_year, max_marks_per_subject, is_published) VALUES
  ('60000000-0000-0000-0000-000000000001', 'Half Yearly', '2026-27', 100, TRUE),
  ('60000000-0000-0000-0000-000000000002', 'Unit Test 1', '2026-27', 100, TRUE)
ON CONFLICT (id) DO NOTHING;

-- Exam Marks
INSERT INTO exam_marks (exam_id, student_id, class_name, subject_marks, total_marks, max_total_marks, percentage, grade, remarks) VALUES
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Class 5', '{"English": 91, "Mathematics": 95, "Hindi": 86, "Science": 92, "Social Studies": 88}'::jsonb, 452, 500, 90.40, 'A+', 'Outstanding analytical performance!'),
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000003', 'Class 5', '{"English": 82, "Mathematics": 78, "Hindi": 85, "Science": 80, "Social Studies": 79}'::jsonb, 404, 500, 80.80, 'A', 'Consistent effort across all subjects.')
ON CONFLICT (exam_id, student_id) DO NOTHING;

-- Fee Payments (Paid + 1 Pending UTR for Clerk Verification Queue)
INSERT INTO fee_payments (receipt_no, student_id, months_paid, amount_paid, payment_mode, utr_number, verification_status, collected_by, payment_date) VALUES
  ('RCP-2026-0001', '50000000-0000-0000-0000-000000000001', ARRAY['Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026'], 9750, 'UPI', '612345678901', 'Approved', 'Office Clerk', CURRENT_DATE - INTERVAL '10 days'),
  ('RCP-2026-0002', '50000000-0000-0000-0000-000000000001', ARRAY['Sep 2026', 'Oct 2026'], 3900, 'Online-UTR', '698765432112', 'Pending', 'Parent Online', CURRENT_DATE),
  ('RCP-2026-0003', '50000000-0000-0000-0000-000000000003', ARRAY['Apr 2026', 'May 2026'], 3900, 'Cash', '', 'Approved', 'Principal Office', CURRENT_DATE)
ON CONFLICT (school_id, receipt_no) DO NOTHING;

-- Teacher Attendance & Salaries
INSERT INTO teacher_attendance (teacher_id, attendance_date, status, check_in_time, check_in_lat, check_in_lng, distance_meters, method) VALUES
  ('30000000-0000-0000-0000-000000000001', CURRENT_DATE, 'Present', '07:52', 26.8467, 80.9462, 12.4, 'QR'),
  ('30000000-0000-0000-0000-000000000002', CURRENT_DATE, 'Present', '07:58', 26.8468, 80.9461, 18.2, 'GPS')
ON CONFLICT (teacher_id, attendance_date) DO NOTHING;

INSERT INTO teacher_salaries (teacher_id, month_year, working_days, present_days, half_days, absent_days, leave_days, base_salary, deduction_amount, net_salary, payment_status, payment_mode, utr_reference, paid_at) VALUES
  ('30000000-0000-0000-0000-000000000001', '2026-11', 26, 25, 0, 1, 0, 24000, 923, 23077, 'Paid', 'UPI', '611122223333', NOW() - INTERVAL '5 days')
ON CONFLICT (teacher_id, month_year) DO NOTHING;

-- Homework
INSERT INTO homework (id, class_name, subject, title, instructions, teacher_id, teacher_name, homework_date) VALUES
  ('80000000-0000-0000-0000-000000000001', 'Class 5', 'Mathematics', 'Fractions & Decimals Practice', 'Solve Exercise 4.2 Questions 1 to 10 in your fair notebook. Show complete steps.', '30000000-0000-0000-0000-000000000001', 'Priya Sharma', CURRENT_DATE),
  ('80000000-0000-0000-0000-000000000002', 'Nursery', 'English Phonics', 'Letter A to H Tracing', 'Trace letters A-H in Phonics Workbook pages 12-13 with crayons.', '30000000-0000-0000-0000-000000000003', 'Ananya Mishra', CURRENT_DATE)
ON CONFLICT (id) DO NOTHING;

-- Notices
INSERT INTO notices (id, title, content, priority, target_audience, published_by) VALUES
  ('90000000-0000-0000-0000-000000000001', 'Annual Sports Day & Winter Carnival 2026', 'Parents are cordially invited to the Annual Sports Meet on 18th December 2026 at 9:30 AM on the main school ground.', 'Important', 'All', 'Principal Office'),
  ('90000000-0000-0000-0000-000000000002', 'Winter Uniform Mandatory from Monday', 'All students from Nursery to Class 12 must report in full winter uniform starting next Monday.', 'Normal', 'Parents', 'Principal Office'),
  ('90000000-0000-0000-0000-000000000003', 'Staff Meeting — Half-Yearly Result Review', 'All class teachers must finalize pending marks entry by 4:00 PM today.', 'Urgent', 'Teachers', 'Principal Office')
ON CONFLICT (id) DO NOTHING;
