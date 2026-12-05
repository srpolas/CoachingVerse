import { NextResponse, type NextRequest } from "next/server";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";
const ROOT_HOST = (ROOT_DOMAIN.split(":")[0] ?? "localhost").toLowerCase();

function getHost(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-host");
  const host = forwarded ?? request.headers.get("host") ?? "";
  return host.split(",")[0]?.trim().toLowerCase() ?? "";
}

/**
 * Forwards the requested path to the server components so the tenant layout can
 * enforce page-level permissions (a rewrite hides the real path from them).
 */
function withPathname(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  return { request: { headers: requestHeaders } };
}

function subdomainFor(hostname: string): string | null {
  if (hostname === ROOT_HOST || hostname === `www.${ROOT_HOST}`) return null;
  if (hostname === "localhost" || hostname === "127.0.0.1") return null;
  if (hostname.endsWith(".localhost")) {
    const sub = hostname.slice(0, -".localhost".length);
    return sub.includes(".") ? null : sub || null;
  }
  if (hostname.endsWith(`.${ROOT_HOST}`)) {
    const sub = hostname.slice(0, -(ROOT_HOST.length + 1));
    return sub.includes(".") ? null : sub || null;
  }
  return null;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = getHost(request);
  const hostname = host.split(":")[0] ?? "";
  const subdomain = subdomainFor(hostname);

  // Never touch internal assets or API routes.
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  if (!subdomain) {
    // Platform (apex) host.
    if (pathname === "/" || pathname.startsWith("/superadmin")) {
      return NextResponse.next(withPathname(request));
    }
    // Direct /t/<slug> access (dev/tests) is allowed.
    if (pathname.startsWith("/t/")) {
      return NextResponse.next(withPathname(request));
    }
    return NextResponse.redirect(new URL("/superadmin", request.url));
  }

  // Tenant subdomain host.
  if (pathname.startsWith("/superadmin") || pathname.startsWith("/api/platform")) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (pathname.startsWith("/t/")) return NextResponse.next(withPathname(request));

  const url = request.nextUrl.clone();
  url.pathname =
    pathname === "/" ? `/t/${subdomain}` : `/t/${subdomain}${pathname}`;
  return NextResponse.rewrite(url, withPathname(request));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
