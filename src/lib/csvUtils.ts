"use client";

import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  ACADEMIC_MONTHS,
  ALL_STANDARD_CLASSES,
  CLASS_PROMOTION_LADDER,
  FeePayment,
  SchoolClass,
  Student,
} from "@/types/school";

export interface ParsedStudentRow {
  student_name: string;
  class: string;
  father_name: string;
  mobile: string;
  dob: string;
  gender: string;
  category: string;
  aadhaar_last4: string;
}

export function downloadSampleStudentTemplateCSV() {
  const headers = [
    "student_name",
    "class",
    "father_name",
    "mobile",
    "dob",
    "gender",
    "category",
    "aadhaar_last4",
  ];
  const sampleRows = [
    ["Rohan Verma", "Class 3", "Alok Verma", "9876501234", "2018-04-12", "Male", "General", "3344"],
    ["Meera Patel", "UKG", "Suresh Patel", "9876505678", "2020-11-05", "Female", "OBC", "9988"],
  ];
  const csv = Papa.unparse({ fields: headers, data: sampleRows });
  triggerCsvDownload(csv, "VidyaSetu-Student-Import-Template.csv");
}

export async function parseAndValidateStudentFile(
  file: File,
  validClasses: SchoolClass[]
): Promise<{ validRows: ParsedStudentRow[]; errors: string[] }> {
  let rawRows: Record<string, unknown>[] = [];
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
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

  const validClassNames = new Set([
    ...validClasses.filter((c) => !c.is_deleted).map((c) => c.name.toLowerCase()),
    ...ALL_STANDARD_CLASSES.map((c) => c.toLowerCase()),
    ...CLASS_PROMOTION_LADDER.filter((c) => c !== "Graduated / Alumni").map((c) =>
      c.toLowerCase()
    ),
  ]);
  const validRows: ParsedStudentRow[] = [];
  const errors: string[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed + header row
    const normalized: Record<string, string> = {};
    Object.entries(raw).forEach(([k, v]) => {
      normalized[k.trim().toLowerCase()] = String(v ?? "").trim();
    });

    const studentName = normalized.student_name || "";
    const className = normalized.class || "";
    const fatherName = normalized.father_name || "";
    const mobile = (normalized.mobile || "").replace(/\D/g, "");
    const dob = normalized.dob || "";
    const gender = normalized.gender || "Male";
    const category = normalized.category || "General";
    const aadhaarLast4 = (normalized.aadhaar_last4 || "").replace(/\D/g, "");

    if (!studentName) {
      errors.push(`Row ${rowNumber}: student_name is required`);
      return;
    }
    if (!className || !validClassNames.has(className.toLowerCase())) {
      errors.push(
        `Row ${rowNumber}: Class "${className || "empty"}" is invalid (expected Nursery..Class 12)`
      );
      return;
    }
    if (!fatherName) {
      errors.push(`Row ${rowNumber}: father_name is required`);
      return;
    }
    if (!/^\d{10}$/.test(mobile)) {
      errors.push(`Row ${rowNumber}: Mobile number must be 10 digits`);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      errors.push(`Row ${rowNumber}: DOB must be YYYY-MM-DD (got "${dob}")`);
      return;
    }
    if (!["Male", "Female", "Other"].includes(gender)) {
      errors.push(`Row ${rowNumber}: Gender must be Male, Female, or Other`);
      return;
    }
    if (!["General", "OBC", "SC", "ST", "EWS"].includes(category)) {
      errors.push(`Row ${rowNumber}: Category must be General, OBC, SC, ST, or EWS`);
      return;
    }
    if (aadhaarLast4 && !/^\d{4}$/.test(aadhaarLast4)) {
      errors.push(`Row ${rowNumber}: aadhaar_last4 must be 4 digits`);
      return;
    }

    validRows.push({
      student_name: studentName,
      class: className,
      father_name: fatherName,
      mobile,
      dob,
      gender,
      category,
      aadhaar_last4: aadhaarLast4,
    });
  });

  return { validRows, errors };
}

export function exportFeeDefaultersCSV(
  students: Student[],
  classes: SchoolClass[],
  payments: FeePayment[],
  dueUpToMonthCount = 8 // Apr..Nov default
) {
  const activeStudents = students.filter((s) => !s.is_deleted);
  const activeClasses = classes.filter((c) => !c.is_deleted);
  const targetMonths = ACADEMIC_MONTHS.slice(0, dueUpToMonthCount);

  const rows: Record<string, string | number>[] = [];

  for (const st of activeStudents) {
    const cls = activeClasses.find((c) => c.name === st.class_name);
    const monthlyFee = cls?.monthly_tuition_fee || 1500;
    const paidMonths = new Set<string>();
    payments
      .filter(
        (p) =>
          !p.is_deleted &&
          p.student_id === st.id &&
          p.verification_status === "Approved"
      )
      .forEach((p) => p.months_paid.forEach((m) => paidMonths.add(m)));

    const pendingMonths = targetMonths.filter((m) => !paidMonths.has(m));
    if (pendingMonths.length > 0) {
      rows.push({
        Admission_ID: st.admission_id,
        Student_Name: st.student_name,
        Class: st.class_name,
        Father_Name: st.father_name,
        Parent_Mobile: st.mobile,
        Pending_Months_Count: pendingMonths.length,
        Pending_Months: pendingMonths.join(" | "),
        Total_Due_INR: pendingMonths.length * monthlyFee,
      });
    }
  }

  const csv = Papa.unparse(rows);
  triggerCsvDownload(csv, "VidyaSetu-Fee-Defaulters-List.csv");
  return rows.length;
}

export function exportUDISEPlusCSV(students: Student[]) {
  const activeStudents = students.filter((s) => !s.is_deleted);
  const rows = activeStudents.map((st, idx) => ({
    SR_NO: idx + 1,
    ADMISSION_NUMBER: st.admission_id,
    STUDENT_NAME: st.student_name.toUpperCase(),
    CLASS: st.class_name,
    SECTION: st.section,
    ROLL_NUMBER: st.roll_number,
    GENDER: st.gender === "Male" ? "1-Boy" : st.gender === "Female" ? "2-Girl" : "3-Transgender",
    DATE_OF_BIRTH: st.dob,
    SOCIAL_CATEGORY: st.category,
    FATHER_NAME: st.father_name,
    MOTHER_NAME: st.mother_name || "N/A",
    GUARDIAN_MOBILE: st.mobile,
    AADHAAR_LAST_4_DIGITS: st.aadhaar_last4 || "0000",
    ADDRESS: st.address || "Campus Registered",
    ADMISSION_DATE: st.admission_date,
    MEDIUM_OF_INSTRUCTION: "19-English",
    ACADEMIC_STREAM: "Not Applicable",
  }));

  const csv = Papa.unparse(rows);
  triggerCsvDownload(csv, "UDISE-Plus-Student-Bulk-Export.csv");
  return rows.length;
}

function triggerCsvDownload(csvText: string, filename: string) {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
