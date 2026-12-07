import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/serverStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await checkDbHealth();
  return NextResponse.json(
    {
      status: health.ok ? "ok" : "error",
      ...health,
      timestamp: new Date().toISOString(),
    },
    { status: health.ok ? 200 : 503 }
  );
}
