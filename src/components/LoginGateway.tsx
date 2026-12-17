"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bus,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Lock,
  Shield,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useSchool } from "@/context/SchoolContext";
import { UserRole } from "@/types/school";

interface RoleCardConfig {
  role: UserRole;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeColor: string;
  identifierLabel: string;
  identifierPlaceholder: string;
  secretLabel: string;
  secretPlaceholder: string;
  secretType: "password" | "date" | "text";
  demoId: string;
  demoSecret: string;
  demoHint: string;
}

const SCHOOL_ROLE_CONFIGS: RoleCardConfig[] = [
  {
    role: "school_admin",
    title: "School Admin",
    subtitle: "Principal / Office Clerk",
    icon: ShieldCheck,
    badgeColor: "from-indigo-600 to-blue-600",
    identifierLabel: "Admin ID",
    identifierPlaceholder: "ADMIN-01",
    secretLabel: "Password",
    secretPlaceholder: "Enter Admin Password",
    secretType: "password",
    demoId: "ADMIN-01",
    demoSecret: "Admin@2026",
    demoHint: "ID: ADMIN-01 • Pass: Admin@2026",
  },
  {
    role: "teacher",
    title: "Teacher Portal",
    subtitle: "Attendance, Homework & Marks",
    icon: UserCheck,
    badgeColor: "from-emerald-600 to-teal-600",
    identifierLabel: "Registered Mobile Number",
    identifierPlaceholder: "9811100001",
    secretLabel: "4-Digit Login PIN",
    secretPlaceholder: "1234",
    secretType: "password",
    demoId: "9811100001",
    demoSecret: "1234",
    demoHint: "Priya Sharma (Class 5): 9811100001 • PIN: 1234",
  },
  {
    role: "parent",
    title: "Parent Portal",
    subtitle: "Fees, Bus Live Map & Report Card",
    icon: Users,
    badgeColor: "from-amber-500 to-orange-600",
    identifierLabel: "Registered Parent Mobile",
    identifierPlaceholder: "9911223344",
    secretLabel: "Student Date of Birth (DOB)",
    secretPlaceholder: "YYYY-MM-DD",
    secretType: "date",
    demoId: "9911223344",
    demoSecret: "2016-05-14",
    demoHint: "Siblings (Aarav & Anika): 9911223344 • DOB: 2016-05-14",
  },
  {
    role: "driver",
    title: "Bus Driver",
    subtitle: "2-Button Live GPS Broadcast",
    icon: Bus,
    badgeColor: "from-sky-600 to-cyan-600",
    identifierLabel: "Driver Mobile Number",
    identifierPlaceholder: "9711100001",
    secretLabel: "4-Digit Driver PIN",
    secretPlaceholder: "1111",
    secretType: "password",
    demoId: "9711100001",
    demoSecret: "1111",
    demoHint: "Ramesh Yadav (Bus 1042): 9711100001 • PIN: 1111",
  },
  {
    role: "support_staff",
    title: "Support Staff",
    subtitle: "Guard, Peon, Ayah (Smartphone ON)",
    icon: Shield,
    badgeColor: "from-teal-600 to-emerald-700",
    identifierLabel: "Registered Staff Mobile",
    identifierPlaceholder: "9611100002",
    secretLabel: "4-Digit PIN",
    secretPlaceholder: "4321",
    secretType: "password",
    demoId: "9611100002",
    demoSecret: "4321",
    demoHint: "Sunita Devi (Ayah): 9611100002 • PIN: 4321",
  },
];

const SUPER_ADMIN_CONFIG: RoleCardConfig = {
  role: "super_admin",
  title: "Owner HQ Console",
  subtitle: "Private Platform Controls",
  icon: KeyRound,
  badgeColor: "from-slate-800 to-indigo-900",
  identifierLabel: "Owner Email",
  identifierPlaceholder: "owner@vidyasetu.edu.in",
  secretLabel: "Master Password",
  secretPlaceholder: "Enter Master Password",
  secretType: "password",
  demoId: "",
  demoSecret: "",
  demoHint: "Protected private administrator route",
};

