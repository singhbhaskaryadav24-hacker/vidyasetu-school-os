"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  PlayCircle,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { extractYouTubeEmbedUrl } from "@/lib/geo";
import { SchoolSettings, UserRole } from "@/types/school";

export function GlassModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-xl",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className={`glass-card-strong w-full ${maxWidth} p-5 sm:p-6 relative my-auto max-h-[90vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
      {/* Mobile PWA Touch-Safe Header & Modal */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/70">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-slate-100/80 hover:bg-slate-200/90 text-slate-600 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="pt-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function LiveStatusPill({
  label,
  tone = "emerald",
  pulse = true,
}: {
  label: string;
  tone?: "emerald" | "amber" | "rose" | "indigo" | "slate";
  pulse?: boolean;
}) {
  const styles = {
    emerald: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
    amber: "bg-amber-500/15 text-amber-800 border-amber-500/30",
    rose: "bg-rose-500/15 text-rose-700 border-rose-500/30",
    indigo: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",
    slate: "bg-slate-500/15 text-slate-700 border-slate-400/30",
  }[tone];

  const dot = {
    emerald: "bg-emerald-500",
    amber: "bg-amber-500",
    rose: "bg-rose-500",
    indigo: "bg-indigo-500",
    slate: "bg-slate-500",
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border ${styles}`}
    >
      <span className="relative flex h-2 w-2">
        {pulse && (
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dot}`}
          />
        )}
        <span className={`relative inline-flex rounded-full h-2 w-2 ${dot}`} />
      </span>
      {label}
    </span>
  );
}

export function VideoGuideButton({
  role,
  settings,
}: {
  role: UserRole;
  settings: SchoolSettings;
}) {
  const [open, setOpen] = useState(false);

  const rawUrl =
    role === "school_admin" || role === "super_admin"
      ? settings.guide_video_admin
      : role === "teacher"
      ? settings.guide_video_teacher
      : role === "parent"
      ? settings.guide_video_parent
      : settings.guide_video_driver;

  const embedUrl = extractYouTubeEmbedUrl(rawUrl);
  const roleTitle =
    role === "super_admin"
      ? "Super Admin & Owner"
      : role === "school_admin"
      ? "Principal & Office Admin"
      : role === "teacher"
      ? "Teacher"
      : role === "parent"
      ? "Parent"
      : "Bus Driver";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-600 shadow-[0_0_20px_rgba(79,70,229,0.45)] hover:shadow-[0_0_28px_rgba(79,70,229,0.65)] transition-all cursor-pointer"
      >
        <span className="text-base leading-none">🎥</span>
        <span className="hidden sm:inline">How to Use (Watch Guide)</span>
        <span className="sm:hidden">Watch Guide</span>
      </button>

      <GlassModal
        open={open}
        onClose={() => setOpen(false)}
        title={`${roleTitle} Video Walkthrough`}
        subtitle="Role-specific step-by-step interactive tutorial"
        maxWidth="max-w-3xl"
      >
        {embedUrl ? (
          <div className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-950">
            <iframe
              src={embedUrl}
              title={`${roleTitle} Tutorial Video`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-indigo-300 bg-gradient-to-br from-indigo-50/90 via-white to-emerald-50/80 p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-600/10 border border-indigo-200 flex items-center justify-center mb-4">
              <Video className="w-8 h-8 text-indigo-600" />
            </div>
            <h4 className="text-base font-bold text-slate-900">
              No Tutorial Video Configured Yet for {roleTitle}
            </h4>
            <p className="text-sm text-slate-600 max-w-md mx-auto mt-2">
              Your platform administrator can paste an Unlisted YouTube URL in
              the{" "}
              <span className="font-semibold text-indigo-700">
                AI Tutorial Video Links Manager
              </span>{" "}
              and it will play right inside this modal immediately.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/90 border border-slate-200 text-xs font-medium text-slate-600">
              <PlayCircle className="w-4 h-4 text-emerald-600" />
              Supports YouTube watch, youtu.be, and Shorts URLs automatically
            </div>
          </div>
        )}
      </GlassModal>
    </>
  );
}

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

