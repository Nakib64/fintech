import { NextResponse, connection, after } from "next/server";
import crypto from "crypto";
import type Stripe from "stripe";
import { findNearestLargerPlan, getPlanByNameOrId, Plan } from "../../lib/plans";
import {
  isUsIpAllowed,
  US_ONLY_ERROR_CODE,
  US_ONLY_ERROR_MESSAGE,
} from "../../lib/geo";
import { getStripeClient, getStripeConfig } from "../../lib/stripe";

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
    return "Payment key mismatch: live and test keys are mixed. Update both keys to Live Mode and redeploy.";
  }
  return null;
}

function classifyCashAppServerError(err: unknown): {
  errorCode: string;
  error: string;
} {
  const msg = err instanceof Error ? err.message : "";
  const lower = msg.toLowerCase();

  if (
    lower.includes("capability") ||
    lower.includes("not activated") ||
    (lower.includes("cashapp") && lower.includes("invalid"))
  ) {
    return {
      errorCode: "CASHAPP_NOT_ACTIVE",
      error:
        "Cash App Pay is not active on this live merchant account yet. Enable Cash App Pay in merchant settings (Live Mode).",
    };
  }

  if (lower.includes("domain")) {
    return {
      errorCode: "DOMAIN_NOT_VERIFIED",
      error:
        "This website domain must be registered in merchant Payment Method Domains for live Cash App Pay.",
    };
  }

  if (lower.includes("api key") || lower.includes("invalid api") || lower.includes("authentication")) {
    return {
      errorCode: "KEY_ERROR",
      error: "Merchant payment credentials could not be authenticated in live mode.",
    };
  }

  return {
    errorCode: "CASHAPP_SESSION_ERROR",
    error: "Unable to create Cash App Pay session. Please try again.",
  };
}

/**
 * GET /api/pay
 * - Without query param: returns public publishable key & configuration status.
 * - With ?payment_intent=pi_...: polls live Cash App PaymentIntent status from gateway.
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

  const url = new URL(request.url);
  const paymentIntentId = url.searchParams.get("payment_intent")?.trim();

  const config = getStripeConfig();
  const publishableKey = getRuntimePublishableKey();
  const mismatchError = getKeyModeMismatchMessage(publishableKey);

  if (!paymentIntentId) {
    return NextResponse.json({
      configured: config.isConfigured && Boolean(publishableKey) && !mismatchError,
      hasSecretKey: config.hasSecretKey,
      hasPublishableKey: Boolean(publishableKey),
      keyModeMatch: !mismatchError,
      isLive: config.isLive,
      publishableKey,
      ...(mismatchError ? { errorCode: "KEY_MODE_MISMATCH", error: mismatchError } : {}),
    });
  }

  if (!paymentIntentId.startsWith("pi_")) {
    return NextResponse.json(
      { error: "Invalid payment session identifier." },
      { status: 400 }
    );
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { error: "Cash App Pay gateway is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const rawLastError = intent.last_payment_error?.message || null;
    const safeLastError =
      rawLastError && /stripe|payment_?intent/i.test(rawLastError)
        ? "Cash App authorization could not be completed. Please try again."
        : rawLastError;

    return NextResponse.json({
      success: true,
      paymentIntentId: intent.id,
      status: intent.status,
      amountCents: intent.amount,
      currency: intent.currency.toUpperCase(),
      orderNo: intent.metadata?.orderNo || null,
      lastError: safeLastError,
    });
  } catch (error) {
    console.error("[Stripe /api/pay GET Error]", error);
    return NextResponse.json(
      { error: "Unable to verify Cash App payment status." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/pay
 * Creates a USD Stripe PaymentIntent configured specifically for Cash App Pay.
 * Supports safe cancellation of expired/unpaid prior intents during 10s desktop QR refresh.
 */
