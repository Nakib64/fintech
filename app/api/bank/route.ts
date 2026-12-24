import { NextResponse, connection } from "next/server";
import crypto from "crypto";
import { findNearestLargerPlan } from "../../lib/plans";
import {
  BANK_REGION_ERROR_CODE,
  BANK_REGION_ERROR_MESSAGE,
  isBankIpAllowed,
} from "../../lib/geo";
import { getStripeClient, getStripeConfig } from "../../lib/stripe";

const BANK_GEO_HEADERS = {
  "Cache-Control": "no-store, private",
  Vary: "x-vercel-ip-country",
};

function generateNumericOrderNo(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp =
    String(now.getFullYear()).slice(-2) +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds());

  let tail = "";
  for (let i = 0; i < 16; i++) {
    tail += String(crypto.randomInt(0, 10));
  }
  return `${stamp}${tail}`;
}

function getRuntimePublishableKey(): string | null {
  const env = process.env;
  return (
    env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]?.trim() ||
    env["STRIPE_PUBLISHABLE_KEY"]?.trim() ||
    null
  );
}

function getKeyModeMismatchMessage(publishableKey: string | null): string | null {
  const secretKey = process.env["STRIPE_SECRET_KEY"]?.trim() || "";
  if (!secretKey || !publishableKey) return null;

  const secretLive = secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_");
  const secretTest = secretKey.startsWith("sk_test_") || secretKey.startsWith("rk_test_");
  const pubLive = publishableKey.startsWith("pk_live_");
  const pubTest = publishableKey.startsWith("pk_test_");

  if ((secretLive || secretTest) && (pubLive || pubTest) && secretLive !== pubLive) {
    return "Payment key mismatch: live and test keys are mixed. Update both keys and redeploy.";
  }
  return null;
}

function classifyBankServerError(err: unknown): {
  errorCode: string;
  error: string;
} {
  const msg = err instanceof Error ? err.message : "";
  const lower = msg.toLowerCase();

  if (
    lower.includes("capability") ||
    lower.includes("not activated") ||
    (lower.includes("pay_by_bank") && lower.includes("invalid"))
  ) {
    return {
      errorCode: "PAY_BY_BANK_NOT_ACTIVE",
      error:
        "Pay by Bank is not active on this merchant account yet. Enable Pay by Bank in merchant settings.",
    };
  }

  if (lower.includes("currency")) {
    return {
      errorCode: "UNSUPPORTED_CURRENCY",
      error: "Selected bank currency is not active on this merchant account.",
    };
  }

  if (lower.includes("api key") || lower.includes("invalid api") || lower.includes("authentication")) {
    return {
      errorCode: "KEY_ERROR",
      error: "Merchant payment credentials could not be authenticated.",
    };
  }

  return {
    errorCode: "BANK_SESSION_ERROR",
    error: "Unable to create Pay by Bank session. Please try again.",
  };
}

function normalizeBankCurrency(rawCurrency: unknown): "gbp" | "eur" {
  return typeof rawCurrency === "string" && rawCurrency.trim().toLowerCase() === "eur"
    ? "eur"
    : "gbp";
}

/**
 * GET /api/bank
 * - Locked strictly to UK (GB), Finland (FI), & Ireland (IE) IP addresses.
 * - Without ?payment_intent: returns public gateway readiness and region currency.
 * - With ?payment_intent=pi_...: polls settlement status after bank redirect return.
 */
export async function GET(request: Request) {
  await connection();

  const geo = isBankIpAllowed(request.headers);
  if (!geo.allowed) {
    return NextResponse.json(
      {
        errorCode: BANK_REGION_ERROR_CODE,
        error: BANK_REGION_ERROR_MESSAGE,
      },
      { status: 403, headers: BANK_GEO_HEADERS }
    );
  }

  const url = new URL(request.url);
  const paymentIntentId = url.searchParams.get("payment_intent")?.trim();
  const config = getStripeConfig();
  const publishableKey = getRuntimePublishableKey();
  const mismatchError = getKeyModeMismatchMessage(publishableKey);
  const currency = normalizeBankCurrency(url.searchParams.get("currency"));

  if (!paymentIntentId) {
    return NextResponse.json(
      {
        configured: config.isConfigured && Boolean(publishableKey) && !mismatchError,
        country: geo.country || "GB",
        currency: currency.toUpperCase(),
        publishableKey,
        ...(mismatchError ? { errorCode: "KEY_MODE_MISMATCH", error: mismatchError } : {}),
      },
      { headers: BANK_GEO_HEADERS }
    );
  }

  if (!paymentIntentId.startsWith("pi_")) {
    return NextResponse.json(
      { error: "Invalid bank payment reference." },
      { status: 400, headers: BANK_GEO_HEADERS }
    );
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { error: "Pay by Bank gateway is not configured on the server." },
      { status: 503, headers: BANK_GEO_HEADERS }
    );
  }

  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const rawLastError = intent.last_payment_error?.message || null;
    const safeLastError =
      rawLastError && /stripe|payment_?intent|pay_by_bank/i.test(rawLastError)
        ? "Bank authorization was not completed. Please try again."
        : rawLastError;

    return NextResponse.json(
      {
        success: true,
        paymentIntentId: intent.id,
        status: intent.status,
        amountCents: intent.amount,
        currency: intent.currency.toUpperCase(),
        orderNo: intent.metadata?.orderNo || null,
        lastError: safeLastError,
      },
      { headers: BANK_GEO_HEADERS }
    );
  } catch (error) {
    console.error("[Stripe /api/bank GET Error]", error);
    return NextResponse.json(
      { error: "Unable to verify Pay by Bank status." },
      { status: 500, headers: BANK_GEO_HEADERS }
    );
  }
}

