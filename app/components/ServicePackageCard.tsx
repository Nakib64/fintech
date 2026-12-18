import Link from "next/link";
import { Plan } from "../lib/plans";

interface ServicePackageCardProps {
  plan: Plan;
  headingTag?: "h2" | "h3";
}

/**
 * Shared service package card rendered across Homepage and Services pricing tabs.
 */
export default function ServicePackageCard({
  plan,
  headingTag = "h3",
}: ServicePackageCardProps) {
  const Heading = headingTag;
  const checkoutUrl = `/checkout?plan=${encodeURIComponent(
    plan.id
  )}&price=${encodeURIComponent(`${plan.price} ${plan.cycle}`)}`;

  if (plan.featured) {
    return (
      <div className="h-full p-[2px] rounded-lg sm:rounded-2xl bg-gradient-to-b from-[#b060ff] via-[#8525e8] to-[#5914a8] shadow-[0_20px_50px_rgba(112,21,226,0.25)] hover:shadow-[0_24px_60px_rgba(112,21,226,0.38)] transition-all duration-300 transform hover:-translate-y-2 flex flex-col relative group">
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 sm:px-4 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-primary to-[#b060ff] text-white text-[10px] sm:text-[11px] uppercase font-extrabold tracking-wider shadow-lg flex items-center gap-1.5 whitespace-nowrap">
          <span>{plan.badge || "MOST POPULAR"}</span>
        </div>

        <div className="h-full rounded-[10px] sm:rounded-[14px] bg-gradient-to-b from-surface-container-lowest via-surface-container-lowest to-surface-container-low/40 p-4 sm:p-6 lg:p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 mb-2">
              <Heading className="text-[18px] sm:text-[20px] font-extrabold text-on-surface leading-snug">
                {plan.name}
              </Heading>
              <span className="text-[9px] sm:text-[10px] uppercase tracking-wider font-extrabold px-2 sm:px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0 mt-0.5">
                Featured
              </span>
            </div>
            <p className="text-[12px] sm:text-[13px] text-on-surface-variant leading-relaxed min-h-[38px]">
              {plan.desc}
            </p>

            <div className="my-4 sm:my-5">
              <div className="flex items-baseline gap-1">
                <span className="text-[28px] sm:text-[34px] font-black text-on-surface tracking-tight">
                  {plan.price}
                </span>
                <span className="text-[12px] sm:text-[13px] text-primary font-bold">
                  {plan.cycle} USD
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 mb-5 sm:mb-6">
              <div className="p-2 sm:p-2.5 rounded-lg sm:rounded-xl bg-primary-fixed/25 border border-primary/20 text-center">
                <span className="block text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-primary">
                  DELIVERY
                </span>
                <span className="text-[11px] sm:text-[12px] font-bold text-on-surface truncate block">
                  {plan.delivery}
                </span>
              </div>
              <div className="p-2 sm:p-2.5 rounded-lg sm:rounded-xl bg-primary-fixed/25 border border-primary/20 text-center">
                <span className="block text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-primary">
                  REVISIONS
                </span>
                <span className="text-[11px] sm:text-[12px] font-bold text-on-surface truncate block">
                  {plan.revisions}
                </span>
              </div>
            </div>

            <ul className="space-y-2 sm:space-y-2.5 text-[12px] sm:text-[13px] text-on-surface">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 sm:gap-2.5">
                  <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-primary text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <span className="material-symbols-outlined text-[11px] sm:text-[13px] font-bold">
                      check
                    </span>
                  </span>
                  <span className="font-medium leading-snug">{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 sm:mt-7 pt-3.5 sm:pt-4 border-t border-outline-variant/30">
            <Link
              href={checkoutUrl}
              className="w-full py-3 sm:py-3.5 rounded-lg sm:rounded-full text-white text-[13px] sm:text-[14px] font-extrabold bg-gradient-to-r from-primary via-primary-container to-[#b060ff] hover:from-[#8b24e6] hover:to-[#a44cf8] shadow-[0_8px_24px_rgba(138,63,252,0.4)] hover:shadow-[0_12px_32px_rgba(138,63,252,0.6)] transition-all flex items-center justify-center gap-2 transform active:scale-95 cursor-pointer"
            >
              <span>Choose Plan</span>
              <span className="material-symbols-outlined text-[16px] sm:text-[17px] transition-transform group-hover:translate-x-0.5">
                arrow_forward
              </span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full rounded-xl sm:rounded-2xl p-4 sm:p-6 lg:p-7 bg-surface-container-lowest border border-outline-variant/30 hover:border-primary/40 shadow-sm hover:shadow-[0_16px_40px_rgba(112,21,226,0.12)] transition-all duration-300 transform hover:-translate-y-2 flex flex-col justify-between group">
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <Heading className="text-[18px] sm:text-[20px] font-extrabold text-on-surface leading-snug">
            {plan.name}
          </Heading>
          {plan.badge && (
            <span className="text-[9px] sm:text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-surface-container-low text-outline border border-outline-variant/30 shrink-0 mt-0.5">
              {plan.badge}
            </span>
          )}
        </div>
        <p className="text-[12px] sm:text-[13px] text-on-surface-variant leading-relaxed min-h-[38px]">
          {plan.desc}
        </p>

        <div className="my-4 sm:my-5">
          <div className="flex items-baseline gap-1">
            <span className="text-[28px] sm:text-[34px] font-black text-on-surface tracking-tight">
              {plan.price}
            </span>
            <span className="text-[12px] sm:text-[13px] text-on-surface-variant font-semibold">
              {plan.cycle} USD
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-2.5 mb-5 sm:mb-6">
          <div className="p-2 sm:p-2.5 rounded-lg sm:rounded-xl bg-surface-container-low border border-outline-variant/20 text-center">
            <span className="block text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-on-surface-variant">
              DELIVERY
            </span>
            <span className="text-[11px] sm:text-[12px] font-bold text-on-surface truncate block">
              {plan.delivery}
            </span>
          </div>
          <div className="p-2 sm:p-2.5 rounded-lg sm:rounded-xl bg-surface-container-low border border-outline-variant/20 text-center">
            <span className="block text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-on-surface-variant">
              REVISIONS
            </span>
            <span className="text-[11px] sm:text-[12px] font-bold text-on-surface truncate block">
              {plan.revisions}
            </span>
          </div>
        </div>

        <ul className="space-y-2 sm:space-y-2.5 text-[12px] sm:text-[13px] text-on-surface">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 sm:gap-2.5">
              <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-[11px] sm:text-[13px] font-bold">
                  check
                </span>
              </span>
              <span className="font-medium leading-snug">{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 sm:mt-7 pt-3.5 sm:pt-4 border-t border-outline-variant/20">
        <Link
          href={checkoutUrl}
          className="w-full py-3 sm:py-3.5 rounded-lg sm:rounded-full text-on-surface text-[13px] sm:text-[14px] font-bold bg-surface-container-low hover:bg-primary hover:text-white border border-outline-variant/30 hover:border-transparent transition-all flex items-center justify-center gap-2 transform active:scale-95 cursor-pointer shadow-sm hover:shadow-[0_6px_20px_rgba(112,21,226,0.25)]"
        >
          <span>Choose Plan</span>
          <span className="material-symbols-outlined text-[16px] sm:text-[17px] transition-transform group-hover:translate-x-0.5">
            arrow_forward
          </span>
        </Link>
      </div>
    </div>
  );
}
