import { NextResponse, connection } from "next/server";
import crypto from "crypto";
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

/**
 * GET /api/pay
 * - Without query param: returns public Stripe publishable key & configuration status.
 * - With ?payment_intent=pi_...: polls live Cash App PaymentIntent status from Stripe.
 */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const paymentIntentId = url.searchParams.get("payment_intent")?.trim();

  const config = getStripeConfig();
  const publishableKey =
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null;

  if (!paymentIntentId) {
    return NextResponse.json({
      configured: config.isConfigured && Boolean(publishableKey),
      hasSecretKey: config.hasSecretKey,
      hasPublishableKey: config.hasPublishableKey,
      isLive: config.isLive,
      publishableKey,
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
  try {
    const body = await request.json().catch(() => ({}));
    const {
      amountUsd,
      orderNo,
      rememberAccount,
      customerId,
      previousPaymentIntentId,
    } = body as {
      amountUsd?: number | string;
      orderNo?: string;
      rememberAccount?: boolean;
      customerId?: string;
      previousPaymentIntentId?: string;
    };

    const parsedAmount = Number(amountUsd);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0.5 || parsedAmount > 50000) {
      return NextResponse.json(
        { error: "Amount must be between $0.50 and $50,000.00 USD." },
        { status: 400 }
      );
    }

    const amountCents = Math.round(parsedAmount * 100);
    const cleanOrderNo =
      (typeof orderNo === "string" ? orderNo.replace(/[^a-zA-Z0-9_-]/g, "") : "").slice(0, 64) ||
      generateNumericOrderNo();

    const stripe = getStripeClient();
    const publishableKey =
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null;

    if (!stripe || !publishableKey) {
      return NextResponse.json(
        {
          error:
            "Cash App Pay is temporarily unavailable. Server payment credentials are not configured.",
        },
        { status: 503 }
      );
    }

    // Before generating a fresh QR/intent, inspect any prior unpaid PaymentIntent
    // so an in-flight or newly completed scan is never cancelled accidentally.
    if (
      typeof previousPaymentIntentId === "string" &&
      previousPaymentIntentId.startsWith("pi_")
    ) {
      try {
        const prev = await stripe.paymentIntents.retrieve(previousPaymentIntentId);
        if (prev.status === "succeeded" || prev.status === "processing") {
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
          prev.status === "requires_action" ||
          prev.status === "requires_payment_method" ||
          prev.status === "requires_confirmation"
        ) {
          await stripe.paymentIntents.cancel(prev.id);
        }
      } catch (prevErr) {
        console.warn("[Stripe CashApp] Previous intent cleanup skipped:", prevErr);
      }
    }

    // Resolve or create a Stripe Customer when "Remember Cash App account" is enabled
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
          name: "ASHIVOX Express Client",
          metadata: {
            source: "ashivox-pay",
            orderNo: cleanOrderNo,
          },
        });
        resolvedCustomerId = customer.id;
      }
    }

    const intent = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: "usd",
      allowed_payment_method_types: ["cashapp"],
      description: `ASHIVOX LLC - Order ${cleanOrderNo}`,
      ...(resolvedCustomerId
        ? { customer: resolvedCustomerId, setup_future_usage: "on_session" }
        : {}),
      metadata: {
        source: "calculator-pay",
        orderNo: cleanOrderNo,
        amountUsd: (amountCents / 100).toFixed(2),
        companyName: "ASHIVOX LLC",
      },
    });

    return NextResponse.json({
      success: true,
      alreadySettled: false,
      paymentIntentId: intent.id,
      clientSecret: intent.client_secret,
      customerId: resolvedCustomerId || null,
      amountCents: intent.amount,
      orderNo: cleanOrderNo,
      publishableKey,
    });
  } catch (error) {
    console.error("[Stripe /api/pay POST Error]", error);
    return NextResponse.json(
      { error: "Unable to create Cash App Pay session. Please try again." },
      { status: 400 }
    );
  }
}
