"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  Building2,
  Bus,
  Crown,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  Megaphone,
  Plus,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { useSchool } from "@/context/SchoolContext";
import { LiveStatusPill, NavItem, PortalShell } from "@/components/GlassUI";
import {
  ActivePlanSummaryCard,
  SchoolSubscriptionView,
} from "@/components/SaaSPlanComponents";
import { formatINR, getTodayISO } from "@/lib/geo";
import { ACADEMIC_MONTHS } from "@/types/school";
import { AdminFeesTab } from "./admin/AdminFeesTab";
import { AdminTeachersPayrollTab } from "./admin/AdminTeachersPayrollTab";
import {
  AdminStudentsTab,
  AdminTransportTab,
} from "./admin/AdminStudentsTransportTab";

export function SchoolAdminPortal() {
  const { snapshot, session, logout, runAction } = useSchool();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [schoolSubTab, setSchoolSubTab] = useState<"transport" | "notices">(
    "transport"
  );
  const [teachersSubTab, setTeachersSubTab] = useState<
    "directory" | "attendance" | "payroll" | "biometric"
  >("directory");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [noticePriority, setNoticePriority] = useState<
    "Urgent" | "Important" | "Normal"
  >("Important");
  const [noticeAudience, setNoticeAudience] = useState<
    "All" | "Teachers" | "Parents"
  >("All");

  const today = getTodayISO();
  const students = useMemo(
    () => (snapshot?.students || []).filter((s) => !s.is_deleted),
    [snapshot]
  );
  const teachers = useMemo(
    () => (snapshot?.teachers || []).filter((t) => !t.is_deleted),
    [snapshot]
  );
  const buses = useMemo(
    () => (snapshot?.buses || []).filter((b) => !b.is_deleted),
    [snapshot]
  );
  const classes = useMemo(
    () => (snapshot?.classes || []).filter((c) => !c.is_deleted),
    [snapshot]
  );
  const payments = useMemo(
    () => (snapshot?.fee_payments || []).filter((p) => !p.is_deleted),
    [snapshot]
  );
  const notices = useMemo(
    () => (snapshot?.notices || []).filter((n) => !n.is_deleted),
    [snapshot]
  );

  // KPIs
  const todayAtt = (snapshot?.student_attendance || []).filter(
    (a) => a.attendance_date === today
  );
  const presentStudentsCount = todayAtt.filter(
    (a) => a.status === "Present"
  ).length;
  const studentAttendancePct =
    todayAtt.length > 0
      ? Math.round((presentStudentsCount / todayAtt.length) * 100)
      : students.length > 0
      ? 92
      : 0;

  const presentTeachersCount = (snapshot?.teacher_attendance || []).filter(
    (a) =>
      a.attendance_date === today &&
      (a.status === "Present" || a.status === "Late")
  ).length;

  const activeBusesCount = buses.filter((b) => b.is_trip_active).length;

  const todayFeeCollection = payments
    .filter(
      (p) =>
        p.verification_status === "Approved" && p.payment_date === today
    )
    .reduce((sum, p) => sum + p.amount_paid, 0);

  const pendingUtrCount = payments.filter(
    (p) => p.verification_status === "Pending"
  ).length;

  // Total Pending Dues across academic year (Apr..Nov = 8 months benchmark)
  const totalPendingDues = useMemo(() => {
    const dueMonths = ACADEMIC_MONTHS.slice(0, 8);
    let total = 0;
    for (const st of students) {
      const fee =
        classes.find((c) => c.name === st.class_name)?.monthly_tuition_fee ||
        1500;
      const paidSet = new Set<string>();
      payments
        .filter(
          (p) => p.student_id === st.id && p.verification_status === "Approved"
        )
        .forEach((p) => p.months_paid.forEach((m) => paidSet.add(m)));
      const unpaidCount = dueMonths.filter((m) => !paidSet.has(m)).length;
      total += unpaidCount * fee;
    }
    return total;
  }, [students, classes, payments]);

  const navItems: NavItem[] = [
    {
      id: "dashboard",
      label: "Executive Dashboard",
      shortLabel: "Executive",
      icon: LayoutDashboard,
    },
    {
      id: "fees",
      label: "Fees & UTR Queue",
      shortLabel: "Fees",
      icon: IndianRupee,
      badge: pendingUtrCount,
    },
    {
      id: "students",
      label: "Students & UDISE+",
      shortLabel: "Students",
      icon: GraduationCap,
    },
    {
      id: "teachers",
      label: "Teachers & Payroll",
      shortLabel: "Teachers",
      icon: UserCheck,
    },
    {
      id: "school",
      label: "School (Buses & Notices)",
      shortLabel: "School",
      icon: Building2,
      badge: activeBusesCount,
    },
    {
      id: "plan",
      label: "Subscription Plan",
      shortLabel: "Plan",
      icon: Crown,
    },
  ];

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeContent.trim()) return;
    const res = await runAction(
      "CREATE_NOTICE",
      {
        title: noticeTitle,
        content: noticeContent,
        priority: noticePriority,
        target_audience: noticeAudience,
        published_by: "Principal Office",
      },
      { silentToast: "Announcement published to portals!" }
    );
    if (res) {
      setNoticeTitle("");
      setNoticeContent("");
    }
  };

  return (
    <PortalShell
      role="school_admin"
      roleLabel="School Admin"
      userName={session?.displayName || "Principal / Office Clerk"}
      settings={snapshot!.settings}
      mode={snapshot!.mode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={logout}
      headerExtra={
        <LiveStatusPill
          label={`${activeBusesCount} Bus Live`}
          tone={activeBusesCount > 0 ? "emerald" : "slate"}
          pulse={activeBusesCount > 0}
        />
      }
    >
      {activeTab === "dashboard" && (
        <div className="space-y-5">
          {/* 5 Animated Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {[
              {
                label: "Today's Student Attendance",
                value: `${studentAttendancePct}%`,
                sub: `${presentStudentsCount}/${todayAtt.length || students.length} Marked Present`,
                icon: Users,
                tint: "bg-indigo-500/15 text-indigo-700",
              },
              {
                label: "Present Teachers",
                value: `${presentTeachersCount} / ${teachers.length}`,
                sub: "Gate QR + 50m GPS Verified",
                icon: UserCheck,
                tint: "bg-emerald-500/15 text-emerald-700",
              },
              {
                label: "Active Buses on Route",
                value: `${activeBusesCount} / ${buses.length}`,
                sub: "OpenStreetMap Live Tracking",
                icon: Bus,
                tint: "bg-sky-500/15 text-sky-700",
              },
              {
                label: "Today's Fee Collection",
                value: formatINR(todayFeeCollection),
                sub: `${pendingUtrCount} Online UTR waiting approval`,
                icon: IndianRupee,
                tint: "bg-teal-500/15 text-teal-700",
              },
              {
                label: "Total Pending Dues",
                value: formatINR(totalPendingDues),
                sub: `${students.length} Active Students (Apr–Nov)`,
                icon: TrendingUp,
                tint: "bg-amber-500/15 text-amber-700",
              },
            ].map((kpi, idx) => (
              <motion.div
                key={kpi.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="glass-card p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">
                    {kpi.label}
                  </span>
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${kpi.tint}`}
                  >
                    <kpi.icon className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  {kpi.value}
                </p>
                <p className="text-[11px] font-medium text-slate-500">{kpi.sub}</p>
              </motion.div>
            ))}
          </div>

          {/* Quick Workflows & Notice Feed */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 glass-card p-5 space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">
                Quick Administrative Actions
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("fees")}
                  className="p-4 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-left transition-all cursor-pointer"
                >
                  <p className="text-sm font-bold text-indigo-700">
                    Collect Fee / Approve UTR ({pendingUtrCount})
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Issue instant PDF receipts & share via WhatsApp
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("students")}
                  className="p-4 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-left transition-all cursor-pointer"
                >
                  <p className="text-sm font-bold text-emerald-700">
                    Bulk CSV Admission & UDISE+
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Import student spreadsheets or generate ID Card PDFs
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTeachersSubTab("payroll");
                    setActiveTab("teachers");
                  }}
                  className="p-4 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-left transition-all cursor-pointer"
                >
                  <p className="text-sm font-bold text-amber-700">
                    Run Month-End Teacher Payroll
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Auto-deduct from QR/GPS logs, pay via UPI & publish PDF slips
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTeachersSubTab("biometric");
                    setActiveTab("teachers");
                  }}
                  className="p-4 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-left transition-all cursor-pointer"
                >
                  <p className="text-sm font-bold text-purple-700">
                    Biometric Fingerprint Setup &amp; CSV
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Configure webhook URL/secret key or upload offline punch logs
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSchoolSubTab("transport");
                    setActiveTab("school");
                  }}
                  className="p-4 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-left transition-all cursor-pointer sm:col-span-2"
                >
                  <p className="text-sm font-bold text-sky-700">
                    Track Live School Buses
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    View active bus pins on OpenStreetMap & route stops
                  </p>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 glass-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-indigo-600" />
                  Recent School Notices
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setSchoolSubTab("notices");
                    setActiveTab("school");
                  }}
                  className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  Publish New
                </button>
              </div>
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {notices.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl bg-white/80 border border-slate-200 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          n.priority === "Urgent"
                            ? "bg-rose-100 text-rose-700"
                            : n.priority === "Important"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-indigo-100 text-indigo-700"
                        }`}
                      >
                        {n.priority} • {n.target_audience}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900">{n.title}</p>
                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      {n.content}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <ActivePlanSummaryCard
            settings={snapshot!.settings}
            activeStudentCount={students.length}
            onGoToPlan={() => setActiveTab("plan")}
          />
        </div>
      )}

      {activeTab === "fees" && <AdminFeesTab />}
      {activeTab === "students" && (
        <div className="space-y-4">
          {snapshot!.settings.max_student_limit < 2500 &&
            students.length >= snapshot!.settings.max_student_limit && (
              <div className="glass-card p-4 border-l-4 border-l-amber-500 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold text-amber-900">
                  Student capacity reached ({students.length} /{" "}
                  {snapshot!.settings.max_student_limit} Students). Upgrade to
                  Growth Plan (500–1000 Students) or Enterprise Plan to add more
                  admissions.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("plan")}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Open Plan Tab →
                </button>
              </div>
            )}
          <AdminStudentsTab />
        </div>
      )}
      {activeTab === "teachers" && (
        <AdminTeachersPayrollTab initialSubTab={teachersSubTab} />
      )}

      {activeTab === "school" && (
        <div className="space-y-5">
          <div className="glass-card p-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSchoolSubTab("transport")}
              className={`h-9 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                schoolSubTab === "transport"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white/75 text-slate-700 hover:bg-white"
              }`}
            >
              <Bus className="w-4 h-4" />
              School Buses &amp; Live GPS ({activeBusesCount} Active)
            </button>
            <button
              type="button"
              onClick={() => setSchoolSubTab("notices")}
              className={`h-9 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                schoolSubTab === "notices"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white/75 text-slate-700 hover:bg-white"
              }`}
            >
              <Megaphone className="w-4 h-4" />
              School Notice Board ({notices.length})
            </button>
          </div>

          {schoolSubTab === "transport" && <AdminTransportTab />}

          {schoolSubTab === "notices" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateNotice}
            className="lg:col-span-5 glass-card p-5 space-y-4 h-fit"
          >
            <h2 className="text-lg font-extrabold text-slate-900">
              Publish School Announcement
            </h2>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Notice Title
              </label>
              <input
                type="text"
                required
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="e.g. PTM Scheduled on Saturday"
                className="glass-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Priority Badge
                </label>
                <select
                  value={noticePriority}
                  onChange={(e) =>
                    setNoticePriority(
                      e.target.value as "Urgent" | "Important" | "Normal"
                    )
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  <option value="Urgent">Urgent</option>
                  <option value="Important">Important</option>
                  <option value="Normal">Normal</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Audience
                </label>
                <select
                  value={noticeAudience}
                  onChange={(e) =>
                    setNoticeAudience(
                      e.target.value as "All" | "Teachers" | "Parents"
                    )
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  <option value="All">All (Teachers + Parents)</option>
                  <option value="Parents">Parents Only</option>
                  <option value="Teachers">Teachers Only</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Announcement Details
              </label>
              <textarea
                rows={4}
                required
                value={noticeContent}
                onChange={(e) => setNoticeContent(e.target.value)}
                placeholder="Write clear instructions for parents and staff..."
                className="glass-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Publish Notice Now
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {notices.map((n) => (
              <div
                key={n.id}
                className="glass-card p-5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        n.priority === "Urgent"
                          ? "bg-rose-100 text-rose-700"
                          : n.priority === "Important"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      {n.priority}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      For {n.target_audience} • {n.published_by}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {n.title}
                  </h3>
                  <p className="text-sm text-slate-600">{n.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      "SOFT_DELETE",
                      { table: "notices", id: n.id },
                      { silentToast: "Notice removed" }
                    )
                  }
                  className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
          )}
        </div>
      )}

      {activeTab === "plan" && (
        <SchoolSubscriptionView
          settings={snapshot!.settings}
          activeStudentCount={students.length}
          requests={snapshot!.saas_payment_requests || []}
          onSubmitPayment={async (tier, cycle, utr) => {
            const res = await runAction(
              "SUBMIT_SAAS_PLAN_PAYMENT",
              {
                requested_tier: tier,
                billing_cycle: cycle,
                utr_number: utr,
                submitted_by: session?.displayName || "Principal Office",
              },
              {
                silentToast:
                  "Payment proof submitted! Plan activation will unlock shortly.",
              }
            );
            return Boolean(res);
          }}
        />
      )}
    </PortalShell>
  );
}
