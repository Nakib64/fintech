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
  <></>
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
