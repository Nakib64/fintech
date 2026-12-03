import { NextResponse, connection } from "next/server";
import crypto from "crypto";
import type Stripe from "stripe";
import { getPlanByNameOrId } from "../../../lib/plans";
import {
  getRequestOrigin,
  getStripeClient,
  getStripeConfig,
} from "../../../lib/stripe";

/**
 * Exposes public, non-secret Stripe configuration status so the checkout UI can
 * know whether embedded or hosted checkout is active without crashing when keys aren't set yet.
 */
export async function GET() {
  await connection();
  const config = getStripeConfig();

  return NextResponse.json({
    configured: config.isConfigured,
    hasPublishableKey: config.hasPublishableKey,
    hasWebhookSecret: config.hasWebhookSecret,
    isLive: config.isLive,
    checkoutMode: config.checkoutMode,
    publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null,
  });
}

/**
 * Creates a Stripe Checkout Session (supporting both one-time projects and monthly subscriptions).
 * Pricing and recurring intervals are computed strictly on the server from plans.ts.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const {
      fullName,
      email,
      company,
      country,
      address,
      planId,
      planName,
      planPrice,
      preferredUiMode,
    } = body as Record<string, string | undefined>;

    if (!fullName?.trim() || !email?.trim() || (!planId?.trim() && !planName?.trim())) {
      return NextResponse.json(
        { error: "Please provide your full name, email address, and selected package." },
        { status: 400 }
      );
    }

    const emailTrimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      return NextResponse.json(
        { error: "Please provide a valid work email address." },
        { status: 400 }
      );
    }

    const config = getStripeConfig();
    const stripe = getStripeClient();

    if (!stripe || !config.isConfigured) {
      return NextResponse.json(
        {
          configured: false,
          error:
            "Stripe payment keys are not configured yet. Add STRIPE_SECRET_KEY (and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY for on-site card checkout) in .env.local to activate card payments.",
        },
        { status: 503 }
      );
    }

    // Authoritative server-side plan lookup
    const matchedPlan = getPlanByNameOrId(planId || planName, planPrice);
    const unitAmountCents = Math.round(matchedPlan.numericPrice * 100);
    if (!Number.isFinite(unitAmountCents) || unitAmountCents <= 0) {
      return NextResponse.json(
        { error: "Invalid package price configuration." },
        { status: 400 }
      );
    }

    const isRecurring = matchedPlan.cycle === "/mo";
    const orderId = `ASH-${crypto.randomInt(10000, 100000)}`;
    const origin = getRequestOrigin(request);

    const metadata: Record<string, string> = {
      orderId,
      planId: matchedPlan.id.slice(0, 100),
      planName: matchedPlan.name.slice(0, 200),
      planPrice: matchedPlan.price.slice(0, 50),
      planCycle: matchedPlan.cycle.slice(0, 50),
      fullName: fullName.trim().slice(0, 200),
      email: emailTrimmed.slice(0, 200),
      company: (company || "").trim().slice(0, 200),
      country: (country || "United States").trim().slice(0, 100),
      address: (address || "").trim().slice(0, 300),
    };

    const resolvedUiMode =
      preferredUiMode === "hosted"
        ? "hosted"
        : preferredUiMode === "embedded" && config.hasPublishableKey
        ? "embedded"
        : config.checkoutMode;

    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = {
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: unitAmountCents,
        product_data: {
          name: matchedPlan.name,
          description: matchedPlan.desc,
        },
        ...(isRecurring
          ? { recurring: { interval: "month" } }
          : {}),
      },
    };

    const baseParams: Stripe.Checkout.SessionCreateParams = {
      mode: isRecurring ? "subscription" : "payment",
      line_items: [lineItem],
      customer_email: emailTrimmed,
      billing_address_collection: "auto",
      metadata,
      ...(isRecurring
        ? {
            subscription_data: {
              metadata,
              description: `${matchedPlan.name} (${matchedPlan.price}/mo)`,
            },
          }
        : {
            payment_intent_data: {
              metadata,
              receipt_email: emailTrimmed,
              description: `${matchedPlan.name} - Order ${orderId}`,
            },
          }),
    };

    let sessionParams: Stripe.Checkout.SessionCreateParams;

    if (resolvedUiMode === "embedded") {
      sessionParams = {
        ...baseParams,
        ui_mode: "embedded_page",
        return_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        redirect_on_completion: "always",
      };
    } else {
      sessionParams = {
        ...baseParams,
        ui_mode: "hosted_page",
        success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/checkout?cancelled=true&plan=${encodeURIComponent(
          matchedPlan.id
        )}`,
      };
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    if (resolvedUiMode === "embedded") {
      if (!session.client_secret) {
        return NextResponse.json(
          { error: "Stripe did not return an embedded checkout client secret." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        mode: "embedded",
        orderId,
        sessionId: session.id,
        clientSecret: session.client_secret,
        publishableKey:
          process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null,
      });
    }

    if (!session.url) {
      return NextResponse.json(
        { error: "Stripe did not return a hosted checkout URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      mode: "hosted",
      orderId,
      sessionId: session.id,
      redirectUrl: session.url,
    });
  } catch (error) {
    console.error("[Stripe Session Create Error]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Failed to initialize Stripe Checkout session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
