"use client";

import React from "react";
import { useSchool } from "@/context/SchoolContext";
import { SkeletonCards } from "@/components/GlassUI";
import { LoginGateway } from "@/components/LoginGateway";
import { ExpiredSubscriptionGate } from "@/components/SaaSPlanComponents";
import { getPlanStatusInfo } from "@/lib/geo";
import { UserRole } from "@/types/school";
import { SuperAdminPortal } from "@/components/portals/SuperAdminPortal";
import { SchoolAdminPortal } from "@/components/portals/SchoolAdminPortal";
import { TeacherPortal } from "@/components/portals/TeacherPortal";
import { ParentPortal } from "@/components/portals/ParentPortal";
import { DriverPortal } from "@/components/portals/DriverPortal";
import { SupportStaffPortal } from "@/components/portals/SupportStaffPortal";

export function PortalRouter({ lockedRole }: { lockedRole?: UserRole }) {
  const { snapshot, loading, session, logout, runAction } = useSchool();

  if (loading || !snapshot) {
    return (
      <div className="min-h-screen flex flex-col justify-center max-w-6xl mx-auto p-4 sm:p-6">
        <SkeletonCards />
      </div>
    );
  }

  // On dedicated role routes (/admin, /teacher, /parent, /driver, /staff, /vidya-owner-hq),
  // strictly render that role's own login screen unless already signed into that exact role.
  if (lockedRole) {
    if (!session || session.role !== lockedRole) {
      return <LoginGateway lockedRole={lockedRole} />;
    }
  } else {
    // On main landing route (/), never expose Super Admin portal or credentials
    if (!session || session.role === "super_admin") {
      return <LoginGateway />;
    }
  }

  const planInfo = getPlanStatusInfo(snapshot.settings);
  if (planInfo.isExpired && session.role !== "super_admin") {
    const activeStudentCount = snapshot.students.filter(
      (s) => !s.is_deleted
    ).length;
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
                "Payment proof submitted! Plan activation will unlock all portals shortly.",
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
      return <LoginGateway lockedRole={lockedRole} />;
  }
}
