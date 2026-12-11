import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  getAuthMode,
  isCorrectPassword,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function isHttps(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return forwarded === "https" || req.nextUrl.protocol === "https:";
}

export async function POST(req: NextRequest) {
  const mode = getAuthMode();
  if (mode === "open") {
    return NextResponse.json({ ok: true });
  }
  if (mode === "unconfigured") {
    return NextResponse.json(
      { error: "APP_PASSWORD is not set for this deployment." },
      { status: 503 }
    );
  }

  let password = "";
  try {
    const body: unknown = await req.json();
    if (body && typeof body === "object" && "password" in body && typeof body.password === "string") {
      password = body.password;
    }
  } catch {
    // fall through to the generic failure below
  }

  if (!password || password.length > 500 || !(await isCorrectPassword(password))) {
    // Slows down guessing a little. There is no lockout.
    await new Promise((resolve) => setTimeout(resolve, 700));
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: SESSION_COOKIE,
    value: await createSessionToken(),
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(req),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return res;
}
