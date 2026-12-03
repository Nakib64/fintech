import { NextResponse } from "next/server";
import {
  fulfillConfirmedStripeSession,
  getStripeClient,
} from "../../../lib/stripe";

/**
 * Verifies a Stripe Checkout Session server-side by sessionId, triggers idempotent
 * confirmation email delivery if paid, and returns the authoritative receipt details.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : "";

    if (!sessionId || !sessionId.startsWith("cs_")) {
      return NextResponse.json(
        { error: "Invalid or missing Stripe Checkout session ID." },
        { status: 400 }
      );
    }

    const stripe = getStripeClient();
    if (!stripe) {
      return NextResponse.json(
        { error: "Stripe is not configured on the server." },
        { status: 503 }
      );
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const receipt = await fulfillConfirmedStripeSession(session, stripe);

    return NextResponse.json({
      success: true,
      ...receipt,
    });
  } catch (error) {
    console.error("[Stripe Confirm Error]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Unable to verify Stripe payment session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
