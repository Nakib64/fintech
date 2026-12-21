import { NextResponse, connection } from "next/server";
import {
  isUsIpAllowed,
  US_ONLY_ERROR_CODE,
  US_ONLY_ERROR_MESSAGE,
} from "../../../lib/geo";

const ALLOWED_QR_HOSTS = new Set(["api.cash.app", "qr.stripe.com"]);

function isAllowedQrUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_QR_HOSTS.has(parsed.hostname)) return null;
    if (parsed.hostname === "api.cash.app" && !parsed.pathname.startsWith("/qr/")) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * GET /api/pay/qr?src=https%3A%2F%2Fapi.cash.app%2Fqr%2F...
 * Server-side fallback proxy for Cash App Pay QR images when a customer's
 * direct browser request is blocked by regional/CSP/network filters.
 */
export async function GET(request: Request) {
  await connection();

  if (!isUsIpAllowed(request.headers).allowed) {
    return NextResponse.json(
      {
        errorCode: US_ONLY_ERROR_CODE,
        error: US_ONLY_ERROR_MESSAGE,
      },
      {
        status: 403,
        headers: {
          "Cache-Control": "no-store, private",
          Vary: "x-vercel-ip-country",
        },
      }
    );
  }

  const reqUrl = new URL(request.url);
  const rawSrc = reqUrl.searchParams.get("src")?.trim() || "";
  const targetUrl = isAllowedQrUrl(rawSrc);

  if (!targetUrl) {
    return NextResponse.json(
      { error: "Invalid QR image source." },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: "image/png,image/svg+xml,image/*;q=0.9",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });

    const contentType = upstream.headers.get("content-type")?.toLowerCase() || "";
    if (!upstream.ok || !contentType.startsWith("image/")) {
      return NextResponse.json(
        {
          errorCode: upstream.status === 403 ? "CASHAPP_REGION_BLOCKED" : "QR_FETCH_FAILED",
          error:
            upstream.status === 403
              ? "Cash App QR image is blocked in this region (available in US/UK)."
              : "Unable to load Cash App QR image.",
        },
        { status: upstream.status === 403 ? 403 : 502 }
      );
    }

    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[CashApp /api/pay/qr Proxy Error]", err);
    return NextResponse.json(
      { errorCode: "QR_PROXY_TIMEOUT", error: "Cash App QR request timed out." },
      { status: 504 }
    );
  }
}
