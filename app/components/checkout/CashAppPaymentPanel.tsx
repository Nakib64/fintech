"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import { Plan } from "../../lib/plans";
import {
  CashappQrSession,
  createAndConfirmCashappSession,
  toCustomerErrorMessage,
} from "../../lib/cashappClient";

interface CashAppPaymentPanelProps {
  selectedPlan: Plan;
  fullName: string;
  email: string;
  company?: string;
  country: string;
  address?: string;
  initialSession: CashappQrSession;
  rememberAccount: boolean;
  onRememberAccountChange: (val: boolean) => void;
  onBack: () => void;
  onSettled: (paymentIntentId: string) => void;
}

const QR_REFRESH_SECONDS = 10;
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

export function CashAppMark() {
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

export default function CashAppPaymentPanel({
  selectedPlan,
  fullName,
  email,
  company,
  country,
  address,
  initialSession,
  rememberAccount,
  onRememberAccountChange,
  onBack,
  onSettled,
}: CashAppPaymentPanelProps) {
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

  const [qrSession, setQrSession] = useState<CashappQrSession>(initialSession);
  const [qrCountdown, setQrCountdown] = useState<number>(QR_REFRESH_SECONDS);
  const [qrRefreshing, setQrRefreshing] = useState(false);
  const [qrSrcMode, setQrSrcMode] = useState<"direct" | "proxy">("direct");
  const [qrImageError, setQrImageError] = useState(false);
  const [isButtonBusy, setIsButtonBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");

  const activePiRef = useRef<string>(initialSession.paymentIntentId);
  const isFetchingQrRef = useRef(false);
  const qrBlockedByErrorRef = useRef(false);
  const remainingRef = useRef<number>(QR_REFRESH_SECONDS);
  const settledTriggeredRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const triggerSettled = useCallback(
    (paymentIntentId: string) => {
      if (settledTriggeredRef.current) return;
      settledTriggeredRef.current = true;
      onSettled(paymentIntentId);
    },
    [onSettled]
  );

  const buildReturnUrl = useCallback(() => {
    if (typeof window === "undefined") {
      return "https://www.ashivox.net/checkout/success";
    }
    return `${window.location.origin}/checkout/success`;
  }, []);

  const refreshDesktopQr = useCallback(async () => {
    if (
      isFetchingQrRef.current ||
      qrBlockedByErrorRef.current ||
      settledTriggeredRef.current
    ) {
      return;
    }

    isFetchingQrRef.current = true;
    setQrRefreshing(true);

    try {
      const outcome = await createAndConfirmCashappSession({
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        planPrice: selectedPlan.price,
        orderNo: initialSession.orderNo,
        fullName,
        email,
        company,
        country,
        address,
        rememberAccount,
        previousPaymentIntentId: activePiRef.current,
        publishableKeyFallback: initialSession.publishableKey,
        returnUrl: buildReturnUrl(),
      });

      if (!mountedRef.current) return;

      if (outcome.settled) {
        triggerSettled(outcome.paymentIntentId);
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
          toCustomerErrorMessage(err, "Could not refresh Cash App Pay QR code.")
        );
      }
    } finally {
      isFetchingQrRef.current = false;
      if (mountedRef.current) {
        setQrRefreshing(false);
      }
    }
  }, [
    selectedPlan,
    initialSession.orderNo,
    initialSession.publishableKey,
    fullName,
    email,
    company,
    country,
    address,
    rememberAccount,
    buildReturnUrl,
    triggerSettled,
  ]);

  // 10-second QR auto-refresh ticker on desktop
  useEffect(() => {
    if (!isClientHydrated || isMobile || settledTriggeredRef.current) return;

    qrBlockedByErrorRef.current = false;
    remainingRef.current = QR_REFRESH_SECONDS;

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

    return () => clearInterval(tick);
  }, [isClientHydrated, isMobile, refreshDesktopQr]);

  // Poll active PaymentIntent every 2.5s to detect phone scan approval immediately
  useEffect(() => {
    if (!qrSession.paymentIntentId || settledTriggeredRef.current) return;

    const piId = qrSession.paymentIntentId;
    const poller = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/pay?payment_intent=${encodeURIComponent(piId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === "succeeded" && mountedRef.current) {
          triggerSettled(data.paymentIntentId || piId);
        }
      } catch {
        // Retry silently on next poll interval
      }
    }, 2500);

    return () => clearInterval(poller);
  }, [qrSession.paymentIntentId, triggerSettled]);

  const handleMobileButtonClick = async () => {
    setErrorBanner("");
    setIsButtonBusy(true);

    try {
      if (!isMobile && qrSession.mobileAuthUrl) {
        window.open(qrSession.mobileAuthUrl, "_blank", "noopener,noreferrer");
        setIsButtonBusy(false);
        return;
      }

      if (isMobile && qrSession.mobileAuthUrl) {
        window.location.href = qrSession.mobileAuthUrl;
        return;
      }

      const outcome = await createAndConfirmCashappSession({
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        planPrice: selectedPlan.price,
        orderNo: initialSession.orderNo,
        fullName,
        email,
        company,
        country,
        address,
        rememberAccount,
        previousPaymentIntentId: activePiRef.current,
        publishableKeyFallback: initialSession.publishableKey,
        returnUrl: buildReturnUrl(),
      });

      if (outcome.settled) {
        triggerSettled(outcome.paymentIntentId);
        return;
      }

      activePiRef.current = outcome.session.paymentIntentId;
      setQrSession(outcome.session);

      if (outcome.session.mobileAuthUrl) {
        window.location.href = outcome.session.mobileAuthUrl;
        return;
      }

      throw new Error("Unable to open Cash App authorization right now.");
    } catch (err) {
      if (mountedRef.current) {
        setErrorBanner(
          toCustomerErrorMessage(err, "Unable to connect to Cash App Pay.")
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsButtonBusy(false);
      }
    }
  };

  return (
    <div className="bg-surface-container-lowest rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-md border-2 border-primary/30 space-y-5 w-full max-w-full overflow-hidden animate-fade-in">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-outline-variant/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <CashAppMark />
          <div className="min-w-0">
            <span className="text-[14px] sm:text-[15px] font-bold text-on-surface block leading-tight">
              Complete with Cash App Pay
            </span>
            <span className="text-[11px] text-outline block truncate">
              Order Ref: <strong>{qrSession.orderNo}</strong> &bull; {email}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-[12px] font-semibold text-on-surface-variant hover:text-primary transition-colors self-start sm:self-auto cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[16px]">
            arrow_back
          </span>
          <span>Edit Order Details</span>
        </button>
      </div>

      {/* Package & Total Strip */}
      <div className="rounded-xl bg-[#ebf1ff] p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#3b66f5] block">
            Selected Package
          </span>
          <span className="text-[14px] sm:text-[15px] font-bold text-slate-900 block truncate">
            {selectedPlan.name} ({selectedPlan.delivery})
          </span>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[18px] sm:text-[22px] font-black text-[#3b66f5] tabular-nums">
            {selectedPlan.price}
          </span>
          <span className="text-[11px] font-bold text-[#3b66f5] block">
            USD
          </span>
        </div>
      </div>

      {errorBanner && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[12.5px] leading-snug break-words">
          {errorBanner}
        </div>
      )}

      {/* Desktop Auto-Refreshing QR Scanner Box */}
      {isClientHydrated && !isMobile && (
        <div className="rounded-xl bg-[#f5f7fc] border border-slate-200/90 p-5 text-center space-y-3">
          <div className="flex items-center justify-between text-[11.5px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#00d64f] animate-pulse" />
              <span>Scan with Cash App on your phone</span>
            </span>
            <span className="text-slate-400 tabular-nums">
              {qrRefreshing ? "Refreshing..." : `Refreshes in ${qrCountdown}s`}
            </span>
          </div>

          {qrSession.qrImageUrl && !qrImageError ? (
            <div className="flex flex-col items-center gap-2.5">
              <div className="p-2.5 rounded-xl border-2 border-[#00d64f]/35 bg-white inline-block shadow-xs">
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
                Waiting for Cash App approval &bull; updates automatically
              </p>
            </div>
          ) : (
            <div className="h-[160px] flex flex-col items-center justify-center text-slate-500 text-[12px] gap-2.5 px-3">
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
                className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[12px] cursor-pointer transition-colors"
              >
                Retry QR
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile / Direct Cash App Button + Remember Account */}
      <div className="space-y-3">
        <button
          type="button"
          disabled={isButtonBusy}
          onClick={handleMobileButtonClick}
          className="w-full h-12 sm:h-[52px] rounded-xl bg-[#1d1e20] hover:bg-[#111214] active:scale-[0.99] text-white font-bold text-[15px] flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
        >
          <CashAppMark />
          <span>
            {isButtonBusy
              ? "Opening Cash App..."
              : isMobile
              ? `Open Cash App & Pay ${selectedPlan.price}`
              : `Open Cash App Pay (${selectedPlan.price})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onRememberAccountChange(!rememberAccount)}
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
            Remember Cash App account for faster future checkout
          </span>
        </button>
      </div>
    </div>
  );
}
