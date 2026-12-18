"use client";

import { useState } from "react";
import RevealOnScroll from "../RevealOnScroll";
import ServicePackageCard from "../ServicePackageCard";
import {
  getPlansByCategory,
  SERVICE_TABS,
  ServiceCategoryId,
} from "../../lib/plans";

export default function PackagesSection() {
  const [activeTab, setActiveTab] = useState<ServiceCategoryId>("brand-design");

  const currentTab =
    SERVICE_TABS.find((tab) => tab.id === activeTab) || SERVICE_TABS[0];
  const currentPlans = getPlansByCategory(currentTab.id);

  return (
    <section className="w-full bg-background py-space-xl relative" id="packages">
      {/* Subtle Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[450px] bg-primary/5 blur-[150px] pointer-events-none rounded-full" />

      <div className="max-w-[1440px] mx-auto px-5 md:px-margin flex flex-col gap-10 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col items-center text-center max-w-3xl mx-auto gap-3">
          <RevealOnScroll variant="up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary/10 text-primary text-[12px] font-bold uppercase tracking-wider">
              <span>Service Packages</span>
            </div>
          </RevealOnScroll>
          <RevealOnScroll variant="up" delay={80}>
            <h2 className="text-[32px] sm:text-[44px] leading-[1.15] font-extrabold text-on-surface tracking-tight">
              Simple, Transparent Pricing
            </h2>
          </RevealOnScroll>
          <RevealOnScroll variant="up" delay={160}>
            <p className="text-[15px] sm:text-[16px] leading-[24px] text-on-surface-variant max-w-xl">
              Choose the package that fits your creative goals. Zero hidden fees, fast 2–7 day delivery, and full commercial ownership.
            </p>
          </RevealOnScroll>
        </div>

        {/* Tab Selector */}
        <div className="flex flex-col items-center gap-4 p-2">
          <RevealOnScroll variant="fade" delay={200}>
            <div className="inline-flex flex-wrap justify-center items-center gap-1.5 p-1.5 rounded-2xl sm:rounded-full bg-surface-container-low border border-outline-variant/30 shadow-inner">
              {SERVICE_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl sm:rounded-full text-[12.5px] sm:text-[14px] font-bold transition-all duration-300 cursor-pointer ${
                      isActive
                        ? "bg-gradient-to-r from-primary to-primary-container text-white shadow-lg shadow-primary/30"
                        : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/50"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </RevealOnScroll>

          <RevealOnScroll variant="fade" delay={240}>
            <div className="flex items-center justify-center flex-wrap gap-2 text-[12px] sm:text-[13px] text-on-surface-variant text-center">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 font-bold text-[11px] border border-amber-500/25">
                Transparent Pricing
              </span>
              <span>{currentTab.note}</span>
            </div>
          </RevealOnScroll>
        </div>

        {/* Package Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
          {currentPlans.map((plan, i) => (
            <RevealOnScroll
              key={`${currentTab.id}-${plan.id}`}
              variant="up"
              delay={i * 80}
              className="h-full"
            >
              <ServicePackageCard plan={plan} headingTag="h3" />
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}
