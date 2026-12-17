import type { Metadata } from "next";
import React from "react";
import { PortalRouter } from "@/components/PortalRouter";

export const metadata: Metadata = {
  title: "School Admin Portal — VidyaSetu School OS",
  description: "Principal & Office Clerk Dashboard for VidyaSetu School OS.",
};

export default function AdminPortalPage() {
  return <PortalRouter lockedRole="school_admin" />;
}
