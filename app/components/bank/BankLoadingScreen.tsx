interface BankLoadingScreenProps {
  title?: string;
  subtitle?: string;
}

/**
 * White-themed loading screen displayed while verifying region availability
 * or confirming bank authorization returns.
 */
export default function BankLoadingScreen({
  title = "Preparing Bank Checkout...",
  subtitle = "Checking availability and securing your session.",
}: BankLoadingScreenProps) {
  return (
    <div
      className="min-h-screen w-full bg-[#f8fafc] text-slate-900 flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
      aria-label={title}
    >
      <div className="w-full max-w-[380px] bg-white border border-slate-200 rounded-[22px] px-7 py-9 shadow-[0_20px_50px_rgba(15,23,42,0.06)] flex flex-col items-center text-center">
        <div className="relative w-16 h-16 flex items-center justify-center mb-5">
          <span className="absolute inset-0 rounded-full border-2 border-slate-200" />
          <span
            className="absolute inset-0 rounded-full border-2 border-transparent border-t-slate-900 animate-spin"
            style={{ animationDuration: "0.9s" }}
          />
          <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-900">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 fill-none stroke-current"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M2 18h20M12 3 2 10h20L12 3Z" />
            </svg>
          </div>
        </div>

        <h1 className="text-[19px] font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-500 max-w-[260px]">
          {subtitle}
        </p>
      </div>
    </div>
  );
}
