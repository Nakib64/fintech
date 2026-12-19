import type { ReactNode } from "react";

interface PayLoadingScreenProps {
  amount?: string | null;
  title?: string;
  subtitle?: string;
  actionSlot?: ReactNode;
}

/**
 * Full-screen dark Cash App Pay transition screen used during SSR fallback,
 * device recognition, and mobile Cash App redirect so mobile users never
 * see a flash of the desktop checkout layout.
 */
export default function PayLoadingScreen({
  amount,
  title = "Connecting to Cash App...",
  subtitle = "Securing your session and verifying your device.",
  actionSlot,
}: PayLoadingScreenProps) {
  return (
    <div
      className="fixed inset-0 z-50 min-h-screen w-full bg-[#0f172a] text-white flex flex-col items-center justify-center p-6 overflow-hidden select-none"
      role="status"
      aria-live="polite"
      aria-label={title}
    >
      {/* Ambient emerald glow */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full opacity-25 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(0,214,50,0.45) 0%, rgba(15,23,42,0) 70%)",
        }}
      />

      <div className="relative z-10 w-full max-w-[360px] bg-[#1c2436]/95 border border-white/[0.08] rounded-[20px] px-7 py-9 shadow-[0_24px_64px_rgba(0,0,0,0.48)] backdrop-blur-md flex flex-col items-center text-center">
        {/* Dual spinning progress ring around Cash App mark */}
        <div className="relative w-20 h-20 flex items-center justify-center mb-6">
          <span className="absolute inset-0 rounded-full border-2 border-[#00d632]/20" />
          <span
            className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#00e145] border-r-[#00e145]/60 animate-spin"
            style={{ animationDuration: "1s" }}
          />
          <span
            className="absolute inset-[7px] rounded-full border-2 border-transparent border-b-emerald-300/60 animate-spin"
            style={{ animationDuration: "1.6s", animationDirection: "reverse" }}
          />

          <div className="w-12 h-12 rounded-[14px] bg-white shadow-[0_6px_20px_rgba(0,214,50,0.28)] flex items-center justify-center">
            <svg
              viewBox="0 0 24 24"
              className="w-8 h-8"
              aria-hidden="true"
            >
              <rect width="24" height="24" rx="6" fill="#00D632" />
              <path
                d="M14.76 9.35c-.52-.43-1.26-.69-2.16-.69-1.15 0-1.91.47-1.91 1.24 0 .74.66 1.07 2.02 1.38 1.98.44 3.16 1.15 3.16 2.84 0 1.62-1.14 2.71-2.97 2.97l-.25 1.12h-1.69l.25-1.12c-1.06-.14-2.01-.55-2.72-1.16l1.04-1.44c.64.51 1.44.83 2.34.83 1.21 0 2-.49 2-1.3 0-.77-.59-1.13-2.12-1.47-1.88-.42-3.04-1.14-3.04-2.77 0-1.56 1.15-2.61 2.89-2.88l.25-1.11h1.69l-.24 1.11c.9.13 1.68.44 2.3.93l-.84 1.52Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>
        </div>

        {amount ? (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-[12px] font-bold tracking-wide tabular-nums mb-3.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00e145] animate-pulse" />
            <span>USD {amount}</span>
          </div>
        ) : null}

        <h1 className="text-[19px] font-bold tracking-tight text-white">
          {title}
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400 max-w-[270px]">
          {subtitle}
        </p>

        {/* Smooth indeterminate shimmer track */}
        <div className="w-full h-1.5 rounded-full bg-white/[0.07] overflow-hidden mt-6">
          <div
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-emerald-500 via-[#00e145] to-emerald-300 animate-pulse"
            style={{
              boxShadow: "0 0 12px rgba(0, 225, 69, 0.55)",
            }}
          />
        </div>

        {actionSlot ? <div className="w-full mt-5">{actionSlot}</div> : null}

        <p className="mt-5 text-[11px] font-medium text-slate-500">
          Secured by the payment gateway.
        </p>
      </div>
    </div>
  );
}
