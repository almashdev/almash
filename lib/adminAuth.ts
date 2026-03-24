import { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * Returns true if the request is authorized as an admin.
 *
 * Two methods are supported:
 *   1. Browser session: admin_session cookie matches ADMIN_PASSWORD
 *   2. Bot / API key:   X-Admin-Key header matches OPENCLAW_API_KEY env var
 *
 * Set OPENCLAW_API_KEY in Vercel env vars to enable bot access.
 */
export function isAdminAuthorized(req: NextRequest): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD;
  const apiKey = process.env.OPENCLAW_API_KEY;

  // Method 1: browser session cookie
  const session = req.cookies.get("admin_session")?.value;
  if (adminPassword && session === adminPassword) return true;

  // Method 2: API key header (for OpenClaw / bots)
  if (apiKey) {
    const headerKey = req.headers.get("x-admin-key");
    if (headerKey === apiKey) return true;
  }

  return false;
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
