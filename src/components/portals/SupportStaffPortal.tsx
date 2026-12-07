"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Download,
  IdCard,
  LocateFixed,
  QrCode,
  Shield,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { LiveStatusPill, NavItem, PortalShell } from "@/components/GlassUI";
import { QrScannerModal } from "@/components/QrScannerModal";
import {
  calculateHaversineDistanceMeters,
  formatINR,
  getTodayISO,
} from "@/lib/geo";
import {
  generateStaffIDCardPDF,
  generateSupportStaffSalarySlipPDF,
} from "@/lib/pdfGenerator";

export function SupportStaffPortal() {
  const { snapshot, session, logout, runAction } = useSchool();
  const [activeTab, setActiveTab] = useState("attendance");
  const [qrOpen, setQrOpen] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState("");

  const today = getTodayISO();
  const staff = (snapshot?.support_staff || []).find(
    (s) => !s.is_deleted && s.id === session?.userId
  );

  if (!staff) {
    return (
      <div className="p-8 text-center">
        <p className="font-bold">Support Staff account not found.</p>
        <button
          type="button"
          onClick={logout}
          className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
        >
          Back to Login
        </button>
      </div>
    );
  }

  const todayLog = (snapshot?.support_staff_attendance || []).find(
    (a) => a.staff_id === staff.id && a.attendance_date === today
  );
  const mySalaries = (snapshot?.support_staff_salaries || []).filter(
    (s) => !s.is_deleted && s.staff_id === staff.id
  );

  const verifyGeofenceAndMark = (
    method: "QR" | "GPS",
    mode: "check_in" | "check_out",
    qrToken?: string
  ) => {
    if (!navigator.geolocation) {
      toast.error("GPS Geolocation is not supported on this device.");
      return;
    }
    toast.info("Verifying 50m campus GPS location...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const dist = calculateHaversineDistanceMeters(
          lat,
          lng,
          snapshot!.settings.campus_lat,
          snapshot!.settings.campus_lng
        );
        const radius = snapshot!.settings.geofence_radius_m || 50;
        if (dist > radius) {
          const msg = `Outside ${radius}m Campus Geofence! Current distance: ${dist} meters from school gate.`;
          setGpsStatusText(msg);
          toast.error(msg);
          return;
        }
        setGpsStatusText(`Campus Verified (${dist}m from school gate) ✓`);
        await runAction(
          "MARK_SUPPORT_STAFF_ATTENDANCE",
          {
            staff_id: staff.id,
            attendance_date: today,
            method,
            mode,
            lat,
            lng,
            qr_token: qrToken,
          },
          {
            silentToast:
              mode === "check_out"
                ? `Checked out cleanly (${dist}m)`
                : `Attendance marked via ${method} (${dist}m from campus)!`,
          }
        );
      },
      (err) => {
        toast.error(`GPS Permission Error: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const navItems: NavItem[] = [
    { id: "attendance", label: "Gate QR Attendance", icon: QrCode },
    { id: "profile", label: "My Profile & Salary", icon: Wallet },
  ];

  return (
    <PortalShell
      role="teacher"
      roleLabel={`Support Staff • ${staff.designation}`}
      userName={staff.full_name}
      settings={snapshot!.settings}
      mode={snapshot!.mode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={logout}
      headerExtra={
        <LiveStatusPill
          label={
            todayLog ? `Today: ${todayLog.status}` : "Check-In Pending"
          }
          tone={todayLog ? "emerald" : "amber"}
          pulse={!todayLog}
        />
      }
    >
      {activeTab === "attendance" && (
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Self Attendance (Gate QR +{" "}
                  {snapshot!.settings.geofence_radius_m}m GPS Lock)
                </h2>
                <p className="text-xs text-slate-500">
                  Scan the School Entrance QR or use 1-Click GPS Check-In / Out
                </p>
              </div>
              {todayLog && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                  {todayLog.status} • In: {todayLog.check_in_time || "-"} • Out:{" "}
                  {todayLog.check_out_time || "Active"}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="p-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <QrCode className="w-5 h-5" />
                Scan Gate QR
              </button>
              <button
                type="button"
                onClick={() => verifyGeofenceAndMark("GPS", "check_in")}
                className="p-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <LocateFixed className="w-5 h-5" />
                1-Click GPS Check-In
              </button>
              <button
                type="button"
                onClick={() => verifyGeofenceAndMark("GPS", "check_out")}
                className="p-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5 text-amber-400" />
                GPS Check-Out
              </button>
            </div>

            {gpsStatusText && (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  gpsStatusText.includes("Outside")
                    ? "bg-rose-50 border-rose-200 text-rose-700"
                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                {gpsStatusText}
              </div>
            )}
          </div>

          <div className="glass-card p-5 flex items-center gap-3 text-xs text-slate-600">
            <Shield className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>
              Your smartphone login is enabled by School Admin. You can also view
              your official Staff ID Card and Salary Slips under{" "}
              <strong>My Profile &amp; Salary</strong>.
            </span>
          </div>
        </div>
      )}

      {activeTab === "profile" && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {staff.photo_base64 ? (
                <img
                  src={staff.photo_base64}
                  alt={staff.full_name}
                  className="w-12 h-12 rounded-xl object-cover border border-teal-200 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-teal-100 text-teal-800 font-extrabold text-sm flex items-center justify-center">
                  {staff.full_name
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  My Profile, Staff ID &amp; Salary Slips
                </h2>
                <p className="text-xs text-slate-500">
                  {staff.employee_code} • {staff.designation} • +91 {staff.mobile}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                generateStaffIDCardPDF(snapshot!.settings, {
                  fullName: staff.full_name,
                  role: "TEACHER",
                  code: staff.employee_code,
                  assignmentLabel: `Designation: ${staff.designation}`,
                  mobile: staff.mobile,
                  extraLine: `UPI: ${staff.upi_id || `${staff.mobile}@upi`}`,
                  photoBase64: staff.photo_base64,
                })
              }
              className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              <IdCard className="w-4 h-4" />
              ID Card PDF
            </button>
          </div>

          {mySalaries.length === 0 ? (
            <div className="glass-card p-8 text-center text-sm text-slate-500">
              No salary slips published yet.
            </div>
          ) : (
            <div className="space-y-3">
              {mySalaries.map((sal) => (
                <div
                  key={sal.id}
                  className="glass-card p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-900">
                        Salary Month: {sal.month_year}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          sal.payment_status === "Paid"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {sal.payment_status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Present: {sal.present_days}/{sal.working_days} days • Base:{" "}
                      {formatINR(sal.base_salary)} • Deductions: -
                      {formatINR(sal.deduction_amount)} • Net:{" "}
                      <strong className="text-emerald-700">
                        {formatINR(sal.net_salary)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sal.payment_status === "Paid" && !sal.staff_confirmed && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            "CONFIRM_SALARY_RECEIVED",
                            { salary_id: sal.id, staff_type: "support_staff" },
                            { silentToast: "Confirmed salary receipt!" }
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Received ✓
                      </button>
                    )}
                    {sal.staff_confirmed && (
                      <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold">
                        Confirmed ✓
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        generateSupportStaffSalarySlipPDF(
                          snapshot!.settings,
                          staff,
                          sal
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF Salary Slip
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        expectedToken={snapshot!.settings.gate_qr_token}
        onScanned={(token) => verifyGeofenceAndMark("QR", "check_in", token)}
      />
    </PortalShell>
  );
}
