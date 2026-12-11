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

// In-memory deduplication lock so concurrent webhook + success page loads never send duplicate emails
const dispatchedSessions = new Map<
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
  const isLive = secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_");

  // Use embedded checkout when explicitly desired (default) AND publishable key exists;
  // otherwise fall back cleanly to hosted checkout redirect which only needs secretKey.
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
    const proto = host.includes("localhost") || host.startsWith("127.") ? "http" : "https";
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

  const orderId =
    meta.orderId || `ASH-${session.id.slice(-6).toUpperCase()}`;
  const customerEmail =
    session.customer_details?.email ||
    session.customer_email ||
    meta.email ||
    "";
  const customerName =
    session.customer_details?.name || meta.fullName || "Valued Client";
  const company = meta.company || undefined;
  const country =
    session.customer_details?.address?.country ||
    meta.country ||
    "United States";
  const address = meta.address || undefined;

  const amountCents =
    typeof session.amount_total === "number"
      ? session.amount_total
      : Math.round(matchedPlan.numericPrice * 100);
  const currency = (session.currency || "usd").toUpperCase();
  const amountMajor = amountCents / 100;
  const amountTotalFormatted =
    currency === "USD"
      ? `$${amountMajor.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`
      : new Intl.NumberFormat("en-US", {
          style: "currency",
          currency,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(amountMajor);

  const isPaid =
    session.payment_status === "paid" ||
    session.payment_status === "no_payment_required";

  let emailSent = meta.confirmation_email_sent === "true";
  let emailSimulated = false;

  if (isPaid && customerEmail && !emailSent) {
    const existingTask = dispatchedSessions.get(session.id);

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
            fullName: customerName,
            email: customerEmail,
            company,
            country,
            address,
            planName: meta.planName || matchedPlan.name,
            planPrice: amountTotalFormatted,
            currency,
            planCycle: meta.planCycle || matchedPlan.cycle,
            paymentMethod: "stripe",
            features: matchedPlan.features,
            isPaid: true,
          });

          if (emailRes.success) {
            // Persist idempotency marker in Stripe Session metadata (best-effort)
            try {
              await stripe.checkout.sessions.update(session.id, {
                metadata: {
                  ...meta,
                  confirmation_email_sent: "true",
                  confirmation_email_sent_at: new Date().toISOString(),
                },
              });
            } catch (metaErr) {
              console.warn(
                "[Stripe] Could not update session confirmation metadata:",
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

      dispatchedSessions.set(session.id, dispatchPromise);
      const outcome = await dispatchPromise;
      emailSent = outcome.emailSent;
      emailSimulated = outcome.simulated;

      // Bound in-memory cache size to avoid unbounded growth
      if (dispatchedSessions.size > 500) {
        const oldestKey = dispatchedSessions.keys().next().value;
        if (oldestKey) dispatchedSessions.delete(oldestKey);
      }
    }
  }

  return {
    sessionId: session.id,
    orderId,
    paymentStatus: session.payment_status,
    sessionStatus: session.status,
    isPaid,
    emailSent,
    emailSimulated,
    customerName,
    customerEmail,
    company,
    country,
    address,
    amountTotalFormatted,
    currency,
    plan: matchedPlan,
    createdAtIso: new Date((session.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
  };
}
