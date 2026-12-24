import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import BankCheckout from "../components/bank/BankCheckout";
import BankLoadingScreen from "../components/bank/BankLoadingScreen";
import { isBankIpAllowed } from "../lib/geo";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.ashivox.net"),
  title: {
    absolute: "Pay via bank",
  },
  description: "Secure instant payment via Pay by Bank.",
  icons: {
    icon: [{ url: "/bank-icon.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/bank-icon.png", sizes: "192x192", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "Pay via bank",
    title: "Pay via bank",
    description: "Secure instant payment via Pay by Bank.",
    images: [
      {
        url: "/bank-logo.png",
        width: 1024,
        height: 1024,
        alt: "Pay via bank",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Pay via bank",
    description: "Secure instant payment via Pay by Bank.",
    images: ["/bank-logo.png"],
  },
};

async function BankContent() {
  await connection();
  const reqHeaders = await headers();
  const geo = isBankIpAllowed(reqHeaders);

  if (!geo.allowed) {
    return (
      <main
        className="min-h-screen w-full bg-[#f8fafc] text-slate-900 flex items-center justify-center p-6"
        role="alert"
      >
        <div className="w-full max-w-[400px] bg-white border border-slate-200 rounded-[22px] px-7 py-9 text-center shadow-[0_20px_50px_rgba(15,23,42,0.06)]">
          <div className="inline-flex items-center px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11.5px] font-bold uppercase tracking-wider mb-4">
            UK &amp; Finland Only
          </div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900 mb-2.5">
            Unavailable in Your Region
          </h1>
          <p className="text-[14px] leading-relaxed text-slate-600">
            Pay by Bank is only available to visitors connecting from the United
            Kingdom or Finland. Please disable any VPN or proxy and connect from
            a supported region to continue.
          </p>
        </div>
      </main>
    );
  }

  const env = process.env;
  const initialPublishableKey =
    env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]?.trim() ||
    env["STRIPE_PUBLISHABLE_KEY"]?.trim() ||
    null;

  return <BankCheckout initialPublishableKey={initialPublishableKey} />;
}

export default function BankPage() {
  return (
    <Suspense fallback={<BankLoadingScreen />}>
      <BankContent />
    </Suspense>
  );
}
