import { NextResponse } from "next/server";
import { getSnapshot } from "@/lib/serverStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getSnapshot();
    // Sanitize admin/super_admin passwords before returning snapshot to browser
    const sanitizedSettings = {
      ...snapshot.settings,
      super_admin_password: "••••••••",
      admin_password: "••••••••",
    };
    return NextResponse.json({
      ...snapshot,
      settings: sanitizedSettings,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed loading data" },
      { status: 500 }
    );
  }
}
