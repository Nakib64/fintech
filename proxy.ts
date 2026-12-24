import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const US_ONLY_ERROR_CODE = "REGION_RESTRICTED_US_ONLY";
const US_ONLY_ERROR_MESSAGE =
  "Cash App Pay is only available from a United States IP address.";

const BANK_REGION_ERROR_CODE = "REGION_RESTRICTED_UK_FINLAND_ONLY";
const BANK_REGION_ERROR_MESSAGE =
  "Pay by Bank is only available from the United Kingdom or Finland.";
const ENFORCE_BANK_GEO_LOCK = true;

const BANK_BLOCKED_HTML = `<!DOCTYPE html>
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
      background: #f8fafc;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card {
      width: calc(100% - 32px);
      max-width: 400px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 22px;
      padding: 36px 28px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.06);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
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
      color: #0f172a;
    }
    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
      color: #475569;
    }
  </style>
</head>
<body>
  <main class="card" role="alert">
    <div class="badge">UK &amp; Finland Only</div>
    <h1>Unavailable in Your Region</h1>
    <p>Pay by Bank is only available to visitors connecting from the United Kingdom or Finland. Please disable any VPN or proxy and connect from a supported region to continue.</p>
  </main>
</body>
</html>`;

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

  </main>
</body>
</html>`;

function isLocalhostHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(":")[0]?.trim().toLowerCase() || "";
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

/**
 * Self-contained Next.js Proxy enforcing region access controls:
 * - `/pay` & `/api/pay`: US IPs only.
 * - `/bank` & `/api/bank`: UK (GB) & Finland (FI) IPs only.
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

  const pathname = request.nextUrl.pathname;
  const isBankRoute =
    pathname === "/bank" ||
    pathname.startsWith("/bank/") ||
    pathname === "/api/bank" ||
    pathname.startsWith("/api/bank/");

  const headers = {
    "Cache-Control": "no-store, private",
    Vary: "x-vercel-ip-country",
  };

  if (isBankRoute) {
    if (!ENFORCE_BANK_GEO_LOCK || country === "GB" || country === "FI" || isLocalDev) {
      return NextResponse.next();
    }

    if (pathname.startsWith("/api/bank")) {
      return NextResponse.json(
        {
          errorCode: BANK_REGION_ERROR_CODE,
          error: BANK_REGION_ERROR_MESSAGE,
        },
        { status: 403, headers }
      );
    }

    return new NextResponse(BANK_BLOCKED_HTML, {
      status: 403,
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  }

  if (country === "US" || isLocalDev) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/pay")) {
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
  matcher: [
    "/pay",
    "/pay/:path*",
    "/api/pay",
    "/api/pay/:path*",
    "/bank",
    "/bank/:path*",
    "/api/bank",
    "/api/bank/:path*",
  ],
};