/**
 * POST /api/bank
 * Locked strictly to UK (GB), Finland (FI), & Ireland (IE) IP addresses.
 * Creates a single-use `pay_by_bank` PaymentIntent in GBP (UK) or EUR (Finland/Ireland)
 * with amount-matched service description and zero Stripe UI leakage.
 */
export async function POST(request: Request) {
  const geo = isBankIpAllowed(request.headers);
  if (!geo.allowed) {
    return NextResponse.json(
      {
        errorCode: BANK_REGION_ERROR_CODE,
        error: BANK_REGION_ERROR_MESSAGE,
      },
      { status: 403, headers: BANK_GEO_HEADERS }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { amount, currency: rawCurrency, orderNo } = body as {
      amount?: number | string;
      currency?: string;
      orderNo?: string;
    };

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0.5 || parsedAmount > 10000) {
      return NextResponse.json(
        { error: "Bank payment amount must be between 0.50 and 10,000.00." },
        { status: 400, headers: BANK_GEO_HEADERS }
      );
    }

    const amountCents = Math.round(parsedAmount * 100);
    const cleanOrderNo =
      (typeof orderNo === "string" ? orderNo.replace(/[^a-zA-Z0-9_-]/g, "") : "").slice(0, 64) ||
      generateNumericOrderNo();

    const stripe = getStripeClient();
    const publishableKey = getRuntimePublishableKey();

    if (!stripe || !publishableKey) {
      return NextResponse.json(
        {
          errorCode: "MISSING_CREDENTIALS",
          error: "Pay by Bank is temporarily unavailable. Server credentials are incomplete.",
        },
        { status: 503, headers: BANK_GEO_HEADERS }
      );
    }

    const mismatchError = getKeyModeMismatchMessage(publishableKey);
    if (mismatchError) {
      return NextResponse.json(
        {
          errorCode: "KEY_MODE_MISMATCH",
          error: mismatchError,
        },
        { status: 503, headers: BANK_GEO_HEADERS }
      );
    }

    // Default to GBP; switch to EUR when selected
    const currency = normalizeBankCurrency(rawCurrency);
    const descriptionPlan = findNearestLargerPlan(amountCents / 100);

    const intent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency,
      allowed_payment_method_types: ["pay_by_bank"],
      description: `${descriptionPlan.name} - Order ${cleanOrderNo}`,
      metadata: {
        source: "bank-pay",
        country: geo.country || (currency === "eur" ? "FI" : "GB"),
        currency: currency.toUpperCase(),
        orderNo: cleanOrderNo,
        amount: (amountCents / 100).toFixed(2),
        planId: descriptionPlan.id.slice(0, 100),
        planName: descriptionPlan.name.slice(0, 200),
        planCycle: descriptionPlan.cycle.slice(0, 50),
      },
    });

    if (!intent.payment_method_types.includes("pay_by_bank")) {
      return NextResponse.json(
        {
          errorCode: "PAY_BY_BANK_NOT_ACTIVE",
          error:
            "Pay by Bank is not active on this merchant account yet. Enable Pay by Bank in merchant settings.",
        },
        { status: 400, headers: BANK_GEO_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        paymentIntentId: intent.id,
        clientSecret: intent.client_secret,
        amountCents: intent.amount,
        currency: intent.currency.toUpperCase(),
        country: geo.country || "GB",
        orderNo: cleanOrderNo,
        publishableKey,
      },
      { headers: BANK_GEO_HEADERS }
    );
  } catch (error) {
    console.error("[Stripe /api/bank POST Error]", error);
    const classified = classifyBankServerError(error);
    return NextResponse.json(classified, { status: 400, headers: BANK_GEO_HEADERS });
  }
}
