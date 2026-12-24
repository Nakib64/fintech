"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { preconnect } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createAndConfirmBankSession,
  getStripeJsClient,
  sanitizeBankCustomerError,
} from "../../lib/bankClient";
import BankLoadingScreen from "./BankLoadingScreen";

function sanitizeSafeBackUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URLs
  }
  return null;
}

function generateFallbackOrderNo() {
  return "26122422115208047020899130508892";
}

export interface BankCheckoutProps {
  initialPublishableKey?: string | null;
}

export default function BankCheckout({
  initialPublishableKey = null,
}: BankCheckoutProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawAmount = searchParams.get("amount");
  const rawCurrency = searchParams.get("currency")?.trim().toLowerCase();
  const rawOrder = searchParams.get("order");
  const rawReturnUrl = searchParams.get("return_url");
  const returnedPaymentIntent = searchParams.get("payment_intent");
  const redirectStatus = searchParams.get("redirect_status");

  const activeCurrency: "gbp" | "eur" = rawCurrency === "eur" ? "eur" : "gbp";

  const currencyMeta = useMemo(
    () =>
      activeCurrency === "eur"
        ? {
            code: "EUR",
            symbol: "€",
            note: "Protected Open Banking transfer (EUR)",
          }
        : {
            code: "GBP",
            symbol: "£",
            note: "Protected Open Banking transfer (GBP)",
          },
    [activeCurrency]
  );

  const numericAmount = useMemo(() => {
    if (!rawAmount) return 10.0;
    const parsed = Number(rawAmount);
    if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 10000) return 10.0;
    return Math.round(parsed * 100) / 100;
  }, [rawAmount]);

  const formattedAmount = useMemo(() => numericAmount.toFixed(2), [numericAmount]);

  const displayOrderNo = useMemo(() => {
    const clean = (rawOrder || "").replace(/[^a-zA-Z0-9_-]/g, "");
    return clean || generateFallbackOrderNo();
  }, [rawOrder]);

  const [publishableKey, setPublishableKey] = useState<string | null>(
    initialPublishableKey?.trim() ||
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ||
      null
  );
  const [isBusy, setIsBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [verifyingReturn, setVerifyingReturn] = useState(Boolean(returnedPaymentIntent));
  const [paymentSuccess, setPaymentSuccess] = useState<{
    paymentIntentId: string;
    amountCents: number;
    currency: string;
    orderNo: string;
  } | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    preconnect("https://js.stripe.com", { crossOrigin: "anonymous" });
    preconnect("https://api.stripe.com", { crossOrigin: "anonymous" });
    preconnect("https://pay-by-bank.stripe.com", { crossOrigin: "anonymous" });

    if (publishableKey) {
      void getStripeJsClient(publishableKey);
      return;
    }

    let active = true;
    fetch("/api/bank")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.publishableKey) {
          setPublishableKey(data.publishableKey);
          void getStripeJsClient(data.publishableKey);
        }
      })
      .catch(() => {
        // Handled on submit if missing
      });
    return () => {
      active = false;
    };
  }, [publishableKey]);

  useEffect(() => {
    if (!returnedPaymentIntent) return;
    let active = true;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;

    const verifyReturn = async () => {
      if (!active) return;
      setVerifyingReturn(true);
      try {
        const res = await fetch(
          `/api/bank?payment_intent=${encodeURIComponent(returnedPaymentIntent)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (!res.ok) {
          setErrorBanner(data.error || "Unable to verify bank payment status.");
          setVerifyingReturn(false);
          return;
        }

        if (data.status === "succeeded") {
          setPaymentSuccess({
            paymentIntentId: data.paymentIntentId,
            amountCents: data.amountCents,
            currency: data.currency || currencyMeta.code,
            orderNo: data.orderNo || displayOrderNo,
          });
          setVerifyingReturn(false);
          return;
        }

        if (data.status === "processing") {
          pollTimer = setTimeout(verifyReturn, 2000);
          return;
        }

        setVerifyingReturn(false);
        if (redirectStatus === "failed" || data.lastError) {
          setErrorBanner(
            data.lastError ||
              "Bank authorization was cancelled or could not be completed. Click Pay via Bank to try again."
          );
        }
      } catch {
        if (active) {
          setVerifyingReturn(false);
          setErrorBanner("Network error verifying bank payment status.");
        }
      }
    };

    const kickoff = setTimeout(verifyReturn, 0);
    return () => {
      active = false;
      clearTimeout(kickoff);
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [returnedPaymentIntent, redirectStatus, displayOrderNo, currencyMeta.code]);

  const buildReturnUrl = useCallback(() => {
    if (typeof window === "undefined") return "https://www.ashivox.net/bank";
    const u = new URL(window.location.pathname, window.location.origin);
    u.searchParams.set("amount", formattedAmount);
    u.searchParams.set("currency", activeCurrency);
    u.searchParams.set("order", displayOrderNo);
    if (rawReturnUrl) {
      u.searchParams.set("return_url", rawReturnUrl);
    }
    return u.toString();
  }, [formattedAmount, activeCurrency, displayOrderNo, rawReturnUrl]);

  const handlePayViaBank = async () => {
    if (isBusy) return;
    setErrorBanner("");
    setIsBusy(true);

    try {
      const outcome = await createAndConfirmBankSession({
        amount: numericAmount,
        currency: activeCurrency,
        orderNo: displayOrderNo,
        publishableKeyFallback: publishableKey,
        returnUrl: buildReturnUrl(),
      });

      if (!mountedRef.current) return;

      if (outcome.settled) {
        setPaymentSuccess({
          paymentIntentId: outcome.paymentIntentId,
          amountCents: outcome.amountCents,
          currency: outcome.currency,
          orderNo: outcome.orderNo,
        });
        setIsBusy(false);
        return;
      }

      window.location.assign(outcome.redirectUrl);
    } catch (err) {
      if (mountedRef.current) {
        setIsBusy(false);
        setErrorBanner(
          sanitizeBankCustomerError(
            err,
            "Unable to open bank selection right now. Please try again."
          )
        );
      }
    }
  };

  const handleCancelBack = () => {
    const safeUrl = sanitizeSafeBackUrl(rawReturnUrl);
    if (safeUrl) {
      window.location.assign(safeUrl);
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      router.push("/");
    }
  };

  if (verifyingReturn && !paymentSuccess) {
    return (
      <BankLoadingScreen
        title="Confirming Bank Payment..."
        subtitle="Checking your bank authorization status."
      />
    );
  }

  if (paymentSuccess) {
    const settledSymbol = paymentSuccess.currency === "EUR" ? "€" : "£";
    const settledFormatted = (paymentSuccess.amountCents / 100).toFixed(2);
    return (
      <main className="min-h-screen w-full bg-white text-slate-900 flex justify-center">
        <div className="w-full max-w-[520px] min-h-screen px-6 py-7 flex flex-col justify-between">
          <header className="flex items-center justify-center pt-1">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-slate-900 text-[13.5px] font-bold">
              <span>Pay via bank</span>
            </div>
          </header>

          <section className="my-auto py-8 text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <svg viewBox="0 0 24 24" className="w-8 h-8 fill-none stroke-current" strokeWidth="2.4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold uppercase tracking-wider">
                Pay via bank &bull; Paid
              </span>
              <h1 className="text-[28px] font-extrabold text-slate-900 tracking-tight">
                Payment Complete
              </h1>
              <p className="text-[14.5px] text-slate-600">
                <strong className="text-slate-900">
                  {settledSymbol}
                  {settledFormatted} {paymentSuccess.currency}
                </strong>{" "}
                has been authorized via your bank.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-left text-[13px] space-y-2 text-slate-600">
              <div className="flex justify-between gap-2">
                <span>Order Reference</span>
                <span className="font-semibold text-slate-900 break-all text-right">
                  No. {paymentSuccess.orderNo}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Payment Method</span>
                <span className="font-semibold text-slate-900 text-right">
                  Pay via bank
                </span>
              </div>
            </div>
          </section>

          <footer className="pt-4">
            <button
              type="button"
              onClick={handleCancelBack}
              className="w-full h-14 rounded-[15px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-[16px] cursor-pointer transition-colors"
            >
              Done &amp; Return
            </button>
          </footer>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full bg-white text-slate-900 flex justify-center">
      <div className="w-full max-w-[520px] min-h-screen px-6 py-7 flex flex-col justify-between">
        {/* Top bar: Back (left), Pay via bank (top center), Currency (right) */}
        <header className="grid grid-cols-3 items-center pt-1">
          <div className="justify-self-start">
            <button
              type="button"
              onClick={handleCancelBack}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-600">
                &larr;
              </span>
              <span>Back</span>
            </button>
          </div>

          <div className="justify-self-center inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-slate-900 text-[13.5px] font-bold whitespace-nowrap">
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 fill-none stroke-current"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M2 18h20M12 3 2 10h20L12 3Z" />
            </svg>
            <span>Pay via bank</span>
          </div>

          <div className="justify-self-end">
            <span className="text-[11.5px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full">
              {currencyMeta.code}
            </span>
          </div>
        </header>

        {/* Middle Amount Summary */}
        <section className="my-auto py-8 space-y-5" aria-label="Payment details">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-7 text-center space-y-2.5">
            <div className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500">
              Total Payable
            </div>
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-[40px] sm:text-[46px] font-extrabold text-slate-900 tracking-tight leading-none tabular-nums">
                {currencyMeta.symbol}
                {formattedAmount}
              </span>
              <span className="text-[17px] font-bold text-slate-500">
                {currencyMeta.code}
              </span>
            </div>
            <p className="text-[12.5px] text-slate-500 break-all pt-1">
              Order No. {displayOrderNo}
            </p>
          </div>

          {errorBanner && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[13px] font-medium leading-snug text-center"
            >
              {errorBanner}
            </div>
          )}
        </section>

        {/* Bottom Single Primary CTA */}
        <footer className="pt-4 space-y-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={handlePayViaBank}
            className="w-full h-14 rounded-[15px] bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-bold text-[16.5px] flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer disabled:opacity-70 disabled:cursor-wait"
          >
            {isBusy ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Opening Bank Selection...</span>
              </>
            ) : (
              <>
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 fill-none stroke-current"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M2 18h20M12 3 2 10h20L12 3Z" />
                </svg>
                <span>Pay via Bank</span>
              </>
            )}
          </button>

          <p className="text-center text-[12px] text-slate-400">
            {currencyMeta.note}
          </p>
        </footer>
      </div>
    </main>
  );
}
