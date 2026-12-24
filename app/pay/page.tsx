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
    return <></>;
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
