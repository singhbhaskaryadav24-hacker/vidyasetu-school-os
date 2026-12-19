"use client";

import React, { useMemo, useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  Check,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  RefreshCw,
  Send,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { getCurrentHHMM, getTodayISO } from "@/lib/geo";

interface BiometricCsvRow {
  biometric_id: string;
  date: string;
  punch_time: string;
  status?: string;
}

export function AdminBiometricTab() {
  const { snapshot, runAction, refreshData } = useSchool();
  const [copiedField, setCopiedField] = useState<string>("");
  const [testDeviceId, setTestDeviceId] = useState("");
  const [testingPunch, setTestingPunch] = useState(false);
  const [parsedRows, setParsedRows] = useState<BiometricCsvRow[]>([]);
  const [importing, setImporting] = useState(false);

  const settings = snapshot!.settings;
  const teachers = useMemo(
    () => (snapshot?.teachers || []).filter((t) => !t.is_deleted),
    [snapshot]
  );
  const supportStaff = useMemo(
    () => (snapshot?.support_staff || []).filter((s) => !s.is_deleted),
    [snapshot]
  );
  const students = useMemo(
    () => (snapshot?.students || []).filter((s) => !s.is_deleted),
    [snapshot]
  );

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://vidyasetu-school-os.vercel.app";
  const webhookUrl = `${origin}/api/biometric/webhook`;
  const apiKey = settings.biometric_api_key || "VS-BIO-2026-KEY";

  const copyValue = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(label);
      toast.success(`Copied ${label}!`);
      setTimeout(() => setCopiedField(""), 1800);
    } catch {
      toast.error(`Please copy manually: ${val}`);
    }
  };

  const handleRegenerateKey = async () => {
    await runAction("REGENERATE_BIOMETRIC_KEY", {}, {
      silentToast: "Generated a fresh Biometric Webhook API Key!",
    });
  };

  const handleTestWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = testDeviceId.trim();
    if (!targetId) {
      toast.error("Enter a Biometric Machine ID (or Employee / Admission ID) to test.");
      return;
    }
    setTestingPunch(true);
    try {
      const res = await fetch("/api/biometric/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          school_id: settings.id,
          device_user_id: targetId,
          api_key: apiKey,
          timestamp: `${getTodayISO()}T${getCurrentHHMM()}:00`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Biometric test failed");
      } else {
        toast.success(
          `Punch Recorded: ${data.name} (${data.matchedType}) marked ${data.status} at ${data.time}!`
        );
        await refreshData(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Webhook test error");
    } finally {
      setTestingPunch(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sampleTeacherCode = teachers[0]?.biometric_device_id || teachers[0]?.employee_code || "TCH-101";
    const sampleStudentCode = students[0]?.biometric_device_id || students[0]?.admission_id || "SCH-2026-001";
    const today = getTodayISO();
    const csv = [
      "biometric_id,date,punch_time",
      `${sampleTeacherCode},${today},07:52`,
      `${sampleStudentCode},${today},07:58`,
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "biometric-sample-logs.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleParseBiometricFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let rawRows: Array<Record<string, unknown>> = [];
    if (file.name.toLowerCase().endsWith(".xlsx") || file.name.toLowerCase().endsWith(".xls")) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
    } else {
      const text = await file.text();
      const parsed = Papa.parse<Record<string, unknown>>(text, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (h) => h.trim().toLowerCase(),
      });
      rawRows = parsed.data;
    }

    const mapped: BiometricCsvRow[] = rawRows
      .map((r) => {
        const norm: Record<string, string> = {};
        Object.entries(r).forEach(([k, v]) => {
          norm[k.trim().toLowerCase()] = String(v ?? "").trim();
        });
        const bioId =
          norm.biometric_id ||
          norm.device_user_id ||
          norm.user_id ||
          norm.employee_id ||
          norm.student_id ||
          "";
        const date = norm.date || norm.attendance_date || getTodayISO();
        const punchTime = norm.punch_time || norm.time || "08:00";
        const status = norm.status || "";
        return {
          biometric_id: bioId,
          date,
          punch_time: punchTime,
          ...(status ? { status } : {}),
        };
      })
      .filter((r) => Boolean(r.biometric_id));

    setParsedRows(mapped);
    if (mapped.length > 0) {
      toast.success(`Parsed ${mapped.length} biometric punch log(s). Click Import to save.`);
    } else {
      toast.error("No valid biometric_id rows found in file.");
    }
  };

  const handleImportParsedRows = async () => {
    if (!parsedRows.length) return;
    setImporting(true);
    const res = await runAction<{
      ok: boolean;
      matchedCount: number;
      teacherCount: number;
      supportCount: number;
      studentCount: number;
      unmatchedIds: string[];
    }>("IMPORT_BIOMETRIC_ATTENDANCE", { rows: parsedRows });
    setImporting(false);
    if (res?.ok) {
      toast.success(
        `Marked ${res.matchedCount} attendance record(s) (Teachers: ${res.teacherCount}, Staff: ${res.supportCount}, Students: ${res.studentCount}).`
      );
      if (res.unmatchedIds?.length) {
        toast.warning(
          `Unmatched IDs (${res.unmatchedIds.length}): ${res.unmatchedIds.slice(0, 5).join(", ")}`
        );
      }
      setParsedRows([]);
    }
  };

  const mappedTeachersCount = teachers.filter((t) => Boolean(t.biometric_device_id)).length;
  const mappedSupportCount = supportStaff.filter((s) => Boolean(s.biometric_device_id)).length;
  const mappedStudentsCount = students.filter((s) => Boolean(s.biometric_device_id)).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Cloud Biometric Machine Webhook Setup */}
        <div className="lg:col-span-7 glass-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 text-indigo-700 flex items-center justify-center shrink-0">
                <Fingerprint className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  Biometric Device Setup (Cloud Push / ADMS)
                </h2>
                <p className="text-xs text-slate-500">
                  Connect eSSL, ZKTeco, or Realtime fingerprint machines directly to your school&apos;s isolated webhook
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  1. Webhook Endpoint URL (POST JSON)
                </span>
                <button
                  type="button"
                  onClick={() => copyValue("Webhook URL", webhookUrl)}
                  className="text-xs font-bold text-indigo-600 flex items-center gap-1 cursor-pointer"
                >
                  {copiedField === "Webhook URL" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy URL
                </button>
              </div>
              <p className="text-xs font-mono font-bold text-slate-900 break-all">
                {webhookUrl}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    2. School ID (`school_id`)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue("School ID", settings.id)}
                    className="text-xs font-bold text-indigo-600 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedField === "School ID" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy
                  </button>
                </div>
                <p className="text-[11px] font-mono font-bold text-slate-900 break-all">
                  {settings.id}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase text-amber-800 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    3. API Secret Key (`api_key`)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyValue("API Key", apiKey)}
                      className="text-xs font-bold text-indigo-600 cursor-pointer"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateKey}
                      className="text-xs font-bold text-amber-700 flex items-center gap-0.5 cursor-pointer"
                      title="Regenerate API Secret Key"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                </div>
                <p className="text-xs font-mono font-extrabold text-slate-900 break-all">
                  {apiKey}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-[11px] text-indigo-950 space-y-1">
              <p className="font-bold">JSON Payload Format for Machine / Bridge:</p>
              <code className="block font-mono text-[11px] break-all text-indigo-800">
                {`{"school_id":"${settings.id}","device_user_id":"101","api_key":"${apiKey}","timestamp":"${getTodayISO()}T07:55:00"}`}
              </code>
            </div>
          </div>

          {/* Live Webhook Tester */}
          <form
            onSubmit={handleTestWebhook}
            className="pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={testDeviceId}
              onChange={(e) => setTestDeviceId(e.target.value)}
              placeholder="Enter Biometric ID or TCH-101 / SCH-2026-001 to simulate punch..."
              className="glass-input flex-1 min-h-[44px] px-3.5 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={testingPunch}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              {testingPunch ? "Sending..." : "Simulate Punch"}
            </button>
          </form>
        </div>

        {/* Card 2: Offline Machine Bulk CSV / Excel Attendance Upload */}
        <div className="lg:col-span-5 glass-card p-5 space-y-4 h-fit">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Bulk CSV / Excel Attendance Upload
            </h3>
            <p className="text-xs text-slate-500">
              For USB / offline fingerprint machines: export punch logs (`biometric_id, date, punch_time`) and upload below
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              Download Sample CSV
            </button>
            <label className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload CSV / Excel</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleParseBiometricFile}
                className="hidden"
              />
            </label>
          </div>

          {parsedRows.length > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <p className="text-xs font-bold text-emerald-900">
                Ready to import {parsedRows.length} biometric punch log(s)
              </p>
              <div className="max-h-32 overflow-y-auto space-y-1 text-[11px] font-mono text-emerald-800">
                {parsedRows.slice(0, 6).map((r, i) => (
                  <p key={`${r.biometric_id}-${i}`}>
                    • ID: {r.biometric_id} | {r.date} | {r.punch_time}
                  </p>
                ))}
                {parsedRows.length > 6 && (
                  <p>...and {parsedRows.length - 6} more row(s)</p>
                )}
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={handleImportParsedRows}
                className="w-full min-h-[44px] py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {importing
                  ? "Marking Attendance..."
                  : `Import ${parsedRows.length} Logs Now`}
              </button>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
            <p className="font-bold text-slate-800">
              Device ID Mapping Coverage
            </p>
            <p className="text-slate-600">
              Teachers mapped: <strong>{mappedTeachersCount}/{teachers.length}</strong> • Support Staff:{" "}
              <strong>{mappedSupportCount}/{supportStaff.length}</strong> • Students:{" "}
              <strong>{mappedStudentsCount}/{students.length}</strong>
            </p>
            <p className="text-[11px] text-slate-500">
              Tip: Edit any Teacher, Support Staff, or Student profile to set their numeric Machine User ID (or use their Employee / Admission ID directly).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
