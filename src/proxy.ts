import { NextResponse, type NextRequest } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF protection for the REST API.
 *
 * Session cookies are SameSite=Lax, which already blocks most cross-site
 * POSTs. In addition, every state-changing API request must come from the
 * same origin: browsers always send `Origin` (and `Sec-Fetch-Site`) on
 * fetch/form POSTs, so a request from another site is rejected here before
 * any route code runs.
 */
export function proxy(req: NextRequest) {
  if (SAFE_METHODS.has(req.method)) return NextResponse.next();

  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return csrfError();
  }
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      return csrfError();
    }
    if (!host || originHost !== host) return csrfError();
  }
  return NextResponse.next();
}

function csrfError() {
  return NextResponse.json(
    { error: { code: "CSRF_REJECTED", message: "@errors.csrf" } },
    { status: 403 },
  );
}

export const config = {
  matcher: "/api/:path*",
};
