import Stripe from "stripe";
import { getPlanByNameOrId, Plan } from "./plans";
import { sendPurchaseConfirmationEmail } from "./mail";

export type StripeCheckoutMode = "embedded" | "hosted";

export interface StripeConfigStatus {
  hasSecretKey: boolean;
  hasPublishableKey: boolean;
  hasWebhookSecret: boolean;
  isConfigured: boolean;
  isLive: boolean;
  checkoutMode: StripeCheckoutMode;
}

// Lazy singleton Stripe client keyed by secret to pick up env changes in dev
let cachedStripe: Stripe | null = null;
let cachedSecretKey: string | undefined;

// In-memory deduplication lock so concurrent webhook + confirmation page loads never send duplicate emails
const dispatchedPayments = new Map<
  string,
  Promise<{ emailSent: boolean; simulated: boolean }>
>();

/**
 * Reads Stripe configuration flags safely without throwing during build/prerender.
 */
export function getStripeConfig(): StripeConfigStatus {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() || "";
  const publishableKey =
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || "";
  const envMode = process.env.STRIPE_CHECKOUT_MODE?.trim().toLowerCase();

  const hasSecretKey = Boolean(secretKey);
  const hasPublishableKey = Boolean(publishableKey);
  const hasWebhookSecret = Boolean(webhookSecret);
  const isConfigured = hasSecretKey;
  const isLive =
    secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_");

  const checkoutMode: StripeCheckoutMode =
    envMode === "hosted"
      ? "hosted"
      : hasPublishableKey
      ? "embedded"
      : "hosted";

  return {
    hasSecretKey,
    hasPublishableKey,
    hasWebhookSecret,
    isConfigured,
    isLive,
    checkoutMode,
  };
}

/**
 * Returns a configured Stripe server instance, or null if STRIPE_SECRET_KEY is missing.
 */
export function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    return null;
  }

  if (!cachedStripe || cachedSecretKey !== secretKey) {
    cachedStripe = new Stripe(secretKey, {
      appInfo: {
        name: "ASHIVOX LLC Checkout",
      },
    });
    cachedSecretKey = secretKey;
  }

  return cachedStripe;
}

/**
 * Resolves a safe origin URL for Stripe return/success/cancel redirects.
 */
export function getRequestOrigin(request: Request): string {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredSiteUrl) {
    try {
      return new URL(configuredSiteUrl).origin;
    } catch {
      // Fall through to request headers
    }
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    const proto =
      forwardedProto || (forwardedHost.includes("localhost") ? "http" : "https");
    return `${proto}://${forwardedHost}`;
  }

  const host = request.headers.get("host");
  if (host) {
    const proto =
      host.includes("localhost") || host.startsWith("127.") ? "http" : "https";
    return `${proto}://${host}`;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    return "https://ashivox.net";
  }
}

export interface ConfirmedSessionReceipt {
  sessionId: string;
  orderId: string;
  paymentStatus: string;
  sessionStatus: string | null;
  paymentMethodLabel?: string;
  isPaid: boolean;
  emailSent: boolean;
  emailSimulated: boolean;
  customerName: string;
  customerEmail: string;
  company?: string;
  country: string;
  address?: string;
  amountTotalFormatted: string;
  currency: string;
  plan: Plan;
  createdAtIso: string;
}

