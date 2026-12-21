export const US_ONLY_ERROR_CODE = "REGION_RESTRICTED_US_ONLY";
export const US_ONLY_ERROR_MESSAGE =
  "Cash App Pay is only available from a United States IP address.";

export interface GeoCheckResult {
  allowed: boolean;
  country: string | null;
}

function isLocalhostHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(":")[0]?.trim().toLowerCase() || "";
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

/**
 * Verifies the incoming request originates from a United States IP address.
 * - On Vercel, strictly trusts `x-vercel-ip-country` (overwritten by Vercel edge).
 * - Outside Vercel, accepts `cf-ipcountry` as a fallback only if `x-vercel-ip-country` is absent.
 * - Fails closed in production whenever the country header is missing or not `"US"`.
 * - Allows loopback requests without geo headers only during local development (`NODE_ENV !== "production"`).
 */
export function isUsIpAllowed(requestHeaders: Headers): GeoCheckResult {
  const vercelCountry =
    requestHeaders.get("x-vercel-ip-country")?.trim().toUpperCase() || null;

  const isVercel = process.env.VERCEL === "1";
  const country =
    vercelCountry ||
    (isVercel ? null : requestHeaders.get("cf-ipcountry")?.trim().toUpperCase() || null);

  if (country === "US") {
    return { allowed: true, country: "US" };
  }

  if (!country && process.env.NODE_ENV !== "production") {
    if (isLocalhostHost(requestHeaders.get("host"))) {
      return { allowed: true, country: null };
    }
  }

  return { allowed: false, country };
}
