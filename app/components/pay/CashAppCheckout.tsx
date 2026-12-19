"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { preconnect } from "react-dom";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CashappQrSession,
  createAndConfirmCashappSession,
  getStripeJsClient,
  toCustomerErrorMessage,
} from "../../lib/cashappClient";
import { CashAppMark } from "../checkout/CashAppPaymentPanel";
import PayLoadingScreen from "./PayLoadingScreen";

const QR_REFRESH_SECONDS = 10;
const QR_PROXY_STORAGE_KEY = "cashapp_qr_via_proxy";
const MOBILE_MEDIA_QUERY = "(max-width: 767px)";
const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;

function subscribeViewport(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia(MOBILE_MEDIA_QUERY).matches ||
    MOBILE_UA_REGEX.test(window.navigator.userAgent || "")
  );
}

function preloadQrImage(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new window.Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 3000);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = src;
  });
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

export interface CashAppCheckoutProps {
  initialPublishableKey?: string | null;
}

export default function CashAppCheckout({
  initialPublishableKey = null,
}: CashAppCheckoutProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawAmount = searchParams.get("amount");
  const rawName = searchParams.get("name")?.trim() || "";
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
    initialPublishableKey?.trim() ||
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ||
      null
  );
  // Express guest checkout skips customer creation / on_session mandate calls for faster QR generation
  const rememberAccount = false;
  const [isButtonBusy, setIsButtonBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string>("");
  const [fallbackMobileUrl, setFallbackMobileUrl] = useState<string | null>(null);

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
  const hasQrRef = useRef(false);
  const isFetchingQrRef = useRef(false);
  const mobileRedirectedRef = useRef(false);
  const qrBlockedByErrorRef = useRef(false);
  const remainingRef = useRef<number>(QR_REFRESH_SECONDS);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Warm connections to Stripe.js and QR CDNs immediately, and fetch key only if absent
  useEffect(() => {
    preconnect("https://js.stripe.com", { crossOrigin: "anonymous" });
    preconnect("https://api.stripe.com", { crossOrigin: "anonymous" });
    preconnect("https://api.cash.app", { crossOrigin: "anonymous" });
    preconnect("https://qr.stripe.com", { crossOrigin: "anonymous" });

    if (publishableKey) {
      void getStripeJsClient(publishableKey);
      return;
    }

    let active = true;
    fetch("/api/pay")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.publishableKey) {
          setPublishableKey(data.publishableKey);
          void getStripeJsClient(data.publishableKey);
        }
      })
      .catch(() => {
        // Ignore network errors on config fetch
      });
    return () => {
      active = false;
    };
  }, [publishableKey]);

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
      const outcome = await createAndConfirmCashappSession({
        amountUsd: numericAmount,
        fullName: rawName || undefined,
        orderNo: displayOrderNo,
        rememberAccount,
        previousPaymentIntentId: previousPiId,
        publishableKeyFallback: publishableKey,
        returnUrl: getBuildReturnUrl(),
      });
      if (!outcome.settled && outcome.session.publishableKey && !publishableKey) {
        setPublishableKey(outcome.session.publishableKey);
      }
      return outcome;
    },
    [
      numericAmount,
      rawName,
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

      const preferProxy =
        typeof window !== "undefined" &&
        window.sessionStorage.getItem(QR_PROXY_STORAGE_KEY) === "1";

      let nextMode: "direct" | "proxy" = preferProxy ? "proxy" : "direct";

      // On subsequent 10s refreshes, decode the replacement QR image before swapping to prevent flicker
      if (hasQrRef.current && outcome.session.qrImageUrl) {
        const directUrl = outcome.session.qrImageUrl;
        const proxyUrl = `/api/pay/qr?src=${encodeURIComponent(directUrl)}`;
        if (nextMode === "direct") {
          const directLoaded = await preloadQrImage(directUrl);
          if (!directLoaded) {
            const proxyLoaded = await preloadQrImage(proxyUrl);
            if (proxyLoaded) {
              nextMode = "proxy";
              if (typeof window !== "undefined") {
                window.sessionStorage.setItem(QR_PROXY_STORAGE_KEY, "1");
              }
            }
          }
        } else {
          await preloadQrImage(proxyUrl);
        }
        if (!mountedRef.current) return;
      }

      hasQrRef.current = true;
      setQrSrcMode(nextMode);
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

  // On Mobile: immediately open Cash App directly without requiring another button click
  useEffect(() => {
    if (
      !isClientHydrated ||
      !isMobile ||
      paymentSuccess ||
      returnedPaymentIntent ||
      mobileRedirectedRef.current
    ) {
      return;
    }

    mobileRedirectedRef.current = true;
    let active = true;

    const launchMobileCashApp = async () => {
      setIsButtonBusy(true);
      setErrorBanner("");
      try {
        const outcome = await initializeCashAppIntent(activePiRef.current);
        if (!active || !mountedRef.current) return;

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
          const authUrl = outcome.session.mobileAuthUrl;
          setTimeout(() => {
            if (mountedRef.current) {
              setFallbackMobileUrl(authUrl);
            }
          }, 3500);
          window.location.href = authUrl;
          return;
        }

        throw new Error("Unable to launch Cash App right now. Please try again.");
      } catch (err) {
        if (active && mountedRef.current) {
          setIsButtonBusy(false);
          setErrorBanner(
            toCustomerErrorMessage(err, "Unable to connect to Cash App.")
          );
        }
      }
    };

    const kickoff = setTimeout(() => {
      void launchMobileCashApp();
    }, 0);

    return () => {
      active = false;
      clearTimeout(kickoff);
    };
  }, [
    isClientHydrated,
    isMobile,
    paymentSuccess,
    returnedPaymentIntent,
    initializeCashAppIntent,
  ]);

  // Mobile fallback retry handler (only used if redirect fails/is declined)
  const handleMobileRetry = async () => {
    setErrorBanner("");
    setIsButtonBusy(true);

    try {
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
              <strong className="text-slate-900">USD {paidDollars}</strong> has been paid via Cash App Pay.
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

  // ── Full-screen Loader during SSR / Device Detection / Mobile App Launch ──
  // Guarantees mobile phones never see a flash of the desktop checkout page.
  if (
    !paymentSuccess &&
    !errorBanner &&
    (!isClientHydrated || isMobile || verifyingReturn)
  ) {
    const loaderTitle = verifyingReturn
      ? "Confirming Payment..."
      : isClientHydrated && isMobile
      ? "Opening Cash App..."
      : "Connecting to Cash App...";

    const loaderSubtitle = verifyingReturn
      ? "Verifying your Cash App Pay authorization."
      : isClientHydrated && isMobile
      ? `Redirecting directly to Cash App to approve USD ${formattedAmount}.`
      : "Detecting your device and securing your payment session.";

    return (
      <PayLoadingScreen
        amount={formattedAmount}
        title={loaderTitle}
        subtitle={loaderSubtitle}
        actionSlot={
          fallbackMobileUrl && isMobile && !verifyingReturn ? (
            <button
              type="button"
              onClick={() => {
                window.location.href = fallbackMobileUrl;
              }}
              className="w-full h-11 rounded-xl bg-[#00d632] hover:bg-[#00c42d] active:scale-[0.99] text-[#052e16] font-bold text-[14px] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_6px_20px_rgba(0,214,50,0.3)]"
            >
              <span>Open Cash App</span>
            </button>
          ) : null
        }
      />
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
                  Payment Amount
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[16px] sm:text-[18px] font-extrabold text-[#3b66f5]">
                    USD
                  </span>
                  <span className="text-[34px] sm:text-[40px] font-extrabold text-[#3b66f5] tracking-tight tabular-nums leading-none">
                    {formattedAmount}
                  </span>
                </div>
                {rawName && (
                  <p className="text-[12.5px] font-medium text-slate-600 pt-1">
                    Payer: <strong className="text-slate-800">{rawName}</strong>
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11.5px] text-slate-400">
              <span>Secure Checkout</span>
              <span>Cash App Pay</span>
            </div>
          </div>

          {/* ── Right Column: Mobile Direct App Redirect OR Desktop QR Scanner (No Open-App Button on Desktop) ── */}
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

                {/* Mobile View: Automatic Cash App App Launch (+ fallback button only if needed) */}
                {isClientHydrated && isMobile && !verifyingReturn && (
                  <div className="rounded-xl bg-white border border-slate-200/90 p-5 text-center space-y-4 shadow-xs">
                    {!errorBanner ? (
                      <div className="py-4 flex flex-col items-center justify-center gap-3">
                        <div className="w-8 h-8 border-2 border-slate-300 border-t-[#00d64f] rounded-full animate-spin" />
                        <div className="space-y-1">
                          <p className="text-[14px] font-bold text-slate-900">
                            Opening Cash App...
                          </p>
                          <p className="text-[12px] text-slate-500">
                            You will be redirected to approve USD {formattedAmount}.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isButtonBusy}
                        onClick={handleMobileRetry}
                        className="w-full h-12 rounded-lg bg-[#1d1e20] hover:bg-[#111214] active:scale-[0.99] text-white font-bold text-[15px] flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                      >
                        <CashAppMark />
                        <span>
                          {isButtonBusy ? "Connecting to Cash App..." : "Try Cash App Again"}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* Desktop QR Code Scanner (No Open-App Button Shown on Desktop, Auto-Refreshes every 10s) */}
                {isClientHydrated && !isMobile && (
                  <div className="rounded-xl bg-white border border-slate-200/90 p-4 text-center space-y-2.5 shadow-xs">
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
                            width={184}
                            height={184}
                            unoptimized
                            onError={() => {
                              if (qrSrcMode === "direct") {
                                if (typeof window !== "undefined") {
                                  window.sessionStorage.setItem(QR_PROXY_STORAGE_KEY, "1");
                                }
                                setQrSrcMode("proxy");
                              } else {
                                setQrImageError(true);
                                qrBlockedByErrorRef.current = true;
                                setErrorBanner(
                                  "Cash App QR is unavailable from your region or network (Cash App Pay requires a US/UK region or network without strict image blocking)."
                                );
                              }
                            }}
                            className="w-[184px] h-[184px] object-contain"
                          />
                        </div>
                        <p className="text-[11.5px] text-slate-500">
                          Open Cash App on your phone and scan to approve USD {formattedAmount}.
                        </p>
                      </div>
                    ) : errorBanner ? (
                      <div className="h-[160px] flex flex-col items-center justify-center text-slate-500 text-[12px] gap-2.5 px-3">
                        <span>Cash App QR unavailable</span>
                        <button
                          type="button"
                          onClick={() => {
                            qrBlockedByErrorRef.current = false;
                            hasQrRef.current = false;
                            if (typeof window !== "undefined") {
                              window.sessionStorage.removeItem(QR_PROXY_STORAGE_KEY);
                            }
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
                      <div className="h-[200px] flex flex-col items-center justify-center text-slate-400 text-[12px] gap-2">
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