function formatMajorAmount(amountCents: number, currency: string): string {
  const amountMajor = amountCents / 100;
  if (currency === "USD") {
    return `$${amountMajor.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMajor);
}

interface FulfillmentSource {
  stripeId: string;
  metadata: Record<string, string>;
  paymentStatus: string;
  sessionStatus: string | null;
  isPaid: boolean;
  paymentMethod: "stripe" | "cashapp";
  paymentMethodLabel: string;
  customerEmail: string;
  customerName: string;
  country: string;
  amountCents: number;
  currency: string;
  createdEpoch: number;
  persistEmailSentMarker: (updatedMetadata: Record<string, string>) => Promise<void>;
}

async function finalizeConfirmedReceipt(
  source: FulfillmentSource
): Promise<ConfirmedSessionReceipt> {
  const meta = source.metadata;
  const matchedPlan = getPlanByNameOrId(
    meta.planId || meta.planName,
    meta.planPrice
  );

  const orderId =
    meta.orderId || meta.orderNo || `ASH-${source.stripeId.slice(-6).toUpperCase()}`;
  const company = meta.company || undefined;
  const address = meta.address || undefined;
  const amountTotalFormatted = formatMajorAmount(
    source.amountCents,
    source.currency
  );

  let emailSent = meta.confirmation_email_sent === "true";
  let emailSimulated = false;

  if (source.isPaid && source.customerEmail && !emailSent) {
    const existingTask = dispatchedPayments.get(source.stripeId);

    if (existingTask) {
      const outcome = await existingTask;
      emailSent = outcome.emailSent;
      emailSimulated = outcome.simulated;
    } else {
      const dispatchPromise = (async (): Promise<{
        emailSent: boolean;
        simulated: boolean;
      }> => {
        try {
          const emailRes = await sendPurchaseConfirmationEmail({
            orderId,
            fullName: source.customerName,
            email: source.customerEmail,
            company,
            country: source.country,
            address,
            planName: meta.planName || matchedPlan.name,
            planPrice: amountTotalFormatted,
            currency: source.currency,
            planCycle: meta.planCycle || matchedPlan.cycle,
            paymentMethod: source.paymentMethod,
            features: matchedPlan.features,
            isPaid: true,
          });

          if (emailRes.success) {
            try {
              await source.persistEmailSentMarker({
                ...meta,
                confirmation_email_sent: "true",
                confirmation_email_sent_at: new Date().toISOString(),
              });
            } catch (metaErr) {
              console.warn(
                "[Stripe] Could not update confirmation metadata:",
                metaErr
              );
            }
            return {
              emailSent: true,
              simulated: Boolean(emailRes.simulated),
            };
          }
          return { emailSent: false, simulated: false };
        } catch (err) {
          console.error("[Stripe Fulfillment] Confirmation email error:", err);
          return { emailSent: false, simulated: false };
        }
      })();

      dispatchedPayments.set(source.stripeId, dispatchPromise);
      const outcome = await dispatchPromise;
      emailSent = outcome.emailSent;
      emailSimulated = outcome.simulated;

      if (dispatchedPayments.size > 500) {
        const oldestKey = dispatchedPayments.keys().next().value;
        if (oldestKey) dispatchedPayments.delete(oldestKey);
      }
    }
  }

  return {
    sessionId: source.stripeId,
    orderId,
    paymentStatus: source.paymentStatus,
    sessionStatus: source.sessionStatus,
    paymentMethodLabel: source.paymentMethodLabel,
    isPaid: source.isPaid,
    emailSent,
    emailSimulated,
    customerName: source.customerName,
    customerEmail: source.customerEmail,
    company,
    country: source.country,
    address,
    amountTotalFormatted,
    currency: source.currency,
    plan: matchedPlan,
    createdAtIso: new Date(source.createdEpoch * 1000).toISOString(),
  };
}

/**
 * Extracts authoritative order & plan information from a Stripe Checkout Session
 * and ensures confirmation emails are sent at most once per completed session.
 */
export async function fulfillConfirmedStripeSession(
  session: Stripe.Checkout.Session,
  stripe: Stripe
): Promise<ConfirmedSessionReceipt> {
  const meta = session.metadata || {};
  const matchedPlan = getPlanByNameOrId(
    meta.planId || meta.planName,
    meta.planPrice
  );

  const amountCents =
    typeof session.amount_total === "number"
      ? session.amount_total
      : Math.round(matchedPlan.numericPrice * 100);
  const currency = (session.currency || "usd").toUpperCase();
  const isPaid =
    session.payment_status === "paid" ||
    session.payment_status === "no_payment_required";

  return finalizeConfirmedReceipt({
    stripeId: session.id,
    metadata: meta,
    paymentStatus: session.payment_status,
    sessionStatus: session.status,
    isPaid,
    paymentMethod: "stripe",
    paymentMethodLabel: "Stripe Secure Payment",
    customerEmail:
      session.customer_details?.email ||
      session.customer_email ||
      meta.email ||
      "",
    customerName:
      session.customer_details?.name || meta.fullName || "Valued Client",
    country:
      session.customer_details?.address?.country ||
      meta.country ||
      "United States",
    amountCents,
    currency,
    createdEpoch: session.created || Math.floor(Date.now() / 1000),
    persistEmailSentMarker: async (updatedMetadata) => {
      await stripe.checkout.sessions.update(session.id, {
        metadata: updatedMetadata,
      });
    },
  });
}

/**
 * Extracts authoritative order & plan information from a settled PaymentIntent
 * (used by Cash App Pay checkout) and sends idempotent confirmation emails.
 */
export async function fulfillConfirmedPaymentIntent(
  intent: Stripe.PaymentIntent,
  stripe: Stripe
): Promise<ConfirmedSessionReceipt> {
  const meta = intent.metadata || {};

  const amountCents =
    typeof intent.amount_received === "number" && intent.amount_received > 0
      ? intent.amount_received
      : intent.amount;
  const currency = (intent.currency || "usd").toUpperCase();
  const isPaid = intent.status === "succeeded";

  return finalizeConfirmedReceipt({
    stripeId: intent.id,
    metadata: meta,
    paymentStatus: intent.status,
    sessionStatus: intent.status,
    isPaid,
    paymentMethod: "cashapp",
    paymentMethodLabel: "Cash App Pay",
    customerEmail: intent.receipt_email || meta.email || "",
    customerName: meta.fullName || "Valued Client",
    country: meta.country || "United States",
    amountCents,
    currency,
    createdEpoch: intent.created || Math.floor(Date.now() / 1000),
    persistEmailSentMarker: async (updatedMetadata) => {
      await stripe.paymentIntents.update(intent.id, {
        metadata: updatedMetadata,
      });
    },
  });
}
