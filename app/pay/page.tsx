import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import CashAppCheckout from "../components/pay/CashAppCheckout";
import PayLoadingScreen from "../components/pay/PayLoadingScreen";
import { isUsIpAllowed } from "../lib/geo";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.ashivox.net"),
  title: {
    absolute: "Cash App Pay",
  },
  description: "Secure payment checkout via Cash App Pay.",
  icons: {
    icon: [{ url: "/cashapp-icon.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/cashapp-icon.png", sizes: "192x192", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "Cash App Pay",
    title: "Cash App Pay",
    description: "Secure payment checkout via Cash App Pay.",
    images: [
      {
        url: "/cashapp-logo.png",
        width: 1024,
        height: 1024,
        alt: "Cash App Pay",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cash App Pay",
    description: "Secure payment checkout via Cash App Pay.",
    images: ["/cashapp-logo.png"],
  },
};

async function PayContent() {
  await connection();
  const reqHeaders = await headers();
  const geo = isUsIpAllowed(reqHeaders);

  if (!geo.allowed) {
    return (
      <main
        className="min-h-screen w-full bg-[#0f172a] text-white flex items-center justify-center p-6"
        role="alert"
      >
        <div className="w-full max-w-[400px] bg-[#1c2436] border border-white/[0.08] rounded-[20px] px-7 py-9 text-center shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
          <div className="inline-flex items-center px-3 py-1.5 rounded-full bg-red-500/15 border border-red-400/30 text-red-300 text-[11.5px] font-bold uppercase tracking-wider mb-4">
            US Only
          </div>
          <h1 className="text-[22px] font-bold tracking-tight text-white mb-2.5">
            Unavailable in Your Region
          </h1>
          <p className="text-[14px] leading-relaxed text-slate-400">
            Cash App Pay is only available to visitors connecting from a United
            States IP address. Please turn off any VPN or proxy and connect from
            the United States to continue.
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

  return <CashAppCheckout initialPublishableKey={initialPublishableKey} />;
}

export default function PayPage() {
  return (
    <Suspense fallback={<PayLoadingScreen />}>
      <PayContent />
    </Suspense>
  );
}