export function PortalShell({
  role,
  roleLabel,
  userName,
  settings,
  mode,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  headerExtra,
  children,
}: {
  role: UserRole;
  roleLabel: string;
  userName: string;
  settings: SchoolSettings;
  mode: "supabase" | "local-demo";
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onLogout: () => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col lg:flex-row pb-24 lg:pb-0 overflow-x-hidden">
      {/* Desktop Collapsible Glass Sidebar */}
      <aside
        className={`hidden lg:flex flex-col sticky top-0 h-screen p-3 transition-all duration-300 z-30 ${
          collapsed ? "w-22" : "w-72"
        }`}
      >
        <div className="glass-card-strong h-full flex flex-col p-3.5 justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5 min-w-0">
                {settings.logo_url ? (
                  <img
                    src={settings.logo_url}
                    alt={settings.school_name}
                    className="w-10 h-10 rounded-xl object-cover border border-indigo-200 shrink-0 shadow-sm bg-white"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-700 to-emerald-600 text-white font-extrabold flex items-center justify-center shrink-0 shadow-md">
                    {settings.school_name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 truncate">
                      {settings.school_name}
                    </p>
                    <p className="text-[11px] font-semibold text-indigo-600 truncate">
                      {roleLabel}
                    </p>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
            </div>

            <nav className="space-y-1 pt-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-500/25"
                        : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                    }`}
                    title={item.label}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!collapsed && item.badge !== undefined && item.badge !== 0 && (
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                          active
                            ? "bg-white/25 text-white"
                            : "bg-amber-500/15 text-amber-700"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-200/70">
            {!collapsed && (
              <div className="px-2 py-2 rounded-xl bg-slate-100/70 text-xs">
                <p className="font-bold text-slate-800 truncate">{userName}</p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  {mode === "supabase" ? "Supabase PostgreSQL" : "Demo Local Store"}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50/90 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {!collapsed && <span>Switch Role / Logout</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 p-3 sm:p-5 lg:p-6 gap-4 sm:gap-5">
        {/* Top Glass Executive Header */}
        <header className="glass-card-strong px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 sticky top-0 lg:top-2 z-30">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.school_name}
                className="lg:hidden w-10 h-10 rounded-xl object-cover border border-indigo-200 shrink-0 bg-white"
              />
            ) : (
              <div className="lg:hidden w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-700 to-emerald-600 text-white font-extrabold flex items-center justify-center shrink-0">
                {settings.school_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-lg font-extrabold text-slate-900 truncate">
                  {settings.school_name}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70 shrink-0">
                  {roleLabel}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {userName} • AY {settings.academic_year}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerExtra}
            <VideoGuideButton role={role} settings={settings} />
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer flex items-center justify-center"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Mobile PWA Bottom Navigation Bar */}
      <nav
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 glass-card-strong !rounded-none !rounded-t-2xl border-t border-white/80 px-1.5 pt-1.5 safe-pb-nav ${
          navItems.length === 6
            ? "grid grid-cols-6 gap-1"
            : "flex items-center justify-around gap-1"
        }`}
      >
        {navItems.slice(0, 6).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const mobileLabel = item.shortLabel || item.label.split(" ")[0];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[48px] px-1 py-1.5 rounded-xl text-[11px] leading-none font-bold transition-all cursor-pointer min-w-0 ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full">
                {mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function SkeletonCards() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-6">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="glass-card p-5 animate-pulse space-y-3">
          <div className="h-4 w-24 bg-slate-200 rounded" />
          <div className="h-8 w-32 bg-slate-300 rounded" />
          <div className="h-3 w-40 bg-slate-200 rounded" />
        </div>
      ))}
    </div>
  );
}
