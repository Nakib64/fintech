export const US_ONLY_ERROR_CODE = "REGION_RESTRICTED_US_ONLY";
export const US_ONLY_ERROR_MESSAGE =
  "Cash App Pay is only available from a United States IP address.";

export const BANK_REGION_ERROR_CODE = "REGION_RESTRICTED_BANK_COUNTRIES";
export const BANK_REGION_ERROR_MESSAGE =
  "Pay by Bank is only available from the United Kingdom, Finland, or Ireland.";

export interface GeoCheckResult {
  allowed: boolean;
  country: string | null;
}

function isLocalhostHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(":")[0]?.trim().toLowerCase() || "";
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function resolveRequestCountry(requestHeaders: Headers): string | null {
  const vercelCountry =
    requestHeaders.get("x-vercel-ip-country")?.trim().toUpperCase() || null;

  const isVercel = process.env.VERCEL === "1";
  return (
    vercelCountry ||
    (isVercel ? null : requestHeaders.get("cf-ipcountry")?.trim().toUpperCase() || null)
  );
}

/**
 * Checks whether the incoming request matches one of the allowed ISO-2 country codes.
 * Fails closed in production when missing/unlisted; allows loopback without geo headers in local dev.
 */
export function isCountryAllowed(
  requestHeaders: Headers,
  allowedCountries: ReadonlySet<string>
): GeoCheckResult {
  const country = resolveRequestCountry(requestHeaders);

  if (country && allowedCountries.has(country)) {
    return { allowed: true, country };
  }

  if (!country && process.env.NODE_ENV !== "production") {
    if (isLocalhostHost(requestHeaders.get("host"))) {
      return { allowed: true, country: null };
    }
  }

  return { allowed: false, country };
}

const US_COUNTRIES = new Set(["US"]);
const BANK_COUNTRIES = new Set(["GB", "FI", "IE"]);

/**
 * Toggle for /bank UK, Finland & Ireland region enforcement.
 */
export const ENFORCE_BANK_GEO_LOCK = true;

/**
 * Verifies the incoming request originates from a United States IP address.
 */
export function isUsIpAllowed(requestHeaders: Headers): GeoCheckResult {
  return isCountryAllowed(requestHeaders, US_COUNTRIES);
}

/**
 * Checks whether the request is permitted on /bank & /api/bank (UK, Finland & Ireland when enforced).
 */
export function isBankIpAllowed(requestHeaders: Headers): GeoCheckResult {
  if (!ENFORCE_BANK_GEO_LOCK) {
    return { allowed: true, country: resolveRequestCountry(requestHeaders) };
  }
  return isCountryAllowed(requestHeaders, BANK_COUNTRIES);
}
