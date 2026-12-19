"use client";

import React, { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Bus as BusIcon,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  Fingerprint,
  IdCard,
  Plus,
  Printer,
  QrCode,
  Shield,
  Smartphone,
  Trash2,
  UserCheck,
  Wallet,
} from "lucide-react";
import { useSchool } from "@/context/SchoolContext";
import { GlassModal } from "@/components/GlassUI";
import { PhotoUploadField } from "@/components/PhotoUploadField";
import {
  ShareLoginButtons,
  ShareLoginModal,
} from "@/components/ShareLoginControl";
import { AdminBiometricTab } from "./AdminBiometricTab";
import { formatINR, getTodayISO } from "@/lib/geo";
import { ShareLoginPayload } from "@/lib/shareLogin";
import {
  generateDriverSalarySlipPDF,
  generateSalarySlipPDF,
  generateStaffIDCardPDF,
  generateSupportStaffSalarySlipPDF,
} from "@/lib/pdfGenerator";
import {
  ALL_STANDARD_CLASSES,
  Bus,
  DriverSalary,
  SupportStaff,
  SupportStaffSalary,
  Teacher,
  TeacherAttendanceStatus,
  TeacherSalary,
} from "@/types/school";

type StaffRoleFilter = "all" | "teacher" | "driver" | "support_staff";

const SUPPORT_DESIGNATIONS = [
  "Security Guard",
  "Peon",
  "Sweeper",
  "Ayah",
  "Gardener",
  "Office Attendant",
];

type AdminTeachersSubTab = "directory" | "attendance" | "payroll" | "biometric";

