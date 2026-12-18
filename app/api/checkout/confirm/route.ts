import { NextResponse } from "next/server";
import {
  fulfillConfirmedPaymentIntent,
  fulfillConfirmedStripeSession,
  getStripeClient,
} from "../../../lib/stripe";

/**
 * Verifies a settled checkout session (cs_...) or Cash App PaymentIntent (pi_...)
 * server-side, triggers idempotent confirmation email delivery if paid, and returns
 * the authoritative receipt details.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    const paymentIntentId =
      typeof body.paymentIntentId === "string"
        ? body.paymentIntentId.trim()
        : "";

    const isSession = sessionId.startsWith("cs_");
    const isPaymentIntent = paymentIntentId.startsWith("pi_");

    if (!isSession && !isPaymentIntent) {
      return NextResponse.json(
        { error: "Invalid or missing payment verification reference." },
        { status: 400 }
      );
    }

    const stripe = getStripeClient();
    if (!stripe) {
      return NextResponse.json(
        { error: "Payment gateway is not configured on the server." },
        { status: 503 }
      );
    }

    const receipt = isSession
      ? await fulfillConfirmedStripeSession(
          await stripe.checkout.sessions.retrieve(sessionId),
          stripe
        )
      : await fulfillConfirmedPaymentIntent(
          await stripe.paymentIntents.retrieve(paymentIntentId),
          stripe
        );

    return NextResponse.json({
      success: true,
      ...receipt,
    });
  } catch (error) {
    console.error("[Checkout Confirm Error]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Unable to verify payment status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
