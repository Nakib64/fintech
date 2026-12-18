"use client";

import { useState } from "react";
import RevealOnScroll from "../RevealOnScroll";
import ServicePackageCard from "../ServicePackageCard";
import {
  getPlansByCategory,
  SERVICE_TABS,
  ServiceCategoryId,
} from "../../lib/plans";

export default function ServicesPricing() {
  const [activeTab, setActiveTab] = useState<ServiceCategoryId>("brand-design");

  const currentTab =
    SERVICE_TABS.find((tab) => tab.id === activeTab) || SERVICE_TABS[0];
  const currentPlans = getPlansByCategory(currentTab.id);

  return (
    <>
      {/* Immersive Top Banner Bleeding Behind App Shell Header */}
      <section className="relative w-full -mt-20 pt-32 pb-24 md:pb-32 bg-gradient-to-b from-[#180535] via-[#240a4d] to-[#320e6d] text-surface-container-lowest overflow-hidden">
        {/* Atmospheric Ambient Glows */}
        <div className="absolute -top-24 right-1/4 w-96 h-96 bg-primary-container/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-12 w-80 h-80 bg-surface-tint/25 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-[1440px] mx-auto px-5 md:px-margin relative z-10">
          <div className="flex flex-col items-center text-center max-w-4xl mx-auto">
            <RevealOnScroll variant="up">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md mb-6 shadow-sm border border-white/10">
                <span className="text-[12px] uppercase font-bold text-primary-fixed-dim tracking-wider">
                  Creative Services &amp; Packages
                </span>
              </div>
            </RevealOnScroll>

            <RevealOnScroll variant="up" delay={80}>
              <h1 className="text-[36px] sm:text-[48px] md:text-[56px] leading-[1.1] font-bold text-white tracking-tight mb-6">
                Services &amp; Pricing
              </h1>
            </RevealOnScroll>

            <RevealOnScroll variant="up" delay={160}>
              <p className="text-[16px] md:text-[18px] text-surface-container-high/85 max-w-2xl leading-relaxed mb-10">
                Predictable fixed pricing across brand design, social media marketing, SEO, and landing pages with full ownership.
              </p>
            </RevealOnScroll>

            {/* Tab Navigation Pill Bar */}
            <RevealOnScroll variant="scale" delay={240}>
              <div className="inline-flex flex-wrap justify-center items-center gap-1.5 p-1.5 rounded-2xl sm:rounded-full bg-[#110427]/80 backdrop-blur-xl border border-white/10 shadow-inner">
                {SERVICE_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2 px-4 sm:px-7 py-2 sm:py-3 rounded-xl sm:rounded-full text-[12.5px] sm:text-[14px] font-semibold transition-all duration-300 cursor-pointer ${
                        isActive
                          ? "bg-gradient-to-r from-primary to-primary-container text-white shadow-lg shadow-primary/30"
                          : "text-surface-container-high hover:text-white"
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
          </div>
        </div>

        {/* Soft Organic Transition Curve */}
        <div className="absolute bottom-0 left-0 right-0 w-full overflow-hidden leading-none pointer-events-none">
          <svg
            className="relative block w-full h-12 md:h-16 text-surface-container-lowest"
            preserveAspectRatio="none"
            viewBox="0 0 1200 120"
          >
            <path
              d="M0,0 C300,90 900,90 1200,0 L1200,120 L0,120 Z"
              fill="currentColor"
            />
          </svg>
        </div>
      </section>

      {/* Core Packages Section */}
      <section className="w-full bg-surface-container-lowest py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-5 md:px-margin">
          <div className="flex items-center justify-center flex-wrap gap-2 text-[12px] sm:text-[13px] text-on-surface-variant mb-12 text-center">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 font-bold text-[11px] border border-amber-500/25">
              Transparent Pricing
            </span>
            <span>{currentTab.note}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {currentPlans.map((plan, idx) => (
              <RevealOnScroll
                key={`${currentTab.id}-${plan.id}`}
                variant="up"
                delay={idx * 80}
                className="h-full"
              >
                <ServicePackageCard plan={plan} headingTag="h2" />
              </RevealOnScroll>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