function getConfigForRole(role: UserRole): RoleCardConfig {
  if (role === "super_admin") return SUPER_ADMIN_CONFIG;
  return (
    SCHOOL_ROLE_CONFIGS.find((r) => r.role === role) || SCHOOL_ROLE_CONFIGS[0]
  );
}

export function LoginGateway({ lockedRole }: { lockedRole?: UserRole }) {
  const { snapshot, schoolSlugParam, login } = useSchool();
  const isCustomSchool = Boolean(
    schoolSlugParam &&
      snapshot?.settings.slug &&
      snapshot.settings.slug.toLowerCase() !== "vidyasetu-public-academy"
  );
  const initialConfig = getConfigForRole(lockedRole || "school_admin");
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    lockedRole || "school_admin"
  );
  const [identifier, setIdentifier] = useState(
    lockedRole === "super_admin" || isCustomSchool ? "" : initialConfig.demoId
  );
  const [secret, setSecret] = useState(
    lockedRole === "super_admin" || isCustomSchool
      ? ""
      : initialConfig.demoSecret
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (lockedRole) {
      const cfg = getConfigForRole(lockedRole);
      setSelectedRole(lockedRole);
      setIdentifier(
        lockedRole === "super_admin" || isCustomSchool ? "" : cfg.demoId
      );
      setSecret(
        lockedRole === "super_admin" || isCustomSchool ? "" : cfg.demoSecret
      );
    }
  }, [lockedRole, isCustomSchool]);

  const activeConfig = getConfigForRole(lockedRole || selectedRole);

  const handleSelectRole = (cfg: RoleCardConfig) => {
    setSelectedRole(cfg.role);
    setIdentifier(cfg.demoId);
    setSecret(cfg.demoSecret);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await login(lockedRole || selectedRole, identifier, secret);
    setSubmitting(false);
  };

  const schoolName =
    snapshot?.settings.school_name || "VidyaSetu Public Academy";
  const tagline =
    snapshot?.settings.tagline || "Empowering Young Minds for Tomorrow";

  // Dedicated Single-Role Mobile-First App Sign-In (/admin, /teacher, /parent, /driver, /staff, /vidya-owner-hq)
  if (lockedRole) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col justify-center items-center p-4 sm:p-8 overflow-x-hidden">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md space-y-4"
        >
          {/* App-Like Header Card */}
          <div className="glass-card p-4 sm:p-5 flex items-center gap-3.5">
            {snapshot?.settings.logo_url ? (
              <img
                src={snapshot.settings.logo_url}
                alt={schoolName}
                className="w-12 h-12 rounded-2xl object-cover border border-indigo-200 shadow-sm shrink-0 bg-white"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                {schoolName}
              </p>
              <p className="text-xs text-slate-500 truncate">{tagline}</p>
            </div>
          </div>

          {/* Focused Role Sign-In Card */}
          <div className="glass-card-strong p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${activeConfig.badgeColor} text-white flex items-center justify-center shadow-md shrink-0`}
              >
                <activeConfig.icon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold text-slate-900 leading-tight">
                  {activeConfig.title}
                </h1>
                <p className="text-xs text-slate-500">{activeConfig.subtitle}</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {activeConfig.identifierLabel}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={activeConfig.identifierPlaceholder}
                  className="glass-input w-full min-h-[48px] px-4 py-3 text-base sm:text-sm font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {activeConfig.secretLabel}
                </label>
                <input
                  type={activeConfig.secretType}
                  required
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder={activeConfig.secretPlaceholder}
                  className="glass-input w-full min-h-[48px] px-4 py-3 text-base sm:text-sm font-medium text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-emerald-600 hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                {submitting
                  ? "Verifying Credentials..."
                  : `Sign In to ${activeConfig.title}`}
              </button>
            </form>

            {lockedRole !== "super_admin" && !isCustomSchool && (
              <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-indigo-900">
                    Demo Credentials
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier(activeConfig.demoId);
                      setSecret(activeConfig.demoSecret);
                    }}
                    className="min-h-[32px] px-2 text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Auto-fill Demo
                  </button>
                </div>
                <p className="text-xs text-indigo-700 font-mono break-words">
                  {activeConfig.demoHint}
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // Main / School Gateway — Strictly 5 School Portals ONLY (No Super Admin visible)
  return (
    <div className="min-h-screen min-h-[100dvh] flex items-center justify-center p-3.5 sm:p-8 overflow-x-hidden">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Left Executive Brand Showcase & Role Selector */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-7 glass-card-strong p-5 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-xs font-bold text-indigo-700">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>India&apos;s Zero-Storage Smart School Automation PWA</span>
            </div>

            <div className="flex items-center gap-3.5 sm:gap-4">
              {snapshot?.settings.logo_url ? (
                <img
                  src={snapshot.settings.logo_url}
                  alt={schoolName}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-indigo-200 shadow-md shrink-0 bg-white"
                />
              ) : (
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
                  <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight truncate">
                  {schoolName}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 font-medium truncate">
                  {tagline}
                </p>
              </div>
            </div>

            <div className="pt-1 sm:pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Select Your Portal Role (5 School Portals)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {SCHOOL_ROLE_CONFIGS.map((cfg) => {
                  const Icon = cfg.icon;
                  const active = selectedRole === cfg.role;
                  return (
                    <button
                      key={cfg.role}
                      type="button"
                      onClick={() => handleSelectRole(cfg)}
                      className={`text-left min-h-[58px] p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                        active
                          ? "bg-white border-indigo-500 shadow-lg shadow-indigo-500/15 ring-2 ring-indigo-500/20"
                          : "bg-white/60 border-white/70 hover:bg-white/85"
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${cfg.badgeColor} text-white flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {cfg.title}
                          </p>
                          {active && (
                            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {cfg.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-slate-200/70 text-center">
            <div className="p-2 sm:p-2.5 rounded-xl bg-white/60">
              <p className="text-[11px] sm:text-xs font-extrabold text-indigo-700">
                100% Free
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-500">
                OSM Maps + PDFs
              </p>
            </div>
            <div className="p-2 sm:p-2.5 rounded-xl bg-white/60">
              <p className="text-[11px] sm:text-xs font-extrabold text-emerald-700">
                50m GPS Lock
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-500">
                Gate QR + Fence
              </p>
            </div>
            <div className="p-2 sm:p-2.5 rounded-xl bg-white/60">
              <p className="text-[11px] sm:text-xs font-extrabold text-amber-700">
                UDISE+ Ready
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-500">
                CSV &amp; UPI Pay
              </p>
            </div>
          </div>
        </motion.div>

        {/* Right Login Form */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-5 glass-card-strong p-5 sm:p-8 flex flex-col justify-center"
        >
          <div className="flex items-center gap-3 mb-5 sm:mb-6">
            <div
              className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${activeConfig.badgeColor} text-white flex items-center justify-center shadow-md shrink-0`}
            >
              <activeConfig.icon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                {activeConfig.title} Sign In
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {activeConfig.subtitle}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {activeConfig.identifierLabel}
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={activeConfig.identifierPlaceholder}
                className="glass-input w-full min-h-[48px] px-4 py-3 text-base sm:text-sm font-medium text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {activeConfig.secretLabel}
              </label>
              <input
                type={activeConfig.secretType}
                required
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={activeConfig.secretPlaceholder}
                className="glass-input w-full min-h-[48px] px-4 py-3 text-base sm:text-sm font-medium text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-emerald-600 hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {submitting
                ? "Verifying Credentials..."
                : `Enter ${activeConfig.title}`}
            </button>
          </form>

          <div className="mt-5 sm:mt-6 p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200/70 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-indigo-900">
                Ready-to-Test Seed Credentials
              </p>
              <button
                type="button"
                onClick={() => {
                  setIdentifier(activeConfig.demoId);
                  setSecret(activeConfig.demoSecret);
                }}
                className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                Auto-fill Demo
              </button>
            </div>
            <p className="text-xs text-indigo-700 font-mono break-words">
              {activeConfig.demoHint}
            </p>
            <p className="text-[11px] text-slate-500">
              Mode:{" "}
              <span className="font-semibold text-slate-700">
                {snapshot?.mode === "supabase"
                  ? "Connected to Supabase PostgreSQL"
                  : "Local Persistent Demo Store (Ready Immediately)"}
              </span>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
