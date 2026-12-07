"use client";

import React from "react";
import { useSchool } from "@/context/SchoolContext";
import { SkeletonCards } from "@/components/GlassUI";
import { LoginGateway } from "@/components/LoginGateway";
import { ExpiredSubscriptionGate } from "@/components/SaaSPlanComponents";
import { getPlanStatusInfo } from "@/lib/geo";
import { SuperAdminPortal } from "@/components/portals/SuperAdminPortal";
import { SchoolAdminPortal } from "@/components/portals/SchoolAdminPortal";
import { TeacherPortal } from "@/components/portals/TeacherPortal";
import { ParentPortal } from "@/components/portals/ParentPortal";
import { DriverPortal } from "@/components/portals/DriverPortal";
import { SupportStaffPortal } from "@/components/portals/SupportStaffPortal";

export default function HomePage() {
  const { snapshot, loading, session, logout, runAction } = useSchool();

  if (loading || !snapshot) {
    return (
      <div className="min-h-screen flex flex-col justify-center max-w-6xl mx-auto p-6">
        <SkeletonCards />
      </div>
    );
  }

  if (!session) {
    return <LoginGateway />;
  }

  const planInfo = getPlanStatusInfo(snapshot.settings);
  if (planInfo.isExpired && session.role !== "super_admin") {
    const activeStudentCount = snapshot.students.filter((s) => !s.is_deleted).length;
    return (
      <ExpiredSubscriptionGate
        isPrincipal={session.role === "school_admin"}
        settings={snapshot.settings}
        activeStudentCount={activeStudentCount}
        requests={snapshot.saas_payment_requests || []}
        onSubmitPayment={async (tier, cycle, utr) => {
          const res = await runAction(
            "SUBMIT_SAAS_PLAN_PAYMENT",
            {
              requested_tier: tier,
              billing_cycle: cycle,
              utr_number: utr,
              submitted_by: session.displayName,
            },
            {
              silentToast:
                "Payment proof submitted! Super Admin approval will unlock all portals immediately.",
            }
          );
          return Boolean(res);
        }}
        onLogout={logout}
      />
    );
  }

  switch (session.role) {
    case "super_admin":
      return <SuperAdminPortal />;
    case "school_admin":
      return <SchoolAdminPortal />;
    case "teacher":
      return <TeacherPortal />;
    case "parent":
      return <ParentPortal />;
    case "driver":
      return <DriverPortal />;
    case "support_staff":
      return <SupportStaffPortal />;
    default:
      return <LoginGateway />;
  }
}
