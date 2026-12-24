import { getStripeJsClient, toCustomerErrorMessage } from "./cashappClient";

export { getStripeJsClient };

export function sanitizeBankCustomerError(raw: unknown, fallback: string): string {
  const msg = toCustomerErrorMessage(raw, fallback);
  if (/pay_by_bank/i.test(msg)) {
    return "Pay by Bank is temporarily unavailable for this merchant configuration.";
  }
  return msg;
}

export interface BankSessionInput {
  amount: number;
  currency: "gbp" | "eur";
  orderNo: string;
  publishableKeyFallback?: string | null;
  returnUrl: string;
}

export type BankConfirmOutcome =
  | {
      settled: true;
      paymentIntentId: string;
      amountCents: number;
      currency: string;
      orderNo: string;
    }
  | {
      settled: false;
      redirectUrl: string;
      paymentIntentId: string;
      currency: string;
      orderNo: string;
    };

/**
 * Creates a geo-verified Pay by Bank PaymentIntent on the server and confirms it
 * with handleActions: false so we can redirect directly to bank selection without
 * exposing any intermediate Stripe checkout screen.
 */
export async function createAndConfirmBankSession(
  input: BankSessionInput
): Promise<BankConfirmOutcome> {
  const prewarmedStripePromise = input.publishableKeyFallback
    ? getStripeJsClient(input.publishableKeyFallback)
    : Promise.resolve(null);

  const [createRes, prewarmedStripe] = await Promise.all([
    fetch("/api/bank", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: input.amount,
        currency: input.currency,
        orderNo: input.orderNo,
      }),
    }),
    prewarmedStripePromise,
  ]);

  const createData = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !createData.success) {
    throw new Error(
      createData.error || "Unable to initialize Pay by Bank session."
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
      "Pay by Bank is temporarily unavailable. Please try again shortly."
    );
  }

  const confirmResult = await stripe.confirmPayByBankPayment(
    createData.clientSecret as string,
    {
      payment_method: {},
      return_url: input.returnUrl,
    },
    { handleActions: false }
  );

  if (confirmResult.error) {
    console.error("[Bank confirmPayByBankPayment error]", confirmResult.error);
    throw new Error(
      sanitizeBankCustomerError(
        confirmResult.error.message,
        "Unable to connect to your bank. Please try again."
      )
    );
  }

  const pi = confirmResult.paymentIntent;
  if (!pi) {
    throw new Error("Unable to initialize bank authorization session.");
  }

  const resolvedOrderNo = (createData.orderNo as string) || input.orderNo;
  const resolvedCurrency = String(createData.currency || "GBP").toUpperCase();

  if (pi.status === "succeeded") {
    return {
      settled: true,
      paymentIntentId: pi.id,
      amountCents: createData.amountCents as number,
      currency: resolvedCurrency,
      orderNo: resolvedOrderNo,
    };
  }

  const nextAction = pi.next_action as unknown as {
    redirect_to_url?: { url?: string | null };
  } | null;

  const redirectUrl = nextAction?.redirect_to_url?.url;
  if (!redirectUrl) {
    console.error("[Bank missing next_action redirect_to_url]", pi);
    throw new Error(
      "Bank selection redirect is unavailable right now. Please try again shortly."
    );
  }

  return {
    settled: false,
    redirectUrl,
    paymentIntentId: pi.id,
    currency: resolvedCurrency,
    orderNo: resolvedOrderNo,
  };
}
