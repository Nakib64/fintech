import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  fulfillConfirmedPaymentIntent,
  fulfillConfirmedStripeSession,
  getStripeClient,
} from "../../../lib/stripe";

/**
 * Handles asynchronous Stripe webhook events (such as checkout.session.completed).
 * Uses raw request payload bytes for signature verification via STRIPE_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook configuration is incomplete." },
      { status: 503 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  let event: Stripe.Event;
  try {
    const rawBody = await request.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("[Stripe Webhook Signature Verification Failed]", err);
    return NextResponse.json(
      { error: "Invalid Stripe webhook signature." },
      { status: 400 }
    );
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        await fulfillConfirmedStripeSession(session, stripe);
        break;
      }

      case "payment_intent.succeeded": {
        const intent = event.data.object as Stripe.PaymentIntent;
        if (intent.metadata?.source === "checkout-cashapp") {
          await fulfillConfirmedPaymentIntent(intent, stripe);
        }
        break;
      }

      case "checkout.session.async_payment_failed": {
        const session = event.data.object as Stripe.Checkout.Session;
        console.warn("[Stripe Webhook] Async payment failed for session:", session.id);
        break;
      }

      default:
        // Acknowledge unhandled events so Stripe stops retrying
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[Stripe Webhook Processing Error]", error);
    return NextResponse.json(
      { error: "Internal server error handling webhook event." },
      { status: 500 }
    );
  }
}
