"use client";

import React, { useState } from "react";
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

const ROLE_CONFIGS: RoleCardConfig[] = [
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
  {
    role: "super_admin",
    title: "Super Admin",
    subtitle: "System Owner / Tech Partner",
    icon: KeyRound,
    badgeColor: "from-slate-800 to-indigo-900",
    identifierLabel: "Owner Email",
    identifierPlaceholder: "owner@vidyasetu.edu.in",
    secretLabel: "Master Password",
    secretPlaceholder: "Enter Master Password",
    secretType: "password",
    demoId: "owner@vidyasetu.edu.in",
    demoSecret: "Owner@2026",
    demoHint: "owner@vidyasetu.edu.in • Owner@2026",
  },
];

export function LoginGateway() {
  const { snapshot, login } = useSchool();
  const [selectedRole, setSelectedRole] = useState<UserRole>("school_admin");
  const [identifier, setIdentifier] = useState("ADMIN-01");
  const [secret, setSecret] = useState("Admin@2026");
  const [submitting, setSubmitting] = useState(false);

  const activeConfig =
    ROLE_CONFIGS.find((r) => r.role === selectedRole) || ROLE_CONFIGS[0];

  const handleSelectRole = (cfg: RoleCardConfig) => {
    setSelectedRole(cfg.role);
    setIdentifier(cfg.demoId);
    setSecret(cfg.demoSecret);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await login(selectedRole, identifier, secret);
    setSubmitting(false);
  };

  const schoolName = snapshot?.settings.school_name || "VidyaSetu Public Academy";
  const tagline =
    snapshot?.settings.tagline || "Empowering Young Minds for Tomorrow";

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Executive Brand Showcase & Role Selector */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-7 glass-card-strong p-6 sm:p-8 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-xs font-bold text-indigo-700">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              India&apos;s Zero-Storage Smart School Automation PWA
            </div>

            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
                <GraduationCap className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {schoolName}
                </h1>
                <p className="text-sm text-slate-600 font-medium">{tagline}</p>
              </div>
            </div>

            <div className="pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Select Your Portal Role (Single App Gateway)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ROLE_CONFIGS.map((cfg) => {
                  const Icon = cfg.icon;
                  const active = selectedRole === cfg.role;
                  return (
                    <button
                      key={cfg.role}
                      type="button"
                      onClick={() => handleSelectRole(cfg)}
                      className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                        active
                          ? "bg-white border-indigo-500 shadow-lg shadow-indigo-500/15 ring-2 ring-indigo-500/20"
                          : "bg-white/55 border-white/70 hover:bg-white/85"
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

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200/70 text-center">
            <div className="p-2.5 rounded-xl bg-white/60">
              <p className="text-xs font-extrabold text-indigo-700">100% Free</p>
              <p className="text-[11px] text-slate-500">OSM Maps + Client PDFs</p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/60">
              <p className="text-xs font-extrabold text-emerald-700">50m GPS Lock</p>
              <p className="text-[11px] text-slate-500">Gate QR + Geofence</p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/60">
              <p className="text-xs font-extrabold text-amber-700">UDISE+ Ready</p>
              <p className="text-[11px] text-slate-500">Bulk CSV & UPI Payroll</p>
            </div>
          </div>
        </motion.div>

        {/* Right Login Form */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-5 glass-card-strong p-6 sm:p-8 flex flex-col justify-center"
        >
          <div className="flex items-center gap-3 mb-6">
            <div
              className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${activeConfig.badgeColor} text-white flex items-center justify-center shadow-md`}
            >
              <activeConfig.icon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {activeConfig.title} Sign In
              </h2>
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
                className="glass-input w-full px-4 py-3 text-sm font-medium text-slate-900"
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
                className="glass-input w-full px-4 py-3 text-sm font-medium text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-emerald-600 hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {submitting ? "Verifying Credentials..." : `Enter ${activeConfig.title}`}
            </button>
          </form>

          <div className="mt-6 p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200/70 space-y-2">
            <div className="flex items-center justify-between">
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
            <p className="text-xs text-indigo-700 font-mono">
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
