"use client";

import React, { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Award,
  Bell,
  BookOpen,
  Bus,
  CheckCircle2,
  Download,
  IndianRupee,
  LayoutDashboard,
  PhoneCall,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { LiveStatusPill, NavItem, PortalShell } from "@/components/GlassUI";
import LiveBusMap from "@/components/LiveBusMap";
import { formatINR, getTodayISO } from "@/lib/geo";
import {
  generateFeeReceiptPDF,
  generateReportCardPDF,
} from "@/lib/pdfGenerator";
import { ACADEMIC_MONTHS } from "@/types/school";

export function ParentPortal() {
  const {
    snapshot,
    session,
    logout,
    setActiveStudentId,
    runAction,
    refreshData,
  } = useSchool();
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [utrInput, setUtrInput] = useState("");

  const siblings = useMemo(() => {
    const ids = new Set(session?.studentIds || []);
    return (snapshot?.students || []).filter(
      (s) => !s.is_deleted && (ids.has(s.id) || s.mobile === session?.identifier)
    );
  }, [snapshot?.students, session]);

  const student =
    siblings.find((s) => s.id === session?.activeStudentId) || siblings[0];

  const today = getTodayISO();

  const bus = snapshot?.buses.find((b) => !b.is_deleted && b.id === student?.bus_id);
  const busLoc = snapshot?.bus_locations.find((l) => l.bus_id === bus?.id);

  // Auto-poll live bus position every 10s when trip is active
  useEffect(() => {
    if (!bus?.is_trip_active) return;
    const timer = setInterval(() => {
      refreshData(true);
    }, 10000);
    return () => clearInterval(timer);
  }, [bus?.is_trip_active, refreshData]);

  if (!student) {
    return (
      <div className="p-8 text-center">
        <p className="font-bold">Student profile not found.</p>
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

  const todayAtt = snapshot!.student_attendance.find(
    (a) => a.student_id === student.id && a.attendance_date === today
  );

  const studentHomework = snapshot!.homework.filter(
    (h) => !h.is_deleted && h.class_name === student.class_name
  );

  const notices = snapshot!.notices.filter(
    (n) =>
      !n.is_deleted &&
      (n.target_audience === "All" || n.target_audience === "Parents")
  );

  const monthlyFee =
    snapshot!.classes.find(
      (c) => !c.is_deleted && c.name === student.class_name
    )?.monthly_tuition_fee || 1500;

  const studentPayments = snapshot!.fee_payments.filter(
    (p) => !p.is_deleted && p.student_id === student.id
  );

  const paidMonths = new Set<string>();
  const pendingMonths = new Set<string>();
  studentPayments.forEach((p) => {
    if (p.verification_status === "Approved") {
      p.months_paid.forEach((m) => paidMonths.add(m));
    } else if (p.verification_status === "Pending") {
      p.months_paid.forEach((m) => pendingMonths.add(m));
    }
  });

  const studentMarks = snapshot!.exam_marks.filter(
    (m) => m.student_id === student.id
  );

  const amountToPay = selectedMonths.length * monthlyFee;
  const upiUri = `upi://pay?pa=${encodeURIComponent(
    snapshot!.settings.upi_id
  )}&pn=${encodeURIComponent(snapshot!.settings.school_name)}&am=${
    amountToPay || monthlyFee
  }&tn=${encodeURIComponent(`${student.admission_id} ${student.student_name}`)}&cu=INR`;

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMonths.length) {
      toast.error("Select at least one due month first.");
      return;
    }
    if (!/^\d{12}$/.test(utrInput.trim())) {
      toast.error("Please enter a valid 12-digit UPI UTR / Transaction ID.");
      return;
    }
    const res = await runAction(
      "RECORD_FEE_PAYMENT",
      {
        student_id: student.id,
        months_paid: selectedMonths,
        amount_paid: amountToPay,
        payment_mode: "Online-UTR",
        utr_number: utrInput.trim(),
        collected_by: "Parent Online",
        remarks: `Parent UPI UTR submitted for ${student.student_name}`,
      },
      { silentToast: "UTR submitted! Office Clerk will verify and issue official receipt." }
    );
    if (res) {
      setSelectedMonths([]);
      setUtrInput("");
    }
  };

  const navItems: NavItem[] = [
    { id: "overview", label: "Dashboard & Homework", icon: LayoutDashboard },
    { id: "bus", label: "Live Bus Tracker", icon: Bus },
    { id: "fees", label: "Fees & UPI Pay", icon: IndianRupee },
    { id: "results", label: "Report Card", icon: Award },
  ];

  return (
    <PortalShell
      role="parent"
      roleLabel={`Parent • ${student.class_name}`}
      userName={`${student.student_name} (${student.admission_id})`}
      settings={snapshot!.settings}
      mode={snapshot!.mode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={logout}
      headerExtra={
        siblings.length > 1 ? (
          <div className="flex items-center gap-1.5 bg-white/80 border border-indigo-200 rounded-xl p-1">
            <Users className="w-3.5 h-3.5 text-indigo-600 ml-1.5" />
            {siblings.map((sib) => (
              <button
                key={sib.id}
                type="button"
                onClick={() => {
                  setActiveStudentId(sib.id);
                  setSelectedMonths([]);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  sib.id === student.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-indigo-50"
                }`}
              >
                {sib.student_name.split(" ")[0]} ({sib.class_name})
              </button>
            ))}
          </div>
        ) : null
      }
    >
      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* Today's Live Attendance & Quick Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              className={`glass-card p-5 border-l-4 ${
                todayAtt?.status === "Present"
                  ? "border-l-emerald-500"
                  : todayAtt?.status === "Absent"
                  ? "border-l-rose-500"
                  : "border-l-amber-500"
              }`}
            >
              <p className="text-xs font-bold text-slate-500 uppercase">
                Today&apos;s Attendance ({today})
              </p>
              <p className="text-2xl font-extrabold mt-1 text-slate-900">
                {todayAtt?.status || "Not Marked Yet"}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {student.student_name} • Roll #{student.roll_number}
              </p>
            </div>

            <div className="glass-card p-5">
              <p className="text-xs font-bold text-slate-500 uppercase">
                School Bus Status
              </p>
              <div className="mt-2">
                <LiveStatusPill
                  label={
                    bus?.is_trip_active
                      ? `${bus.bus_number} Live on Route`
                      : bus
                      ? `${bus.bus_number} — Trip Not Started`
                      : "Self Drop"
                  }
                  tone={bus?.is_trip_active ? "emerald" : "slate"}
                  pulse={Boolean(bus?.is_trip_active)}
                />
              </div>
              {bus && (
                <button
                  type="button"
                  onClick={() => setActiveTab("bus")}
                  className="mt-3 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  Open Live Bus Map →
                </button>
              )}
            </div>

            <div className="glass-card p-5">
              <p className="text-xs font-bold text-slate-500 uppercase">
                Fee Ledger Summary
              </p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                {paidMonths.size} / 12 Months Paid
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("fees")}
                className="mt-2 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                Pay Online via UPI / View Receipts →
              </button>
            </div>
          </div>

          {/* Today's Homework & School Notices */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 glass-card p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                Homework Feed ({student.class_name})
              </h2>
              {studentHomework.length === 0 ? (
                <p className="text-xs text-slate-500">No homework posted yet.</p>
              ) : (
                <div className="space-y-3">
                  {studentHomework.map((hw) => (
                    <div
                      key={hw.id}
                      className="p-4 rounded-2xl bg-white/80 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                          {hw.subject}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {hw.homework_date} • By {hw.teacher_name}
                        </span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {hw.title}
                      </h3>
                      <p className="text-xs text-slate-600">{hw.instructions}</p>
                      {hw.attachment_base64 && (
                        <img
                          src={hw.attachment_base64}
                          alt={hw.title}
                          className="max-h-52 rounded-xl border border-slate-200"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 glass-card p-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-600" />
                School Notice Board
              </h2>
              <div className="space-y-2.5">
                {notices.map((n) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-xl bg-white/80 border border-slate-200 space-y-1"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        n.priority === "Urgent"
                          ? "bg-rose-100 text-rose-700"
                          : n.priority === "Important"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      {n.priority}
                    </span>
                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-600">{n.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "bus" && (
        <div className="glass-card p-5 space-y-4">
          {bus ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    🚌 {bus.bus_number} — {bus.route_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Driver: <strong>{bus.driver_name}</strong> • Stops:{" "}
                    {bus.stops.join(" → ")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <LiveStatusPill
                    label={bus.is_trip_active ? "Live on Route" : "Trip Not Started"}
                    tone={bus.is_trip_active ? "emerald" : "slate"}
                    pulse={bus.is_trip_active}
                  />
                  <a
                    href={`tel:${bus.driver_mobile}`}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Call Driver
                  </a>
                </div>
              </div>

              <LiveBusMap
                busLat={busLoc?.latitude || snapshot!.settings.campus_lat}
                busLng={busLoc?.longitude || snapshot!.settings.campus_lng}
                busNumber={bus.bus_number}
                routeName={bus.route_name}
                speedKmh={busLoc?.speed_kmh || 0}
                updatedAt={busLoc?.updated_at || new Date().toISOString()}
                campusLat={snapshot!.settings.campus_lat}
                campusLng={snapshot!.settings.campus_lng}
                schoolName={snapshot!.settings.school_name}
              />
            </>
          ) : (
            <p className="text-sm text-slate-500">
              No school bus assigned for {student.student_name} (Self / Parent
              Drop).
            </p>
          )}
        </div>
      )}

      {activeTab === "fees" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 glass-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Fee Ledger & Month Selection
                </h2>
                <p className="text-xs text-slate-500">
                  Monthly Tuition: {formatINR(monthlyFee)} • Select due months to pay via UPI
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {ACADEMIC_MONTHS.map((m) => {
                const isPaid = paidMonths.has(m);
                const isPending = pendingMonths.has(m);
                const isPicked = selectedMonths.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={isPaid || isPending}
                    onClick={() =>
                      setSelectedMonths((prev) =>
                        prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
                      )
                    }
                    className={`p-2.5 rounded-xl border text-xs font-bold ${
                      isPaid
                        ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-800"
                        : isPending
                        ? "bg-amber-100 border-amber-300 text-amber-800"
                        : isPicked
                        ? "bg-indigo-600 border-indigo-600 text-white shadow-md cursor-pointer"
                        : "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 cursor-pointer"
                    }`}
                  >
                    <div>{m}</div>
                    <div className="text-[10px] font-medium mt-0.5">
                      {isPaid
                        ? "Paid ✓"
                        : isPending
                        ? "Verifying..."
                        : isPicked
                        ? "Selected"
                        : "Due"}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-extrabold uppercase text-slate-500">
                Download Official Fee Receipts
              </h3>
              {studentPayments.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-white/80 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <strong className="font-mono text-indigo-700">
                      {p.receipt_no}
                    </strong>{" "}
                    • {formatINR(p.amount_paid)} • {p.months_paid.join(", ")}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.verification_status === "Approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : p.verification_status === "Pending"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {p.verification_status}
                    </span>
                    {p.verification_status === "Approved" && (
                      <button
                        type="button"
                        onClick={() =>
                          generateFeeReceiptPDF(snapshot!.settings, student, p)
                        }
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        PDF
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSubmitUtr}
            className="lg:col-span-5 glass-card p-5 space-y-4 h-fit"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Scan School UPI QR & Submit UTR
            </h3>
            <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
              <div className="inline-block p-2 rounded-xl border border-slate-200">
                {snapshot!.settings.upi_qr_url ? (
                  <img
                    src={snapshot!.settings.upi_qr_url}
                    alt="School UPI QR"
                    className="w-40 h-40 object-contain"
                  />
                ) : (
                  <QRCodeSVG value={upiUri} size={160} />
                )}
              </div>
              <p className="text-xs font-mono font-bold text-indigo-700">
                {snapshot!.settings.upi_id}
              </p>
              <p className="text-sm font-extrabold text-slate-900">
                Payable: {formatINR(amountToPay)} ({selectedMonths.length} mo)
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                12-Digit UPI UTR / Transaction Reference
              </label>
              <input
                type="text"
                required
                maxLength={12}
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ""))}
                placeholder="e.g. 612345678901"
                className="glass-input w-full px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedMonths.length}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Submit UTR for Clerk Verification
            </button>
          </form>
        </div>
      )}

      {activeTab === "results" && (
        <div className="space-y-4">
          <div className="glass-card p-5">
            <h2 className="text-lg font-extrabold text-slate-900">
              Academic Report Cards — {student.student_name}
            </h2>
            <p className="text-xs text-slate-500">
              View published exam results and download official PDF Report Cards
            </p>
          </div>

          {studentMarks.length === 0 ? (
            <div className="glass-card p-8 text-center text-sm text-slate-500">
              No exam results published yet for {student.student_name}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {studentMarks.map((mark) => {
                const exam = snapshot!.exams.find((e) => e.id === mark.exam_id);
                if (!exam) return null;
                return (
                  <div key={mark.id} className="glass-card p-5 space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          {exam.exam_name} ({exam.academic_year})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Total: {mark.total_marks} / {mark.max_total_marks} •{" "}
                          {mark.percentage}%
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 font-extrabold text-sm">
                        Grade {mark.grade}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {Object.entries(mark.subject_marks).map(([sub, score]) => (
                        <div
                          key={sub}
                          className="flex justify-between p-2 rounded-lg bg-white/75"
                        >
                          <span className="font-semibold text-slate-700">
                            {sub}
                          </span>
                          <span className="font-bold text-slate-900">
                            {score} / {exam.max_marks_per_subject}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        generateReportCardPDF(
                          snapshot!.settings,
                          student,
                          exam,
                          mark
                        )
                      }
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Download Branded PDF Report Card
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </PortalShell>
  );
}
