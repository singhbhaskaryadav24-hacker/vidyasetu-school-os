"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  Bell,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  IdCard,
  ImagePlus,
  LocateFixed,
  QrCode,
  Send,
  Share2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { LiveStatusPill, NavItem, PortalShell } from "@/components/GlassUI";
import { QrScannerModal } from "@/components/QrScannerModal";
import {
  calculateHaversineDistanceMeters,
  compressImageUnder80KB,
  computeGrade,
  formatINR,
  getTodayISO,
} from "@/lib/geo";
import {
  generateSalarySlipPDF,
  generateStaffIDCardPDF,
} from "@/lib/pdfGenerator";
import { Homework } from "@/types/school";

export function TeacherPortal() {
  const { snapshot, session, logout, runAction } = useSchool();
  const [activeTab, setActiveTab] = useState("attendance");
  const [qrOpen, setQrOpen] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState("");

  const today = getTodayISO();
  const teacher = snapshot!.teachers.find((t) => t.id === session?.userId);
  const assignedClassName = teacher?.assigned_class_name || "Class 5";
  const assignedClass = snapshot!.classes.find(
    (c) => c.name === assignedClassName && !c.is_deleted
  );
  const classSubjects = assignedClass?.subjects || [
    "English",
    "Mathematics",
    "Hindi",
    "Science",
    "Social Studies",
  ];

  const classStudents = useMemo(
    () =>
      (snapshot?.students || [])
        .filter((s) => !s.is_deleted && s.class_name === assignedClassName)
        .sort((a, b) => a.roll_number - b.roll_number),
    [snapshot, assignedClassName]
  );

  // 30-Second Attendance State: default all Present
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, "Present" | "Absent">
  >({});

  useEffect(() => {
    const initial: Record<string, "Present" | "Absent"> = {};
    for (const st of classStudents) {
      const existing = snapshot?.student_attendance.find(
        (a) => a.student_id === st.id && a.attendance_date === today
      );
      initial[st.id] = existing?.status || "Present";
    }
    setAttendanceMap(initial);
  }, [classStudents, snapshot?.student_attendance, today]);

  // Homework Form
  const [hwSubject, setHwSubject] = useState(classSubjects[0] || "English");
  const [hwTitle, setHwTitle] = useState("");
  const [hwInstructions, setHwInstructions] = useState("");
  const [hwImage, setHwImage] = useState("");
  const [hwImageKb, setHwImageKb] = useState(0);
  const [hwDueDate, setHwDueDate] = useState(today);
  const [lastPostedHw, setLastPostedHw] = useState<Homework | null>(null);
  const [copiedHwId, setCopiedHwId] = useState<string>("");

  // Marks Entry Form
  const exams = useMemo(
    () => (snapshot?.exams || []).filter((e) => !e.is_deleted),
    [snapshot]
  );
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id || "");
  const [selectedStudentForMarks, setSelectedStudentForMarks] = useState(
    classStudents[0]?.id || ""
  );
  const [marksDraft, setMarksDraft] = useState<Record<string, number>>({});
  const [marksRemarks, setMarksRemarks] = useState("Consistent progress!");

  useEffect(() => {
    if (!selectedExamId || !selectedStudentForMarks) return;
    const existing = snapshot?.exam_marks.find(
      (m) =>
        m.exam_id === selectedExamId && m.student_id === selectedStudentForMarks
    );
    const next: Record<string, number> = {};
    classSubjects.forEach((sub) => {
      next[sub] = existing?.subject_marks?.[sub] ?? 75;
    });
    setMarksDraft(next);
    if (existing?.remarks) setMarksRemarks(existing.remarks);
  }, [selectedExamId, selectedStudentForMarks, snapshot?.exam_marks, classSubjects]);

  if (!teacher) {
    return (
      <div className="p-8 text-center">
        <p className="font-bold">Teacher account not found.</p>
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

  const todayTeacherLog = snapshot!.teacher_attendance.find(
    (a) => a.teacher_id === teacher.id && a.attendance_date === today
  );

  const mySalaries = snapshot!.teacher_salaries.filter(
    (s) => !s.is_deleted && s.teacher_id === teacher.id
  );
  const myHomework = snapshot!.homework.filter(
    (h) => !h.is_deleted && h.class_name === assignedClassName
  );
  const staffNotices = snapshot!.notices.filter(
    (n) =>
      !n.is_deleted &&
      (n.target_audience === "All" || n.target_audience === "Teachers")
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
          "MARK_TEACHER_ATTENDANCE",
          {
            teacher_id: teacher.id,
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

  const handleSubmitClassAttendance = async () => {
    const entries = classStudents.map((s) => ({
      student_id: s.id,
      status: attendanceMap[s.id] || "Present",
    }));
    await runAction(
      "SUBMIT_STUDENT_ATTENDANCE",
      {
        class_name: assignedClassName,
        attendance_date: today,
        teacher_id: teacher.id,
        entries,
      },
      {
        silentToast: `Submitted ${assignedClassName} attendance (${
          entries.filter((e) => e.status === "Present").length
        }/${entries.length} Present)!`,
      }
    );
  };

  const handleHomeworkImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageUnder80KB(file);
      const kb = Math.round((compressed.length * 0.75) / 1024);
      setHwImage(compressed);
      setHwImageKb(kb);
      toast.success(`Image compressed to ${kb} KB (<80 KB limit)`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to compress image"
      );
    }
  };

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim() || !hwInstructions.trim()) return;
    const res = await runAction<{ ok: boolean; homework: Homework }>(
      "CREATE_HOMEWORK",
      {
        class_name: assignedClassName,
        subject: hwSubject,
        title: hwTitle,
        instructions: hwInstructions,
        attachment_base64: hwImage,
        teacher_id: teacher.id,
        teacher_name: teacher.full_name,
        homework_date: hwDueDate || today,
      },
      { silentToast: `Homework published to ${assignedClassName} Parents!` }
    );
    if (res?.ok) {
      if (res.homework) {
        setLastPostedHw(res.homework);
      }
      setHwTitle("");
      setHwInstructions("");
      setHwImage("");
      setHwImageKb(0);
    }
  };

  const buildHomeworkWhatsAppDetails = (hw: Homework) => {
    const origin =
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : "https://vidyasetu-school-os.vercel.app";
    const slug = snapshot?.settings.slug;
    const parentUrl = slug
      ? `${origin}/parent?school=${encodeURIComponent(slug)}`
      : `${origin}/parent`;
    const lines = [
      `*${snapshot!.settings.school_name}* — Daily Homework (${hw.class_name})`,
      `• Subject: ${hw.subject}`,
      `• Topic: ${hw.title}`,
      `• Instructions: ${hw.instructions}`,
      `• Date / Due: ${hw.homework_date}`,
    ];
    if (hw.attachment_base64 && hw.attachment_base64.startsWith("http")) {
      lines.push(`• Board Photo: ${hw.attachment_base64}`);
    } else if (hw.attachment_base64) {
      lines.push(`• Board Photo attached inside Parent Portal`);
    }
    lines.push(``, `Parent Portal: ${parentUrl}`);
    const text = lines.join("\n");
    const waHref = `https://wa.me/?text=${encodeURIComponent(text)}`;
    return { text, waHref };
  };

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExamId || !selectedStudentForMarks) return;
    await runAction(
      "SAVE_EXAM_MARKS",
      {
        exam_id: selectedExamId,
        student_id: selectedStudentForMarks,
        class_name: assignedClassName,
        subject_marks: marksDraft,
        remarks: marksRemarks,
        teacher_id: teacher.id,
      },
      { silentToast: "Marks saved & Report Card auto-calculated!" }
    );
  };

  const draftTotal = Object.values(marksDraft).reduce((a, b) => a + Number(b || 0), 0);
  const draftMax =
    Math.max(1, Object.keys(marksDraft).length) *
    (exams.find((e) => e.id === selectedExamId)?.max_marks_per_subject || 100);
  const draftPct = Math.round((draftTotal / draftMax) * 1000) / 10;

  const navItems: NavItem[] = [
    { id: "attendance", label: "Attendance (QR/Class)", icon: ClipboardCheck },
    { id: "homework", label: "Daily Homework", icon: BookOpen },
    { id: "marks", label: "Exam Marks Entry", icon: Award },
    { id: "salary", label: "My Profile & Salary", icon: Wallet },
  ];

  return (
    <PortalShell
      role="teacher"
      roleLabel={`Teacher • ${assignedClassName}`}
      userName={teacher.full_name}
      settings={snapshot!.settings}
      mode={snapshot!.mode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={logout}
      headerExtra={
        <LiveStatusPill
          label={
            todayTeacherLog
              ? `Self: ${todayTeacherLog.status}`
              : "Self Check-In Pending"
          }
          tone={todayTeacherLog ? "emerald" : "amber"}
          pulse={!todayTeacherLog}
        />
      }
    >
      {activeTab === "attendance" && (
        <div className="space-y-5">
          {/* Self Attendance Card (Smart Gate QR + 50m GPS Lock) */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Self Attendance (Smart Gate QR +{" "}
                  {snapshot!.settings.geofence_radius_m}m GPS Lock)
                </h2>
                <p className="text-xs text-slate-500">
                  Requires physical presence within{" "}
                  {snapshot!.settings.geofence_radius_m} meters of School Campus
                  ({snapshot!.settings.campus_lat.toFixed(4)},{" "}
                  {snapshot!.settings.campus_lng.toFixed(4)})
                </p>
              </div>
              {todayTeacherLog && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                  {todayTeacherLog.status} • In:{" "}
                  {todayTeacherLog.check_in_time || "-"} • Out:{" "}
                  {todayTeacherLog.check_out_time || "Active"}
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

          {/* 30-Second Class Attendance */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  30-Second Class Attendance ({assignedClassName})
                </h2>
                <p className="text-xs text-slate-500">
                  All students default to Present (P). Tap only absent students to
                  toggle Absent (A).
                </p>
              </div>
              <button
                type="button"
                onClick={handleSubmitClassAttendance}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Submit Attendance ({classStudents.length})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {classStudents.map((st) => {
                const status = attendanceMap[st.id] || "Present";
                const isPresent = status === "Present";
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      setAttendanceMap((prev) => ({
                        ...prev,
                        [st.id]: isPresent ? "Absent" : "Present",
                      }))
                    }
                    className={`p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isPresent
                        ? "bg-emerald-50/90 border-emerald-300 text-emerald-950"
                        : "bg-rose-50 border-rose-300 text-rose-950"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-mono text-slate-500">
                        Roll #{st.roll_number} • {st.admission_id}
                      </p>
                      <p className="text-sm font-extrabold">{st.student_name}</p>
                    </div>
                    <span
                      className={`w-10 h-10 rounded-xl font-extrabold text-sm flex items-center justify-center shrink-0 ${
                        isPresent
                          ? "bg-emerald-600 text-white"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {isPresent ? "P" : "A"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Staff Notices */}
          <div className="glass-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600" />
              Staff & School Notice Board
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {staffNotices.map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-xl bg-white/80 border border-slate-200 space-y-1"
                >
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                    {n.priority}
                  </span>
                  <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600">{n.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "homework" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateHomework}
            className="lg:col-span-5 glass-card p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Post Daily Homework ({assignedClassName})
              </h2>
              <p className="text-xs text-slate-500">
                Images are automatically compressed below 80 KB client-side
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Subject
              </label>
              <select
                value={hwSubject}
                onChange={(e) => setHwSubject(e.target.value)}
                className="glass-input w-full px-3 py-2 text-sm font-semibold"
              >
                {classSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Topic / Title
              </label>
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="e.g. Chapter 5 Word Problems"
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Homework Instructions
              </label>
              <textarea
                rows={4}
                required
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Date / Due Date
              </label>
              <input
                type="date"
                value={hwDueDate}
                onChange={(e) => setHwDueDate(e.target.value)}
                className="glass-input w-full px-3 py-2 text-sm font-semibold"
              />
            </div>

            <div className="p-3 rounded-xl bg-white/80 border border-slate-200 space-y-2.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4 text-indigo-600" />
                Board Photo / Worksheet (Auto-compressed &lt;80 KB)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm">
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Capture Board Photo (Camera)</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleHomeworkImage}
                    className="hidden"
                  />
                </label>
                <label className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 shrink-0" />
                  <span>Choose Photo / Gallery</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleHomeworkImage}
                    className="hidden"
                  />
                </label>
              </div>
              {hwImage && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-emerald-700">
                    Compressed Size: {hwImageKb} KB ✓
                  </p>
                  <img
                    src={hwImage}
                    alt="Homework preview"
                    className="max-h-36 rounded-xl border border-slate-200"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold cursor-pointer"
            >
              Publish Homework to Parents
            </button>

            {lastPostedHw && (() => {
              const { text, waHref } = buildHomeworkWhatsAppDetails(lastPostedHw);
              return (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <p className="text-xs font-extrabold text-emerald-900">
                    Homework Saved! Share with Class WhatsApp Group:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>Share Homework on WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(text);
                        setCopiedHwId("latest");
                        toast.success("Copied homework text!");
                        setTimeout(() => setCopiedHwId(""), 1800);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedHwId === "latest" ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{copiedHwId === "latest" ? "Copied" : "Copy Text"}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">
              Published Homework Feed ({assignedClassName})
            </h3>
            {myHomework.map((hw) => {
              const { text, waHref } = buildHomeworkWhatsAppDetails(hw);
              return (
                <div key={hw.id} className="glass-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                      {hw.subject}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {hw.homework_date}
                    </span>
                  </div>
                  <h4 className="font-extrabold text-slate-900">{hw.title}</h4>
                  <p className="text-xs text-slate-600">{hw.instructions}</p>
                  {hw.attachment_base64 && (
                    <img
                      src={hw.attachment_base64}
                      alt={hw.title}
                      className="max-h-48 rounded-xl border border-slate-200"
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Share on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(text);
                        setCopiedHwId(hw.id);
                        toast.success("Copied homework details!");
                        setTimeout(() => setCopiedHwId(""), 1800);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedHwId === hw.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedHwId === hw.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "marks" && (
        <div className="glass-card p-5 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Exam Marks Entry ({assignedClassName})
              </h2>
              <p className="text-xs text-slate-500">
                Auto-calculates Total Marks, Percentage, and Grade for Parent Report Cards
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Select Exam
                </label>
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="glass-input px-3 py-2 text-sm font-semibold"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.exam_name} ({ex.academic_year})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Select Student
                </label>
                <select
                  value={selectedStudentForMarks}
                  onChange={(e) => setSelectedStudentForMarks(e.target.value)}
                  className="glass-input px-3 py-2 text-sm font-semibold"
                >
                  {classStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.student_name} ({st.admission_id})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveMarks} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {classSubjects.map((sub) => (
                <div key={sub} className="p-3 rounded-xl bg-white/80 border border-slate-200">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    {sub} (out of 100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={marksDraft[sub] ?? 0}
                    onChange={(e) =>
                      setMarksDraft({
                        ...marksDraft,
                        [sub]: Math.min(100, Math.max(0, Number(e.target.value))),
                      })
                    }
                    className="glass-input w-full px-3 py-2 text-sm font-bold"
                  />
                </div>
              ))}
            </div>

            <div className="p-4 rounded-2xl bg-indigo-50/90 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-extrabold text-indigo-900">
                Live Preview: {draftTotal} / {draftMax} ({draftPct}%) • Grade{" "}
                <span className="px-2 py-0.5 rounded-lg bg-indigo-600 text-white ml-1">
                  {computeGrade(draftPct)}
                </span>
              </div>
              <input
                type="text"
                value={marksRemarks}
                onChange={(e) => setMarksRemarks(e.target.value)}
                placeholder="Teacher remarks..."
                className="glass-input px-3 py-2 text-xs w-64"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Save & Publish Marks
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "salary" && (
        <div className="space-y-4">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {teacher.photo_base64 ? (
                <img
                  src={teacher.photo_base64}
                  alt={teacher.full_name}
                  className="w-12 h-12 rounded-xl object-cover border border-indigo-200 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-indigo-100 text-indigo-700 font-extrabold text-sm flex items-center justify-center">
                  {teacher.full_name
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
                  {teacher.employee_code} • {teacher.assigned_class_name} • +91{" "}
                  {teacher.mobile}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                generateStaffIDCardPDF(snapshot!.settings, {
                  fullName: teacher.full_name,
                  role: "TEACHER",
                  code: teacher.employee_code,
                  assignmentLabel: `Assigned Class: ${teacher.assigned_class_name || "Subject Teacher"}`,
                  mobile: teacher.mobile,
                  extraLine: `Specialty: ${teacher.subject_specialty}`,
                  photoBase64: teacher.photo_base64,
                })
              }
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              <IdCard className="w-4 h-4" />
              ID Card PDF
            </button>
          </div>

          {mySalaries.length === 0 ? (
            <div className="glass-card p-8 text-center text-sm text-slate-500">
              No salary slips published yet. Admin can generate payroll under Teachers & Payroll.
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
                    {sal.payment_status === "Paid" && !sal.teacher_confirmed && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            "CONFIRM_SALARY_RECEIVED",
                            { salary_id: sal.id },
                            { silentToast: "Confirmed salary receipt!" }
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Received ✓
                      </button>
                    )}
                    {sal.teacher_confirmed && (
                      <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold">
                        Confirmed ✓
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        generateSalarySlipPDF(snapshot!.settings, teacher, sal)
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
