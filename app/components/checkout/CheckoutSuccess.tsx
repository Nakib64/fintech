"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plan } from "../../lib/plans";
import { StripeLogo } from "../PaymentLogos";
import { CashAppMark } from "./CashAppPaymentPanel";

interface ConfirmedReceipt {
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
  amountTotalFormatted: string;
  currency: string;
  plan: Plan;
  createdAtIso: string;
}

export default function CheckoutSuccess() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id") || "";
  const paymentIntentId = searchParams.get("payment_intent") || "";
  const redirectStatus = searchParams.get("redirect_status") || "";
  const verificationKey = sessionId || paymentIntentId;

  const [receipt, setReceipt] = useState<ConfirmedReceipt | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const verifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!verificationKey || verifiedRef.current === verificationKey) return;
    verifiedRef.current = verificationKey;

    let active = true;
    let settled = false;

    fetch("/api/checkout/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        sessionId ? { sessionId } : { paymentIntentId }
      ),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(
            data.error || "Unable to verify payment confirmation."
          );
        }
        settled = true;
        if (active) {
          if (
            redirectStatus === "failed" ||
            data.paymentStatus === "requires_payment_method" ||
            data.paymentStatus === "canceled"
          ) {
            setErrorMessage(
              "Cash App authorization was cancelled or declined. Return to checkout to try again."
            );
          } else {
            setReceipt(data);
          }
        }
      })
      .catch((err) => {
        console.error("Order verification failed:", err);
        settled = true;
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Failed to verify payment status."
          );
        }
      });

    return () => {
      active = false;
      if (!settled) {
        verifiedRef.current = null;
      }
    };
  }, [verificationKey, sessionId, paymentIntentId, redirectStatus]);

  const effectiveError = !verificationKey
    ? "Missing payment verification reference."
    : errorMessage;
  const status: "verifying" | "paid" | "pending" | "error" = effectiveError
    ? "error"
    : !receipt
    ? "verifying"
    : receipt.isPaid
    ? "paid"
    : "pending";

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  if (status === "verifying") {
    return (
      <div className="w-full max-w-[680px] mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 text-primary">
          <span className="material-symbols-outlined animate-spin text-[34px]">
            progress_activity
          </span>
        </div>
        <h1 className="text-[22px] sm:text-[26px] font-extrabold text-on-surface">
          Confirming Your Payment...
        </h1>
        <p className="text-[14px] text-on-surface-variant max-w-md mx-auto">
          Please wait a moment while we verify settlement and issue your official ASHIVOX LLC order receipt.
        </p>
      </div>
    );
  }

  if (status === "error" || !receipt) {
    return (
      <div className="w-full max-w-[640px] mx-auto px-4 sm:px-6 py-16">
        <div className="bg-surface-container-lowest rounded-xl sm:rounded-2xl border border-red-200/80 shadow-md p-6 sm:p-8 text-center space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-red-50 text-red-600 border border-red-200">
            <span className="material-symbols-outlined text-[30px]">
              error_outline
            </span>
          </div>
          <h1 className="text-[22px] sm:text-[26px] font-extrabold text-on-surface">
            Unable to Verify Order Session
          </h1>
          <p className="text-[13.5px] sm:text-[14.5px] text-on-surface-variant max-w-md mx-auto break-words">
            {effectiveError ||
              "We could not locate a verified Stripe payment session for this URL."}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/checkout"
              className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-gradient-to-r from-primary to-[#b060ff] text-white text-[14px] font-bold text-center"
            >
              Return to Checkout
            </Link>
            <Link
              href="/contact"
              className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-surface-container-low text-on-surface text-[14px] font-bold text-center border border-outline-variant/30"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const formattedDate = new Date(receipt.createdAtIso).toLocaleDateString(
    "en-US",
    {
      year: "numeric",
      month: "long",
      day: "numeric",
    }
  );

  return (
    <div className="w-full max-w-[860px] mx-auto px-4 sm:px-6 py-10 md:py-16">
      {/* ── Top Header & Verification Status ── */}
      <div className="text-center space-y-4 mb-8 sm:mb-10 animate-fade-in">
        {receipt.isPaid ? (
          <>
            <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 text-emerald-500 shadow-[0_0_30px_rgba(16,185,129,0.2)] mb-2">
              <span className="material-symbols-outlined text-[36px] sm:text-[44px]">
                check_circle
              </span>
            </div>

            <div className="inline-block px-3.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] sm:text-[12px] font-bold uppercase tracking-wider">
              Payment Confirmed &amp; Package Activated
            </div>
          </>
        ) : (
          <>
            <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-amber-500/10 border-2 border-amber-500/30 text-amber-600 mb-2">
              <span className="material-symbols-outlined text-[36px] sm:text-[44px]">
                schedule
              </span>
            </div>

            <div className="inline-block px-3.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] sm:text-[12px] font-bold uppercase tracking-wider">
              Payment Settlement Processing
            </div>
          </>
        )}

        <h1 className="text-[28px] sm:text-[38px] md:text-[44px] font-extrabold tracking-tight text-on-surface leading-tight">
          Thank You, {receipt.customerName}!
        </h1>

        <p className="text-[14px] sm:text-[16px] text-on-surface-variant max-w-xl mx-auto leading-relaxed break-words">
          {receipt.isPaid ? (
            <>
              Your order has been settled via{" "}
              <strong className="text-on-surface">
                {receipt.paymentMethodLabel || "Stripe Checkout"}
              </strong>. We
              have dispatched your official payment receipt and onboarding
              instructions to{" "}
              <strong className="text-primary underline">
                {receipt.customerEmail || "your email"}
              </strong>
              .
            </>
          ) : (
            <>
              Your payment is currently clearing through banking rails. We will
              automatically send your confirmation receipt to{" "}
              <strong className="text-primary underline">
                {receipt.customerEmail || "your email"}
              </strong>{" "}
              as soon as settlement completes.
            </>
          )}
        </p>
      </div>

      {/* ── Order Summary & Official Receipt Card ── */}
      <div className="bg-surface-container-lowest rounded-xl sm:rounded-2xl border border-outline-variant/30 shadow-[0_16px_40px_-8px_rgba(27,11,56,0.08)] p-4 sm:p-8 space-y-6">
        {/* Receipt Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-outline-variant/20">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-outline">
              Commercial Order Reference
            </span>
            <div className="text-[20px] sm:text-[24px] font-black text-on-surface tracking-tight">
              {receipt.orderId}
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <button
              onClick={handlePrint}
              type="button"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-outline-variant/30 hover:border-primary/40 text-[12px] sm:text-[13px] font-bold text-on-surface hover:text-primary transition-colors cursor-pointer bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-[16px]">
                print
              </span>
              <span>Print Receipt</span>
            </button>
            <div
              className={`px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider ${
                receipt.isPaid
                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600"
                  : "bg-amber-500/10 border-amber-500/20 text-amber-700"
              }`}
            >
              {receipt.isPaid ? "Paid • Settled" : "Processing"}
            </div>
          </div>
        </div>

        {/* Breakdown Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13.5px]">
          <div className="p-4 rounded-lg sm:rounded-xl bg-surface-container-low/60 border border-outline-variant/20 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-outline block">
              Purchased Package
            </span>
            <span className="font-extrabold text-[16px] text-on-surface block">
              {receipt.plan.name}
            </span>
            <span className="text-[12px] text-on-surface-variant block">
              {receipt.plan.desc}
            </span>
          </div>

          <div className="p-4 rounded-lg sm:rounded-xl bg-surface-container-low/60 border border-outline-variant/20 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-outline block">
              Amount Paid ({receipt.currency})
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="font-black text-[22px] text-primary">
                {receipt.amountTotalFormatted}
              </span>
              <span className="text-[12px] text-on-surface-variant font-medium">
                {receipt.currency === "USD" ? `${receipt.currency} ` : ""}
                {receipt.plan.cycle}
              </span>
            </div>
            <span className="text-[11px] text-emerald-600 font-semibold block">
              {receipt.isPaid
                ? "Encrypted Settlement Confirmed"
                : "Awaiting Settlement"}
            </span>
          </div>

          <div className="p-4 rounded-lg sm:rounded-xl bg-surface-container-low/60 border border-outline-variant/20 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-outline block">
              Payment Rail
            </span>
            <div className="flex items-center gap-2 pt-0.5">
              {receipt.paymentMethodLabel === "Cash App Pay" ? (
                <>
                  <CashAppMark />
                  <span className="text-on-surface font-semibold text-[13px]">
                    Cash App Pay
                  </span>
                </>
              ) : (
                <>
                  <StripeLogo className="h-4 w-auto" />
                  <span className="text-on-surface font-semibold text-[13px]">
                    {receipt.paymentMethodLabel || "Secure Checkout"}
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] text-outline block">
              Encrypted Tokenized Settlement
            </span>
          </div>

          <div className="p-4 rounded-lg sm:rounded-xl bg-surface-container-low/60 border border-outline-variant/20 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-outline block">
              Date &amp; Destination
            </span>
            <span className="font-semibold text-on-surface block">
              {formattedDate}
            </span>
            <span className="text-[12px] text-on-surface-variant block break-words">
              {receipt.customerEmail} ({receipt.country})
            </span>
          </div>
        </div>

        {/* ── Package Deliverables Included ── */}
        <div className="pt-2">
          <h2 className="text-[14px] font-bold uppercase tracking-wider text-on-surface mb-3 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[18px]">
              inventory_2
            </span>
            <span>Included in Your Production Plan</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {receipt.plan.features.map((feat, i) => (
              <div
                key={i}
                className="flex items-start gap-2 p-2.5 rounded-lg bg-surface-container-low/40 border border-outline-variant/20 text-[12.5px] text-on-surface-variant"
              >
                <span className="material-symbols-outlined text-primary text-[16px] shrink-0 mt-0.5">
                  check_circle
                </span>
                <span className="font-medium text-on-surface">{feat}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Onboarding Next Steps Timeline ── */}
        <div className="pt-4 border-t border-outline-variant/20">
          <h2 className="text-[14px] font-bold uppercase tracking-wider text-on-surface mb-4 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[18px]">
              rocket_launch
            </span>
            <span>Production Onboarding: Next Steps</span>
          </h2>

          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20">
              <div className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-[12px] font-bold shrink-0">
                1
              </div>
              <div className="text-[13px] leading-relaxed">
                <span className="font-bold text-on-surface block">
                  Check Your Email for Confirmation
                </span>
                <span className="text-on-surface-variant break-words">
                  We sent an official confirmation receipt and deliverables checklist to{" "}
                  <strong>{receipt.customerEmail || "your email"}</strong>.
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20">
              <div className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-[12px] font-bold shrink-0">
                2
              </div>
              <div className="text-[13px] leading-relaxed">
                <span className="font-bold text-on-surface block">
                  Private Workspace Intake (Within 2–4 Hours)
                </span>
                <span className="text-on-surface-variant">
                  Your designated ASHIVOX producer will email you a private Google Drive and Frame.io upload folder to collect your raw files, brand guidelines, and creative brief.
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/20">
              <div className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-[12px] font-bold shrink-0">
                3
              </div>
              <div className="text-[13px] leading-relaxed">
                <span className="font-bold text-on-surface block">
                  Project Kickoff &amp; First Draft ({receipt.plan.delivery})
                </span>
                <span className="text-on-surface-variant">
                  Production begins immediately upon brief submission. Your deliverable draft will arrive within{" "}
                  <strong>{receipt.plan.delivery}</strong> with included revision rounds.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Entity & Support Banner ── */}
        <div className="p-4 rounded-xl bg-surface-container-low text-[12px] text-on-surface-variant flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border border-outline-variant/20 break-words">
          <div>
            <strong className="text-on-surface">
              Contracting Entity: ASHIVOX LLC
            </strong>{" "}
            (New Mexico ID: 0008132694)
            <br />
            1209 Mountain Road PL NE, Ste R, Albuquerque, NM 87110, USA
          </div>
          <div className="text-left sm:text-right shrink-0">
            Direct Support:{" "}
            <a
              href="mailto:support@ashivox.net"
              className="text-primary font-bold underline"
            >
              support@ashivox.net
            </a>
            <br />
            Tel: +1 (505) 528-9302
          </div>
        </div>

        {/* ── Action Buttons ── */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface text-[14px] font-bold text-center border border-outline-variant/30 transition-colors flex items-center justify-center"
          >
            Return to Homepage
          </Link>
          <Link
            href="/contact"
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-full bg-gradient-to-r from-primary to-[#b060ff] hover:from-[#8b24e6] hover:to-[#a44cf8] text-white text-[14px] font-bold text-center shadow-md transition-all flex items-center justify-center"
          >
            Submit Creative Brief Now
          </Link>
        </div>
      </div>
    </div>
  );
}
