import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, getAuthMode, verifySessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const mode = getAuthMode();
  const authenticated =
    mode === "protected"
      ? await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value)
      : mode === "open";
  return NextResponse.json({ mode, authenticated });
}
