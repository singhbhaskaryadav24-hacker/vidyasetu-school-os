import type { Metadata } from "next";
import React from "react";
import { PortalRouter } from "@/components/PortalRouter";

export const metadata: Metadata = {
  title: "Support Staff Portal — VidyaSetu School OS",
  description: "Campus Gate QR Attendance, Digital ID Card & Salary Slips.",
};

export default function SupportStaffPortalPage() {
  return <PortalRouter lockedRole="support_staff" />;
}
