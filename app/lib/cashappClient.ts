import { loadStripe, Stripe as StripeJsClient } from "@stripe/stripe-js";

export interface CashappQrDetails {
  mobile_auth_url?: string;
  qr_code?: {
    expires_at?: number;
    image_url_png?: string;
    image_url_svg?: string;
  };
}

export interface CashappQrSession {
  paymentIntentId: string;
  clientSecret: string;
  qrImageUrl: string;
  mobileAuthUrl: string | null;
  orderNo: string;
  amountCents: number;
  publishableKey: string;
}

export type CashappSessionOutcome =
  | {
      settled: true;
      paymentIntentId: string;
      amountCents: number;
      orderNo: string;
    }
  | {
      settled: false;
      session: CashappQrSession;
    };

export const CASHAPP_CUSTOMER_STORAGE_KEY = "cashapp_checkout_cust";

let cachedStripePromise: {
  key: string;
  promise: Promise<StripeJsClient | null>;
} | null = null;

export function getStripeJsClient(pubKey: string | null) {
  if (!pubKey) return null;
  if (!cachedStripePromise || cachedStripePromise.key !== pubKey) {
    cachedStripePromise = {
      key: pubKey,
      promise: loadStripe(pubKey),
    };
  }
  return cachedStripePromise.promise;
}

export function toCustomerErrorMessage(raw: unknown, fallback: string): string {
  const msg =
    raw instanceof Error ? raw.message : typeof raw === "string" ? raw : "";
  if (!msg) return fallback;
  const lower = msg.toLowerCase();
  if (
    lower.includes("no such payment_intent") ||
    lower.includes("publishable")
  ) {
    return "Payment key mismatch: live and test keys are mixed or not rebuilt.";
  }
  if (
    lower.includes("not activated") ||
    (lower.includes("invalid") && lower.includes("cashapp"))
  ) {
    return "Cash App Pay is not active on this live merchant account yet.";
  }
  if (lower.includes("domain")) {
    return "This domain needs verification in merchant Payment Method Domains.";
  }
  if (/stripe|payment_?intent/i.test(msg)) {
    return fallback;
  }
  return msg;
}

export interface CreateCashappSessionInput {
  amountUsd?: number;
  planId?: string;
  planName?: string;
  planPrice?: string;
  orderNo?: string;
  fullName?: string;
  email?: string;
  company?: string;
  country?: string;
  address?: string;
  rememberAccount: boolean;
  previousPaymentIntentId?: string | null;
  publishableKeyFallback?: string | null;
  returnUrl: string;
}

export async function createAndConfirmCashappSession(
  input: CreateCashappSessionInput
): Promise<CashappSessionOutcome> {
  const savedCustomerId =
    typeof window !== "undefined" && input.rememberAccount
      ? window.localStorage.getItem(CASHAPP_CUSTOMER_STORAGE_KEY)
      : null;

  const prewarmedStripePromise = input.publishableKeyFallback
    ? getStripeJsClient(input.publishableKeyFallback)
    : Promise.resolve(null);

  const [createRes, prewarmedStripe] = await Promise.all([
    fetch("/api/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountUsd: input.amountUsd,
        planId: input.planId,
        planName: input.planName,
        planPrice: input.planPrice,
        orderNo: input.orderNo,
        fullName: input.fullName,
        email: input.email,
        company: input.company,
        country: input.country,
        address: input.address,
        rememberAccount: input.rememberAccount,
        customerId: savedCustomerId || undefined,
        previousPaymentIntentId: input.previousPaymentIntentId || undefined,
      }),
    }),
    prewarmedStripePromise,
  ]);

  const createData = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !createData.success) {
    throw new Error(
      createData.error || "Unable to create Cash App payment session."
    );
  }

  if (createData.alreadySettled) {
    return {
      settled: true,
      paymentIntentId: createData.paymentIntentId as string,
      amountCents: createData.amountCents as number,
      orderNo: (createData.orderNo as string) || input.orderNo || "",
    };
  }

  if (
    createData.customerId &&
    input.rememberAccount &&
    typeof window !== "undefined"
  ) {
    window.localStorage.setItem(
      CASHAPP_CUSTOMER_STORAGE_KEY,
      createData.customerId
    );
  }

  const activeKey =
    (createData.publishableKey as string | undefined) ||
    input.publishableKeyFallback ||
    null;

  const stripe =
    prewarmedStripe && activeKey === input.publishableKeyFallback
      ? prewarmedStripe
      : await getStripeJsClient(activeKey);
  if (!stripe || !activeKey) {
    throw new Error(
      "Cash App Pay is temporarily unavailable. Please try again shortly."
    );
  }

  const confirmResult = await stripe.confirmCashappPayment(
    createData.clientSecret,
    {
      payment_method: {},
      return_url: input.returnUrl,
    },
    { handleActions: false }
  );

  if (confirmResult.error) {
    console.error("[CashApp confirmCashappPayment error]", confirmResult.error);
    throw new Error(
      toCustomerErrorMessage(
        confirmResult.error.message,
        "Cash App Pay confirmation failed. Please check live Cash App activation and key mode."
      )
    );
  }

  const pi = confirmResult.paymentIntent;
  if (!pi) {
    throw new Error("Unable to initialize Cash App Pay session.");
  }

  const resolvedOrderNo = (createData.orderNo as string) || input.orderNo || "";

  if (pi.status === "succeeded") {
    return {
      settled: true,
      paymentIntentId: pi.id,
      amountCents: createData.amountCents as number,
      orderNo: resolvedOrderNo,
    };
  }

  const nextAction = pi.next_action as unknown as {
    cashapp_handle_redirect_or_display_qr_code?: CashappQrDetails;
  } | null;

  const cashappDetails =
    nextAction?.cashapp_handle_redirect_or_display_qr_code;

  const qrUrl =
    cashappDetails?.qr_code?.image_url_svg ||
    cashappDetails?.qr_code?.image_url_png ||
    "";

  if (!qrUrl && !cashappDetails?.mobile_auth_url) {
    console.error("[CashApp missing next_action payload]", pi);
    throw new Error(
      "Cash App QR could not be generated for this session. Confirm Cash App Pay is active in Live Mode."
    );
  }

  return {
    settled: false,
    session: {
      paymentIntentId: pi.id,
      clientSecret: createData.clientSecret as string,
      qrImageUrl: qrUrl,
      mobileAuthUrl: cashappDetails?.mobile_auth_url || null,
      orderNo: resolvedOrderNo,
      amountCents: createData.amountCents as number,
      publishableKey: activeKey,
    },
  };
}
