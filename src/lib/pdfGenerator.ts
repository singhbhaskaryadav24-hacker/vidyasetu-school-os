"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Bus,
  DriverSalary,
  Exam,
  ExamMark,
  FeePayment,
  SAAS_PLANS,
  SaaSPaymentRequest,
  SchoolSettings,
  Student,
  SupportStaff,
  SupportStaffSalary,
  Teacher,
  TeacherSalary,
} from "@/types/school";

function addSchoolHeader(
  doc: jsPDF,
  settings: SchoolSettings,
  documentTitle: string
) {
  doc.setFillColor(49, 46, 129); // Royal Indigo
  doc.rect(0, 0, 210, 34, "F");
  let textStartX = 14;
  if (settings.logo_url && settings.logo_url.startsWith("data:image/")) {
    try {
      const fmt = settings.logo_url.includes("image/png") ? "PNG" : "JPEG";
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(12, 5, 22, 22, 2.5, 2.5, "F");
      doc.addImage(settings.logo_url, fmt, 13, 6, 20, 20);
      textStartX = 38;
    } catch {
      textStartX = 14;
    }
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(settings.school_name.toUpperCase(), textStartX, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(settings.tagline, textStartX, 20.5);
  doc.setFontSize(8.5);
  doc.text(`${settings.address} | Ph: ${settings.phone}`, textStartX, 26.5);

  doc.setFillColor(241, 245, 249);
  doc.rect(14, 38, 182, 10, "F");
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(documentTitle, 105, 44.5, { align: "center" });
}

export function generateFeeReceiptPDF(
  settings: SchoolSettings,
  student: Student,
  payment: FeePayment
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  addSchoolHeader(doc, settings, "OFFICIAL FEE RECEIPT");

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 65, 85);

  const metaY = 56;
  doc.text(`Receipt No: ${payment.receipt_no}`, 14, metaY);
  doc.text(`Date: ${payment.payment_date}`, 150, metaY);
  doc.text(`Admission ID: ${student.admission_id}`, 14, metaY + 6.5);
  doc.text(`Session: ${settings.academic_year}`, 150, metaY + 6.5);
  doc.text(`Student Name: ${student.student_name}`, 14, metaY + 13);
  doc.text(`Class & Sec: ${student.class_name} (${student.section})`, 150, metaY + 13);
  doc.text(`Father's Name: ${student.father_name}`, 14, metaY + 19.5);
  doc.text(`Mobile: +91 ${student.mobile}`, 150, metaY + 19.5);

  autoTable(doc, {
    startY: 84,
    head: [["Particulars", "Months Covered", "Mode / Ref", "Amount (INR)"]],
    body: [
      [
        "Monthly Tuition & Academic Fee",
        payment.months_paid.join(", "),
        payment.utr_number
          ? `${payment.payment_mode} (UTR: ${payment.utr_number})`
          : payment.payment_mode,
        `Rs. ${payment.amount_paid.toLocaleString("en-IN")}/-`,
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: [49, 46, 129], textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 4 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY || 115;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `Total Paid: Rs. ${payment.amount_paid.toLocaleString("en-IN")}/-  |  Status: ${payment.verification_status}`,
    14,
    finalY + 12
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Collected / Verified By: ${payment.collected_by}`, 14, finalY + 20);
  doc.text(
    "This is a digitally generated receipt and does not require a physical stamp.",
    14,
    finalY + 28
  );
  doc.text("Authorized Signatory", 162, finalY + 28);

  doc.save(`Fee-Receipt-${payment.receipt_no}-${student.admission_id}.pdf`);
}

export function generateStudentIDCardPDF(
  settings: SchoolSettings,
  student: Student,
  busRouteLabel?: string
) {
  // Credit-card / ID-card size layout centered cleanly on A4 printable sheet
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(71, 85, 105);
  doc.text("PRINTABLE STUDENT IDENTITY CARD (CUT ALONG BORDER)", 105, 20, {
    align: "center",
  });

  const x = 60;
  const y = 32;
  const w = 90;
  const h = 136;

  // Cut border
  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([2, 2], 0);
  doc.rect(x - 2, y - 2, w + 4, h + 4);
  doc.setLineDashPattern([], 0);

  // Card background & header
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, w, h, 4, 4, "FD");
  doc.setFillColor(49, 46, 129);
  doc.roundedRect(x, y, w, 28, 4, 4, "F");
  doc.rect(x, y + 18, w, 10, "F");

  // School Logo Badge (left of header)
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x + 4, y + 4.5, 13, 13, 2.5, 2.5, "F");
  let logoRendered = false;
  if (settings.logo_url && settings.logo_url.startsWith("data:image/")) {
    try {
      const fmt = settings.logo_url.includes("png") ? "PNG" : "JPEG";
      doc.addImage(settings.logo_url, fmt, x + 4.5, y + 5, 12, 12);
      logoRendered = true;
    } catch {
      logoRendered = false;
    }
  }
  if (!logoRendered) {
    doc.setTextColor(49, 46, 129);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(settings.school_name.slice(0, 2).toUpperCase(), x + 10.5, y + 12.5, {
      align: "center",
    });
  }

  // School Header Text
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(settings.school_name.toUpperCase(), x + 51, y + 10.5, {
    align: "center",
    maxWidth: 66,
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.text(`Session ${settings.academic_year} | STUDENT ID CARD`, x + 51, y + 17.5, {
    align: "center",
  });
  doc.text(settings.phone, x + 51, y + 23, { align: "center" });

  // Student Photo (or clean bordered "Paste Photo" placeholder)
  const photoSize = 30;
  const photoX = x + (w - photoSize) / 2;
  const photoY = y + 33;

  let photoRendered = false;
  if (student.photo_base64 && student.photo_base64.startsWith("data:image/")) {
    try {
      const fmt = student.photo_base64.includes("png") ? "PNG" : "JPEG";
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(photoX - 1, photoY - 1, photoSize + 2, photoSize + 2, 3, 3, "F");
      doc.addImage(student.photo_base64, fmt, photoX, photoY, photoSize, photoSize);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(1.4);
      doc.roundedRect(photoX, photoY, photoSize, photoSize, 3, 3, "S");
      doc.setDrawColor(67, 56, 202);
      doc.setLineWidth(0.6);
      doc.roundedRect(photoX, photoY, photoSize, photoSize, 3, 3, "S");
      doc.setLineWidth(0.2);
      photoRendered = true;
    } catch {
      photoRendered = false;
    }
  }

  if (!photoRendered) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.roundedRect(photoX, photoY, photoSize, photoSize, 3, 3, "FD");
    doc.setLineDashPattern([], 0);
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("Paste Photo", x + w / 2, photoY + photoSize / 2 + 1, {
      align: "center",
    });
  }

  // Student Details
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text(student.student_name.toUpperCase(), x + w / 2, y + 72, {
    align: "center",
  });

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(x + 12, y + 75, w - 24, 7, 2, 2, "F");
  doc.setFontSize(8.3);
  doc.setTextColor(67, 56, 202);
  doc.text(
    `${student.class_name} (${student.section}) | ID: ${student.admission_id}`,
    x + w / 2,
    y + 79.8,
    { align: "center" }
  );

  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const rows = [
    `Father's Name: ${student.father_name}`,
    `DOB: ${student.dob}  |  Blood Group: ${student.blood_group || "O+"}`,
    `Parent Mobile: +91 ${student.mobile}`,
    `Bus Route: ${busRouteLabel || "Self / Parent Drop"}`,
    `Address: ${student.address || "Campus Registered"}`,
  ];
  let rowY = y + 90;
  rows.forEach((line) => {
    doc.text(line.slice(0, 44), x + 6.5, rowY);
    rowY += 6.2;
  });

  doc.setFillColor(15, 118, 110);
  doc.rect(x, y + h - 10, w, 10, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.2);
  doc.text("Principal Signature  |  If found, return to School Office", x + w / 2, y + h - 3.8, {
    align: "center",
  });

  doc.save(`ID-Card-${student.admission_id}-${student.student_name}.pdf`);
}

export interface StaffIDCardInput {
  fullName: string;
  role: "TEACHER" | "BUS DRIVER";
  code: string;
  assignmentLabel: string; // e.g. "Assigned Class: Class 5" or "Bus Route: UP-32-VS-1042 (Gomti Nagar Express)"
  mobile: string;
  extraLine?: string;
  photoBase64?: string;
}

export function generateStaffIDCardPDF(
  settings: SchoolSettings,
  staff: StaffIDCardInput
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(71, 85, 105);
  doc.text("PRINTABLE STAFF IDENTITY CARD (CUT ALONG BORDER)", 105, 20, {
    align: "center",
  });

  const x = 60;
  const y = 32;
  const w = 90;
  const h = 136;

  // Cut border
  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([2, 2], 0);
  doc.rect(x - 2, y - 2, w + 4, h + 4);
  doc.setLineDashPattern([], 0);

  // Card background & header
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, w, h, 4, 4, "FD");
  const isDriver = staff.role === "BUS DRIVER";
  if (isDriver) {
    doc.setFillColor(12, 74, 110); // Deep Sky Slate
  } else {
    doc.setFillColor(49, 46, 129); // Royal Indigo
  }
  doc.roundedRect(x, y, w, 28, 4, 4, "F");
  doc.rect(x, y + 18, w, 10, "F");

  // School Logo Badge
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x + 4, y + 4.5, 13, 13, 2.5, 2.5, "F");
  let logoRendered = false;
  if (settings.logo_url && settings.logo_url.startsWith("data:image/")) {
    try {
      const fmt = settings.logo_url.includes("png") ? "PNG" : "JPEG";
      doc.addImage(settings.logo_url, fmt, x + 4.5, y + 5, 12, 12);
      logoRendered = true;
    } catch {
      logoRendered = false;
    }
  }
  if (!logoRendered) {
    doc.setTextColor(49, 46, 129);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(settings.school_name.slice(0, 2).toUpperCase(), x + 10.5, y + 12.5, {
      align: "center",
    });
  }

  // School Header Text
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(settings.school_name.toUpperCase(), x + 51, y + 10.5, {
    align: "center",
    maxWidth: 66,
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.text(`Session ${settings.academic_year} | OFFICIAL STAFF ID`, x + 51, y + 17.5, {
    align: "center",
  });
  doc.text(settings.phone, x + 51, y + 23, { align: "center" });

  // Staff Photo (rounded frame) or bordered "Paste Photo" box
  const photoSize = 30;
  const photoX = x + (w - photoSize) / 2;
  const photoY = y + 33;

  let photoRendered = false;
  if (staff.photoBase64 && staff.photoBase64.startsWith("data:image/")) {
    try {
      const fmt = staff.photoBase64.includes("png") ? "PNG" : "JPEG";
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(photoX - 1, photoY - 1, photoSize + 2, photoSize + 2, 3, 3, "F");
      doc.addImage(staff.photoBase64, fmt, photoX, photoY, photoSize, photoSize);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(1.4);
      doc.roundedRect(photoX, photoY, photoSize, photoSize, 3, 3, "S");
      doc.setDrawColor(isDriver ? 14 : 67, isDriver ? 116 : 56, isDriver ? 144 : 202);
      doc.setLineWidth(0.6);
      doc.roundedRect(photoX, photoY, photoSize, photoSize, 3, 3, "S");
      doc.setLineWidth(0.2);
      photoRendered = true;
    } catch {
      photoRendered = false;
    }
  }

  if (!photoRendered) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.roundedRect(photoX, photoY, photoSize, photoSize, 3, 3, "FD");
    doc.setLineDashPattern([], 0);
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("Paste Photo", x + w / 2, photoY + photoSize / 2 + 1, {
      align: "center",
    });
  }

  // Staff Name & Role Badge
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text(staff.fullName.toUpperCase(), x + w / 2, y + 72, {
    align: "center",
  });

  if (isDriver) {
    doc.setFillColor(224, 242, 254);
    doc.setTextColor(3, 105, 161);
  } else {
    doc.setFillColor(238, 242, 255);
    doc.setTextColor(67, 56, 202);
  }
  doc.roundedRect(x + 14, y + 75, w - 28, 7.5, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.text(`${staff.role}  |  ID: ${staff.code}`, x + w / 2, y + 80, {
    align: "center",
  });

  // Details
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  const rows = [
    staff.assignmentLabel,
    `Mobile: +91 ${staff.mobile}`,
    staff.extraLine || `Session: ${settings.academic_year}`,
    `Campus: ${settings.school_name}`,
  ];
  let rowY = y + 92;
  rows.forEach((line) => {
    doc.text(line.slice(0, 44), x + 6.5, rowY);
    rowY += 6.8;
  });

  // Authorized Signatory Footer
  doc.setFillColor(15, 118, 110);
  doc.rect(x, y + h - 11, w, 11, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.text("Authorized Signatory (Principal)  |  Valid Campus ID", x + w / 2, y + h - 4.2, {
    align: "center",
  });

  doc.save(`Staff-ID-${staff.code}-${staff.fullName}.pdf`);
}

export function generateReportCardPDF(
  settings: SchoolSettings,
  student: Student,
  exam: Exam,
  mark: ExamMark
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  addSchoolHeader(
    doc,
    settings,
    `ACADEMIC REPORT CARD — ${exam.exam_name.toUpperCase()} (${exam.academic_year})`
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(`Student Name: ${student.student_name}`, 14, 57);
  doc.text(`Admission ID: ${student.admission_id}`, 142, 57);
  doc.text(`Class & Section: ${student.class_name} (${student.section})`, 14, 63.5);
  doc.text(`Roll No: ${student.roll_number}`, 142, 63.5);
  doc.text(`Father's Name: ${student.father_name}`, 14, 70);
  doc.text(`Date of Birth: ${student.dob}`, 142, 70);

  const tableRows = Object.entries(mark.subject_marks).map(([subject, score]) => {
    const max = exam.max_marks_per_subject || 100;
    const pct = Math.round((Number(score) / max) * 100);
    const subGrade =
      pct >= 90 ? "A+" : pct >= 80 ? "A" : pct >= 70 ? "B+" : pct >= 60 ? "B" : pct >= 40 ? "C" : "D";
    return [subject, String(max), String(score), `${pct}%`, subGrade];
  });

  autoTable(doc, {
    startY: 78,
    head: [["Subject", "Max Marks", "Marks Obtained", "Percentage", "Grade"]],
    body: tableRows,
    theme: "striped",
    headStyles: { fillColor: [49, 46, 129], textColor: 255 },
    styles: { fontSize: 10, cellPadding: 4 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY || 140;

  doc.setFillColor(238, 242, 255);
  doc.roundedRect(14, finalY + 8, 182, 22, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(49, 46, 129);
  doc.text(
    `Grand Total: ${mark.total_marks} / ${mark.max_total_marks}   |   Overall: ${mark.percentage}%   |   Grade: ${mark.grade}`,
    20,
    finalY + 17
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Class Teacher Remarks: ${mark.remarks || "Keep up the great effort!"}`, 20, finalY + 25);

  doc.text("Class Teacher", 20, finalY + 50);
  doc.text("Parent Signature", 95, finalY + 50);
  doc.text("Principal", 172, finalY + 50);

  doc.save(`Report-Card-${student.admission_id}-${exam.exam_name}.pdf`);
}

function renderStaffSalarySlipPDF(
  settings: SchoolSettings,
  meta: {
    staffName: string;
    staffCode: string;
    roleLine: string;
    mobileOrUpi: string;
    confirmed: boolean;
    confirmedLabel: string;
    filePrefix: string;
  },
  salary: {
    month_year: string;
    working_days: number;
    present_days: number;
    half_days: number;
    absent_days: number;
    leave_days: number;
    base_salary: number;
    deduction_amount: number;
    net_salary: number;
    payment_status: string;
    payment_mode: string;
    utr_reference: string;
  }
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  addSchoolHeader(
    doc,
    settings,
    `STAFF SALARY SLIP — ${salary.month_year}`
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(`Employee Name: ${meta.staffName}`, 14, 57);
  doc.text(`Employee / Bus ID: ${meta.staffCode}`, 140, 57);
  doc.text(meta.roleLine, 14, 63.5);
  doc.text(`Mobile / UPI: ${meta.mobileOrUpi}`, 140, 63.5);
  doc.text(`Payment Status: ${salary.payment_status}`, 14, 70);
  doc.text(
    `UTR / Mode: ${salary.payment_mode || "-"} ${salary.utr_reference ? `(${salary.utr_reference})` : ""}`,
    140,
    70
  );

  autoTable(doc, {
    startY: 78,
    head: [["Attendance & Pay Component", "Value / Count"]],
    body: [
      ["Total Working Days", String(salary.working_days)],
      ["Present Days (Verified)", String(salary.present_days)],
      ["Half Days", String(salary.half_days)],
      ["Absent Days", String(salary.absent_days)],
      ["Leave Days", String(salary.leave_days)],
      ["Monthly Base Salary", `Rs. ${salary.base_salary.toLocaleString("en-IN")}/-`],
      ["Attendance Deductions", `- Rs. ${salary.deduction_amount.toLocaleString("en-IN")}/-`],
      ["Net Payable Salary", `Rs. ${salary.net_salary.toLocaleString("en-IN")}/-`],
    ],
    theme: "grid",
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
    styles: { fontSize: 10, cellPadding: 4 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY || 160;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${meta.confirmedLabel}: ${meta.confirmed ? "Yes (Verified)" : "Pending Staff Confirmation"}`,
    14,
    finalY + 14
  );
  doc.text("Authorized Payroll Signatory", 150, finalY + 28);

  doc.save(`${meta.filePrefix}-${salary.month_year}.pdf`);
}

export function generateSalarySlipPDF(
  settings: SchoolSettings,
  teacher: Teacher,
  salary: TeacherSalary
) {
  renderStaffSalarySlipPDF(
    settings,
    {
      staffName: teacher.full_name,
      staffCode: teacher.employee_code,
      roleLine: `Assigned Class: ${teacher.assigned_class_name || "Subject Teacher"}`,
      mobileOrUpi: teacher.mobile,
      confirmed: salary.teacher_confirmed,
      confirmedLabel: "Teacher Receipt Confirmed",
      filePrefix: `Salary-Slip-${teacher.employee_code}`,
    },
    salary
  );
}

export function generateDriverSalarySlipPDF(
  settings: SchoolSettings,
  bus: Bus,
  salary: DriverSalary
) {
  renderStaffSalarySlipPDF(
    settings,
    {
      staffName: bus.driver_name,
      staffCode: bus.bus_number,
      roleLine: `Transport Driver: ${bus.route_name}`,
      mobileOrUpi: bus.driver_upi_id || bus.driver_mobile,
      confirmed: salary.driver_confirmed,
      confirmedLabel: "Driver Receipt Confirmed",
      filePrefix: `Driver-Salary-Slip-${bus.bus_number}`,
    },
    salary
  );
}

export function generateSupportStaffSalarySlipPDF(
  settings: SchoolSettings,
  staff: SupportStaff,
  salary: SupportStaffSalary
) {
  renderStaffSalarySlipPDF(
    settings,
    {
      staffName: staff.full_name,
      staffCode: staff.employee_code,
      roleLine: `Support Staff: ${staff.designation}`,
      mobileOrUpi: staff.upi_id || staff.mobile,
      confirmed: salary.staff_confirmed,
      confirmedLabel: "Staff Receipt Confirmed",
      filePrefix: `Support-Salary-Slip-${staff.employee_code}`,
    },
    salary
  );
}

export function generateSubscriptionReceiptPDF(
  settings: SchoolSettings,
  req: SaaSPaymentRequest
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  addSchoolHeader(
    doc,
    settings,
    "SAAS SUBSCRIPTION PAYMENT RECEIPT"
  );

  const plan = SAAS_PLANS.find((p) => p.tier === req.requested_tier);
  const planTitle = plan?.name || req.requested_tier.toUpperCase();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(`Receipt No: ${req.receipt_no}`, 14, 57);
  doc.text(`Approved Date: ${(req.approved_at || req.created_at).slice(0, 10)}`, 142, 57);
  doc.text(`School Name: ${req.school_name}`, 14, 63.5);
  doc.text(`Payee: ${settings.saas_payee_name}`, 142, 63.5);
  doc.text(`UPI Account: ${settings.saas_upi_id}`, 14, 70);
  doc.text(`UTR Reference: ${req.utr_number}`, 142, 70);

  autoTable(doc, {
    startY: 78,
    head: [["Subscription Plan", "Billing Cycle", "Student Limit", "Amount Paid (INR)"]],
    body: [
      [
        planTitle,
        req.billing_cycle === "yearly" ? "Yearly (2 Months Free)" : "Monthly",
        req.max_student_limit >= 2500
          ? "1000–2000+ Students"
          : `Up to ${req.max_student_limit} Students`,
        `Rs. ${req.amount_paid.toLocaleString("en-IN")}/-`,
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: [49, 46, 129], textColor: 255 },
    styles: { fontSize: 10, cellPadding: 4 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY || 115;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `Status: ${req.status}   |   Plan Active Until: ${settings.plan_expiry_date}`,
    14,
    finalY + 12
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Zero-Gateway Direct UPI Subscription Receipt • Generated client-side by VidyaSetu School OS",
    14,
    finalY + 22
  );

  doc.save(`Subscription-Receipt-${req.receipt_no}.pdf`);
}
