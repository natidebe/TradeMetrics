import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookieOptions, credentials } from "./lib/supabase/options";
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (
    ["/offline", "/api/keepalive", "/manifest.webmanifest", "/sw.js"].includes(
      path,
    )
  )
    return NextResponse.next();
  let response = NextResponse.next({ request: req });
  let authenticated = false;
  try {
    const { url, key } = credentials();
    const client = createServerClient(url, key, {
      cookieOptions,
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll(items) {
          for (const { name, value } of items) req.cookies.set(name, value);
          response = NextResponse.next({ request: req });
          for (const { name, value, options } of items)
            response.cookies.set(name, value, { ...options, httpOnly: true });
        },
      },
    });
    authenticated = Boolean((await client.auth.getUser()).data.user);
  } catch {
    authenticated = false;
  }
  const destination =
    authenticated && path === "/login"
      ? "/"
      : !authenticated && path !== "/login"
        ? "/login"
        : null;
  if (destination === "/login" && path.startsWith("/api/"))
    return Response.json({ error: "Sign in required." }, { status: 401 });
  if (destination) {
    const redirect = NextResponse.redirect(new URL(destination, req.url));
    for (const cookie of response.cookies.getAll())
      redirect.cookies.set(cookie);
    return redirect;
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|icons/|favicon.ico).*)"],
};
