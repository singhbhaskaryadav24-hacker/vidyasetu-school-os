"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  Bus as BusIcon,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IdCard,
  Images,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useSchool } from "@/context/SchoolContext";
import { GlassModal, LiveStatusPill } from "@/components/GlassUI";
import { PhotoUploadField } from "@/components/PhotoUploadField";
import {
  ShareLoginButtons,
  ShareLoginModal,
} from "@/components/ShareLoginControl";
import LiveBusMap from "@/components/LiveBusMap";
import { ShareLoginPayload } from "@/lib/shareLogin";
import {
  downloadSampleStudentTemplateCSV,
  exportUDISEPlusCSV,
  parseAndValidateStudentFile,
  ParsedStudentRow,
} from "@/lib/csvUtils";
import { compressStudentPhotoUnder35KB } from "@/lib/geo";
import {
  generateStaffIDCardPDF,
  generateStudentIDCardPDF,
} from "@/lib/pdfGenerator";
import {
  ALL_STANDARD_CLASSES,
  Bus,
  CLASS_PROMOTION_LADDER,
  getClassSortRank,
  Student,
} from "@/types/school";

function suggestNextAcademicYear(current: string): string {
  const m = current.match(/^(\d{4})-(\d{2,4})$/);
  if (!m) return "2027-28";
  const start = parseInt(m[1], 10) + 1;
  const endShort = String(start + 1).slice(-2);
  return `${start}-${endShort}`;
}

