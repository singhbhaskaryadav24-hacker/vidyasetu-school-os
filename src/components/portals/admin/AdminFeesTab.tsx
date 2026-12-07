"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  MessageCircle,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { exportFeeDefaultersCSV } from "@/lib/csvUtils";
import { formatINR } from "@/lib/geo";
import { generateFeeReceiptPDF } from "@/lib/pdfGenerator";
import { ACADEMIC_MONTHS, FeePayment, Student } from "@/types/school";

export function AdminFeesTab() {
  const { snapshot, runAction } = useSchool();
  const [search, setSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    snapshot?.students.find((s) => !s.is_deleted)?.id || ""
  );
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [paymentMode, setPaymentMode] = useState<"Cash" | "UPI">("Cash");
  const [utrRef, setUtrRef] = useState("");
  const [lastIssuedPayment, setLastIssuedPayment] = useState<{
    payment: FeePayment;
    student: Student;
  } | null>(null);

  const students = useMemo(
    () => (snapshot?.students || []).filter((s) => !s.is_deleted),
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

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.student_name.toLowerCase().includes(q) ||
        s.admission_id.toLowerCase().includes(q) ||
        s.mobile.includes(q) ||
        s.class_name.toLowerCase().includes(q)
    );
  }, [students, search]);

  const activeStudent =
    students.find((s) => s.id === selectedStudentId) || filteredStudents[0];

  const monthlyFee = useMemo(() => {
    if (!activeStudent) return 1500;
    return (
      classes.find((c) => c.name === activeStudent.class_name)
        ?.monthly_tuition_fee || 1500
    );
  }, [activeStudent, classes]);

  const studentPayments = useMemo(
    () =>
      activeStudent
        ? payments.filter((p) => p.student_id === activeStudent.id)
        : [],
    [activeStudent, payments]
  );

  const paidMonthsSet = useMemo(() => {
    const set = new Set<string>();
    studentPayments
      .filter((p) => p.verification_status === "Approved")
      .forEach((p) => p.months_paid.forEach((m) => set.add(m)));
    return set;
  }, [studentPayments]);

  const pendingMonthsSet = useMemo(() => {
    const set = new Set<string>();
    studentPayments
      .filter((p) => p.verification_status === "Pending")
      .forEach((p) => p.months_paid.forEach((m) => set.add(m)));
    return set;
  }, [studentPayments]);

  const pendingQueue = useMemo(
    () => payments.filter((p) => p.verification_status === "Pending"),
    [payments]
  );

  const toggleMonth = (m: string) => {
    if (paidMonthsSet.has(m)) return;
    setSelectedMonths((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const handleCollectFee = async () => {
    if (!activeStudent || selectedMonths.length === 0) {
      toast.error("Please select at least one due month.");
      return;
    }
    const amountPaid = selectedMonths.length * monthlyFee;
    const res = await runAction<{ ok: boolean; payment: FeePayment }>(
      "RECORD_FEE_PAYMENT",
      {
        student_id: activeStudent.id,
        months_paid: selectedMonths,
        amount_paid: amountPaid,
        payment_mode: paymentMode,
        utr_number: utrRef.trim(),
        collected_by: "Principal / Office Clerk",
      },
      { silentToast: `Fee collected (${formatINR(amountPaid)}) & Receipt generated!` }
    );
    if (res?.payment) {
      setLastIssuedPayment({ payment: res.payment, student: activeStudent });
      generateFeeReceiptPDF(snapshot!.settings, activeStudent, res.payment);
      setSelectedMonths([]);
      setUtrRef("");
    }
  };

  const buildWhatsAppLink = (student: Student, payment: FeePayment) => {
    const text = `Namaste ${student.father_name},%0AOfficial Fee Receipt from *${snapshot!.settings.school_name}*:%0A• Student: ${student.student_name} (${student.class_name})%0A• Receipt No: ${payment.receipt_no}%0A• Months: ${payment.months_paid.join(", ")}%0A• Amount Paid: Rs. ${payment.amount_paid}/- (${payment.payment_mode})%0AThank you!`;
    return `https://wa.me/91${student.mobile}?text=${text}`;
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Fee Counter & Online UPI Verification
          </h2>
          <p className="text-xs text-slate-500">
            Instant search, month-wise ledger pills, zero-storage PDF receipts & WhatsApp share
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const count = exportFeeDefaultersCSV(students, classes, payments);
            toast.success(`Exported ${count} students with pending dues to CSV`);
          }}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Export Fee Defaulters CSV
        </button>
      </div>

      {/* Online UPI UTR Verification Queue */}
      <div className="glass-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-amber-600" />
            Online UPI Verification Queue
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs">
              {pendingQueue.length} Pending
            </span>
          </h3>
        </div>

        {pendingQueue.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No pending parent UTR submissions right now.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingQueue.map((p) => {
              const st = students.find((s) => s.id === p.student_id);
              return (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl bg-white/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {st?.student_name || "Student"}{" "}
                      <span className="text-xs text-slate-500">
                        ({st?.class_name} • {st?.admission_id})
                      </span>
                    </p>
                    <p className="text-xs font-mono text-indigo-700 font-bold">
                      UTR: {p.utr_number} • {formatINR(p.amount_paid)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Months: {p.months_paid.join(", ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          "VERIFY_FEE_PAYMENT",
                          { payment_id: p.id, status: "Approved" },
                          { silentToast: `UTR ${p.utr_number} Approved & Receipt Issued!` }
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verify & Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          "VERIFY_FEE_PAYMENT",
                          { payment_id: p.id, status: "Rejected" },
                          { silentToast: "UTR marked Rejected" }
                        )
                      }
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                      title="Reject UTR"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Counter Collection Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Search & Student List */}
        <div className="lg:col-span-4 glass-card p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name, SCH-ID, or Mobile..."
              className="glass-input w-full pl-9 pr-3 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {filteredStudents.map((s) => {
              const selected = activeStudent?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(s.id);
                    setSelectedMonths([]);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-md"
                      : "bg-white/70 hover:bg-white border-white/80 text-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold truncate">{s.student_name}</p>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        selected ? "bg-white/20" : "bg-indigo-50 text-indigo-700"
                      }`}
                    >
                      {s.class_name}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      selected ? "text-indigo-100" : "text-slate-500"
                    }`}
                  >
                    {s.admission_id} • +91 {s.mobile}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Student Month Matrix & Receipt Generator */}
        <div className="lg:col-span-8 glass-card p-5 space-y-5">
          {activeStudent ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {activeStudent.student_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeStudent.class_name} • Father: {activeStudent.father_name} •{" "}
                    {activeStudent.admission_id}
                  </p>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-right">
                  <p className="text-[11px] font-bold text-indigo-600 uppercase">
                    Monthly Tuition
                  </p>
                  <p className="text-base font-extrabold text-indigo-900">
                    {formatINR(monthlyFee)}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-600 mb-2">
                  Click Due Months (Red) to Collect Fee:
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {ACADEMIC_MONTHS.map((m) => {
                    const isPaid = paidMonthsSet.has(m);
                    const isPending = pendingMonthsSet.has(m);
                    const isPicked = selectedMonths.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={isPaid}
                        onClick={() => toggleMonth(m)}
                        className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                          isPaid
                            ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-800 cursor-default"
                            : isPicked
                            ? "bg-indigo-600 border-indigo-600 text-white shadow-md scale-[1.02] cursor-pointer"
                            : isPending
                            ? "bg-amber-100 border-amber-300 text-amber-800 cursor-pointer"
                            : "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 cursor-pointer"
                        }`}
                      >
                        <div>{m}</div>
                        <div className="text-[10px] font-medium mt-0.5">
                          {isPaid
                            ? "Paid ✓"
                            : isPicked
                            ? "Selected"
                            : isPending
                            ? "UTR Pending"
                            : "Due"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={paymentMode}
                      onChange={(e) =>
                        setPaymentMode(e.target.value as "Cash" | "UPI")
                      }
                      className="glass-input px-3 py-2 text-sm font-semibold"
                    >
                      <option value="Cash">Cash Counter</option>
                      <option value="UPI">UPI Scan</option>
                    </select>
                  </div>
                  {paymentMode === "UPI" && (
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        UTR / Ref (Optional)
                      </label>
                      <input
                        type="text"
                        value={utrRef}
                        onChange={(e) => setUtrRef(e.target.value)}
                        placeholder="12-digit UTR"
                        className="glass-input px-3 py-2 text-sm font-mono w-40"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">
                      {selectedMonths.length} month(s) selected
                    </p>
                    <p className="text-lg font-extrabold text-slate-900">
                      {formatINR(selectedMonths.length * monthlyFee)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={selectedMonths.length === 0}
                    onClick={handleCollectFee}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold shadow-md disabled:opacity-50 cursor-pointer"
                  >
                    Collect & Print PDF Receipt
                  </button>
                </div>
              </div>

              {lastIssuedPayment &&
                lastIssuedPayment.student.id === activeStudent.id && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-bold text-emerald-900">
                      Receipt {lastIssuedPayment.payment.receipt_no} issued!
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          generateFeeReceiptPDF(
                            snapshot!.settings,
                            lastIssuedPayment.student,
                            lastIssuedPayment.payment
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PDF
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          lastIssuedPayment.student,
                          lastIssuedPayment.payment
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Share on WhatsApp
                      </a>
                    </div>
                  </div>
                )}

              {/* Past Receipts */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Student Fee Receipt History
                </h4>
                {studentPayments.length === 0 ? (
                  <p className="text-xs text-slate-400">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {studentPayments.map((p) => (
                      <div
                        key={p.id}
                        className="p-3 rounded-xl bg-white/75 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-indigo-700">
                            {p.receipt_no}
                          </span>{" "}
                          •{" "}
                          <span className="font-bold text-slate-800">
                            {formatINR(p.amount_paid)}
                          </span>{" "}
                          ({p.payment_mode}) •{" "}
                          <span className="text-slate-500">
                            {p.months_paid.join(", ")}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              p.verification_status === "Approved"
                                ? "bg-emerald-100 text-emerald-700"
                                : p.verification_status === "Pending"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {p.verification_status}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              generateFeeReceiptPDF(
                                snapshot!.settings,
                                activeStudent,
                                p
                              )
                            }
                            className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                            title="Download PDF Receipt"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={buildWhatsAppLink(activeStudent, p)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            title="WhatsApp Receipt"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                "SOFT_DELETE",
                                { table: "fee_payments", id: p.id },
                                { silentToast: `Moved ${p.receipt_no} to Trash` }
                              )
                            }
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="Soft delete receipt"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Select a student to collect fees.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
