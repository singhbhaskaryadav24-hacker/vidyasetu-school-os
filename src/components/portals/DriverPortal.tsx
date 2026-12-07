"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bus,
  CheckCircle2,
  Download,
  IdCard,
  MapPin,
  PhoneCall,
  Play,
  QrCode,
  Square,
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
  generateDriverSalarySlipPDF,
  generateStaffIDCardPDF,
} from "@/lib/pdfGenerator";

export function DriverPortal() {
  const { snapshot, session, logout, runAction } = useSchool();
  const [activeTab, setActiveTab] = useState("trip");
  const [qrOpen, setQrOpen] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState("");
  const [lastCoords, setLastCoords] = useState<{
    lat: number;
    lng: number;
    time: string;
  } | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const latestPosRef = useRef<{ lat: number; lng: number; speed: number } | null>(
    null
  );

  const today = getTodayISO();
  const bus = snapshot!.buses.find(
    (b) => !b.is_deleted && b.id === session?.busId
  );
  const assignedStudents = snapshot!.students.filter(
    (s) => !s.is_deleted && s.bus_id === bus?.id
  );
  const todayDriverLog = (snapshot?.driver_attendance || []).find(
    (a) => a.bus_id === bus?.id && a.attendance_date === today
  );
  const mySalaries = (snapshot?.driver_salaries || []).filter(
    (s) => !s.is_deleted && s.bus_id === bus?.id
  );

  const stopTrackingHandles = () => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTrackingHandles();
  }, []);

  if (!bus) {
    return (
      <div className="p-8 text-center">
        <p className="font-bold">Assigned bus not found.</p>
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

  const pushPosition = async (
    tripAction: "start" | "ping" | "end",
    lat: number,
    lng: number,
    speedKmh = 25
  ) => {
    await runAction("UPDATE_BUS_TRIP", {
      bus_id: bus.id,
      trip_action: tripAction,
      latitude: lat,
      longitude: lng,
      speed_kmh: speedKmh,
    });
    setLastCoords({
      lat,
      lng,
      time: new Date().toLocaleTimeString(),
    });
  };

  const handleStartTrip = () => {
    if (!navigator.geolocation) {
      toast.error("GPS not supported on this device.");
      return;
    }

    toast.info("Starting live GPS broadcast & marking attendance...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const speed = pos.coords.speed
          ? Math.round(pos.coords.speed * 3.6)
          : 24;
        latestPosRef.current = { lat, lng, speed };
        await pushPosition("start", lat, lng, speed);
        toast.success(
          "Trip Started! Live GPS active (15s) & Today's Attendance marked Present."
        );

        watchIdRef.current = navigator.geolocation.watchPosition(
          (p) => {
            latestPosRef.current = {
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              speed: p.coords.speed ? Math.round(p.coords.speed * 3.6) : 24,
            };
          },
          () => undefined,
          { enableHighAccuracy: true }
        );

        timerRef.current = setInterval(() => {
          const cur = latestPosRef.current;
          if (cur) {
            pushPosition("ping", cur.lat, cur.lng, cur.speed);
          }
        }, 15000);
      },
      async (err) => {
        toast.warning(
          `Device GPS unavailable (${err.message}). Marked Present & started trip using Campus GPS.`
        );
        await pushPosition(
          "start",
          snapshot!.settings.campus_lat,
          snapshot!.settings.campus_lng,
          20
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleEndTrip = async () => {
    stopTrackingHandles();
    const cur = latestPosRef.current;
    await pushPosition(
      "end",
      cur?.lat || snapshot!.settings.campus_lat,
      cur?.lng || snapshot!.settings.campus_lng,
      0
    );
    toast.success("Trip Ended! Check-out time recorded.");
  };

  const handleQrAttendance = (qrToken: string) => {
    if (!navigator.geolocation) {
      toast.error("GPS Geolocation is required for Gate QR attendance.");
      return;
    }
    toast.info("Verifying 50m campus geofence for Gate QR...");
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
        setGpsStatusText(`Campus Gate QR Verified (${dist}m from school gate) ✓`);
        await runAction(
          "MARK_DRIVER_ATTENDANCE",
          {
            bus_id: bus.id,
            attendance_date: today,
            method: "QR",
            mode: "check_in",
            lat,
            lng,
            qr_token: qrToken,
          },
          { silentToast: `Gate QR Attendance Marked Present (${dist}m)!` }
        );
      },
      (err) => {
        toast.error(`GPS Permission Error: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const navItems: NavItem[] = [
    { id: "trip", label: "Trip & Attendance", icon: Bus },
    { id: "salary", label: "My Profile & Salary", icon: Wallet },
  ];

  return (
    <PortalShell
      role="driver"
      roleLabel={`Driver • ${bus.bus_number}`}
      userName={bus.driver_name}
      settings={snapshot!.settings}
      mode={snapshot!.mode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={logout}
      headerExtra={
        <div className="flex items-center gap-2">
          <LiveStatusPill
            label={
              todayDriverLog
                ? `Today: ${todayDriverLog.status}`
                : "Attendance Pending"
            }
            tone={todayDriverLog ? "indigo" : "amber"}
            pulse={!todayDriverLog}
          />
          <LiveStatusPill
            label={bus.is_trip_active ? "GPS Broadcasting" : "Trip Stopped"}
            tone={bus.is_trip_active ? "emerald" : "slate"}
            pulse={bus.is_trip_active}
          />
        </div>
      }
    >
      {activeTab === "trip" && (
        <div className="max-w-3xl mx-auto space-y-5">
          {/* Route Info & Today's Attendance Status */}
          <div className="glass-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase text-indigo-600">
                  {bus.bus_number}
                </p>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {bus.route_name}
                </h2>
              </div>
              <LiveStatusPill
                label={bus.is_trip_active ? "LIVE ON ROUTE" : "IDLE"}
                tone={bus.is_trip_active ? "emerald" : "slate"}
                pulse={bus.is_trip_active}
              />
            </div>
            <p className="text-xs text-slate-600">
              Stops: {bus.stops.join(" → ")}
            </p>

            {todayDriverLog ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-800">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Today&apos;s Attendance: {todayDriverLog.status} (via{" "}
                  {todayDriverLog.method})
                </span>
                <span>
                  In: {todayDriverLog.check_in_time || "-"} • Out:{" "}
                  {todayDriverLog.check_out_time || "On Duty"}
                </span>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                Tap <strong>&quot;🟢 Start Trip&quot;</strong> below to
                automatically mark today&apos;s attendance, or use{" "}
                <strong>&quot;Scan Gate QR&quot;</strong> if the bus is parked
                today.
              </div>
            )}

            {lastCoords && (
              <p className="text-xs font-mono text-emerald-700 flex items-center gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5" />
                Last Ping: {lastCoords.lat.toFixed(5)},{" "}
                {lastCoords.lng.toFixed(5)} at {lastCoords.time}
              </p>
            )}
          </div>

          {/* Two Oversized Tactile Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={handleStartTrip}
              className="p-7 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 hover:brightness-105 text-white shadow-xl shadow-emerald-500/25 flex flex-col items-center justify-center gap-3 text-center transition-all active:scale-95 cursor-pointer"
            >
              <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center">
                <Play className="w-8 h-8 fill-white" />
              </div>
              <div>
                <p className="text-lg font-extrabold">🟢 Start Trip</p>
                <p className="text-xs text-emerald-100">
                  Auto-Marks Present + Live GPS (15s)
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleEndTrip}
              className="p-7 rounded-3xl bg-gradient-to-br from-rose-500 to-red-600 hover:brightness-105 text-white shadow-xl shadow-rose-500/25 flex flex-col items-center justify-center gap-3 text-center transition-all active:scale-95 cursor-pointer"
            >
              <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center">
                <Square className="w-8 h-8 fill-white" />
              </div>
              <div>
                <p className="text-lg font-extrabold">🔴 End Trip</p>
                <p className="text-xs text-rose-100">
                  Reached School / Record Check-Out
                </p>
              </div>
            </button>
          </div>

          {/* Backup Gate QR Attendance Button */}
          <div className="glass-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Bus Not Running Today? Mark Campus Attendance via Gate QR
                </h3>
                <p className="text-xs text-slate-500">
                  Scans the School Entrance QR within{" "}
                  {snapshot!.settings.geofence_radius_m}m GPS geofence
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                Scan Gate QR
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

          {/* Assigned Students with 1-Tap Parent Call */}
          <div className="glass-card p-5 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">
              Assigned Students ({assignedStudents.length})
            </h3>
            {assignedStudents.length === 0 ? (
              <p className="text-xs text-slate-500">
                No students assigned to this bus yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {assignedStudents.map((st) => (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-2xl bg-white/80 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-sm text-slate-900">
                        {st.student_name}{" "}
                        <span className="text-xs text-slate-500">
                          ({st.class_name})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Father: {st.father_name} • {st.address || "Campus Route"}
                      </p>
                    </div>
                    <a
                      href={`tel:${st.mobile}`}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Call Parent
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "salary" && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {bus.driver_photo_base64 ? (
                <img
                  src={bus.driver_photo_base64}
                  alt={bus.driver_name}
                  className="w-12 h-12 rounded-xl object-cover border border-sky-200 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-700 font-extrabold text-sm flex items-center justify-center">
                  {bus.driver_name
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
                  Base Salary: {formatINR(bus.driver_monthly_salary || 15000)}/mo •
                  UPI: {bus.driver_upi_id || `${bus.driver_mobile}@upi`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                generateStaffIDCardPDF(snapshot!.settings, {
                  fullName: bus.driver_name,
                  role: "BUS DRIVER",
                  code: bus.bus_number,
                  assignmentLabel: `Bus Route: ${bus.route_name}`,
                  mobile: bus.driver_mobile,
                  extraLine: `Stops: ${bus.stops.slice(0, 3).join(", ")}`,
                  photoBase64: bus.driver_photo_base64,
                })
              }
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              <IdCard className="w-4 h-4" />
              ID Card PDF
            </button>
          </div>

          {mySalaries.length === 0 ? (
            <div className="glass-card p-8 text-center text-sm text-slate-500">
              No salary slips published yet. Admin can auto-calculate payroll under
              Teachers &amp; Payroll → Unified Staff Payroll.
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
                    {sal.utr_reference && (
                      <p className="text-[11px] font-mono text-slate-500">
                        {sal.payment_mode} • UTR: {sal.utr_reference}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sal.payment_status === "Paid" && !sal.driver_confirmed && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            "CONFIRM_SALARY_RECEIVED",
                            { salary_id: sal.id, staff_type: "driver" },
                            { silentToast: "Confirmed salary receipt!" }
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Received ✓
                      </button>
                    )}
                    {sal.driver_confirmed && (
                      <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold">
                        Confirmed ✓
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        generateDriverSalarySlipPDF(
                          snapshot!.settings,
                          bus,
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
        onScanned={handleQrAttendance}
      />
    </PortalShell>
  );
}