export function AdminStudentsTab() {
  const { snapshot, runAction } = useSchool();
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [studentModal, setStudentModal] = useState<Partial<Student> | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [bulkValidRows, setBulkValidRows] = useState<ParsedStudentRow[]>([]);
  const [photoKb, setPhotoKb] = useState<number | null>(null);

  // Bulk Photo Upload state
  const [bulkPhotoOpen, setBulkPhotoOpen] = useState(false);
  const [bulkPhotoProgress, setBulkPhotoProgress] = useState<{
    processed: number;
    total: number;
  } | null>(null);
  const [bulkPhotoSummary, setBulkPhotoSummary] = useState<{
    matchedCount: number;
    unmatchedNames: string[];
  } | null>(null);

  // Annual Session & Class Promotion state
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [newAcademicYear, setNewAcademicYear] = useState(
    suggestNextAcademicYear(snapshot?.settings.academic_year || "2026-27")
  );
  const [promoting, setPromoting] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareLoginPayload | null>(
    null
  );

  const students = useMemo(() => {
    return (snapshot?.students || [])
      .filter((s) => !s.is_deleted)
      .slice()
      .sort((a, b) => {
        const rankA = getClassSortRank(a.class_name);
        const rankB = getClassSortRank(b.class_name);
        if (rankA !== rankB) return rankA - rankB;
        return a.roll_number - b.roll_number;
      });
  }, [snapshot]);
  const classes = useMemo(
    () =>
      (snapshot?.classes || [])
        .filter((c) => !c.is_deleted)
        .sort((a, b) => a.sort_order - b.sort_order),
    [snapshot]
  );
  const buses = useMemo(
    () => (snapshot?.buses || []).filter((b) => !b.is_deleted),
    [snapshot]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== "ALL" && s.class_name !== classFilter) return false;
      if (!q) return true;
      return (
        s.student_name.toLowerCase().includes(q) ||
        s.admission_id.toLowerCase().includes(q) ||
        s.father_name.toLowerCase().includes(q) ||
        s.mobile.includes(q)
      );
    });
  }, [students, search, classFilter]);

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentModal) return;
    const isNew = !studentModal.id;
    const res = await runAction<{ ok: boolean; student: Student }>(
      "UPSERT_STUDENT",
      studentModal as Record<string, unknown>,
      { silentToast: `Saved student ${studentModal.student_name}` }
    );
    if (res?.ok) {
      const saved = res.student;
      setStudentModal(null);
      setPhotoKb(null);
      if (isNew && saved) {
        setSharePayload({
          role: "parent",
          recipientName: saved.father_name || saved.student_name,
          mobile: saved.mobile,
          secretLabel: "Student DOB",
          secretValue: saved.dob,
          schoolName:
            snapshot?.settings.school_name || "VidyaSetu Public Academy",
          schoolSlug: snapshot?.settings.slug,
          extraNote: `Student: ${saved.student_name} (${saved.class_name}) • Admission ID: ${saved.admission_id}`,
        });
      }
    }
  };

  const handleStudentPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !studentModal) return;
    try {
      const compressed = await compressStudentPhotoUnder35KB(file);
      const kb = Math.max(1, Math.round((compressed.length * 0.75) / 1024));
      setStudentModal({ ...studentModal, photo_base64: compressed });
      setPhotoKb(kb);
      toast.success(`Student photo compressed to ${kb} KB (<35 KB)!`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to process photo"
      );
    }
  };

  const handleBulkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { validRows, errors } = await parseAndValidateStudentFile(file, classes);
    setBulkValidRows(validRows);
    setBulkErrors(errors);
    if (errors.length === 0 && validRows.length > 0) {
      toast.success(`${validRows.length} rows validated with zero errors!`);
    } else if (errors.length > 0) {
      toast.error(`Found ${errors.length} validation error(s). Review below.`);
    }
  };

  const handleImportValid = async () => {
    if (!bulkValidRows.length) return;
    const res = await runAction<{ ok: boolean; importedCount: number }>(
      "BULK_IMPORT_STUDENTS",
      { rows: bulkValidRows },
      { silentToast: `Imported ${bulkValidRows.length} students & activated Parent logins!` }
    );
    if (res?.ok) {
      setBulkValidRows([]);
      setBulkErrors([]);
      setBulkOpen(false);
    }
  };

  const handleBulkPhotoFiles = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setBulkPhotoSummary(null);
    setBulkPhotoProgress({ processed: 0, total: files.length });

    const byAdmission = new Map<string, Student>();
    const byMobile = new Map<string, Student>();
    for (const s of students) {
      byAdmission.set(s.admission_id.trim().toLowerCase(), s);
      const mob = s.mobile.replace(/\D/g, "").slice(-10);
      if (mob && !byMobile.has(mob)) byMobile.set(mob, s);
    }

    const matchedUpdates: Array<{ id: string; photo_base64: string }> = [];
    const unmatchedNames: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const baseName = file.name.replace(/\.[^/.]+$/, "").trim().toLowerCase();
      const digitsOnly = baseName.replace(/\D/g, "").slice(-10);
      const matched =
        byAdmission.get(baseName) ||
        (digitsOnly.length === 10 ? byMobile.get(digitsOnly) : undefined);

      if (!matched) {
        unmatchedNames.push(file.name);
      } else {
        try {
          const compressed = await compressStudentPhotoUnder35KB(file);
          matchedUpdates.push({ id: matched.id, photo_base64: compressed });
        } catch {
          unmatchedNames.push(file.name);
        }
      }
      setBulkPhotoProgress({ processed: i + 1, total: files.length });
    }

    // Send in batches of 40 so even 500+ photos upload reliably
    let savedTotal = 0;
    for (let i = 0; i < matchedUpdates.length; i += 40) {
      const chunk = matchedUpdates.slice(i, i + 40);
      const res = await runAction<{ ok: boolean; updatedCount: number }>(
        "BULK_UPDATE_STUDENT_PHOTOS",
        { updates: chunk }
      );
      if (res?.ok) savedTotal += res.updatedCount;
    }

    setBulkPhotoProgress(null);
    setBulkPhotoSummary({ matchedCount: savedTotal, unmatchedNames });
    toast.success(
      `Matched & updated ${savedTotal} photo(s); ${unmatchedNames.length} unmatched filename(s).`
    );
    e.target.value = "";
  };

  const handlePromoteSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAcademicYear.trim()) return;
    setPromoting(true);
    const res = await runAction<{
      ok: boolean;
      promotedCount: number;
      graduatedCount: number;
      newAcademicYear: string;
    }>(
      "PROMOTE_SESSION_CLASSES",
      { new_academic_year: newAcademicYear.trim() },
      {
        silentToast: `Promoted students to ${newAcademicYear.trim()} cleanly!`,
      }
    );
    setPromoting(false);
    if (res?.ok) {
      setPromoteOpen(false);
    }
  };

  const allClassOptions = useMemo(() => {
    const names = new Set<string>([
      ...classes.map((c) => c.name),
      ...ALL_STANDARD_CLASSES,
      ...CLASS_PROMOTION_LADDER,
    ]);
    return Array.from(names);
  }, [classes]);

  return (
    <div className="space-y-5">
      {/* Header Actions - Clean Balanced Responsive Toolbar */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Student Admissions, Bulk Photos &amp; Class Promotion
            </h2>
            <p className="text-xs text-slate-500">
              Session {snapshot!.settings.academic_year} • Auto-sequential SCH-2026 IDs, ID Card PDFs &amp; UDISE+ export
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700 w-fit">
            {students.length} Active Students
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPhotoKb(null);
              setStudentModal({
                student_name: "",
                class_name: classes[0]?.name || "Class 1",
                section: "A",
                father_name: "",
                mother_name: "",
                mobile: "",
                dob: "2018-05-10",
                gender: "Male",
                category: "General",
                aadhaar_last4: "",
                address: "",
                bus_id: null,
                blood_group: "O+",
                photo_base64: "",
              });
            }}
            className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Admission</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBulkValidRows([]);
              setBulkErrors([]);
              setBulkOpen(true);
            }}
            className="h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Bulk CSV / Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBulkPhotoSummary(null);
              setBulkPhotoProgress(null);
              setBulkPhotoOpen(true);
            }}
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Images className="w-4 h-4 shrink-0" />
            <span>Bulk Photo Upload</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNewAcademicYear(
                suggestNextAcademicYear(snapshot!.settings.academic_year)
              );
              setPromoteOpen(true);
            }}
            className="h-9 px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <ArrowUpCircle className="w-4 h-4 shrink-0" />
            <span>Promote Session / Classes</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const count = exportUDISEPlusCSV(students);
              toast.success(`Exported ${count} students in UDISE+ CSV format`);
            }}
            className="col-span-2 sm:col-span-1 h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Export UDISE+ CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Name, SCH-2026 ID, Father, or Mobile..."
            className="glass-input w-full min-h-[44px] pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="glass-input w-full sm:w-auto min-h-[44px] px-3.5 py-2 text-sm font-semibold"
        >
          <option value="ALL">All Classes ({students.length})</option>
          {allClassOptions.map((cName) => (
            <option key={cName} value={cName}>
              {cName}
            </option>
          ))}
        </select>
      </div>

      {/* Student Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((st) => {
          const bus = buses.find((b) => b.id === st.bus_id);
          return (
            <div key={st.id} className="glass-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  {st.photo_base64 ? (
                    <img
                      src={st.photo_base64}
                      alt={st.student_name}
                      className="w-12 h-12 rounded-xl object-cover border border-indigo-200 shrink-0 shadow-sm"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-indigo-100/80 text-indigo-700 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {st.student_name
                        .split(" ")
                        .map((p) => p[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono font-bold text-indigo-600">
                      {st.admission_id} • Roll #{st.roll_number}
                      {st.biometric_device_id
                        ? ` • Bio #${st.biometric_device_id}`
                        : ""}
                    </span>
                    <h3 className="text-base font-extrabold text-slate-900 truncate">
                      {st.student_name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Father: {st.father_name} • DOB: {st.dob}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold shrink-0">
                  {st.class_name} ({st.section})
                </span>
              </div>

              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-200/70">
                <p>Parent Mobile: +91 {st.mobile}</p>
                <p>
                  Category: {st.category} • Gender: {st.gender} • Aadhaar: ****
                  {st.aadhaar_last4 || "0000"}
                </p>
                <p>Bus: {bus ? `${bus.bus_number} (${bus.route_name})` : "Self Drop"}</p>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      generateStudentIDCardPDF(
                        snapshot!.settings,
                        st,
                        bus ? `${bus.bus_number} (${bus.route_name})` : undefined
                      )
                    }
                    className="flex-1 min-h-[40px] py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    ID Card PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoKb(
                        st.photo_base64
                          ? Math.max(1, Math.round((st.photo_base64.length * 0.75) / 1024))
                          : null
                      );
                      setStudentModal(st);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        "SOFT_DELETE",
                        { table: "students", id: st.id },
                        { silentToast: `Moved ${st.student_name} to Trash` }
                      )
                    }
                    className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer flex items-center justify-center"
                    title="Soft Delete Student"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <ShareLoginButtons
                  compact
                  payload={{
                    role: "parent",
                    recipientName: st.father_name || st.student_name,
                    mobile: st.mobile,
                    secretLabel: "Student DOB",
                    secretValue: st.dob,
                    schoolName:
                      snapshot?.settings.school_name ||
                      "VidyaSetu Public Academy",
                    schoolSlug: snapshot?.settings.slug,
                    extraNote: `Student: ${st.student_name} (${st.class_name}) • ID: ${st.admission_id}`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Student Modal */}
      <GlassModal
        open={Boolean(studentModal)}
        onClose={() => setStudentModal(null)}
        title={studentModal?.id ? "Edit Student Record" : "New Student Admission"}
      >
        {studentModal && (
          <form onSubmit={handleSaveStudent} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Student Full Name
                </label>
                <input
                  type="text"
                  required
                  value={studentModal.student_name || ""}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      student_name: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Class
                </label>
                <select
                  value={studentModal.class_name || "Class 1"}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      class_name: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  {allClassOptions.map((cName) => (
                    <option key={cName} value={cName}>
                      {cName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Father&apos;s Name
                </label>
                <input
                  type="text"
                  required
                  value={studentModal.father_name || ""}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      father_name: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Parent 10-Digit Mobile (Parent Login ID)
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={studentModal.mobile || ""}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, mobile: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Date of Birth (Parent Login Key)
                </label>
                <input
                  type="date"
                  required
                  value={studentModal.dob || ""}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, dob: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Gender
                </label>
                <select
                  value={studentModal.gender || "Male"}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      gender: e.target.value as Student["gender"],
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Category (UDISE+)
                </label>
                <select
                  value={studentModal.category || "General"}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      category: e.target.value as Student["category"],
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  <option value="General">General</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                  <option value="EWS">EWS</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Assigned School Bus
                </label>
                <select
                  value={studentModal.bus_id || ""}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      bus_id: e.target.value || null,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                >
                  <option value="">Self / Parent Drop</option>
                  {buses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bus_number} — {b.route_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Aadhaar Last 4 Digits
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={studentModal.aadhaar_last4 || ""}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      aadhaar_last4: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Blood Group
                </label>
                <input
                  type="text"
                  value={studentModal.blood_group || "O+"}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      blood_group: e.target.value,
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Biometric Device User ID (Optional Mapping)
                </label>
                <input
                  type="text"
                  value={studentModal.biometric_device_id || ""}
                  onChange={(e) =>
                    setStudentModal({
                      ...studentModal,
                      biometric_device_id: e.target.value.trim(),
                    })
                  }
                  placeholder="e.g., 1001 or S-101 on eSSL/ZKTeco machine"
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={studentModal.address || ""}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, address: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {studentModal.photo_base64 ? (
                    <img
                      src={studentModal.photo_base64}
                      alt="Student preview"
                      className="w-14 h-14 rounded-xl object-cover border-2 border-indigo-300 shadow-sm"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center text-slate-400">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-bold text-slate-800 block">
                      Upload Student Photo (Optional)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Auto-compressed square thumbnail (&lt;35 KB) for ID Card PDF
                    </p>
                    {photoKb != null && (
                      <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
                        Ready: {photoKb} KB (&lt;35 KB limit) ✓
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
                    {studentModal.photo_base64 ? "Change Photo" : "Choose Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleStudentPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {studentModal.photo_base64 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentModal({ ...studentModal, photo_base64: "" });
                        setPhotoKb(null);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold cursor-pointer"
            >
              Save Admission & Activate Parent Login
            </button>
          </form>
        )}
      </GlassModal>

      {/* Bulk CSV / Excel Onboarding Modal */}
      <GlassModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Student Onboarding (CSV / Excel)"
        subtitle="Strict row-level validation with automatic SCH-2026 IDs & Parent activation"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-indigo-900">
              <p className="font-bold">Step 1: Download Official Sample Template</p>
              <p className="text-indigo-700 mt-0.5 font-mono">
                student_name, class, father_name, mobile, dob, gender, category,
                aadhaar_last4
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleStudentTemplateCSV}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Sample CSV Template
            </button>
          </div>

          <div className="p-5 rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 text-center space-y-2">
            <p className="text-xs font-bold text-slate-700">
              Step 2: Upload Filled .CSV or .XLSX File
            </p>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleBulkFile}
              className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-indigo-600 file:text-white file:font-bold cursor-pointer"
            />
          </div>

          {bulkErrors.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5 max-h-48 overflow-y-auto">
              <p className="text-xs font-extrabold text-rose-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Row Validation Errors ({bulkErrors.length})
              </p>
              {bulkErrors.map((err, i) => (
                <p key={i} className="text-xs text-rose-700">
                  • {err}
                </p>
              ))}
            </div>
          )}

          {bulkValidRows.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {bulkValidRows.length} valid student row(s) ready to import!
              </p>
              <button
                type="button"
                onClick={handleImportValid}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Import {bulkValidRows.length} Students Now
              </button>
            </div>
          )}
        </div>
      </GlassModal>

      {/* Auto-Match Bulk Student Photo Upload Modal */}
      <GlassModal
        open={bulkPhotoOpen}
        onClose={() => setBulkPhotoOpen(false)}
        title="Auto-Match Bulk Student Photo Upload"
        subtitle="Select 100s of student photos named by Admission ID (SCH-2026-001.jpg) or Parent Mobile (9911223344.jpg)"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-900 space-y-1">
            <p className="font-bold">Smart Auto-Matching Rules:</p>
            <p>
              • Matches filenames (ignoring extension &amp; case) against{" "}
              <code className="font-mono font-bold">Admission ID</code> (e.g.{" "}
              <code className="font-mono">SCH-2026-001.jpg</code>) or{" "}
              <code className="font-mono font-bold">Parent Mobile</code> (e.g.{" "}
              <code className="font-mono">9911223344.png</code>).
            </p>
            <p>
              • Every matched image is automatically compressed under{" "}
              <strong>35 KB</strong> in your browser before saving.
            </p>
          </div>

          <div className="p-6 rounded-2xl border-2 border-dashed border-emerald-300 bg-white/70 text-center space-y-2">
            <Images className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-xs font-bold text-slate-700">
              Select Multiple Student Photos (.jpg, .jpeg, .png, .webp)
            </p>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleBulkPhotoFiles}
              className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-600 file:text-white file:font-bold cursor-pointer"
            />
          </div>

          {bulkPhotoProgress && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-700">
                <span>Compressing &amp; Matching Photos...</span>
                <span>
                  {bulkPhotoProgress.processed} / {bulkPhotoProgress.total}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${Math.round(
                      (bulkPhotoProgress.processed / bulkPhotoProgress.total) *
                        100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {bulkPhotoSummary && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
              <p className="text-sm font-extrabold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Matched &amp; updated {bulkPhotoSummary.matchedCount} photo(s);{" "}
                {bulkPhotoSummary.unmatchedNames.length} unmatched filename(s).
              </p>
              {bulkPhotoSummary.unmatchedNames.length > 0 && (
                <div className="p-3 rounded-xl bg-white/90 border border-amber-200 max-h-36 overflow-y-auto text-xs text-amber-900 space-y-0.5">
                  <p className="font-bold text-amber-800 mb-1">
                    Unmatched Filenames:
                  </p>
                  {bulkPhotoSummary.unmatchedNames.map((name, i) => (
                    <p key={i} className="font-mono">
                      • {name}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </GlassModal>

      {/* Annual Session & 1-Click Bulk Class Promotion Modal */}
      <GlassModal
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        title="Annual Session & Bulk Class Promotion"
        subtitle="Promote all active students one grade up while preserving Admission IDs & photos"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handlePromoteSession} className="space-y-4">
          <div className="p-4 rounded-2xl bg-violet-50 border border-violet-200 text-xs text-violet-900 space-y-1.5">
            <p className="font-bold">Automatic Grade Progression:</p>
            <p className="font-mono text-[11px] leading-relaxed">
              Nursery → LKG → UKG → Class 1 → Class 2 → ... → Class 12 → Graduated / Alumni
            </p>
            <p className="text-violet-700 pt-1">
              Every student&apos;s existing <strong>SCH-2026-xxx</strong> Admission ID
              and uploaded photo remain intact. You can use <strong>Edit</strong>{" "}
              on any student afterwards if someone repeats a grade.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">
                Current Session
              </label>
              <input
                type="text"
                disabled
                value={snapshot!.settings.academic_year}
                className="glass-input w-full px-3 py-2 text-sm bg-slate-100 text-slate-500"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                New Academic Year
              </label>
              <input
                type="text"
                required
                value={newAcademicYear}
                onChange={(e) => setNewAcademicYear(e.target.value)}
                placeholder="2027-28"
                className="glass-input w-full px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPromoteOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={promoting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-60"
            >
              {promoting
                ? "Promoting Classes..."
                : `Confirm & Promote ${students.length} Students`}
            </button>
          </div>
        </form>
      </GlassModal>

      <ShareLoginModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
}

export function AdminTransportTab() {
  const { snapshot, runAction } = useSchool();
  const [busModal, setBusModal] = useState<Partial<Bus> | null>(null);
  const [stopsInput, setStopsInput] = useState("");
  const [selectedBusId, setSelectedBusId] = useState<string>(
    snapshot?.buses.find((b) => !b.is_deleted)?.id || ""
  );
  const [shareDriverPayload, setShareDriverPayload] =
    useState<ShareLoginPayload | null>(null);

  const buses = useMemo(
    () => (snapshot?.buses || []).filter((b) => !b.is_deleted),
    [snapshot]
  );
  const students = useMemo(
    () => (snapshot?.students || []).filter((s) => !s.is_deleted),
    [snapshot]
  );

  const activeBus = buses.find((b) => b.id === selectedBusId) || buses[0];
  const activeLoc = snapshot?.bus_locations.find(
    (l) => l.bus_id === activeBus?.id
  );

  const handleSaveBus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busModal) return;
    const isNew = !busModal.id;
    const res = await runAction(
      "UPSERT_BUS",
      {
        ...busModal,
        stops: stopsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      },
      { silentToast: `Saved bus ${busModal.bus_number}` }
    );
    if (res && isNew) {
      setShareDriverPayload({
        role: "driver",
        recipientName: String(busModal.driver_name || "Driver"),
        mobile: String(busModal.driver_mobile || ""),
        secretLabel: "4-Digit Driver PIN",
        secretValue: String(busModal.driver_pin || "1111"),
        schoolName:
          snapshot?.settings.school_name || "VidyaSetu Public Academy",
        schoolSlug: snapshot?.settings.slug,
        extraNote: `Bus: ${busModal.bus_number || ""} • Route: ${busModal.route_name || ""}`,
      });
    }
    setBusModal(null);
  };

  return (
    <div className="space-y-5">
      <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Transport & Live Fleet Tracker
          </h2>
          <p className="text-xs text-slate-500">
            Manage school buses, driver PINs, stops, student assignments & live OpenStreetMap pins
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setBusModal({
              bus_number: "",
              route_name: "",
              driver_name: "",
              driver_mobile: "",
              driver_upi_id: "",
              driver_monthly_salary: 15000,
              driver_pin: "1234",
              driver_photo_base64: "",
            });
            setStopsInput("Stop 1, Stop 2, School Campus");
          }}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Bus / Van
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {buses.map((b) => {
            const assignedCount = students.filter((s) => s.bus_id === b.id).length;
            const selected = activeBus?.id === b.id;
            return (
              <div
                key={b.id}
                onClick={() => setSelectedBusId(b.id)}
                className={`glass-card p-4 space-y-2.5 cursor-pointer transition-all ${
                  selected ? "ring-2 ring-indigo-500 bg-white/95" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <BusIcon className="w-4 h-4 text-indigo-600" />
                      <h3 className="font-extrabold text-slate-900">
                        {b.bus_number}
                      </h3>
                    </div>
                    <p className="text-xs font-semibold text-indigo-700">
                      {b.route_name}
                    </p>
                  </div>
                  <LiveStatusPill
                    label={b.is_trip_active ? "Live on Route" : "Idle"}
                    tone={b.is_trip_active ? "emerald" : "slate"}
                    pulse={b.is_trip_active}
                  />
                </div>

                <p className="text-xs text-slate-600">
                  Driver: <strong>{b.driver_name}</strong> (+91 {b.driver_mobile} •
                  PIN: {b.driver_pin} • Salary: ₹
                  {(b.driver_monthly_salary || 15000).toLocaleString("en-IN")}/mo)
                </p>
                <p className="text-[11px] text-slate-500">
                  Stops: {b.stops.join(" → ")} • {assignedCount} student(s)
                </p>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        generateStaffIDCardPDF(snapshot!.settings, {
                          fullName: b.driver_name,
                          role: "BUS DRIVER",
                          code: b.bus_number,
                          assignmentLabel: `Bus Route: ${b.route_name}`,
                          mobile: b.driver_mobile,
                          extraLine: `Stops: ${b.stops.slice(0, 3).join(", ")}`,
                          photoBase64: b.driver_photo_base64,
                        });
                      }}
                      className="py-1.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <IdCard className="w-3.5 h-3.5" />
                      ID Card PDF
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBusModal(b);
                        setStopsInput(b.stops.join(", "));
                      }}
                      className="flex-1 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold cursor-pointer"
                    >
                      Edit Bus
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        runAction(
                          "SOFT_DELETE",
                          { table: "buses", id: b.id },
                          { silentToast: `Moved ${b.bus_number} to Trash` }
                        );
                      }}
                      className="p-1.5 rounded-xl bg-rose-50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <ShareLoginButtons
                    compact
                    payload={{
                      role: "driver",
                      recipientName: b.driver_name,
                      mobile: b.driver_mobile,
                      secretLabel: "4-Digit Driver PIN",
                      secretValue: b.driver_pin,
                      schoolName:
                        snapshot?.settings.school_name ||
                        "VidyaSetu Public Academy",
                      schoolSlug: snapshot?.settings.slug,
                      extraNote: `Bus: ${b.bus_number} (${b.route_name})`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-7 glass-card p-5 space-y-4">
          {activeBus ? (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {activeBus.bus_number} — Live GPS Map
                  </h3>
                  <p className="text-xs text-slate-500">{activeBus.route_name}</p>
                </div>
                <LiveStatusPill
                  label={activeBus.is_trip_active ? "GPS Broadcasting" : "Parked"}
                  tone={activeBus.is_trip_active ? "emerald" : "slate"}
                  pulse={activeBus.is_trip_active}
                />
              </div>

              <LiveBusMap
                busLat={activeLoc?.latitude || snapshot!.settings.campus_lat}
                busLng={activeLoc?.longitude || snapshot!.settings.campus_lng}
                busNumber={activeBus.bus_number}
                routeName={activeBus.route_name}
                speedKmh={activeLoc?.speed_kmh || 0}
                updatedAt={activeLoc?.updated_at || new Date().toISOString()}
                campusLat={snapshot!.settings.campus_lat}
                campusLng={snapshot!.settings.campus_lng}
                schoolName={snapshot!.settings.school_name}
              />

              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">
                  Assigned Students on {activeBus.bus_number}
                </p>
                <div className="flex flex-wrap gap-2">
                  {students
                    .filter((s) => s.bus_id === activeBus.id)
                    .map((s) => (
                      <span
                        key={s.id}
                        className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-800 text-xs font-semibold"
                      >
                        {s.student_name} ({s.class_name})
                      </span>
                    ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Add a bus to track live route.</p>
          )}
        </div>
      </div>

      {/* Add / Edit Bus Modal */}
      <GlassModal
        open={Boolean(busModal)}
        onClose={() => setBusModal(null)}
        title={busModal?.id ? "Edit Bus & Driver" : "Add School Bus / Van"}
      >
        {busModal && (
          <form onSubmit={handleSaveBus} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Bus Registration Number
                </label>
                <input
                  type="text"
                  required
                  value={busModal.bus_number || ""}
                  onChange={(e) =>
                    setBusModal({ ...busModal, bus_number: e.target.value })
                  }
                  placeholder="UP-32-VS-1042"
                  className="glass-input w-full px-3 py-2 text-sm uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Route Name
                </label>
                <input
                  type="text"
                  required
                  value={busModal.route_name || ""}
                  onChange={(e) =>
                    setBusModal({ ...busModal, route_name: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver Full Name
                </label>
                <input
                  type="text"
                  required
                  value={busModal.driver_name || ""}
                  onChange={(e) =>
                    setBusModal({ ...busModal, driver_name: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver 10-Digit Mobile
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={busModal.driver_mobile || ""}
                  onChange={(e) =>
                    setBusModal({ ...busModal, driver_mobile: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver UPI ID (for Payroll)
                </label>
                <input
                  type="text"
                  value={busModal.driver_upi_id || ""}
                  onChange={(e) =>
                    setBusModal({ ...busModal, driver_upi_id: e.target.value })
                  }
                  placeholder="9711100001@upi"
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Driver Monthly Salary (₹)
                </label>
                <input
                  type="number"
                  required
                  value={busModal.driver_monthly_salary ?? 15000}
                  onChange={(e) =>
                    setBusModal({
                      ...busModal,
                      driver_monthly_salary: Number(e.target.value),
                    })
                  }
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  4-Digit Driver PIN
                </label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={busModal.driver_pin || "1234"}
                  onChange={(e) =>
                    setBusModal({ ...busModal, driver_pin: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Stops (Comma-Separated)
                </label>
                <input
                  type="text"
                  value={stopsInput}
                  onChange={(e) => setStopsInput(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm"
                />
              </div>
              <PhotoUploadField
                label="Upload Driver Photo (Optional)"
                photoBase64={busModal.driver_photo_base64 || ""}
                onChange={(next) =>
                  setBusModal({ ...busModal, driver_photo_base64: next })
                }
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold cursor-pointer"
            >
              Save Bus & Driver Profile
            </button>
          </form>
        )}
      </GlassModal>

      <ShareLoginModal
        payload={shareDriverPayload}
        onClose={() => setShareDriverPayload(null)}
      />
    </div>
  );
}
