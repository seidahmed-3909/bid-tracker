import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, getAuthMode, verifySessionToken } from "@/lib/auth";

// Reachable without a session: the health check and the sign-in endpoints.
function isPublicApi(pathname: string): boolean {
  return pathname === "/api/health" || pathname.startsWith("/api/auth/");
}

function redirectTo(req: NextRequest, pathname: string, nextPath?: string) {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  if (nextPath && nextPath !== "/") url.searchParams.set("next", nextPath);
  return NextResponse.redirect(url);
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isPublicApi(pathname)) return NextResponse.next();

  const mode = getAuthMode();
  const isApi = pathname.startsWith("/api/");
  const isLogin = pathname === "/login";

  if (mode === "open") {
    return isLogin ? redirectTo(req, "/") : NextResponse.next();
  }

  if (mode === "unconfigured") {
    if (isLogin) return NextResponse.next(); // shows the setup instructions
    if (isApi) {
      return NextResponse.json(
        { error: "APP_PASSWORD is not set for this deployment." },
        { status: 503 }
      );
    }
    return redirectTo(req, "/login");
  }

  const signedIn = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (isLogin) return signedIn ? redirectTo(req, "/") : NextResponse.next();
  if (signedIn) return NextResponse.next();
  if (isApi) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  return redirectTo(req, "/login", `${pathname}${search}`);
}

export const config = {
  // Everything except Next's own assets and the public images folder.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
