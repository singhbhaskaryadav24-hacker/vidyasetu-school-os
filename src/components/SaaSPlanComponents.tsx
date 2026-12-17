"use client";

import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Lock,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { GlassModal, LiveStatusPill } from "@/components/GlassUI";
import { formatINR, getPlanStatusInfo } from "@/lib/geo";
import { generateSubscriptionReceiptPDF } from "@/lib/pdfGenerator";
import {
  PaidPlanTier,
  SAAS_PLANS,
  SaaSPaymentRequest,
  SaaSPlanDefinition,
  SchoolSettings,
} from "@/types/school";

export function ActivePlanSummaryCard({
  settings,
  activeStudentCount,
  onGoToPlan,
}: {
  settings: SchoolSettings;
  activeStudentCount: number;
  onGoToPlan?: () => void;
}) {
  const info = getPlanStatusInfo(settings);
  const maxLimit = settings.max_student_limit || 500;
  const isUnlimited = maxLimit >= 2500;
  const limitDisplay = isUnlimited ? "2,000+ (Unlimited)" : maxLimit.toLocaleString("en-IN");
  const pct = Math.min(100, Math.round((activeStudentCount / Math.max(1, maxLimit)) * 100));
  const atLimit = !isUnlimited && activeStudentCount >= maxLimit;

  return (
    <div className="glass-card-strong p-5 sm:p-6 space-y-4 border border-indigo-200/70">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900">
                {info.tierLabel}
              </h2>
              <LiveStatusPill
                label={info.status}
                tone={info.tone}
                pulse={!info.isExpired}
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {info.isExpired
                ? `Expired on ${settings.plan_expiry_date}`
                : `Valid until ${settings.plan_expiry_date} • ${info.daysRemaining} day(s) remaining`}
              {settings.plan_amount > 0
                ? ` • Paid ${formatINR(settings.plan_amount)} (${settings.plan_billing_cycle})`
                : " • ₹0"}
            </p>
          </div>
        </div>

        {onGoToPlan && atLimit && (
          <button
            type="button"
            onClick={onGoToPlan}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
          >
            Upgrade Plan →
          </button>
        )}
      </div>

      {/* Student Capacity Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-slate-700 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-600" />
            Active Student Capacity
          </span>
          <span className={atLimit ? "text-rose-600" : "text-indigo-700"}>
            {activeStudentCount.toLocaleString("en-IN")} / {limitDisplay} Students
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              atLimit
                ? "bg-rose-500"
                : pct > 80
                ? "bg-amber-500"
                : "bg-gradient-to-r from-indigo-600 to-emerald-500"
            }`}
            style={{ width: `${Math.max(4, pct)}%` }}
          />
        </div>
        {atLimit && (
          <p className="text-xs font-semibold text-rose-700 flex items-center gap-1.5 pt-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Capacity reached! Please upgrade to Growth Plan (500–1000 Students) or Enterprise Plan.
          </p>
        )}
      </div>
    </div>
  );
}

export function ThreeTierPlanCards({
  currentTier,
  onSelectPlan,
}: {
  currentTier: string;
  onSelectPlan: (plan: SaaSPlanDefinition, cycle: "monthly" | "yearly") => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
      {SAAS_PLANS.map((plan) => {
        const isCurrent = currentTier === plan.tier;
        return (
          <div
            key={plan.tier}
            className={`glass-card-strong p-5 sm:p-6 flex flex-col justify-between gap-5 relative transition-all ${
              plan.popular
                ? "ring-2 ring-indigo-600 shadow-xl shadow-indigo-500/15"
                : "border border-white/70"
            }`}
          >
            {plan.popular && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-md whitespace-nowrap">
                ★ Most Popular Tier
              </div>
            )}

            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {plan.name}
                  </h3>
                  <p className="text-xs font-bold text-indigo-600">
                    {plan.studentRange}
                  </p>
                </div>
                {isCurrent && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                    Current Plan
                  </span>
                )}
              </div>

              {/* Standard Monthly Price */}
              <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-baseline justify-between">
                <span className="text-xs font-bold text-slate-600">
                  Standard Monthly
                </span>
                <div className="text-right">
                  <span className="text-xl font-extrabold text-slate-900">
                    {formatINR(plan.monthlyPrice)}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    {" "}
                    / month
                  </span>
                </div>
              </div>

              {/* Telecom-Style Highlighted Yearly Recommendation */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50 via-emerald-50/80 to-white border-2 border-amber-400/75 shadow-sm space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-emerald-600 text-white text-[10px] font-extrabold tracking-wide uppercase">
                    <Sparkles className="w-3 h-3" />
                    RECOMMENDED • 2 MONTHS FREE
                  </span>
                </div>
                <div className="flex items-baseline justify-between pt-1">
                  <div>
                    <span className="text-2xl font-extrabold text-slate-900">
                      {formatINR(plan.yearlyPrice)}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {" "}
                      / year
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
                    Save {formatINR(plan.yearlySavings)}
                  </span>
                </div>
              </div>

              <ul className="space-y-2 pt-1">
                {plan.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-center gap-2 text-xs text-slate-700 font-medium"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200/70">
              <button
                type="button"
                onClick={() => onSelectPlan(plan, "yearly")}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-emerald-600 hover:brightness-110 text-white text-xs font-extrabold shadow-md cursor-pointer transition-all"
              >
                Get Yearly (2 Months Free) — {formatINR(plan.yearlyPrice)}
              </button>
              <button
                type="button"
                onClick={() => onSelectPlan(plan, "monthly")}
                className="w-full py-2 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
              >
                Choose Monthly — {formatINR(plan.monthlyPrice)}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SchoolSubscriptionView({
  settings,
  activeStudentCount,
  requests,
  onSubmitPayment,
}: {
  settings: SchoolSettings;
  activeStudentCount: number;
  requests: SaaSPaymentRequest[];
  onSubmitPayment: (
    tier: PaidPlanTier,
    cycle: "monthly" | "yearly",
    utr: string
  ) => Promise<boolean>;
}) {
  const [checkout, setCheckout] = useState<{
    plan: SaaSPlanDefinition;
    cycle: "monthly" | "yearly";
  } | null>(null);
  const [utrInput, setUtrInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedAmount = checkout
    ? checkout.cycle === "yearly"
      ? checkout.plan.yearlyPrice
      : checkout.plan.monthlyPrice
    : 0;

  const upiUri = checkout
    ? `upi://pay?pa=${encodeURIComponent(
        settings.saas_upi_id
      )}&pn=${encodeURIComponent(
        settings.saas_payee_name
      )}&am=${selectedAmount}&tn=${encodeURIComponent(
        `${settings.school_name} ${checkout.plan.name}`
      )}&cu=INR`
    : "";

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(settings.saas_upi_id);
    toast.success(`Copied UPI ID: ${settings.saas_upi_id}`);
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout) return;
    if (!/^\d{12}$/.test(utrInput.trim())) {
      toast.error("Please enter a valid 12-digit UPI UTR / Transaction ID.");
      return;
    }
    setSubmitting(true);
    const ok = await onSubmitPayment(
      checkout.plan.tier,
      checkout.cycle,
      utrInput.trim()
    );
    setSubmitting(false);
    if (ok) {
      setCheckout(null);
      setUtrInput("");
    }
  };

  return (
    <div className="space-y-5">
      <ActivePlanSummaryCard
        settings={settings}
        activeStudentCount={activeStudentCount}
      />

      <ThreeTierPlanCards
        currentTier={settings.plan_tier}
        onSelectPlan={(plan, cycle) => {
          setUtrInput("");
          setCheckout({ plan, cycle });
        }}
      />

      {/* Subscription Payment Requests & Receipts History */}
      {requests.length > 0 && (
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            Subscription Payment History &amp; Receipts
          </h3>
          <div className="space-y-2">
            {requests.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl bg-white/80 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-indigo-700">
                    {r.receipt_no}
                  </span>{" "}
                  • <strong className="uppercase">{r.requested_tier}</strong> (
                  {r.billing_cycle}) • {formatINR(r.amount_paid)} • UTR:{" "}
                  <span className="font-mono">{r.utr_number}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      r.status === "Approved"
                        ? "bg-emerald-100 text-emerald-700"
                        : r.status === "Pending"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {r.status}
                  </span>
                  {r.status === "Approved" && (
                    <button
                      type="button"
                      onClick={() => generateSubscriptionReceiptPDF(settings, r)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Receipt PDF
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Direct UPI QR Payment & UTR Verification Modal */}
      <GlassModal
        open={Boolean(checkout)}
        onClose={() => setCheckout(null)}
        title={
          checkout
            ? `Upgrade to ${checkout.plan.name} (${
                checkout.cycle === "yearly" ? "Yearly • 2 Months Free" : "Monthly"
              })`
            : "Upgrade Plan"
        }
        subtitle="Zero-Fee Direct UPI Payment — Scan QR & submit 12-digit UTR"
        maxWidth="max-w-md"
      >
        {checkout && (
          <form onSubmit={handleSubmitUtr} className="space-y-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center space-y-2.5">
              <div className="inline-block p-2.5 rounded-xl border border-indigo-200 bg-white">
                <QRCodeSVG value={upiUri} size={172} level="H" />
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  Payee: <strong>{settings.saas_payee_name}</strong>
                </p>
                <div className="flex items-center justify-center gap-2 mt-1">
                  <code className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-mono font-bold">
                    {settings.saas_upi_id}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    title="Copy UPI ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xl font-extrabold text-emerald-700">
                Pay Exact Amount: {formatINR(selectedAmount)}
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                12-Digit UPI UTR / Transaction Reference Number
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
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-sm font-bold shadow-md cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? "Submitting UTR..."
                : "Submit Payment Proof for Plan Activation"}
            </button>
          </form>
        )}
      </GlassModal>
    </div>
  );
}

export function ExpiredSubscriptionGate({
  isPrincipal,
  settings,
  activeStudentCount,
  requests,
  onSubmitPayment,
  onLogout,
}: {
  isPrincipal: boolean;
  settings: SchoolSettings;
  activeStudentCount: number;
  requests: SaaSPaymentRequest[];
  onSubmitPayment: (
    tier: PaidPlanTier,
    cycle: "monthly" | "yearly",
    utr: string
  ) => Promise<boolean>;
  onLogout: () => void;
}) {
  return (
    <div className="min-h-screen p-4 sm:p-8 max-w-6xl mx-auto space-y-6">
      <div className="glass-card-strong p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-rose-500">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {settings.school_name} — Subscription Expired
            </h1>
            <p className="text-xs text-slate-600">
              All school data is safely preserved.{" "}
              {isPrincipal
                ? "Select any plan below and submit your Direct UPI UTR to reactivate immediately."
                : "Please contact your School Principal or VidyaSetu Support to renew the school subscription."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Switch Role / Logout
        </button>
      </div>

      {isPrincipal && (
        <SchoolSubscriptionView
          settings={settings}
          activeStudentCount={activeStudentCount}
          requests={requests}
          onSubmitPayment={onSubmitPayment}
        />
      )}
    </div>
  );
}