export async function POST(request: Request) {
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

  try {
    const body = await request.json().catch(() => ({}));
    const {
      amountUsd,
      orderNo,
      planId,
      planName,
      planPrice,
      fullName,
      email,
      company,
      country,
      address,
      rememberAccount,
      customerId,
      previousPaymentIntentId,
    } = body as {
      amountUsd?: number | string;
      orderNo?: string;
      planId?: string;
      planName?: string;
      planPrice?: string;
      fullName?: string;
      email?: string;
      company?: string;
      country?: string;
      address?: string;
      rememberAccount?: boolean;
      customerId?: string;
      previousPaymentIntentId?: string;
    };

    let matchedPlan: Plan | null = null;
    let amountCents: number;

    if (planId?.trim() || planName?.trim()) {
      matchedPlan = getPlanByNameOrId(planId || planName, planPrice);
      amountCents = Math.round(matchedPlan.numericPrice * 100);
      if (!Number.isFinite(amountCents) || amountCents < 50) {
        return NextResponse.json(
          { error: "Invalid package price configuration." },
          { status: 400 }
        );
      }
    } else {
      const parsedAmount = Number(amountUsd);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 0.5 || parsedAmount > 50000) {
        return NextResponse.json(
          { error: "Amount must be between $0.50 and $50,000.00 USD." },
          { status: 400 }
        );
      }
      amountCents = Math.round(parsedAmount * 100);
    }

    const cleanEmail =
      typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ? email.trim().slice(0, 200)
        : undefined;
    const cleanName =
      typeof fullName === "string" && fullName.trim()
        ? fullName.trim().slice(0, 200)
        : undefined;

    const cleanOrderNo =
      (typeof orderNo === "string" ? orderNo.replace(/[^a-zA-Z0-9_-]/g, "") : "").slice(0, 64) ||
      (matchedPlan
        ? `ASH-${crypto.randomInt(10000, 100000)}`
        : generateNumericOrderNo());

    const stripe = getStripeClient();
    const publishableKey = getRuntimePublishableKey();

    if (!stripe || !publishableKey) {
      return NextResponse.json(
        {
          errorCode: "MISSING_CREDENTIALS",
          error:
            "Cash App Pay is temporarily unavailable. Server payment credentials are not configured.",
        },
        { status: 503 }
      );
    }

    const mismatchError = getKeyModeMismatchMessage(publishableKey);
    if (mismatchError) {
      return NextResponse.json(
        {
          errorCode: "KEY_MODE_MISMATCH",
          error: mismatchError,
        },
        { status: 503 }
      );
    }

    const descriptionPlan = matchedPlan || findNearestLargerPlan(amountCents / 100);

    const intentMetadata: Record<string, string> = matchedPlan
      ? {
          source: "checkout-cashapp",
          orderId: cleanOrderNo,
          orderNo: cleanOrderNo,
          planId: matchedPlan.id.slice(0, 100),
          planName: matchedPlan.name.slice(0, 200),
          planPrice: matchedPlan.price.slice(0, 50),
          planCycle: matchedPlan.cycle.slice(0, 50),
          ...(cleanName ? { fullName: cleanName } : {}),
          ...(cleanEmail ? { email: cleanEmail } : {}),
          ...(company?.trim() ? { company: company.trim().slice(0, 200) } : {}),
          country: (country?.trim() || "United States").slice(0, 100),
          ...(address?.trim() ? { address: address.trim().slice(0, 300) } : {}),
        }
      : {
          source: "calculator-pay",
          orderNo: cleanOrderNo,
          amountUsd: (amountCents / 100).toFixed(2),
          planId: descriptionPlan.id.slice(0, 100),
          planName: descriptionPlan.name.slice(0, 200),
          planCycle: descriptionPlan.cycle.slice(0, 50),
        };

    const baseParams: Stripe.PaymentIntentCreateParams = {
      amount: amountCents,
      currency: "usd",
      allowed_payment_method_types: ["cashapp"],
      description: `${descriptionPlan.name} - Order ${cleanOrderNo}`,
      ...(cleanEmail ? { receipt_email: cleanEmail } : {}),
      metadata: intentMetadata,
    };

    const prevIntentPromise: Promise<Stripe.PaymentIntent | null> =
      typeof previousPaymentIntentId === "string" &&
      previousPaymentIntentId.startsWith("pi_")
        ? stripe.paymentIntents
            .retrieve(previousPaymentIntentId)
            .catch((prevErr) => {
              console.warn("[Stripe CashApp] Previous intent inspect skipped:", prevErr);
              return null;
            })
        : Promise.resolve(null);

    const createFreshIntent = async (): Promise<{
      intent: Stripe.PaymentIntent;
      finalCustomerId: string | null;
    }> => {
      let resolvedCustomerId: string | undefined;
      if (rememberAccount) {
        if (typeof customerId === "string" && customerId.startsWith("cus_")) {
          try {
            const existingCust = await stripe.customers.retrieve(customerId);
            if (!existingCust.deleted) {
              resolvedCustomerId = existingCust.id;
            }
          } catch {
            // Existing customer ID may belong to another Stripe mode (test vs live); create fresh below
          }
        }

        if (!resolvedCustomerId) {
          const customer = await stripe.customers.create({
            name: cleanName || "Express Checkout Client",
            ...(cleanEmail ? { email: cleanEmail } : {}),
            metadata: {
              source: matchedPlan ? "checkout-cashapp" : "express-pay",
              orderNo: cleanOrderNo,
            },
          });
          resolvedCustomerId = customer.id;
        }
      }

      let intent: Stripe.PaymentIntent | undefined;
      let finalCustomerId = resolvedCustomerId || null;

      if (resolvedCustomerId) {
        try {
          const candidate = await stripe.paymentIntents.create({
            ...baseParams,
            customer: resolvedCustomerId,
            setup_future_usage: "on_session",
          });
          if (candidate.payment_method_types.includes("cashapp")) {
            intent = candidate;
          } else {
            after(async () => {
              await stripe.paymentIntents.cancel(candidate.id).catch(() => {});
            });
            finalCustomerId = null;
          }
        } catch (onSessionErr) {
          // Live accounts without saved-mandate permission may reject setup_future_usage; fall back to one-time Cash App Pay
          console.warn("[CashApp /api/pay] Retrying without setup_future_usage:", onSessionErr);
          finalCustomerId = null;
        }
      }

      if (!intent) {
        intent = await stripe.paymentIntents.create(baseParams);
      }

      return { intent, finalCustomerId };
    };

    const [prevResult, newResult] = await Promise.allSettled([
      prevIntentPromise,
      createFreshIntent(),
    ]);

    const prev = prevResult.status === "fulfilled" ? prevResult.value : null;
    if (prev && (prev.status === "succeeded" || prev.status === "processing")) {
      if (newResult.status === "fulfilled") {
        const redundantIntentId = newResult.value.intent.id;
        after(async () => {
          await stripe.paymentIntents.cancel(redundantIntentId).catch(() => {});
        });
      }
      return NextResponse.json({
        success: true,
        alreadySettled: true,
        paymentIntentId: prev.id,
        status: prev.status,
        amountCents: prev.amount,
        orderNo: prev.metadata?.orderNo || cleanOrderNo,
        publishableKey,
      });
    }

    if (
      prev &&
      (prev.status === "requires_action" ||
        prev.status === "requires_payment_method" ||
        prev.status === "requires_confirmation")
    ) {
      const obsoletePrevId = prev.id;
      after(async () => {
        await stripe.paymentIntents.cancel(obsoletePrevId).catch((err) => {
          console.warn("[Stripe CashApp] Async cancel failed:", err);
        });
      });
    }

    if (newResult.status === "rejected") {
      throw newResult.reason;
    }

    const { intent, finalCustomerId } = newResult.value;

    if (!intent.payment_method_types.includes("cashapp")) {
      return NextResponse.json(
        {
          errorCode: "CASHAPP_NOT_ACTIVE",
          error:
            "Cash App Pay is not active on this live merchant account yet. Enable Cash App Pay in merchant settings (Live Mode).",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      alreadySettled: false,
      paymentIntentId: intent.id,
      clientSecret: intent.client_secret,
      customerId: finalCustomerId,
      amountCents: intent.amount,
      orderNo: cleanOrderNo,
      publishableKey,
    });
  } catch (error) {
    console.error("[Stripe /api/pay POST Error]", error);
    const classified = classifyCashAppServerError(error);
    return NextResponse.json(classified, { status: 400 });
  }
}