export function AdminTeachersPayrollTab({
  initialSubTab = "directory",
}: {
  initialSubTab?: AdminTeachersSubTab;
}) {
  const { snapshot, runAction } = useSchool();
  const [subTab, setSubTab] = useState<AdminTeachersSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [staffFilter, setStaffFilter] = useState<StaffRoleFilter>("all");
  const [teacherModal, setTeacherModal] = useState<Partial<Teacher> | null>(null);
  const [driverModal, setDriverModal] = useState<Partial<Bus> | null>(null);
  const [driverStopsInput, setDriverStopsInput] = useState("");
  const [supportModal, setSupportModal] = useState<Partial<SupportStaff> | null>(
    null
  );
  const [gateQrOpen, setGateQrOpen] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(getTodayISO());
  const [payrollMonth, setPayrollMonth] = useState(getTodayISO().slice(0, 7));
  const [workingDays, setWorkingDays] = useState(26);
  const [payModal, setPayModal] = useState<{
    salaryId: string;
    staffType: "teacher" | "driver" | "support_staff";
    staffName: string;
    netSalary: number;
  } | null>(null);
  const [payMode, setPayMode] = useState("UPI");
  const [payUtr, setPayUtr] = useState("");
  const [sharePayload, setSharePayload] = useState<ShareLoginPayload | null>(
    null
  );

  const today = getTodayISO();

  const teachers = useMemo(
    () => (snapshot?.teachers || []).filter((t) => !t.is_deleted),
    [snapshot]
  );
  const buses = useMemo(
    () => (snapshot?.buses || []).filter((b) => !b.is_deleted),
    [snapshot]
  );
  const supportStaff = useMemo(
    () => (snapshot?.support_staff || []).filter((s) => !s.is_deleted),
    [snapshot]
  );
  const classes = useMemo(
    () => (snapshot?.classes || []).filter((c) => !c.is_deleted),
    [snapshot]
  );

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherModal) return;
    const isNew = !teacherModal.id;
    const res = await runAction(
      "UPSERT_TEACHER",
      teacherModal as Record<string, unknown>,
      { silentToast: `Saved teacher ${teacherModal.full_name}` }
    );
    if (res) {
      if (isNew) {
        setSharePayload({
          role: "teacher",
          recipientName: String(teacherModal.full_name || "Teacher"),
          mobile: String(teacherModal.mobile || ""),
          secretLabel: "4-Digit PIN",
          secretValue: String(teacherModal.pin || "1234"),
          schoolName:
            snapshot?.settings.school_name || "VidyaSetu Public Academy",
          schoolSlug: snapshot?.settings.slug,
          extraNote: `Assigned Class: ${teacherModal.assigned_class_name || "Staff"}`,
        });
      }
      setTeacherModal(null);
    }
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverModal) return;
    const isNew = !driverModal.id;
    const res = await runAction(
      "UPSERT_BUS",
      {
        ...driverModal,
        stops: driverStopsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      },
      { silentToast: `Saved driver ${driverModal.driver_name}` }
    );
    if (res) {
      if (isNew) {
        setSharePayload({
          role: "driver",
          recipientName: String(driverModal.driver_name || "Driver"),
          mobile: String(driverModal.driver_mobile || ""),
          secretLabel: "4-Digit Driver PIN",
          secretValue: String(driverModal.driver_pin || "1111"),
          schoolName:
            snapshot?.settings.school_name || "VidyaSetu Public Academy",
          schoolSlug: snapshot?.settings.slug,
          extraNote: `Bus: ${driverModal.bus_number || ""} (${driverModal.route_name || ""})`,
        });
      }
      setDriverModal(null);
    }
  };

  const handleSaveSupportStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportModal) return;
    const isNew = !supportModal.id;
    const res = await runAction(
      "UPSERT_SUPPORT_STAFF",
      supportModal as Record<string, unknown>,
      { silentToast: `Saved support staff ${supportModal.full_name}` }
    );
    if (res) {
      if (isNew && supportModal.has_smartphone) {
        setSharePayload({
          role: "support_staff",
          recipientName: String(supportModal.full_name || "Staff"),
          mobile: String(supportModal.mobile || ""),
          secretLabel: "4-Digit PIN",
          secretValue: String(supportModal.pin || "4321"),
          schoolName:
            snapshot?.settings.school_name || "VidyaSetu Public Academy",
          schoolSlug: snapshot?.settings.slug,
          extraNote: `Designation: ${supportModal.designation || "Support Staff"}`,
        });
      }
      setSupportModal(null);
    }
  };

  const handleOverrideTeacherAttendance = async (
    teacherId: string,
    status: TeacherAttendanceStatus
  ) => {
    await runAction(
      "MARK_TEACHER_ATTENDANCE",
      {
        teacher_id: teacherId,
        attendance_date: attendanceDate,
        status,
        method: "Manual",
        mode: "override",
        remarks: `Principal / Clerk override (${status})`,
      },
      { silentToast: `Marked ${status} for ${attendanceDate}` }
    );
  };

  const handleOverrideDriverAttendance = async (
    busId: string,
    status: TeacherAttendanceStatus
  ) => {
    await runAction(
      "MARK_DRIVER_ATTENDANCE",
      {
        bus_id: busId,
        attendance_date: attendanceDate,
        status,
        method: "Manual",
        mode: "override",
        remarks: `Principal / Clerk override (${status})`,
      },
      { silentToast: `Marked Driver ${status} for ${attendanceDate}` }
    );
  };

  const handleOverrideSupportAttendance = async (
    staffId: string,
    status: TeacherAttendanceStatus,
    targetDate = attendanceDate
  ) => {
    await runAction(
      "MARK_SUPPORT_STAFF_ATTENDANCE",
      {
        staff_id: staffId,
        attendance_date: targetDate,
        status,
        method: "Manual",
        mode: "override",
        remarks: `Marked ${status} by Office`,
      },
      { silentToast: `Marked Support Staff ${status} (${targetDate})` }
    );
  };

  const handleGeneratePayroll = async () => {
    await runAction(
      "GENERATE_PAYROLL",
      { month_year: payrollMonth, working_days: workingDays },
      {
        silentToast: `Calculated unified payroll (Teachers, Drivers & Support Staff) for ${payrollMonth}`,
      }
    );
  };

  const handleConfirmPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    await runAction(
      "MARK_SALARY_PAID",
      {
        salary_id: payModal.salaryId,
        staff_type: payModal.staffType,
        payment_mode: payMode,
        utr_reference: payUtr,
      },
      {
        silentToast: `Salary marked Paid for ${payModal.staffName} & PDF Slip published!`,
      }
    );
    setPayModal(null);
    setPayUtr("");
  };

  // Unified Payroll Rows (Teachers + Drivers + Support Staff)
  const unifiedPayrollRows = useMemo(() => {
    const teacherRows = (snapshot?.teacher_salaries || [])
      .filter((s) => !s.is_deleted && s.month_year === payrollMonth)
      .map((sal) => {
        const teacher = teachers.find((t) => t.id === sal.teacher_id);
        return teacher
          ? {
              key: `teacher-${sal.id}`,
              staffType: "teacher" as const,
              staffName: teacher.full_name,
              roleBadge: `Teacher • ${teacher.assigned_class_name || "Staff"}`,
              upiId: teacher.upi_id || `${teacher.mobile}@upi`,
              salary: sal,
              confirmed: sal.teacher_confirmed,
              teacher,
              bus: null as Bus | null,
              support: null as SupportStaff | null,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const driverRows = (snapshot?.driver_salaries || [])
      .filter((s) => !s.is_deleted && s.month_year === payrollMonth)
      .map((sal) => {
        const bus = buses.find((b) => b.id === sal.bus_id);
        return bus
          ? {
              key: `driver-${sal.id}`,
              staffType: "driver" as const,
              staffName: bus.driver_name,
              roleBadge: `Bus Driver • ${bus.bus_number}`,
              upiId: bus.driver_upi_id || `${bus.driver_mobile}@upi`,
              salary: sal,
              confirmed: sal.driver_confirmed,
              teacher: null as Teacher | null,
              bus,
              support: null as SupportStaff | null,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const supportRows = (snapshot?.support_staff_salaries || [])
      .filter((s) => !s.is_deleted && s.month_year === payrollMonth)
      .map((sal) => {
        const st = supportStaff.find((x) => x.id === sal.staff_id);
        return st
          ? {
              key: `support-${sal.id}`,
              staffType: "support_staff" as const,
              staffName: st.full_name,
              roleBadge: `Support • ${st.designation}`,
              upiId: st.upi_id || `${st.mobile}@upi`,
              salary: sal,
              confirmed: sal.staff_confirmed,
              teacher: null as Teacher | null,
              bus: null as Bus | null,
              support: st,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const combined = [...teacherRows, ...driverRows, ...supportRows];
    if (staffFilter === "all") return combined;
    return combined.filter((r) => r.staffType === staffFilter);
  }, [snapshot, payrollMonth, teachers, buses, supportStaff, staffFilter]);

  const roleFilterPills = (
    <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 text-xs font-bold">
      {(
        [
          { id: "all", label: "All" },
          { id: "teacher", label: "Teachers" },
          { id: "driver", label: "Drivers" },
          { id: "support_staff", label: "Support Staff" },
        ] as const
      ).map((pill) => (
        <button
          key={pill.id}
          type="button"
          onClick={() => setStaffFilter(pill.id)}
          className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
            staffFilter === pill.id
              ? "bg-white text-indigo-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {pill.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation & Clean Action Toolbar */}
      <div className="glass-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              {
                id: "directory" as const,
                label: "Teachers & Staff Directory",
                icon: UserCheck,
              },
              {
                id: "attendance" as const,
                label: "Unified Staff Logs",
                icon: CheckCircle2,
              },
              {
                id: "payroll" as const,
                label: "Unified Staff Payroll",
                icon: Wallet,
              },
              {
                id: "biometric" as const,
                label: "Biometric Device",
                icon: Fingerprint,
              },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  subTab === t.id
                    ? "bg-indigo-600 text-white shadow-md"
                    : "bg-white/75 text-slate-700 hover:bg-white"
                }`}
              >
                <t.icon className="w-4 h-4" />
                {t.label}
              </button>
            ))}
          </div>

          {roleFilterPills}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
          <button
            type="button"
            onClick={() =>
              setTeacherModal({
                full_name: "",
                mobile: "",
                upi_id: "",
                assigned_class_name: classes[0]?.name || "Class 1",
                monthly_base_salary: 20000,
                pin: "1234",
                subject_specialty: "All Subjects",
                photo_base64: "",
              })
            }
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Teacher</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDriverModal({
                bus_number: "",
                route_name: "",
                driver_name: "",
                driver_mobile: "",
                driver_upi_id: "",
                driver_monthly_salary: 15000,
                driver_pin: "1234",
                driver_photo_base64: "",
              });
              setDriverStopsInput("Stop 1, Stop 2, School Campus");
            }}
            className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Bus Driver</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setSupportModal({
                full_name: "",
                designation: "Security Guard",
                mobile: "",
                upi_id: "",
                monthly_base_salary: 12000,
                has_smartphone: false,
                pin: "1234",
                photo_base64: "",
              })
            }
            className="h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Support Staff</span>
          </button>

          <button
            type="button"
            onClick={() => setGateQrOpen(true)}
            className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Gate QR Poster</span>
          </button>
        </div>
      </div>

      {/* Unified Staff Directory */}
      {subTab === "directory" && (
        <div className="space-y-6">
          {(staffFilter === "all" || staffFilter === "teacher") && (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Teaching Staff ({teachers.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {teachers.map((t) => (
                  <div key={t.id} className="glass-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {t.photo_base64 ? (
                          <img
                            src={t.photo_base64}
                            alt={t.full_name}
                            className="w-12 h-12 rounded-xl object-cover border border-indigo-200 shrink-0 shadow-sm"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-indigo-100/80 text-indigo-700 font-extrabold text-sm flex items-center justify-center shrink-0">
                            {t.full_name
                              .split(" ")
                              .map((p) => p[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="text-[11px] font-mono font-bold text-indigo-600">
                            {t.employee_code} • PIN: {t.pin}
                            {t.biometric_device_id
                              ? ` • Bio #${t.biometric_device_id}`
                              : ""}
                          </span>
                          <h3 className="text-base font-extrabold text-slate-900 truncate">
                            {t.full_name}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">
                            {t.subject_specialty}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold shrink-0">
                        {t.assigned_class_name || "Staff"}
                      </span>
                    </div>

                    <div className="text-xs space-y-1 text-slate-600 pt-2 border-t border-slate-200/70">
                      <p>Mobile: +91 {t.mobile}</p>
                      <p>UPI ID: {t.upi_id || `${t.mobile}@upi`}</p>
                      <p className="font-bold text-emerald-700">
                        Base Salary: {formatINR(t.monthly_base_salary)} / month
                      </p>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            generateStaffIDCardPDF(snapshot!.settings, {
                              fullName: t.full_name,
                              role: "TEACHER",
                              code: t.employee_code,
                              assignmentLabel: `Assigned Class: ${t.assigned_class_name || "Subject Teacher"}`,
                              mobile: t.mobile,
                              extraLine: `Specialty: ${t.subject_specialty}`,
                              photoBase64: t.photo_base64,
                            })
                          }
                          className="flex-1 min-h-[40px] py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <IdCard className="w-3.5 h-3.5" />
                          ID Card PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeacherModal(t)}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              "SOFT_DELETE",
                              { table: "teachers", id: t.id },
                              { silentToast: `Moved ${t.full_name} to Trash` }
                            )
                          }
                          className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer flex items-center justify-center"
                          title="Move to Trash"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <ShareLoginButtons
                        compact
                        payload={{
                          role: "teacher",
                          recipientName: t.full_name,
                          mobile: t.mobile,
                          secretLabel: "4-Digit PIN",
                          secretValue: t.pin,
                          schoolName:
                            snapshot?.settings.school_name ||
                            "VidyaSetu Public Academy",
                          schoolSlug: snapshot?.settings.slug,
                          extraNote: `Assigned Class: ${t.assigned_class_name || "Subject Teacher"}`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(staffFilter === "all" || staffFilter === "driver") && (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Bus Drivers &amp; Transport Staff ({buses.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {buses.map((b) => (
                  <div key={b.id} className="glass-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {b.driver_photo_base64 ? (
                          <img
                            src={b.driver_photo_base64}
                            alt={b.driver_name}
                            className="w-12 h-12 rounded-xl object-cover border border-sky-200 shrink-0 shadow-sm"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-700 font-extrabold text-sm flex items-center justify-center shrink-0">
                            {b.driver_name
                              .split(" ")
                              .map((p) => p[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="text-[11px] font-mono font-bold text-sky-700">
                            {b.bus_number} • PIN: {b.driver_pin}
                          </span>
                          <h3 className="text-base font-extrabold text-slate-900 truncate">
                            {b.driver_name}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">
                            {b.route_name}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-sky-50 text-sky-700 text-xs font-bold shrink-0">
                        Driver
                      </span>
                    </div>

                    <div className="text-xs space-y-1 text-slate-600 pt-2 border-t border-slate-200/70">
                      <p>Mobile: +91 {b.driver_mobile}</p>
                      <p>UPI ID: {b.driver_upi_id || `${b.driver_mobile}@upi`}</p>
                      <p className="font-bold text-emerald-700">
                        Base Salary:{" "}
                        {formatINR(b.driver_monthly_salary || 15000)} / month
                      </p>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            generateStaffIDCardPDF(snapshot!.settings, {
                              fullName: b.driver_name,
                              role: "BUS DRIVER",
                              code: b.bus_number,
                              assignmentLabel: `Bus Route: ${b.route_name}`,
                              mobile: b.driver_mobile,
                              extraLine: `Stops: ${b.stops.slice(0, 3).join(", ")}`,
                              photoBase64: b.driver_photo_base64,
                            })
                          }
                          className="flex-1 min-h-[40px] py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <IdCard className="w-3.5 h-3.5" />
                          ID Card PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDriverModal(b);
                            setDriverStopsInput(b.stops.join(", "));
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              "SOFT_DELETE",
                              { table: "buses", id: b.id },
                              { silentToast: `Moved ${b.bus_number} to Trash` }
                            )
                          }
                          className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer flex items-center justify-center"
                          title="Move to Trash"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <ShareLoginButtons
                        compact
                        payload={{
                          role: "driver",
                          recipientName: b.driver_name,
                          mobile: b.driver_mobile,
                          secretLabel: "4-Digit Driver PIN",
                          secretValue: b.driver_pin,
                          schoolName:
                            snapshot?.settings.school_name ||
                            "VidyaSetu Public Academy",
                          schoolSlug: snapshot?.settings.slug,
                          extraNote: `Bus: ${b.bus_number} (${b.route_name})`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(staffFilter === "all" || staffFilter === "support_staff") && (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Hybrid Support Staff — Guard, Peon, Sweeper, Ayah ({supportStaff.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {supportStaff.map((st) => {
                  const todayLog = (snapshot?.support_staff_attendance || []).find(
                    (a) => a.staff_id === st.id && a.attendance_date === today
                  );
                  return (
                    <div key={st.id} className="glass-card p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          {st.photo_base64 ? (
                            <img
                              src={st.photo_base64}
                              alt={st.full_name}
                              className="w-12 h-12 rounded-xl object-cover border border-teal-200 shrink-0 shadow-sm"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-teal-100 text-teal-800 font-extrabold text-sm flex items-center justify-center shrink-0">
                              {st.full_name
                                .split(" ")
                                .map((p) => p[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="text-[11px] font-mono font-bold text-teal-700">
                              {st.employee_code}
                              {st.has_smartphone ? ` • PIN: ${st.pin}` : ""}
                              {st.biometric_device_id
                                ? ` • Bio #${st.biometric_device_id}`
                                : ""}
                            </span>
                            <h3 className="text-base font-extrabold text-slate-900 truncate">
                              {st.full_name}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">
                              {st.designation}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0 ${
                            st.has_smartphone
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          <Smartphone className="w-3 h-3" />
                          {st.has_smartphone ? "App ON" : "Manual"}
                        </span>
                      </div>

                      <div className="text-xs space-y-1 text-slate-600 pt-2 border-t border-slate-200/70">
                        <p>Mobile: +91 {st.mobile}</p>
                        <p className="font-bold text-emerald-700">
                          Base Salary: {formatINR(st.monthly_base_salary)} / month
                        </p>
                      </div>

                      {/* Compact 1-Click Today Attendance P / A Pill Toggle */}
                      <div className="p-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-600">
                          Today ({todayLog?.status || "Unmarked"}):
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleOverrideSupportAttendance(
                                st.id,
                                "Present",
                                today
                              )
                            }
                            className={`w-8 h-7 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                              todayLog?.status === "Present"
                                ? "bg-emerald-600 text-white shadow-sm"
                                : "bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50"
                            }`}
                            title="Mark Present Today"
                          >
                            P
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleOverrideSupportAttendance(
                                st.id,
                                "Absent",
                                today
                              )
                            }
                            className={`w-8 h-7 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                              todayLog?.status === "Absent"
                                ? "bg-rose-600 text-white shadow-sm"
                                : "bg-white border border-slate-200 text-slate-700 hover:bg-rose-50"
                            }`}
                            title="Mark Absent Today"
                          >
                            A
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              generateStaffIDCardPDF(snapshot!.settings, {
                                fullName: st.full_name,
                                role: "TEACHER",
                                code: st.employee_code,
                                assignmentLabel: `Designation: ${st.designation}`,
                                mobile: st.mobile,
                                extraLine: st.has_smartphone
                                  ? "Smart Gate QR Login Enabled"
                                  : "Campus Support Staff",
                                photoBase64: st.photo_base64,
                              })
                            }
                            className="flex-1 min-h-[40px] py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <IdCard className="w-3.5 h-3.5" />
                            ID Card PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => setSupportModal(st)}
                            className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                "SOFT_DELETE",
                                { table: "support_staff", id: st.id },
                                { silentToast: `Moved ${st.full_name} to Trash` }
                              )
                            }
                            className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer flex items-center justify-center"
                            title="Move to Trash"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <ShareLoginButtons
                          compact
                          payload={{
                            role: "support_staff",
                            recipientName: st.full_name,
                            mobile: st.mobile,
                            secretLabel: "4-Digit PIN",
                            secretValue: st.pin,
                            schoolName:
                              snapshot?.settings.school_name ||
                              "VidyaSetu Public Academy",
                            schoolSlug: snapshot?.settings.slug,
                            extraNote: st.has_smartphone
                              ? `Designation: ${st.designation}`
                              : `Designation: ${st.designation} (Enable Smartphone toggle in Edit to activate login)`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unified Daily Attendance Logs & Manual Override (Teachers + Drivers + Support Staff) */}
      {subTab === "attendance" && (
        <div className="glass-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Unified Staff Attendance Logs &amp; Principal Override
              </h3>
              <p className="text-xs text-slate-500">
                Covers Teachers, Bus Drivers, and Support Staff; override Present,
                Half-Day, Absent, or Leave for any date
              </p>
            </div>
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="glass-input px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div className="space-y-2.5">
            {(staffFilter === "all" || staffFilter === "teacher") &&
              teachers.map((t) => {
                const log = snapshot!.teacher_attendance.find(
                  (a) =>
                    a.teacher_id === t.id && a.attendance_date === attendanceDate
                );
                return (
                  <div
                    key={`t-${t.id}`}
                    className="p-4 rounded-2xl bg-white/80 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                          Teacher
                        </span>
                        <p className="font-bold text-sm text-slate-900">
                          {t.full_name}{" "}
                          <span className="text-xs text-slate-500">
                            ({t.assigned_class_name})
                          </span>
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {log
                          ? `Status: ${log.status} • In: ${log.check_in_time || "-"} • Out: ${
                              log.check_out_time || "-"
                            } • Method: ${log.method}${
                              log.distance_meters != null
                                ? ` (${log.distance_meters}m)`
                                : ""
                            }`
                          : "Not marked yet for this date"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ["Present", "Half-Day", "Absent", "Leave"] as TeacherAttendanceStatus[]
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleOverrideTeacherAttendance(t.id, st)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            log?.status === st
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

            {(staffFilter === "all" || staffFilter === "driver") &&
              buses.map((b) => {
                const log = (snapshot?.driver_attendance || []).find(
                  (a) => a.bus_id === b.id && a.attendance_date === attendanceDate
                );
                return (
                  <div
                    key={`d-${b.id}`}
                    className="p-4 rounded-2xl bg-white/80 border border-sky-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold inline-flex items-center gap-1">
                          <BusIcon className="w-3 h-3" />
                          Driver
                        </span>
                        <p className="font-bold text-sm text-slate-900">
                          {b.driver_name}{" "}
                          <span className="text-xs text-slate-500">
                            ({b.bus_number} • {b.route_name})
                          </span>
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {log
                          ? `Status: ${log.status} • In: ${log.check_in_time || "-"} • Out: ${
                              log.check_out_time || "-"
                            } • Method: ${log.method}`
                          : "Not marked yet for this date"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ["Present", "Half-Day", "Absent", "Leave"] as TeacherAttendanceStatus[]
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleOverrideDriverAttendance(b.id, st)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            log?.status === st
                              ? "bg-sky-600 text-white shadow-sm"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

            {(staffFilter === "all" || staffFilter === "support_staff") &&
              supportStaff.map((s) => {
                const log = (snapshot?.support_staff_attendance || []).find(
                  (a) =>
                    a.staff_id === s.id && a.attendance_date === attendanceDate
                );
                return (
                  <div
                    key={`sup-${s.id}`}
                    className="p-4 rounded-2xl bg-white/80 border border-teal-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold inline-flex items-center gap-1">
                          <Shield className="w-3 h-3" />
                          Support Staff
                        </span>
                        <p className="font-bold text-sm text-slate-900">
                          {s.full_name}{" "}
                          <span className="text-xs text-slate-500">
                            ({s.designation} • {s.has_smartphone ? "App ON" : "Manual"})
                          </span>
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {log
                          ? `Status: ${log.status} • In: ${log.check_in_time || "-"} • Method: ${log.method}`
                          : "Not marked yet for this date"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ["Present", "Half-Day", "Absent", "Leave"] as TeacherAttendanceStatus[]
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            handleOverrideSupportAttendance(s.id, st)
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            log?.status === st
                              ? "bg-teal-600 text-white shadow-sm"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Automated Month-End Unified Staff Payroll */}
      {subTab === "payroll" && (
        <div className="space-y-4">
          <div className="glass-card p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Payroll Month &amp; Year
                </label>
                <input
                  type="month"
                  value={payrollMonth}
                  onChange={(e) => setPayrollMonth(e.target.value)}
                  className="glass-input px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Working Days
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={workingDays}
                  onChange={(e) => setWorkingDays(Number(e.target.value) || 26)}
                  className="glass-input px-3 py-2 text-sm w-24 font-semibold"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGeneratePayroll}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              Auto-Calculate {payrollMonth} Salaries (All Staff)
            </button>
          </div>

          {unifiedPayrollRows.length === 0 ? (
            <div className="glass-card p-8 text-center text-sm text-slate-500">
              Click{" "}
              <strong>&quot;Auto-Calculate {payrollMonth} Salaries&quot;</strong>{" "}
              above to compute working days, attendance deductions, and net
              salaries for Teachers, Bus Drivers, and Support Staff.
            </div>
          ) : (
            <div className="space-y-3">
              {unifiedPayrollRows.map((row) => {
                const { salary: sal } = row;
                const upiLink = `upi://pay?pa=${encodeURIComponent(
                  row.upiId
                )}&pn=${encodeURIComponent(row.staffName)}&am=${
                  sal.net_salary
                }&cu=INR`;

                return (
                  <div
                    key={row.key}
                    className="glass-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-extrabold text-slate-900">
                          {row.staffName}
                        </h4>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            row.staffType === "driver"
                              ? "bg-sky-100 text-sky-800"
                              : row.staffType === "support_staff"
                              ? "bg-teal-100 text-teal-800"
                              : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {row.roleBadge}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            sal.payment_status === "Paid"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {sal.payment_status}
                        </span>
                        {row.confirmed && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                            Staff Confirmed ✓
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Working: {sal.working_days}d • Present: {sal.present_days}d •
                        Half-Day: {sal.half_days} • Absent: {sal.absent_days}
                      </p>
                      <p className="text-xs text-slate-500">
                        Base: {formatINR(sal.base_salary)} • Deductions:{" "}
                        <span className="text-rose-600 font-semibold">
                          -{formatINR(sal.deduction_amount)}
                        </span>{" "}
                        • Net Payable:{" "}
                        <span className="text-emerald-700 font-extrabold text-sm">
                          {formatINR(sal.net_salary)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {sal.payment_status !== "Paid" ? (
                        <>
                          <a
                            href={upiLink}
                            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Pay via UPI
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setPayModal({
                                salaryId: sal.id,
                                staffType: row.staffType,
                                staffName: row.staffName,
                                netSalary: sal.net_salary,
                              });
                              setPayMode("UPI");
                              setPayUtr("");
                            }}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Mark as Paid
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (row.staffType === "driver" && row.bus) {
                              generateDriverSalarySlipPDF(
                                snapshot!.settings,
                                row.bus,
                                sal as DriverSalary
                              );
                            } else if (
                              row.staffType === "support_staff" &&
                              row.support
                            ) {
                              generateSupportStaffSalarySlipPDF(
                                snapshot!.settings,
                                row.support,
                                sal as SupportStaffSalary
                              );
                            } else if (row.teacher) {
                              generateSalarySlipPDF(
                                snapshot!.settings,
                                row.teacher,
                                sal as TeacherSalary
                              );
                            }
                          }}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download Salary Slip PDF
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === "biometric" && <AdminBiometricTab />}

      {/* Add / Edit Teacher Modal */}
      <GlassModal
        open={Boolean(teacherModal)}
        onClose={() => setTeacherModal(null)}
        title={teacherModal?.id ? "Edit Teacher Profile" : "Add New Teacher"}
      >
        {teacherModal && (
          <form onSubmit={handleSaveTeacher} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={teacherModal.full_name || ""}
                  onChange={(e) =>
                    setTeacherModal({ ...teacherModal, full_name: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  10-Digit Mobile Number
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={teacherModal.mobile || ""}
                  onChange={(e) =>
                    setTeacherModal({ ...teacherModal, mobile: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  UPI ID (for Salary)
                </label>
                <input
                  type="text"
                  value={teacherModal.upi_id || ""}
                  onChange={(e) =>
                    setTeacherModal({ ...teacherModal, upi_id: e.target.value })
                  }
                  placeholder="mobile@upi"
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Assigned Class
                </label>
                <select
                  value={teacherModal.assigned_class_name || ""}
                  onChange={(e) =>
                    setTeacherModal({
                      ...teacherModal,
                      assigned_class_name: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  {Array.from(
                    new Set<string>([
                      ...classes.map((c) => c.name),
                      ...ALL_STANDARD_CLASSES,
                      "All / Subject Teacher",
                    ])
                  ).map((cName) => (
                    <option key={cName} value={cName}>
                      {cName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Monthly Base Salary (₹)
                </label>
                <input
                  type="number"
                  required
                  value={teacherModal.monthly_base_salary ?? 18000}
                  onChange={(e) =>
                    setTeacherModal({
                      ...teacherModal,
                      monthly_base_salary: Number(e.target.value),
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  4-Digit Login PIN
                </label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={teacherModal.pin || "1234"}
                  onChange={(e) =>
                    setTeacherModal({ ...teacherModal, pin: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Subject Specialty
                </label>
                <input
                  type="text"
                  value={teacherModal.subject_specialty || ""}
                  onChange={(e) =>
                    setTeacherModal({
                      ...teacherModal,
                      subject_specialty: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Biometric Device User ID (Optional Mapping)
                </label>
                <input
                  type="text"
                  value={teacherModal.biometric_device_id || ""}
                  onChange={(e) =>
                    setTeacherModal({
                      ...teacherModal,
                      biometric_device_id: e.target.value.trim(),
                    })
                  }
                  placeholder="e.g., 101 on fingerprint machine"
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <PhotoUploadField
                label="Upload Teacher Photo (Optional)"
                photoBase64={teacherModal.photo_base64 || ""}
                onChange={(next) =>
                  setTeacherModal({ ...teacherModal, photo_base64: next })
                }
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold cursor-pointer"
            >
              Save Teacher Profile
            </button>
          </form>
        )}
      </GlassModal>

      {/* Add / Edit Bus Driver Modal */}
      <GlassModal
        open={Boolean(driverModal)}
        onClose={() => setDriverModal(null)}
        title={driverModal?.id ? "Edit Bus Driver Profile" : "Add Bus Driver"}
      >
        {driverModal && (
          <form onSubmit={handleSaveDriver} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver Full Name
                </label>
                <input
                  type="text"
                  required
                  value={driverModal.driver_name || ""}
                  onChange={(e) =>
                    setDriverModal({ ...driverModal, driver_name: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver 10-Digit Mobile
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={driverModal.driver_mobile || ""}
                  onChange={(e) =>
                    setDriverModal({ ...driverModal, driver_mobile: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Bus Registration Number
                </label>
                <input
                  type="text"
                  required
                  value={driverModal.bus_number || ""}
                  onChange={(e) =>
                    setDriverModal({ ...driverModal, bus_number: e.target.value })
                  }
                  placeholder="UP-32-VS-1042"
                  className="glass-input w-full px-3 py-2 text-sm uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Route Name
                </label>
                <input
                  type="text"
                  required
                  value={driverModal.route_name || ""}
                  onChange={(e) =>
                    setDriverModal({ ...driverModal, route_name: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver UPI ID
                </label>
                <input
                  type="text"
                  value={driverModal.driver_upi_id || ""}
                  onChange={(e) =>
                    setDriverModal({ ...driverModal, driver_upi_id: e.target.value })
                  }
                  placeholder="mobile@upi"
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Monthly Base Salary (₹)
                </label>
                <input
                  type="number"
                  required
                  value={driverModal.driver_monthly_salary ?? 15000}
                  onChange={(e) =>
                    setDriverModal({
                      ...driverModal,
                      driver_monthly_salary: Number(e.target.value),
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  4-Digit Login PIN
                </label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={driverModal.driver_pin || "1234"}
                  onChange={(e) =>
                    setDriverModal({ ...driverModal, driver_pin: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Stops (Comma-Separated)
                </label>
                <input
                  type="text"
                  value={driverStopsInput}
                  onChange={(e) => setDriverStopsInput(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <PhotoUploadField
                label="Upload Driver Photo (Optional)"
                photoBase64={driverModal.driver_photo_base64 || ""}
                onChange={(next) =>
                  setDriverModal({ ...driverModal, driver_photo_base64: next })
                }
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold cursor-pointer"
            >
              Save Bus Driver Profile
            </button>
          </form>
        )}
      </GlassModal>

      {/* Add / Edit Hybrid Support Staff Modal */}
      <GlassModal
        open={Boolean(supportModal)}
        onClose={() => setSupportModal(null)}
        title={supportModal?.id ? "Edit Support Staff" : "Add Support Staff"}
        subtitle="Guard, Peon, Sweeper, or Ayah (Manual P/A by default, or enable Smartphone Login)"
      >
        {supportModal && (
          <form onSubmit={handleSaveSupportStaff} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={supportModal.full_name || ""}
                  onChange={(e) =>
                    setSupportModal({ ...supportModal, full_name: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Designation
                </label>
                <select
                  value={supportModal.designation || "Security Guard"}
                  onChange={(e) =>
                    setSupportModal({
                      ...supportModal,
                      designation: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  {SUPPORT_DESIGNATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  10-Digit Mobile Number
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={supportModal.mobile || ""}
                  onChange={(e) =>
                    setSupportModal({ ...supportModal, mobile: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  UPI ID (for Salary)
                </label>
                <input
                  type="text"
                  value={supportModal.upi_id || ""}
                  onChange={(e) =>
                    setSupportModal({ ...supportModal, upi_id: e.target.value })
                  }
                  placeholder="mobile@upi"
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Base Monthly Salary (₹)
                </label>
                <input
                  type="number"
                  required
                  value={supportModal.monthly_base_salary ?? 12000}
                  onChange={(e) =>
                    setSupportModal({
                      ...supportModal,
                      monthly_base_salary: Number(e.target.value),
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  4-Digit PIN (if Smartphone ON)
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={supportModal.pin || "1234"}
                  onChange={(e) =>
                    setSupportModal({ ...supportModal, pin: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Biometric Device User ID (Optional)
                </label>
                <input
                  type="text"
                  value={supportModal.biometric_device_id || ""}
                  onChange={(e) =>
                    setSupportModal({
                      ...supportModal,
                      biometric_device_id: e.target.value.trim(),
                    })
                  }
                  placeholder="e.g., 201 on machine"
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Has Smartphone (App Login Enabled)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Leave OFF for keypad phones (Admin marks P/A manually). Turn ON
                    to allow Gate QR &amp; self payslip access.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(supportModal.has_smartphone)}
                  onClick={() =>
                    setSupportModal({
                      ...supportModal,
                      has_smartphone: !supportModal.has_smartphone,
                    })
                  }
                  className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 ${
                    supportModal.has_smartphone ? "bg-emerald-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      supportModal.has_smartphone ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <PhotoUploadField
                label="Upload Support Staff Photo (Optional)"
                photoBase64={supportModal.photo_base64 || ""}
                onChange={(next) =>
                  setSupportModal({ ...supportModal, photo_base64: next })
                }
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold cursor-pointer"
            >
              Save Support Staff Profile
            </button>
          </form>
        )}
      </GlassModal>

      {/* Mark Salary Paid Modal */}
      <GlassModal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={`Confirm Salary Payment — ${payModal?.staffName || ""}`}
        maxWidth="max-w-md"
      >
        {payModal && (
          <form onSubmit={handleConfirmPaid} className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
              Net Salary Payable:{" "}
              <strong className="text-emerald-800 text-sm">
                {formatINR(payModal.netSalary)}
              </strong>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Payment Mode
              </label>
              <select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value)}
                className="glass-input w-full px-3 py-2 text-sm"
              >
                <option value="UPI">UPI Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">NEFT / IMPS Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                UTR / Transaction Reference (if UPI/Bank)
              </label>
              <input
                type="text"
                value={payUtr}
                onChange={(e) => setPayUtr(e.target.value)}
                placeholder="e.g. 612345678901"
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold cursor-pointer"
            >
              Mark Paid &amp; Publish PDF Slip
            </button>
          </form>
        )}
      </GlassModal>

      {/* Printable School Gate QR Poster Modal */}
      <GlassModal
        open={gateQrOpen}
        onClose={() => setGateQrOpen(false)}
        title="Official School Gate Attendance QR"
        subtitle="Print and laminate this poster at the School Main Entrance"
        maxWidth="max-w-md"
      >
        <div className="text-center space-y-4 p-4 rounded-2xl bg-white border border-slate-200">
          <p className="text-base font-extrabold text-indigo-900">
            {snapshot!.settings.school_name}
          </p>
          <p className="text-xs text-slate-500">
            STAFF SMART ATTENDANCE • TEACHERS, DRIVERS &amp; SUPPORT STAFF
          </p>
          <div className="inline-block p-4 rounded-2xl bg-white border-2 border-indigo-200 shadow-sm">
            <QRCodeSVG
              value={snapshot!.settings.gate_qr_token}
              size={200}
              level="H"
            />
          </div>
          <p className="text-[11px] font-mono text-slate-500">
            Token: {snapshot!.settings.gate_qr_token} •{" "}
            {snapshot!.settings.geofence_radius_m}m GPS Geofence Active
          </p>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print A4 Gate QR Poster
          </button>
        </div>
      </GlassModal>

      <ShareLoginModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
}
