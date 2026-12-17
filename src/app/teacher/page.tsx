import type { Metadata } from "next";
import React from "react";
import { PortalRouter } from "@/components/PortalRouter";

export const metadata: Metadata = {
  title: "Teacher Portal — VidyaSetu School OS",
  description: "Daily Attendance, Homework, Exam Marks & Salary Slips.",
};

export default function TeacherPortalPage() {
  return <PortalRouter lockedRole="teacher" />;
}
