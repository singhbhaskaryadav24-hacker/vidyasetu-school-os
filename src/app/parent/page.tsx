import type { Metadata } from "next";
import React from "react";
import { PortalRouter } from "@/components/PortalRouter";

export const metadata: Metadata = {
  title: "Parent Portal — VidyaSetu School OS",
  description: "Live Attendance, Homework, UPI Fee Ledger & Live Bus Map.",
};

export default function ParentPortalPage() {
  return <PortalRouter lockedRole="parent" />;
}
