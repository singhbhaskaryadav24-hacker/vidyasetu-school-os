import React from "react";
import { PortalRouter } from "@/components/PortalRouter";

export default function OwnerHqPage() {
  return <PortalRouter lockedRole="super_admin" />;
}
