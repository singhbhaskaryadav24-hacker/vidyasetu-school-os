"use client";

import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Building2,
  CheckCircle2,
  Compass,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  Globe,
  IndianRupee,
  Layers,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { GlassModal, NavItem, PortalShell } from "@/components/GlassUI";
import { ActivePlanSummaryCard } from "@/components/SaaSPlanComponents";
import { formatINR } from "@/lib/geo";
import { getRoleLabel, getRolePath } from "@/lib/shareLogin";
import { PlanTier, SAAS_PLANS, SchoolClass, SchoolSummary } from "@/types/school";

export function SuperAdminPortal() {
  const { snapshot, session, logout, runAction, switchManagedSchool } = useSchool();
  const [activeTab, setActiveTab] = useState("schools");

  const settings = snapshot!.settings;
  const schools = snapshot!.schools || [];
  const [addSchoolOpen, setAddSchoolOpen] = useState(false);
  const [savingNewSchool, setSavingNewSchool] = useState(false);
  const [shareSchoolModal, setShareSchoolModal] = useState<SchoolSummary | null>(null);
  const [newSchool, setNewSchool] = useState({
    school_name: "",
    slug: "",
    tagline: "Empowering Young Minds for Tomorrow",
    address: "",
    phone: "",
    email: "",
    logo_url: "",
    upi_id: "",
    upi_qr_url: "",
    campus_lat: "26.8467",
    campus_lng: "80.9462",
    geofence_radius_m: "50",
    admin_id: "",
    admin_password: "",
    plan_tier: "free_trial" as PlanTier,
  });

  const [form, setForm] = useState({
    school_name: settings.school_name,
    tagline: settings.tagline,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    logo_url: settings.logo_url,
    upi_id: settings.upi_id,
    upi_qr_url: settings.upi_qr_url,
    campus_lat: String(settings.campus_lat),
    campus_lng: String(settings.campus_lng),
    geofence_radius_m: String(settings.geofence_radius_m),
    school_start_time: settings.school_start_time,
    academic_year: settings.academic_year,
    guide_video_admin: settings.guide_video_admin,
    guide_video_teacher: settings.guide_video_teacher,
    guide_video_parent: settings.guide_video_parent,
    guide_video_driver: settings.guide_video_driver,
  });

  const [savingSettings, setSavingSettings] = useState(false);
  const [editingClass, setEditingClass] = useState<Partial<SchoolClass> | null>(
    null
  );
  const [subjectsText, setSubjectsText] = useState("");

  // SaaS Payment Settings & Subscription Controls
  const [saasUpiId, setSaasUpiId] = useState(settings.saas_upi_id || "vidyasetu.saas@sbi");
  const [saasPayeeName, setSaasPayeeName] = useState(
    settings.saas_payee_name || "VidyaSetu Tech Partner"
  );
  const [subTier, setSubTier] = useState<PlanTier>(settings.plan_tier);
  const [subCycle, setSubCycle] = useState<
    "trial" | "complimentary" | "monthly" | "yearly"
  >(settings.plan_billing_cycle);
  const [subAmount, setSubAmount] = useState(String(settings.plan_amount ?? 0));
  const [subLimit, setSubLimit] = useState(String(settings.max_student_limit ?? 500));
  const [subExpiry, setSubExpiry] = useState(settings.plan_expiry_date);
  const [freeMonths, setFreeMonths] = useState(1);
  const [freeCustomExpiry, setFreeCustomExpiry] = useState("");
  const [freeLimit, setFreeLimit] = useState(500);

  // Sync local form state whenever Owner switches managed school
  useEffect(() => {
    setForm({
      school_name: settings.school_name,
      tagline: settings.tagline,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      logo_url: settings.logo_url,
      upi_id: settings.upi_id,
      upi_qr_url: settings.upi_qr_url,
      campus_lat: String(settings.campus_lat),
      campus_lng: String(settings.campus_lng),
      geofence_radius_m: String(settings.geofence_radius_m),
      school_start_time: settings.school_start_time,
      academic_year: settings.academic_year,
      guide_video_admin: settings.guide_video_admin,
      guide_video_teacher: settings.guide_video_teacher,
      guide_video_parent: settings.guide_video_parent,
      guide_video_driver: settings.guide_video_driver,
    });
    setSaasUpiId(settings.saas_upi_id || "vidyasetu.saas@sbi");
    setSaasPayeeName(settings.saas_payee_name || "VidyaSetu Tech Partner");
    setSubTier(settings.plan_tier);
    setSubCycle(settings.plan_billing_cycle);
    setSubAmount(String(settings.plan_amount ?? 0));
    setSubLimit(String(settings.max_student_limit ?? 500));
    setSubExpiry(settings.plan_expiry_date);
  }, [settings.id, settings]);

  const activeStudentCount = snapshot!.students.filter((s) => !s.is_deleted).length;
  const saasRequests = snapshot!.saas_payment_requests || [];
  const pendingSaasRequests = saasRequests.filter((r) => r.status === "Pending");

  const deletedStudents = snapshot!.students.filter((s) => s.is_deleted);
  const deletedTeachers = snapshot!.teachers.filter((t) => t.is_deleted);
  const deletedBuses = snapshot!.buses.filter((b) => b.is_deleted);
  const deletedSupport = (snapshot!.support_staff || []).filter((s) => s.is_deleted);
  const deletedPayments = snapshot!.fee_payments.filter((p) => p.is_deleted);
  const totalTrashCount =
    deletedStudents.length +
    deletedTeachers.length +
    deletedBuses.length +
    deletedSupport.length +
    deletedPayments.length;

  const navItems: NavItem[] = [
    {
      id: "schools",
      label: "All Schools (+ Add)",
      shortLabel: "Schools",
      icon: Globe,
      badge: schools.length || 1,
    },
    {
      id: "subscriptions",
      label: "Subscriptions & UPI",
      shortLabel: "Plans",
      icon: Crown,
      badge: pendingSaasRequests.length,
    },
    {
      id: "identity",
      label: "Identity, UPI & GPS",
      shortLabel: "Branding",
      icon: Building2,
    },
    {
      id: "classes",
      label: "Classes & Fee Matrix",
      shortLabel: "Classes",
      icon: Layers,
    },
    {
      id: "videos",
      label: "Tutorial Video Links",
      shortLabel: "Videos",
      icon: Video,
    },
    {
      id: "trash",
      label: "Recovery Vault (Trash)",
      shortLabel: "Trash",
      icon: Trash2,
      badge: totalTrashCount,
    },
  ];

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNewSchool(true);
    const matchedPlan = SAAS_PLANS.find((p) => p.tier === newSchool.plan_tier);
    const res = await runAction<{ ok: boolean; school: SchoolSummary["settings"] }>(
      "CREATE_SCHOOL",
      {
        ...newSchool,
        campus_lat: Number(newSchool.campus_lat) || 26.8467,
        campus_lng: Number(newSchool.campus_lng) || 80.9462,
        geofence_radius_m: Number(newSchool.geofence_radius_m) || 50,
        max_student_limit: matchedPlan?.maxStudents || 500,
        plan_amount: matchedPlan?.monthlyPrice || 0,
      },
      { silentToast: `Created new school: ${newSchool.school_name}!` }
    );
    setSavingNewSchool(false);
    if (res?.ok && res.school) {
      setAddSchoolOpen(false);
      await switchManagedSchool(res.school.id);
      setShareSchoolModal({
        id: res.school.id,
        slug: res.school.slug,
        school_name: res.school.school_name,
        tagline: res.school.tagline,
        address: res.school.address,
        phone: res.school.phone,
        email: res.school.email,
        logo_url: res.school.logo_url,
        upi_id: res.school.upi_id,
        upi_qr_url: res.school.upi_qr_url,
        campus_lat: res.school.campus_lat,
        campus_lng: res.school.campus_lng,
        geofence_radius_m: res.school.geofence_radius_m,
        admin_id: res.school.admin_id,
        plan_tier: res.school.plan_tier,
        plan_billing_cycle: res.school.plan_billing_cycle,
        plan_amount: res.school.plan_amount,
        max_student_limit: res.school.max_student_limit,
        plan_expiry_date: res.school.plan_expiry_date,
        student_count: 0,
        teacher_count: 0,
        bus_count: 0,
        settings: res.school,
      });
      setNewSchool({
        school_name: "",
        slug: "",
        tagline: "Empowering Young Minds for Tomorrow",
        address: "",
        phone: "",
        email: "",
        logo_url: "",
        upi_id: "",
        upi_qr_url: "",
        campus_lat: "26.8467",
        campus_lng: "80.9462",
        geofence_radius_m: "50",
        admin_id: "",
        admin_password: "",
        plan_tier: "free_trial",
      });
    }
  };

  const handleCaptureNewSchoolGPS = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by this browser.");
      return;
    }
    toast.info("Capturing GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNewSchool((prev) => ({
          ...prev,
          campus_lat: pos.coords.latitude.toFixed(6),
          campus_lng: pos.coords.longitude.toFixed(6),
        }));
        toast.success("GPS coordinates captured!");
      },
      (err) => toast.error(`GPS Error: ${err.message}`),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    await runAction(
      "UPDATE_SETTINGS",
      {
        ...form,
        target_school_id: settings.id,
        campus_lat: Number(form.campus_lat),
        campus_lng: Number(form.campus_lng),
        geofence_radius_m: Number(form.geofence_radius_m) || 50,
      },
      { silentToast: "School configuration saved!" }
    );
    setSavingSettings(false);
  };

  const handleCaptureGPS = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by this browser.");
      return;
    }
    toast.info("Capturing campus GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((prev) => ({
          ...prev,
          campus_lat: lat,
          campus_lng: lng,
          geofence_radius_m: prev.geofence_radius_m || "50",
        }));
        toast.success(`GPS Captured: ${lat}, ${lng}`);
      },
      (err) => {
        toast.error(`GPS Error: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass?.name) return;
    await runAction(
      "UPSERT_CLASS",
      {
        ...editingClass,
        subjects: subjectsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      },
      { silentToast: `Saved class ${editingClass.name}` }
    );
    setEditingClass(null);
  };

  const handleRestore = async (
    table: "students" | "teachers" | "buses" | "support_staff" | "fee_payments",
    id: string,
    label: string
  ) => {
    await runAction(
      "RESTORE_RECORD",
      { table, id },
      { silentToast: `Restored ${label} from Trash` }
    );
  };

  const upiUri = `upi://pay?pa=${encodeURIComponent(form.upi_id)}&pn=${encodeURIComponent(
    form.school_name
  )}&cu=INR`;

  return (
    <PortalShell
      role="super_admin"
      roleLabel="Super Admin (Owner)"
      userName={session?.displayName || "System Owner"}
      settings={settings}
      mode={snapshot!.mode}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={logout}
      headerExtra={
        schools.length > 0 ? (
          <select
            aria-label="Active Managed School"
            value={settings.id}
            onChange={(e) => switchManagedSchool(e.target.value)}
            className="glass-input max-w-[180px] sm:max-w-[240px] min-h-[38px] px-2.5 py-1.5 text-xs font-bold text-indigo-900"
          >
            {schools.map((sch) => (
              <option key={sch.id} value={sch.id}>
                {sch.school_name}
              </option>
            ))}
          </select>
        ) : undefined
      }
    >
      {activeTab === "schools" && (
        <div className="space-y-5">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Multi-School Platform Manager ({schools.length} School{schools.length === 1 ? "" : "s"})
              </h2>
              <p className="text-xs text-slate-500">
                Add new schools, configure per-school branding/UPI/GPS, and share isolated portal login links
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAddSchoolOpen(true)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-110 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              + Add New School
            </button>
          </div>

          {snapshot?.mode === "supabase" && snapshot?.multiTenantReady === false && (
            <div className="glass-card p-4 border-l-4 border-l-amber-500 bg-amber-50/80 text-xs text-amber-900 space-y-1">
              <p className="font-extrabold">
                Database Migration Required for Multi-School Creation on Live Supabase
              </p>
              <p>
                Run the updated <code>supabase_schema.sql</code> in your Supabase SQL Editor once to add <code>school_id</code> &amp; <code>slug</code> columns with strict tenant RLS isolation.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {schools.map((sch) => {
              const isSelected = sch.id === settings.id;
              return (
                <div
                  key={sch.id}
                  className={`glass-card p-5 space-y-3.5 transition-all ${
                    isSelected ? "ring-2 ring-indigo-600 border-indigo-400" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {sch.logo_url ? (
                        <img
                          src={sch.logo_url}
                          alt={sch.school_name}
                          className="w-12 h-12 rounded-xl object-cover border border-indigo-200 shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                          {sch.school_name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-slate-900 truncate">
                          {sch.school_name}
                        </h3>
                        <p className="text-[11px] font-mono text-indigo-600 truncate">
                          ?school={sch.slug}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shrink-0">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-200/70">
                    <p className="truncate">
                      Address: {sch.address || "Not set"}
                    </p>
                    <p>
                      Phone: {sch.phone || "-"} • UPI:{" "}
                      <span className="font-mono">{sch.upi_id}</span>
                    </p>
                    <p>
                      Admin ID: <strong className="font-mono">{sch.admin_id}</strong> •{" "}
                      Plan: <strong className="uppercase">{sch.plan_tier.replace("_", " ")}</strong>
                    </p>
                    <p className="font-semibold text-slate-700">
                      Students: {sch.student_count} / {sch.max_student_limit} • Teachers: {sch.teacher_count} • Buses: {sch.bus_count}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await switchManagedSchool(sch.id);
                        setActiveTab("identity");
                      }}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {isSelected ? "Edit School" : "Manage School"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareSchoolModal(sch)}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share Links
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "identity" && (
        <form onSubmit={handleSaveSettings} className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* School Identity */}
            <div className="lg:col-span-7 glass-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    School Identity & Branding
                  </h2>
                  <p className="text-xs text-slate-500">
                    Used on PDF Fee Receipts, ID Cards, Report Cards & Headers
                  </p>
                </div>
                <Building2 className="w-5 h-5 text-indigo-600" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    School Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.school_name}
                    onChange={(e) =>
                      setForm({ ...form, school_name: e.target.value })
                    }
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Academic Year
                  </label>
                  <input
                    type="text"
                    value={form.academic_year}
                    onChange={(e) =>
                      setForm({ ...form, academic_year: e.target.value })
                    }
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Tagline / Motto
                  </label>
                  <input
                    type="text"
                    value={form.tagline}
                    onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    School Start Time (for Late Mark)
                  </label>
                  <input
                    type="time"
                    value={form.school_start_time}
                    onChange={(e) =>
                      setForm({ ...form, school_start_time: e.target.value })
                    }
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Full Campus Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    School Logo URL (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={form.logo_url}
                    onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                    className="glass-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Bank UPI & QR Setup */}
            <div className="lg:col-span-5 glass-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    School Bank UPI Setup
                  </h2>
                  <p className="text-xs text-slate-500">
                    Displayed to parents for zero-commission online fees
                  </p>
                </div>
                <IndianRupee className="w-5 h-5 text-emerald-600" />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Official School UPI ID
                </label>
                <input
                  type="text"
                  required
                  value={form.upi_id}
                  onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                  className="glass-input w-full px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Custom UPI QR Image URL (Optional — auto-generates if blank)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={form.upi_qr_url}
                  onChange={(e) => setForm({ ...form, upi_qr_url: e.target.value })}
                  className="glass-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="p-4 rounded-2xl bg-white/80 border border-slate-200 flex items-center gap-4">
                <div className="p-2 bg-white rounded-xl border border-slate-200 shrink-0">
                  {form.upi_qr_url ? (
                    <img
                      src={form.upi_qr_url}
                      alt="School UPI QR"
                      className="w-24 h-24 object-contain"
                    />
                  ) : (
                    <QRCodeSVG value={upiUri} size={96} />
                  )}
                </div>
                <div className="text-xs space-y-1 min-w-0">
                  <p className="font-bold text-slate-900">Live Parent Fee QR</p>
                  <p className="text-slate-600 font-mono truncate">{form.upi_id}</p>
                  <p className="text-emerald-700 font-semibold">
                    0% Gateway Fee • Direct Bank Credit
                  </p>
                </div>
              </div>
            </div>

            {/* Campus GPS & 50m Geofence */}
            <div className="lg:col-span-12 glass-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Campus GPS Coordinates & 50-Meter Geofence Lock
                    </h2>
                    <p className="text-xs text-slate-500">
                      Teachers must be inside this radius to mark Gate QR / GPS
                      attendance
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCaptureGPS}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  Capture Current GPS Location
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Campus Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={form.campus_lat}
                    onChange={(e) =>
                      setForm({ ...form, campus_lat: e.target.value })
                    }
                    className="glass-input w-full px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Campus Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={form.campus_lng}
                    onChange={(e) =>
                      setForm({ ...form, campus_lng: e.target.value })
                    }
                    className="glass-input w-full px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Geofence Radius (Meters)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={1000}
                    value={form.geofence_radius_m}
                    onChange={(e) =>
                      setForm({ ...form, geofence_radius_m: e.target.value })
                    }
                    className="glass-input w-full px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white font-bold text-sm shadow-lg flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? "Saving..." : "Save Identity, UPI & GPS Settings"}
            </button>
          </div>
        </form>
      )}

      {activeTab === "classes" && (
        <div className="space-y-5">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Class & Monthly Tuition Fee Structure
              </h2>
              <p className="text-xs text-slate-500">
                Configure Nursery to Class 12 (including Senior Secondary streams) monthly fees and exam subjects
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingClass({
                  name: "",
                  sort_order: snapshot!.classes.length + 1,
                  monthly_tuition_fee: 2000,
                });
                setSubjectsText("English, Mathematics, Hindi, Science, Social Studies");
              }}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Class
            </button>
          </div>

          {editingClass && (
            <form
              onSubmit={handleSaveClass}
              className="glass-card-strong p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end border-2 border-indigo-200"
            >
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Class Name
                </label>
                <input
                  type="text"
                  required
                  value={editingClass.name || ""}
                  onChange={(e) =>
                    setEditingClass({ ...editingClass, name: e.target.value })
                  }
                  placeholder="e.g. Class 12 (Science)"
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Monthly Tuition Fee (₹)
                </label>
                <input
                  type="number"
                  required
                  value={editingClass.monthly_tuition_fee ?? 1500}
                  onChange={(e) =>
                    setEditingClass({
                      ...editingClass,
                      monthly_tuition_fee: Number(e.target.value),
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Subjects (Comma-Separated)
                </label>
                <input
                  type="text"
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Save Class
                </button>
                <button
                  type="button"
                  onClick={() => setEditingClass(null)}
                  className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {snapshot!.classes
              .filter((c) => !c.is_deleted)
              .sort((a, b) => a.sort_order - b.sort_order)
              .map((cls) => (
                <div
                  key={cls.id}
                  className="glass-card p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-indigo-600 uppercase">
                        Grade #{cls.sort_order}
                      </span>
                      <h3 className="text-lg font-extrabold text-slate-900">
                        {cls.name}
                      </h3>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 font-extrabold text-sm">
                      {formatINR(cls.monthly_tuition_fee)}/mo
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cls.subjects.map((sub) => (
                      <span
                        key={sub}
                        className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingClass(cls);
                      setSubjectsText(cls.subjects.join(", "));
                    }}
                    className="w-full py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                  >
                    Edit Fee & Subjects
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {activeTab === "videos" && (
        <form
          onSubmit={handleSaveSettings}
          className="glass-card p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              AI Tutorial Video Links Manager
            </h2>
            <p className="text-xs text-slate-500">
              Paste 4 YouTube Unlisted URLs. Each portal&apos;s glowing{" "}
              <span className="font-semibold text-indigo-700">
                &quot;🎥 How to Use (Watch Guide)&quot;
              </span>{" "}
              button plays its assigned tutorial inside a glass modal.
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                key: "guide_video_admin" as const,
                label: "1. Admin Guide (Principal & Office Clerk YouTube URL)",
              },
              {
                key: "guide_video_teacher" as const,
                label: "2. Teacher Guide (Gate QR, 30s Attendance & Marks URL)",
              },
              {
                key: "guide_video_parent" as const,
                label: "3. Parent Guide (Live Bus, UPI UTR & Report Card URL)",
              },
              {
                key: "guide_video_driver" as const,
                label: "4. Driver Guide (2-Button Live GPS Sharing URL)",
              },
            ].map((item) => (
              <div key={item.key}>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  {item.label}
                </label>
                <input
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={form[item.key]}
                  onChange={(e) =>
                    setForm({ ...form, [item.key]: e.target.value })
                  }
                  className="glass-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white font-bold text-sm shadow-lg flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save All Tutorial Links
          </button>
        </form>
      )}

      {activeTab === "trash" && (
        <div className="space-y-4">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Soft-Delete Recovery Vault &amp; Storage Cleanup
              </h2>
              <p className="text-xs text-slate-500">
                Restore accidentally deleted records (`is_deleted = true`) or purge 7+ day old homework images from Storage.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await runAction<{ ok: boolean; cleanedCount: number }>(
                    "CLEANUP_OLD_HOMEWORK",
                    { target_school_id: settings.id }
                  );
                  if (res?.ok) {
                    toast.success(`Cleaned up ${res.cleanedCount} expired homework image(s) (>7 days).`);
                  }
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Cleanup Homework Media (&gt;7 Days)
              </button>
              <span className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                {totalTrashCount} Archived Records
              </span>
            </div>
          </div>

          {totalTrashCount === 0 ? (
            <div className="glass-card p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="font-bold text-slate-800">Recovery Vault is Empty</p>
              <p className="text-xs text-slate-500">
                Soft-deleted records from School Admin will appear here for
                1-click recovery.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {deletedStudents.map((s) => (
                <div
                  key={s.id}
                  className="glass-card p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase text-indigo-600">
                      Student • {s.admission_id}
                    </span>
                    <p className="font-bold text-slate-900">
                      {s.student_name} ({s.class_name})
                    </p>
                    <p className="text-xs text-slate-500">
                      Father: {s.father_name} • Mobile: {s.mobile}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleRestore("students", s.id, s.student_name)
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Student
                  </button>
                </div>
              ))}

              {deletedTeachers.map((t) => (
                <div
                  key={t.id}
                  className="glass-card p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase text-emerald-600">
                      Teacher • {t.employee_code}
                    </span>
                    <p className="font-bold text-slate-900">{t.full_name}</p>
                    <p className="text-xs text-slate-500">Mobile: {t.mobile}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestore("teachers", t.id, t.full_name)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Teacher
                  </button>
                </div>
              ))}

              {deletedBuses.map((b) => (
                <div
                  key={b.id}
                  className="glass-card p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase text-sky-600">
                      School Bus
                    </span>
                    <p className="font-bold text-slate-900">
                      {b.bus_number} — {b.route_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestore("buses", b.id, b.bus_number)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Bus
                  </button>
                </div>
              ))}

              {deletedSupport.map((st) => (
                <div
                  key={st.id}
                  className="glass-card p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase text-teal-600">
                      Support Staff • {st.employee_code}
                    </span>
                    <p className="font-bold text-slate-900">
                      {st.full_name} ({st.designation})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleRestore("support_staff", st.id, st.full_name)
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Staff
                  </button>
                </div>
              ))}

              {deletedPayments.map((p) => (
                <div
                  key={p.id}
                  className="glass-card p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase text-amber-600">
                      Fee Receipt • {p.receipt_no}
                    </span>
                    <p className="font-bold text-slate-900">
                      {formatINR(p.amount_paid)} ({p.months_paid.join(", ")})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleRestore("fee_payments", p.id, p.receipt_no)
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Receipt
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "subscriptions" && (
        <div className="space-y-5">
          {/* Live School Plan & Capacity Status */}
          <ActivePlanSummaryCard
            settings={settings}
            activeStudentCount={activeStudentCount}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Super Admin SaaS Payment Settings (UPI ID + Payee Name) */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(
                  "UPDATE_SETTINGS",
                  {
                    saas_upi_id: saasUpiId.trim(),
                    saas_payee_name: saasPayeeName.trim(),
                  },
                  { silentToast: "Super Admin SaaS UPI Payment Settings saved!" }
                );
              }}
              className="lg:col-span-5 glass-card p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Payment Settings (Your SaaS UPI)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Used to generate scannable QR codes when schools upgrade plans
                  </p>
                </div>
                <IndianRupee className="w-5 h-5 text-emerald-600" />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Super Admin UPI ID
                </label>
                <input
                  type="text"
                  required
                  value={saasUpiId}
                  onChange={(e) => setSaasUpiId(e.target.value)}
                  placeholder="merchant@upi"
                  className="glass-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Payee / Business Name
                </label>
                <input
                  type="text"
                  required
                  value={saasPayeeName}
                  onChange={(e) => setSaasPayeeName(e.target.value)}
                  className="glass-input w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/80 border border-slate-200 flex items-center gap-3">
                <div className="p-1.5 bg-white rounded-lg border border-slate-200 shrink-0">
                  <QRCodeSVG
                    value={`upi://pay?pa=${encodeURIComponent(
                      saasUpiId
                    )}&pn=${encodeURIComponent(saasPayeeName)}&cu=INR`}
                    size={64}
                  />
                </div>
                <div className="text-xs min-w-0">
                  <p className="font-bold text-slate-900 truncate">
                    {saasPayeeName}
                  </p>
                  <p className="font-mono text-indigo-700 truncate">{saasUpiId}</p>
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    Zero-Fee Direct UPI Collection
                  </p>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Payment Settings
              </button>
            </form>

            {/* Pending Plan Approvals Queue */}
            <div className="lg:col-span-7 glass-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Pending Plan Approvals ({pendingSaasRequests.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Verify 12-digit UTRs submitted by School Principals &amp; activate
                    plans in 1 click
                  </p>
                </div>
              </div>

              {saasRequests.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No plan upgrade payment requests submitted yet. Principals can
                  submit UTR proofs from the School Admin → Plan tab.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {saasRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-2xl bg-white/85 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-indigo-700">
                            {req.receipt_no}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 font-bold uppercase text-[10px]">
                            {req.requested_tier} • {req.billing_cycle}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              req.status === "Approved"
                                ? "bg-emerald-100 text-emerald-700"
                                : req.status === "Pending"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900">
                          {req.school_name} — {formatINR(req.amount_paid)}
                        </p>
                        <p className="font-mono text-slate-600">
                          UTR: {req.utr_number} • Limit:{" "}
                          {req.max_student_limit >= 2500
                            ? "2000+ Students"
                            : `${req.max_student_limit} Students`}
                        </p>
                      </div>

                      {req.status === "Pending" && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                "APPROVE_SAAS_PAYMENT",
                                { request_id: req.id },
                                {
                                  silentToast: `Approved ${req.receipt_no} & Activated ${req.requested_tier.toUpperCase()} Plan!`,
                                }
                              )
                            }
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve &amp; Activate Plan
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                "REJECT_SAAS_PAYMENT",
                                { request_id: req.id },
                                { silentToast: `Rejected ${req.receipt_no}` }
                              )
                            }
                            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Reject UTR"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Grant Free Access (No Payment) - Complimentary Override */}
          <div className="glass-card p-5 space-y-4 border border-indigo-200/80">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Gift className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Grant Free Access (No Payment) — Complimentary Override
                  </h3>
                  <p className="text-xs text-slate-500">
                    Instantly unlock {settings.school_name} as Complimentary Free
                    Access (₹0) without any UTR or payment
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {[1, 2, 3].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      runAction(
                        "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                        {
                          mode: "complimentary",
                          months: m,
                          max_student_limit: freeLimit,
                        },
                        {
                          silentToast: `Granted +${m} Month(s) Complimentary Free Access (₹0)!`,
                        }
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    +{m} Month{m > 1 ? "s" : ""} Free
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                      { mode: "revoke" },
                      { silentToast: "Subscription expired / revoked cleanly" }
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                >
                  Revoke / Lock Now
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end pt-2 border-t border-slate-200/70">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Student Tier Limit
                </label>
                <select
                  value={freeLimit}
                  onChange={(e) => setFreeLimit(Number(e.target.value))}
                  className="glass-input w-full px-3 py-2 text-sm font-semibold"
                >
                  <option value={500}>Up to 500 Students (Starter)</option>
                  <option value={1000}>Up to 1,000 Students (Growth)</option>
                  <option value={999999}>2,000+ Unlimited (Enterprise)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Custom Months (if no date)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={freeMonths}
                  onChange={(e) => setFreeMonths(Number(e.target.value) || 1)}
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Or Custom Expiry Date
                </label>
                <input
                  type="date"
                  value={freeCustomExpiry}
                  onChange={(e) => setFreeCustomExpiry(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  runAction(
                    "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                    {
                      mode: "complimentary",
                      months: freeMonths,
                      plan_expiry_date: freeCustomExpiry,
                      max_student_limit: freeLimit,
                    },
                    {
                      silentToast:
                        "Activated Complimentary Free Access (₹0) cleanly!",
                    }
                  )
                }
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Activate Complimentary (₹0)
              </button>
            </div>
          </div>

          {/* Direct Plan Assignment, Trial Switcher & Custom Amount */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await runAction(
                "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                {
                  mode: "custom",
                  plan_tier: subTier,
                  plan_billing_cycle: subCycle,
                  plan_amount: Number(subAmount) || 0,
                  max_student_limit: Number(subLimit) || 500,
                  plan_expiry_date: subExpiry,
                },
                { silentToast: "Updated School Subscription Plan & Expiry!" }
              );
            }}
            className="glass-card p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Assign Plan, Free Trial &amp; Renewal Controls
                </h3>
                <p className="text-xs text-slate-500">
                  Switch tiers, edit custom amount/student limit, or extend by +1
                  Month / +1 Year
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                      { mode: "trial_days", days: 14, max_student_limit: 500 },
                      { silentToast: "Set 14-Day Free Trial (₹0)!" }
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  14-Day Free Trial
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                      { mode: "trial_days", days: 30, max_student_limit: 500 },
                      { silentToast: "Set 30-Day Free Trial (₹0)!" }
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  30-Day Free Trial
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                      { mode: "add_months", months: 1 },
                      { silentToast: "Extended subscription by +1 Month!" }
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold cursor-pointer"
                >
                  +1 Month Renew
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      "SUPER_ADMIN_UPDATE_SUBSCRIPTION",
                      { mode: "add_months", months: 12 },
                      { silentToast: "Extended subscription by +1 Year!" }
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  +1 Year Renew
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Plan Tier
                </label>
                <select
                  value={subTier}
                  onChange={(e) => {
                    const nextTier = e.target.value as PlanTier;
                    setSubTier(nextTier);
                    const found = SAAS_PLANS.find((p) => p.tier === nextTier);
                    if (found) {
                      setSubLimit(String(found.maxStudents));
                      setSubAmount(
                        String(
                          subCycle === "yearly"
                            ? found.yearlyPrice
                            : found.monthlyPrice
                        )
                      );
                    } else {
                      setSubAmount("0");
                    }
                  }}
                  className="glass-input w-full px-3 py-2 text-sm font-semibold"
                >
                  <option value="free_trial">Free Trial (₹0)</option>
                  <option value="complimentary">Complimentary Free Access (₹0)</option>
                  <option value="starter">Starter (0–500)</option>
                  <option value="growth">Growth (500–1000)</option>
                  <option value="enterprise">Enterprise (1000–2000+)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Billing Cycle
                </label>
                <select
                  value={subCycle}
                  onChange={(e) => {
                    const nextC = e.target.value as
                      | "trial"
                      | "complimentary"
                      | "monthly"
                      | "yearly";
                    setSubCycle(nextC);
                    const found = SAAS_PLANS.find((p) => p.tier === subTier);
                    if (found && (nextC === "monthly" || nextC === "yearly")) {
                      setSubAmount(
                        String(
                          nextC === "yearly"
                            ? found.yearlyPrice
                            : found.monthlyPrice
                        )
                      );
                    }
                  }}
                  className="glass-input w-full px-3 py-2 text-sm font-semibold"
                >
                  <option value="trial">Trial</option>
                  <option value="complimentary">Complimentary</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly (2 Months Free)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Custom Amount (₹)
                </label>
                <input
                  type="number"
                  value={subAmount}
                  onChange={(e) => setSubAmount(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Max Student Limit
                </label>
                <input
                  type="number"
                  value={subLimit}
                  onChange={(e) => setSubLimit(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={subExpiry}
                  onChange={(e) => setSubExpiry(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Subscription Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* + Add New School Modal */}
      <GlassModal
        open={addSchoolOpen}
        onClose={() => setAddSchoolOpen(false)}
        title="+ Add New Client School"
        subtitle="Creates an isolated multi-tenant school with Nursery–Class 12 classes & dedicated login links"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateSchool} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                School Name *
              </label>
              <input
                type="text"
                required
                value={newSchool.school_name}
                onChange={(e) => {
                  const val = e.target.value;
                  const autoSlug = val
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-+|-+$/g, "");
                  setNewSchool({ ...newSchool, school_name: val, slug: autoSlug });
                }}
                placeholder="e.g. Sunrise Public Academy"
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Unique School URL Slug *
              </label>
              <input
                type="text"
                required
                value={newSchool.slug}
                onChange={(e) => setNewSchool({ ...newSchool, slug: e.target.value })}
                placeholder="sunrise-public-academy"
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Tagline / Motto
              </label>
              <input
                type="text"
                value={newSchool.tagline}
                onChange={(e) => setNewSchool({ ...newSchool, tagline: e.target.value })}
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Contact Phone
              </label>
              <input
                type="text"
                value={newSchool.phone}
                onChange={(e) => setNewSchool({ ...newSchool, phone: e.target.value })}
                placeholder="+91 98..."
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Full Campus Address
              </label>
              <input
                type="text"
                value={newSchool.address}
                onChange={(e) => setNewSchool({ ...newSchool, address: e.target.value })}
                placeholder="Sector / Area, City, State - PIN"
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                School Logo URL (Optional)
              </label>
              <input
                type="url"
                value={newSchool.logo_url}
                onChange={(e) => setNewSchool({ ...newSchool, logo_url: e.target.value })}
                placeholder="https://..."
                className="glass-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Official School UPI ID *
              </label>
              <input
                type="text"
                required
                value={newSchool.upi_id}
                onChange={(e) => setNewSchool({ ...newSchool, upi_id: e.target.value })}
                placeholder="schoolname@sbi"
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Admin Login ID *
              </label>
              <input
                type="text"
                required
                value={newSchool.admin_id}
                onChange={(e) => setNewSchool({ ...newSchool, admin_id: e.target.value })}
                placeholder="SUNRISE-ADMIN"
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Admin Password *
              </label>
              <input
                type="text"
                required
                value={newSchool.admin_password}
                onChange={(e) => setNewSchool({ ...newSchool, admin_password: e.target.value })}
                placeholder="Sunrise@2026"
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Campus Latitude
              </label>
              <input
                type="number"
                step="any"
                value={newSchool.campus_lat}
                onChange={(e) => setNewSchool({ ...newSchool, campus_lat: e.target.value })}
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Campus Longitude
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  value={newSchool.campus_lng}
                  onChange={(e) => setNewSchool({ ...newSchool, campus_lng: e.target.value })}
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={handleCaptureNewSchoolGPS}
                  className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                  title="Capture GPS"
                >
                  GPS
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Geofence Radius (m)
              </label>
              <input
                type="number"
                value={newSchool.geofence_radius_m}
                onChange={(e) => setNewSchool({ ...newSchool, geofence_radius_m: e.target.value })}
                className="glass-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Initial Subscription Plan
              </label>
              <select
                value={newSchool.plan_tier}
                onChange={(e) => setNewSchool({ ...newSchool, plan_tier: e.target.value as PlanTier })}
                className="glass-input w-full px-3 py-2 text-sm font-semibold"
              >
                <option value="free_trial">Free Trial (30 Days • ₹0)</option>
                <option value="complimentary">Complimentary Free Access</option>
                <option value="starter">Starter (0–500 Students)</option>
                <option value="growth">Growth (500–1000 Students)</option>
                <option value="enterprise">Enterprise (1000–2000+)</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingNewSchool}
            className="w-full min-h-[46px] py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {savingNewSchool ? "Creating School..." : "Create Isolated School & Seed Classes"}
          </button>
        </form>
      </GlassModal>

      {/* Share School Direct Links Modal */}
      <GlassModal
        open={Boolean(shareSchoolModal)}
        onClose={() => setShareSchoolModal(null)}
        title={shareSchoolModal?.school_name || "School Portal Links"}
        subtitle={`Direct school-isolated links (?school=${shareSchoolModal?.slug})`}
        maxWidth="max-w-lg"
      >
        {shareSchoolModal && (
          <div className="space-y-3">
            {(["school_admin", "teacher", "parent", "driver", "support_staff"] as const).map(
              (r) => {
                const origin =
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "https://vidyasetu-school-os.vercel.app";
                const link = `${origin}${getRolePath(r)}?school=${shareSchoolModal.slug}`;
                return (
                  <div
                    key={r}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {getRoleLabel(r)}
                      </p>
                      <p className="text-[11px] font-mono text-indigo-700 truncate">
                        {link}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(link);
                        toast.success(`Copied ${getRoleLabel(r)} link!`);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                  </div>
                );
              }
            )}
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Welcome to VidyaSetu School OS for *${shareSchoolModal.school_name}*!\nAdmin URL: ${
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "https://vidyasetu-school-os.vercel.app"
                }/admin?school=${shareSchoolModal.slug}\nAdmin ID: ${shareSchoolModal.admin_id}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              Share Admin Login Link via WhatsApp
            </a>
          </div>
        )}
      </GlassModal>
    </PortalShell>
  );
}
