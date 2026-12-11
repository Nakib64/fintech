"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { loadStripe, Stripe as StripeJsClient } from "@stripe/stripe-js";

interface CashappQrDetails {
  mobile_auth_url?: string;
  qr_code?: {
    expires_at?: number;
    image_url_png?: string;
    image_url_svg?: string;
  };
}

interface CashappQrSession {
  paymentIntentId: string;
  clientSecret: string;
  qrImageUrl: string;
  mobileAuthUrl: string | null;
}

function toCustomerErrorMessage(raw: unknown, fallback: string): string {
  const msg = raw instanceof Error ? raw.message : typeof raw === "string" ? raw : "";
  if (!msg) return fallback;
  const lower = msg.toLowerCase();
  if (lower.includes("no such payment_intent") || lower.includes("publishable")) {
    return "Payment key mismatch: live and test keys are mixed or not rebuilt.";
  }
  if (lower.includes("not activated") || lower.includes("invalid") && lower.includes("cashapp")) {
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

const CUSTOMER_STORAGE_KEY = "ashivox_cashapp_cust";
const QR_REFRESH_SECONDS = 10;

let cachedStripePromise: {
  key: string;
  promise: Promise<StripeJsClient | null>;
} | null = null;

function getStripeJs(pubKey: string | null) {
  if (!pubKey) return null;
  if (!cachedStripePromise || cachedStripePromise.key !== pubKey) {
    cachedStripePromise = {
      key: pubKey,
      promise: loadStripe(pubKey),
    };
  }
  return cachedStripePromise.promise;
}

const MOBILE_MEDIA_QUERY = "(max-width: 767px)";

function subscribeViewport(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

function subscribeHydrated() {
  return () => {};
}

function sanitizeSafeBackUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed return URLs
  }
  return null;
}

function generateFallbackOrderNo() {
  return "26121122115208047020899130508892";
}

function CashAppMark() {
  return (
    <span
      className="inline-flex items-center justify-center w-6 h-6 rounded-[6px] bg-[#00d64f] shrink-0 shadow-xs"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white">
        <path d="M13.56 10.6c-1.85-.55-2.5-.92-2.5-1.66 0-.7.68-1.18 1.78-1.18.98 0 1.88.35 2.6.95.2.17.5.15.68-.04l1.13-1.2a.49.49 0 0 0-.04-.7c-.87-.74-1.94-1.22-3.15-1.38V4.2a.5.5 0 0 0-.5-.5h-1.48a.5.5 0 0 0-.5.5v1.18c-2.2.28-3.68 1.66-3.68 3.63 0 2.08 1.46 3.12 3.96 3.84 1.66.48 2.34.92 2.34 1.72 0 .77-.76 1.29-1.92 1.29-1.14 0-2.16-.44-2.96-1.16a.5.5 0 0 0-.7.02l-1.17 1.22a.5.5 0 0 0 .02.71c.97.87 2.2 1.42 3.55 1.59v1.26c0 .28.22.5.5.5h1.48a.5.5 0 0 0 .5-.5v-1.26c2.38-.29 3.88-1.76 3.88-3.79 0-2.06-1.33-3.11-4.1-3.85z" />
      </svg>
    </span>
  );
}

export default function CashAppCheckout() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawAmount = searchParams.get("amount");
  const rawOrder = searchParams.get("order");
  const rawReturnUrl = searchParams.get("return_url");
  const returnedPaymentIntent = searchParams.get("payment_intent");
  const redirectStatus = searchParams.get("redirect_status");

  const isClientHydrated = useSyncExternalStore(
    subscribeHydrated,
    () => true,
    () => false
  );
  const isMobile = useSyncExternalStore(
    subscribeViewport,
    getMobileSnapshot,
    getServerSnapshot
  );

  // Resolve numeric amount (defaults to 4.99 if accessed directly without ?amount=)
  const numericAmount = useMemo(() => {
    if (!rawAmount) return 4.99;
    const parsed = Number(rawAmount);
    if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 50000) return 4.99;
    return Math.round(parsed * 100) / 100;
  }, [rawAmount]);

  const formattedAmount = useMemo(
    () => numericAmount.toFixed(2),
    [numericAmount]
  );

  const displayOrderNo = useMemo(() => {
    const clean = (rawOrder || "").replace(/[^a-zA-Z0-9_-]/g, "");
    return clean || generateFallbackOrderNo();
  }, [rawOrder]);

  const [publishableKey, setPublishableKey] = useState<string | null>(
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null
  );
  const [rememberAccount, setRememberAccount] = useState(true);
  const [isButtonBusy, setIsButtonBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string>("");

  // Desktop QR + countdown state
  const [qrSession, setQrSession] = useState<CashappQrSession | null>(null);
  const [qrCountdown, setQrCountdown] = useState<number>(QR_REFRESH_SECONDS);
  const [qrRefreshing, setQrRefreshing] = useState(false);
  const [qrSrcMode, setQrSrcMode] = useState<"direct" | "proxy">("direct");
  const [qrImageError, setQrImageError] = useState(false);

  // Payment completion state
  const [paymentSuccess, setPaymentSuccess] = useState<{
    paymentIntentId: string;
    amountCents: number;
    orderNo: string;
  } | null>(null);
  const [verifyingReturn, setVerifyingReturn] = useState(false);

  const activePiRef = useRef<string | null>(null);
  const isFetchingQrRef = useRef(false);
  const qrBlockedByErrorRef = useRef(false);
  const remainingRef = useRef<number>(QR_REFRESH_SECONDS);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Fetch public Cash App Pay gateway key on mount
  useEffect(() => {
    let active = true;
    fetch("/api/pay")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.publishableKey) {
          setPublishableKey(data.publishableKey);
        }
      })
      .catch(() => {
        // Ignore network errors on config fetch
      });
    return () => {
      active = false;
    };
  }, []);

  const getBuildReturnUrl = useCallback(() => {
    if (typeof window === "undefined") return "https://www.ashivox.net/pay";
    const u = new URL(window.location.pathname, window.location.origin);
    u.searchParams.set("amount", formattedAmount);
    u.searchParams.set("order", displayOrderNo);
    if (rawReturnUrl) {
      u.searchParams.set("return_url", rawReturnUrl);
    }
    return u.toString();
  }, [formattedAmount, displayOrderNo, rawReturnUrl]);

  // Helper: create PaymentIntent + confirmCashappPayment(handleActions: false)
  const initializeCashAppIntent = useCallback(
    async (previousPiId?: string | null) => {
      const savedCustomerId =
        typeof window !== "undefined" && rememberAccount
          ? window.localStorage.getItem(CUSTOMER_STORAGE_KEY)
          : null;

      const createRes = await fetch("/api/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsd: numericAmount,
          orderNo: displayOrderNo,
          rememberAccount,
          customerId: savedCustomerId || undefined,
          previousPaymentIntentId: previousPiId || undefined,
        }),
      });

      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !createData.success) {
        throw new Error(
          createData.error || "Unable to create Cash App payment session."
        );
      }

      if (createData.alreadySettled) {
        return {
          settled: true as const,
          paymentIntentId: createData.paymentIntentId as string,
          amountCents: createData.amountCents as number,
          orderNo: (createData.orderNo as string) || displayOrderNo,
        };
      }

      if (
        createData.customerId &&
        rememberAccount &&
        typeof window !== "undefined"
      ) {
        window.localStorage.setItem(
          CUSTOMER_STORAGE_KEY,
          createData.customerId
        );
      }

      const activeKey = createData.publishableKey || publishableKey;
      if (activeKey && !publishableKey) {
        setPublishableKey(activeKey);
      }

      const stripe = await getStripeJs(activeKey);
      if (!stripe) {
        throw new Error(
          "Cash App Pay is temporarily unavailable. Please try again shortly."
        );
      }

      const confirmResult = await stripe.confirmCashappPayment(
        createData.clientSecret,
        {
          payment_method: {},
          return_url: getBuildReturnUrl(),
        },
        { handleActions: false }
      );

      if (confirmResult.error) {
        console.error("[CashAppCheckout confirmCashappPayment error]", confirmResult.error);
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

      if (pi.status === "succeeded") {
        return {
          settled: true as const,
          paymentIntentId: pi.id,
          amountCents: createData.amountCents as number,
          orderNo: displayOrderNo,
        };
      }

      const nextAction = pi.next_action as unknown as {
        cashapp_handle_redirect_or_display_qr_code?: CashappQrDetails;
      } | null;

      const cashappDetails =
        nextAction?.cashapp_handle_redirect_or_display_qr_code;

      const qrUrl =
        cashappDetails?.qr_code?.image_url_png ||
        cashappDetails?.qr_code?.image_url_svg ||
        "";

      if (!qrUrl && !cashappDetails?.mobile_auth_url) {
        console.error("[CashAppCheckout missing next_action payload]", pi);
        throw new Error(
          "Cash App QR could not be generated for this session. Confirm Cash App Pay is active in Live Mode."
        );
      }

      return {
        settled: false as const,
        session: {
          paymentIntentId: pi.id,
          clientSecret: createData.clientSecret as string,
          qrImageUrl: qrUrl,
          mobileAuthUrl: cashappDetails?.mobile_auth_url || null,
        },
      };
    },
    [
      numericAmount,
      displayOrderNo,
      rememberAccount,
      publishableKey,
      getBuildReturnUrl,
    ]
  );

  // Verify returned payment_intent if user redirected back from Cash App
  useEffect(() => {
    if (!returnedPaymentIntent) return;
    let active = true;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;

    const verifyReturn = async () => {
      if (!active) return;
      setVerifyingReturn(true);
      try {
        const res = await fetch(
          `/api/pay?payment_intent=${encodeURIComponent(returnedPaymentIntent)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (!res.ok) {
          setErrorBanner(data.error || "Unable to verify payment status.");
          setVerifyingReturn(false);
          return;
        }

        if (data.status === "succeeded") {
          setPaymentSuccess({
            paymentIntentId: data.paymentIntentId,
            amountCents: data.amountCents,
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
              "Cash App authorization was cancelled or declined. Tap Cash App Pay to try again."
          );
        }
      } catch {
        if (active) {
          setVerifyingReturn(false);
          setErrorBanner("Network error verifying payment result.");
        }
      }
    };

    const kickoff = setTimeout(verifyReturn, 0);
    return () => {
      active = false;
      clearTimeout(kickoff);
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [returnedPaymentIntent, redirectStatus, displayOrderNo]);

  // Desktop QR Generator & 10-second auto-refresh
  const refreshDesktopQr = useCallback(async () => {
    if (
      isFetchingQrRef.current ||
      qrBlockedByErrorRef.current ||
      paymentSuccess ||
      returnedPaymentIntent
    ) {
      return;
    }
    isFetchingQrRef.current = true;
    setQrRefreshing(true);

    try {
      const outcome = await initializeCashAppIntent(activePiRef.current);
      if (!mountedRef.current) return;

      if (outcome.settled) {
        activePiRef.current = null;
        setPaymentSuccess({
          paymentIntentId: outcome.paymentIntentId,
          amountCents: outcome.amountCents,
          orderNo: outcome.orderNo,
        });
        setQrRefreshing(false);
        return;
      }

      if (!outcome.session.qrImageUrl) {
        qrBlockedByErrorRef.current = true;
        setErrorBanner(
          "Cash App QR image was not returned for this session. Confirm Cash App Pay is active on Live Mode."
        );
        return;
      }

      activePiRef.current = outcome.session.paymentIntentId;
      setQrSrcMode("direct");
      setQrImageError(false);
      setQrSession(outcome.session);
      remainingRef.current = QR_REFRESH_SECONDS;
      setQrCountdown(QR_REFRESH_SECONDS);
      setErrorBanner("");
    } catch (err) {
      if (mountedRef.current) {
        qrBlockedByErrorRef.current = true;
        setErrorBanner(
          toCustomerErrorMessage(err, "Could not load Cash App Pay QR code.")
        );
      }
    } finally {
      isFetchingQrRef.current = false;
      if (mountedRef.current) {
        setQrRefreshing(false);
      }
    }
  }, [initializeCashAppIntent, paymentSuccess, returnedPaymentIntent]);

  // Trigger initial QR fetch & 10-second countdown tick on Desktop
  useEffect(() => {
    if (
      !isClientHydrated ||
      isMobile ||
      paymentSuccess ||
      returnedPaymentIntent
    ) {
      return;
    }

    qrBlockedByErrorRef.current = false;
    remainingRef.current = QR_REFRESH_SECONDS;

    // Async initial fetch so setState stays asynchronous
    const kickoff = setTimeout(() => {
      void refreshDesktopQr();
    }, 0);

    const tick = setInterval(() => {
      if (qrBlockedByErrorRef.current || isFetchingQrRef.current) return;
      remainingRef.current -= 1;
      if (remainingRef.current <= 0) {
        remainingRef.current = QR_REFRESH_SECONDS;
        setQrCountdown(QR_REFRESH_SECONDS);
        void refreshDesktopQr();
      } else {
        setQrCountdown(remainingRef.current);
      }
    }, 1000);

    return () => {
      clearTimeout(kickoff);
      clearInterval(tick);
    };
  }, [
    isClientHydrated,
    isMobile,
    paymentSuccess,
    returnedPaymentIntent,
    refreshDesktopQr,
  ]);

  // Poll active Desktop PaymentIntent every 2.5s to detect phone scan approval immediately
  useEffect(() => {
    if (
      !qrSession?.paymentIntentId ||
      paymentSuccess ||
      isMobile ||
      returnedPaymentIntent
    ) {
      return;
    }

    const piId = qrSession.paymentIntentId;
    const poller = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/pay?payment_intent=${encodeURIComponent(piId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === "succeeded" && mountedRef.current) {
          setPaymentSuccess({
            paymentIntentId: data.paymentIntentId,
            amountCents: data.amountCents,
            orderNo: data.orderNo || displayOrderNo,
          });
        }
      } catch {
        // Silently retry on next interval
      }
    }, 2500);

    return () => clearInterval(poller);
  }, [
    qrSession?.paymentIntentId,
    paymentSuccess,
    isMobile,
    returnedPaymentIntent,
    displayOrderNo,
  ]);

  // Button handler: Mobile redirects immediately to Cash App; Desktop opens Cash App auth link / refreshes QR
  const handleCashAppPayClick = async () => {
    setErrorBanner("");
    qrBlockedByErrorRef.current = false;
    setIsButtonBusy(true);

    try {
      // On desktop, redirect via direct Cash App auth link when available, or refresh the Cash App QR
      if (!isMobile && qrSession) {
        if (qrSession.mobileAuthUrl) {
          window.open(qrSession.mobileAuthUrl, "_blank", "noopener,noreferrer");
          setIsButtonBusy(false);
          return;
        }
        await refreshDesktopQr();
        setIsButtonBusy(false);
        return;
      }

      // Mobile or fresh session: generate & confirm Cash App session, then redirect directly to Cash App
      const outcome = await initializeCashAppIntent(activePiRef.current);
      if (outcome.settled) {
        setPaymentSuccess({
          paymentIntentId: outcome.paymentIntentId,
          amountCents: outcome.amountCents,
          orderNo: outcome.orderNo,
        });
        setIsButtonBusy(false);
        return;
      }

      activePiRef.current = outcome.session.paymentIntentId;

      if (outcome.session.mobileAuthUrl) {
        window.location.href = outcome.session.mobileAuthUrl;
        return;
      }

      if (!isMobile && outcome.session.qrImageUrl) {
        setQrSrcMode("direct");
        setQrImageError(false);
        setQrSession(outcome.session);
        setIsButtonBusy(false);
        return;
      }

      throw new Error("Unable to launch Cash App right now. Please try again.");
    } catch (err) {
      setErrorBanner(
        toCustomerErrorMessage(err, "Unable to connect to Cash App Pay.")
      );
    } finally {
      if (mountedRef.current) {
        setIsButtonBusy(false);
      }
    }
  };

  const handleCancelBack = () => {
    const safeUrl = sanitizeSafeBackUrl(rawReturnUrl);
    if (safeUrl) {
      window.location.href = safeUrl;
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      router.push("/");
    }
  };

  // ── Verified Paid State ──
  if (paymentSuccess) {
    const paidDollars = (paymentSuccess.amountCents / 100).toFixed(2);
    return (
      <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[520px] bg-white rounded-xl sm:rounded-2xl shadow-[0_12px_36px_rgba(15,23,42,0.07)] border border-slate-200/80 p-6 sm:p-9 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-500 flex items-center justify-center mx-auto">
            <svg viewBox="0 0 24 24" className="w-8 h-8 fill-none stroke-current" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold uppercase tracking-wider">
              Cash App Pay &bull; Settled
            </span>
            <h1 className="text-[24px] sm:text-[28px] font-extrabold text-slate-900">
              Payment Complete
            </h1>
            <p className="text-[14px] text-slate-600">
              <strong className="text-slate-900">USD {paidDollars}</strong> has been paid to{" "}
              <strong className="text-slate-900">ASHIVOX LLC</strong> via Cash App Pay.
            </p>
          </div>

          <div className="rounded-xl bg-[#f5f7fc] border border-slate-200/70 p-4 text-left text-[12.5px] space-y-2 text-slate-600">
            <div className="flex justify-between gap-2">
              <span>Order Reference</span>
              <span className="font-semibold text-slate-900 break-all text-right">
                No. {paymentSuccess.orderNo}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Payment Method</span>
              <span className="font-semibold text-slate-900 text-right">
                Cash App Pay
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancelBack}
            className="w-full h-12 rounded-lg bg-[#1d1e20] hover:bg-[#111214] text-white font-bold text-[14.5px] cursor-pointer transition-colors"
          >
            Done &amp; Return
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-4 sm:p-6 md:p-10 font-sans">
      <div className="w-full max-w-[820px] bg-white rounded-xl sm:rounded-2xl shadow-[0_8px_32px_rgba(15,23,42,0.06)] border border-slate-200/80 p-5 sm:p-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-stretch">
          {/* ── Left Column: Cancel, Order No., Recharge Amount ── */}
          <div className="md:col-span-6 flex flex-col justify-between min-w-0">
            <div>
              {/* Cancel & Go Back */}
              <button
                type="button"
                onClick={handleCancelBack}
                className="inline-flex items-center gap-2 text-[14px] font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer group"
              >
                <span className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-500 group-hover:border-slate-300 group-hover:text-slate-800 transition-colors">
                  &larr;
                </span>
                <span>Cancel &amp; Go Back</span>
              </button>

              {/* Order Reference */}
              <p className="mt-4 text-[13px] font-medium text-slate-600 break-all leading-relaxed">
                No. {displayOrderNo}
              </p>

              {/* Dashed Divider */}
              <div className="border-t border-dashed border-slate-200 my-4" />

              {/* Blue Amount Box */}
              <div className="rounded-xl bg-[#ebf1ff] p-5 sm:p-6 space-y-2.5">
                <div className="text-[14px] font-semibold text-slate-900">
                  Recharge Amount
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[16px] sm:text-[18px] font-extrabold text-[#3b66f5]">
                    USD
                  </span>
                  <span className="text-[34px] sm:text-[40px] font-extrabold text-[#3b66f5] tracking-tight tabular-nums leading-none">
                    {formattedAmount}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11.5px] text-slate-400">
              <span>Merchant: <strong className="text-slate-600">ASHIVOX LLC</strong></span>
              <span>Cash App Pay</span>
            </div>
          </div>

          {/* ── Right Column: Cash App Pay Button, Remember Toggle, Desktop QR, Security Badges ── */}
          <div className="md:col-span-6">
            <div className="h-full rounded-xl bg-[#f5f7fc] p-5 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3.5">
                {verifyingReturn && (
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[12.5px] font-medium text-center">
                    Confirming Cash App Pay settlement...
                  </div>
                )}

                {errorBanner && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[12px] leading-snug break-words">
                    {errorBanner}
                  </div>
                )}

                {/* Black Cash App Pay Button */}
                <button
                  type="button"
                  disabled={isButtonBusy || verifyingReturn}
                  onClick={handleCashAppPayClick}
                  className="w-full h-12 sm:h-[52px] rounded-lg bg-[#1d1e20] hover:bg-[#111214] active:scale-[0.99] text-white font-bold text-[15.5px] flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  <CashAppMark />
                  <span>
                    {isButtonBusy ? "Connecting to Cash App..." : "Cash App Pay"}
                  </span>
                </button>

                {/* Remember Cash App Account Toggle */}
                <button
                  type="button"
                  onClick={() => setRememberAccount((v) => !v)}
                  className="inline-flex items-center gap-2 text-left cursor-pointer group"
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                      rememberAccount
                        ? "bg-[#00c244] text-white"
                        : "border border-slate-300 bg-white text-transparent"
                    }`}
                  >
                    <svg viewBox="0 0 16 16" className="w-2.5 h-2.5 fill-current">
                      <path d="M6.4 11.2L3.2 8l1.1-1.1 2.1 2.1 5.3-5.3L12.8 4.8z" />
                    </svg>
                  </span>
                  <span className="text-[12.5px] text-slate-500 group-hover:text-slate-800 transition-colors">
                    Remember Cash App account
                  </span>
                </button>

                {/* Desktop QR Code Box (Automatically Shown on Desktop, Auto-Refreshes every 10s) */}
                {isClientHydrated && !isMobile && (
                  <div className="mt-2 rounded-xl bg-white border border-slate-200/90 p-4 text-center space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#00d64f] animate-pulse" />
                        <span>Scan with Cash App</span>
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {qrRefreshing
                          ? "Refreshing..."
                          : `Refreshes in ${qrCountdown}s`}
                      </span>
                    </div>

                    {qrSession?.qrImageUrl && !qrImageError ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="p-2 rounded-lg border-2 border-[#00d64f]/30 bg-white inline-block">
                          <Image
                            key={`${qrSrcMode}-${qrSession.qrImageUrl}`}
                            src={
                              qrSrcMode === "proxy"
                                ? `/api/pay/qr?src=${encodeURIComponent(qrSession.qrImageUrl)}`
                                : qrSession.qrImageUrl
                            }
                            alt="Cash App Pay QR Code"
                            width={168}
                            height={168}
                            unoptimized
                            onError={() => {
                              if (qrSrcMode === "direct") {
                                setQrSrcMode("proxy");
                              } else {
                                setQrImageError(true);
                                qrBlockedByErrorRef.current = true;
                                setErrorBanner(
                                  "Cash App QR is unavailable from your region or network (Cash App Pay requires a US/UK region or network without strict image blocking)."
                                );
                              }
                            }}
                            className="w-[168px] h-[168px] object-contain"
                          />
                        </div>
                      </div>
                    ) : errorBanner ? (
                      <div className="h-[140px] flex flex-col items-center justify-center text-slate-500 text-[12px] gap-2.5 px-3">
                        <span>Cash App QR unavailable</span>
                        <button
                          type="button"
                          onClick={() => {
                            qrBlockedByErrorRef.current = false;
                            setQrSrcMode("direct");
                            setQrImageError(false);
                            setErrorBanner("");
                            void refreshDesktopQr();
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[12px] cursor-pointer transition-colors"
                        >
                          Retry QR
                        </button>
                      </div>
                    ) : (
                      <div className="h-[180px] flex flex-col items-center justify-center text-slate-400 text-[12px] gap-2">
                        <div className="w-6 h-6 border-2 border-slate-300 border-t-[#00d64f] rounded-full animate-spin" />
                        <span>Generating secure Cash App QR...</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Security Badges */}
              <div className="pt-2 flex items-center justify-center gap-5 flex-wrap">
                <div className="inline-flex items-center gap-1.5 text-[#3b66f5] font-bold text-[12.5px]">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                    <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm1 10.5h2.5L11 18v-4.5H8.5L13 6v6.5z" />
                  </svg>
                  <span>Secure and Fast</span>
                </div>

                <div className="inline-flex items-center gap-1 text-[#0d7b6c] font-extrabold text-[12px] tracking-tight">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2.4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span>PCI DSS</span>
                  <span className="text-[8px] uppercase font-bold leading-none ml-0.5 border border-[#0d7b6c]/30 px-1 py-0.5 rounded">
                    Compliant
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
