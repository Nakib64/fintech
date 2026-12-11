import type { Metadata } from "next";
import { Suspense } from "react";
import CashAppCheckout from "../components/pay/CashAppCheckout";

export const metadata: Metadata = {
  title: "Cash App Pay Express Checkout | ASHIVOX LLC",
  description:
    "Secure Cash App Pay instant settlement for ASHIVOX LLC.",
};

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-slate-500">
            <div className="w-8 h-8 border-2 border-slate-300 border-t-[#00d64f] rounded-full animate-spin" />
            <span className="text-[13.5px] font-medium">
              Loading Cash App Pay checkout...
            </span>
          </div>
        </div>
      }
    >
      <CashAppCheckout />
    </Suspense>
  );
}
