import type { Metadata } from "next";
import React from "react";
import { PortalRouter } from "@/components/PortalRouter";

export const metadata: Metadata = {
  title: "Bus Driver Portal — VidyaSetu School OS",
  description: "2-Button Live GPS Bus Broadcast & Driver Attendance.",
};

export default function DriverPortalPage() {
  return <PortalRouter lockedRole="driver" />;
}
