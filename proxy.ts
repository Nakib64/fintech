import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const US_ONLY_ERROR_CODE = "REGION_RESTRICTED_US_ONLY";
const US_ONLY_ERROR_MESSAGE =
  "Cash App Pay is only available from a United States IP address.";

const BANK_REGION_ERROR_CODE = "REGION_RESTRICTED_BANK_COUNTRIES";
const BANK_REGION_ERROR_MESSAGE =
  "Pay by Bank is only available from the United Kingdom, Finland, or Ireland.";
const ENFORCE_BANK_GEO_LOCK = true;

const BLOCKED_EMPTY_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      min-height: 100dvh;
      background: #ffffff;
    }
  </style>
</head>
<body></body>
</html>`;

function isLocalhostHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(":")[0]?.trim().toLowerCase() || "";
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

/**
 * Self-contained Next.js Proxy enforcing region access controls:
 * - `/pay` & `/api/pay`: US IPs only.
 * - `/bank` & `/api/bank`: UK (GB), Finland (FI), & Ireland (IE) IPs only.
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
    if (
      !ENFORCE_BANK_GEO_LOCK ||
      country === "GB" ||
      country === "FI" ||
      country === "IE" ||
      isLocalDev
    ) {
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

    return new NextResponse(BLOCKED_EMPTY_HTML, {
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

  return new NextResponse(BLOCKED_EMPTY_HTML, {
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
