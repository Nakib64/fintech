import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const US_ONLY_ERROR_CODE = "REGION_RESTRICTED_US_ONLY";
const US_ONLY_ERROR_MESSAGE =
  "Cash App Pay is only available from a United States IP address.";

const BLOCKED_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Unavailable in Your Region</title>
  <meta name="robots" content="noindex, nofollow" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      min-height: 100dvh;
      background: #0f172a;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card {
      width: calc(100% - 32px);
      max-width: 400px;
      background: #1c2436;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 20px;
      padding: 36px 28px;
      text-align: center;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(239, 68, 68, 0.14);
      border: 1px solid rgba(248, 113, 113, 0.28);
      color: #fca5a5;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 18px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #ffffff;
    }
    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <main class="card" role="alert">
    <div class="badge">US Only</div>
    <h1>Unavailable in Your Region</h1>
    <p>Cash App Pay is only available to visitors connecting from a United States IP address. Please turn off any VPN or proxy and connect from the United States to continue.</p>
  </main>
</body>
</html>`;

function isLocalhostHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(":")[0]?.trim().toLowerCase() || "";
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

/**
 * Self-contained Next.js Proxy blocking non-US requests to `/pay`, `/api/pay`,
 * and `/api/pay/qr` before page rendering, PaymentIntent creation, or QR generation.
 */
export function proxy(request: NextRequest) {
  const vercelCountry =
    request.headers.get("x-vercel-ip-country")?.trim().toUpperCase() || null;

  const isVercel = process.env.VERCEL === "1";
  const country =
    vercelCountry ||
    (isVercel ? null : request.headers.get("cf-ipcountry")?.trim().toUpperCase() || null);

  const isLocalDev =
    !country &&
    process.env.NODE_ENV !== "production" &&
    isLocalhostHost(request.headers.get("host"));

  if (country === "US" || isLocalDev) {
    return NextResponse.next();
  }

  const headers = {
    "Cache-Control": "no-store, private",
    Vary: "x-vercel-ip-country",
  };

  if (request.nextUrl.pathname.startsWith("/api/pay")) {
    return NextResponse.json(
      {
        errorCode: US_ONLY_ERROR_CODE,
        error: US_ONLY_ERROR_MESSAGE,
      },
      { status: 403, headers }
    );
  }

  return new NextResponse(BLOCKED_HTML, {
    status: 403,
    headers: {
      ...headers,
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}

export const config = {
  matcher: ["/pay", "/pay/:path*", "/api/pay", "/api/pay/:path*"],
};
