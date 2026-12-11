import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/data-queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getDashboardSummary();
    return NextResponse.json(data);
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json({ error: "Failed to load dashboard summary" }, { status: 500 });
  }
}
