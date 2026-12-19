"use client";

import { useState, type FormEvent } from "react";
import RevealOnScroll from "../RevealOnScroll";

const SERVICES = [
  {
    id: "brand",
    title: "Brand & Design",
  },
  {
    id: "marketing",
    title: "Marketing & Social",
  },
  {
    id: "growth",
    title: "Growth, Web & SEO",
  },
  {
    id: "video",
    title: "Video Editing & VFX",
  },
  {
    id: "writing",
    title: "Content Writing & Scripting",
  },
  {
    id: "social",
    title: "Social Media Management",
  },
  {
    id: "branding",
    title: "Branding & Design",
  },
  {
    id: "strategy",
    title: "Strategy, Audits & SEO",
  },
  {
    id: "custom",
    title: "Custom Multi-Pod Production",
  },
];

export default function IntakeSection() {
  const [service, setService] = useState("video");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [details, setDetails] = useState("");
  const [nda, setNda] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const selectedServiceObj = SERVICES.find((s) => s.id === service);
    const serviceName = selectedServiceObj ? selectedServiceObj.title : service;

    try {
      await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          company,
          phone,
          service: serviceName,
          details,
          nda,
        }),
      });
    } catch (err) {
      console.error("Contact submit error:", err);
    } finally {
      setIsSubmitting(false);
      setIsSubmitted(true);
    }
  };

  return (
    <section
      className="relative w-full bg-surface-container-lowest py-16 md:py-24"
      id="discovery-form"
    >
      <div className="max-w-[1440px] mx-auto px-5 md:px-margin">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left Column: Commercial Office & Institutional Details */}
          <div className="lg:col-span-5 flex flex-col space-y-8">
            <RevealOnScroll variant="left">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-[12px] font-bold uppercase tracking-wider mb-3">
                  <span className="material-symbols-outlined text-[14px]">
                    shield
                  </span>
                  <span>Direct Contact</span>
                </div>
                <h2 className="text-[32px] sm:text-[38px] font-bold text-on-surface tracking-tight">
                  ASHIVOX LLC
                </h2>
                <p className="text-[15px] leading-[24px] text-on-surface-variant mt-2">
                  Registered in the United States. Reach our team anytime via email or submit your project details below.
                </p>
              </div>
            </RevealOnScroll>

            {/* Direct Contact Cards */}
            <div className="space-y-3.5 sm:space-y-4">
              <RevealOnScroll variant="left" delay={80}>
                <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3 sm:gap-4 hover:border-primary/40 transition-colors">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
                    <span className="material-symbols-outlined text-[20px] sm:text-[24px]">
                      location_on
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[10px] sm:text-[11px] uppercase text-outline font-semibold tracking-wider">
                      Registered Business Address
                    </span>
                    <span className="text-[14px] sm:text-[16px] text-on-surface font-semibold mt-0.5 break-words">
                      1209 Mountain Road PL NE, Ste R
                    </span>
                    <span className="text-[12px] sm:text-[13px] text-on-surface-variant break-words">
                      Albuquerque, NM 87110, USA
                    </span>
                    <span className="text-[11px] sm:text-[12px] text-tertiary font-semibold mt-1.5 inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Active &amp; Registered Business Entity
                    </span>
                  </div>
                </div>
              </RevealOnScroll>

              <RevealOnScroll variant="left" delay={160}>
                <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3 sm:gap-4 hover:border-primary/40 transition-colors">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
                    <span className="material-symbols-outlined text-[20px] sm:text-[24px]">
                      badge
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[10px] sm:text-[11px] uppercase text-outline font-semibold tracking-wider">
                      Business Registration Number
                    </span>
                    <span className="text-[16px] sm:text-[18px] text-primary font-mono font-bold mt-0.5 break-words">
                      0008132694
                    </span>
                    <span className="text-[12px] sm:text-[13px] text-on-surface-variant">
                      State of New Mexico Secretary of State (SOS ID)
                    </span>
                  </div>
                </div>
              </RevealOnScroll>

              <RevealOnScroll variant="left" delay={200}>
                <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3 sm:gap-4 hover:border-primary/40 transition-colors">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
                    <span className="material-symbols-outlined text-[20px] sm:text-[24px]">
                      gavel
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[10px] sm:text-[11px] uppercase text-outline font-semibold tracking-wider">
                      Registered Agent
                    </span>
                    <span className="text-[15px] sm:text-[17px] text-on-surface font-bold mt-0.5 break-words">
                      Registered Agents Inc.
                    </span>
                    <span className="text-[12px] sm:text-[13px] text-on-surface-variant">
                      Official Legal &amp; Corporate Registered Agent
                    </span>
                  </div>
                </div>
              </RevealOnScroll>

              <RevealOnScroll variant="left" delay={240}>
                <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3 sm:gap-4 hover:border-primary/40 transition-colors">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
                    <span className="material-symbols-outlined text-[20px] sm:text-[24px]">
                      alternate_email
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[10px] sm:text-[11px] uppercase text-outline font-semibold tracking-wider">
                      Professional Business Email
                    </span>
                    <a
                      className="text-[15px] sm:text-[18px] text-primary font-bold hover:underline mt-0.5 break-all sm:break-normal"
                      href="mailto:support@ashivox.net"
                    >
                      support@ashivox.net
                    </a>
                    <span className="text-[12px] sm:text-[13px] text-on-surface-variant">
                      Reviewed within 2 business hours by our production team
                    </span>
                  </div>
                </div>
              </RevealOnScroll>

              <RevealOnScroll variant="left" delay={300}>
                <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-4 hover:border-primary/40 transition-colors">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
                    <span className="material-symbols-outlined text-[20px] sm:text-[24px]">
                      call
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[10px] sm:text-[11px] uppercase text-outline font-semibold tracking-wider">
                      Direct Business Phone
                    </span>
                    <a
                      className="text-[15px] sm:text-[18px] text-primary font-bold hover:underline mt-0.5"
                      href="tel:+15055289302"
                    >
                      +1 (505) 528-9302
                    </a>
                    <span className="text-[12px] sm:text-[13px] text-on-surface-variant">
                      Mon – Fri, 9:00 AM – 6:00 PM (Mountain Time)
                    </span>
                  </div>
                </div>
              </RevealOnScroll>
            </div>

            {/* Fast Institutional SLA Cards */}
            <RevealOnScroll variant="up" delay={360}>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-2">
                <div className="p-3 sm:p-4 rounded-lg sm:rounded-xl bg-surface-container border border-outline-variant/20 text-center flex flex-col items-center">
                  <span className="material-symbols-outlined text-primary text-[20px] sm:text-[22px] mb-1">
                    timer
                  </span>
                  <span className="text-[13px] sm:text-[14px] font-bold text-on-surface">
                    &lt; 2hr
                  </span>
                  <span className="text-[10px] sm:text-[11px] text-on-surface-variant">
                    Technical Response
                  </span>
                </div>
                <div className="p-3 sm:p-4 rounded-lg sm:rounded-xl bg-surface-container border border-outline-variant/20 text-center flex flex-col items-center">
                  <span className="material-symbols-outlined text-primary text-[20px] sm:text-[22px] mb-1">
                    gavel
                  </span>
                  <span className="text-[13px] sm:text-[14px] font-bold text-on-surface">
                    Mutual NDA
                  </span>
                  <span className="text-[10px] sm:text-[11px] text-on-surface-variant">
                    First Workflow
                  </span>
                </div>
                <div className="p-3 sm:p-4 rounded-lg sm:rounded-xl bg-surface-container border border-outline-variant/20 text-center flex flex-col items-center">
                  <span className="material-symbols-outlined text-primary text-[20px] sm:text-[22px] mb-1">
                    badge
                  </span>
                  <span className="text-[13px] sm:text-[14px] font-bold text-on-surface">
                    Direct Access
                  </span>
                  <span className="text-[10px] sm:text-[11px] text-on-surface-variant">
                    Executive Producer
                  </span>
                </div>
              </div>
            </RevealOnScroll>

            {/* Corporate Verification Seal */}
            <RevealOnScroll variant="up" delay={400}>
              <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-[#180535] text-white flex items-center justify-between shadow-md">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 flex items-center justify-center text-primary-fixed-dim shrink-0">
                    <span className="material-symbols-outlined text-[18px] sm:text-[20px]">
                      verified_user
                    </span>
                  </div>
                  <div>
                    <p className="text-[13px] sm:text-[14px] font-semibold text-white">
                      ASHIVOX LLC
                    </p>
                    <p className="text-[11px] sm:text-[12px] text-secondary-fixed-dim">
                      Active US Registered Entity • Good Standing
                    </p>
                  </div>
                </div>
                <span className="text-[10px] sm:text-[11px] px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold uppercase tracking-wider">
                  Active
                </span>
              </div>
            </RevealOnScroll>
          </div>

          {/* Right Column: Interactive Intake Form */}
          <div className="lg:col-span-7">
            <RevealOnScroll variant="right" delay={150}>
              <div className="rounded-xl sm:rounded-2xl lg:rounded-3xl bg-surface-container-lowest border border-outline-variant/30 shadow-[0_16px_40px_rgba(27,11,56,0.06)] p-4 sm:p-8 md:p-12 relative overflow-hidden">
                <div className="border-b border-outline-variant/30 pb-5 sm:pb-6 mb-6 sm:mb-8">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <span className="text-[11px] sm:text-[12px] uppercase tracking-wider text-primary font-bold">
                        Quick Intake
                      </span>
                      <h3 className="text-[20px] sm:text-[26px] font-bold text-on-surface mt-1">
                        Tell Us About Your Project
                      </h3>
                    </div>
                    <span className="px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-full bg-primary-fixed text-on-primary-fixed text-[11px] sm:text-[12px] font-semibold">
                      Takes 2 Minutes
                    </span>
                  </div>
                  <p className="text-[13px] sm:text-[14px] text-on-surface-variant mt-2 leading-relaxed">
                    Tell us what you need. We will review your goals and reply within 2 hours with recommendations.
                  </p>
                </div>

                {isSubmitted ? (
                  <div className="p-6 sm:p-8 rounded-xl sm:rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-4 animate-scale-in">
                    <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                      <span className="material-symbols-outlined text-[36px]">
                        check_circle
                      </span>
                    </div>
                    <h4 className="text-[22px] font-bold text-emerald-900">
                      Discovery Request Confirmed!
                    </h4>
                    <p className="text-[14px] text-emerald-800 max-w-md mx-auto leading-relaxed">
                      Thank you, <strong>{name}</strong>. Your parameters have been
                      dispatched directly to our Lead Executive Producer. A formal
                      statement of work and calendar invitation will arrive at{" "}
                      <strong>{email}</strong> within 2 business hours.
                    </p>
                    <button
                      onClick={() => setIsSubmitted(false)}
                      className="px-6 py-2.5 rounded-full bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
                    >
                      Submit Another Scope
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Row 1: Name and Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <label
                          className="block text-[14px] text-on-surface font-semibold mb-2"
                          htmlFor="client-name"
                        >
                          Full Name <span className="text-primary">*</span>
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined absolute left-4 top-3.5 text-outline text-[18px]">
                            person
                          </span>
                          <input
                            className="w-full pl-11 pr-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/40 focus:border-primary focus:bg-surface-container-lowest focus:outline-none text-[14px] text-on-surface transition-all placeholder:text-outline/70"
                            id="client-name"
                            placeholder="Alexander Wright"
                            required
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          className="block text-[14px] text-on-surface font-semibold mb-2"
                          htmlFor="client-email"
                        >
                          Corporate Email <span className="text-primary">*</span>
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined absolute left-4 top-3.5 text-outline text-[18px]">
                            mail
                          </span>
                          <input
                            className="w-full pl-11 pr-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/40 focus:border-primary focus:bg-surface-container-lowest focus:outline-none text-[14px] text-on-surface transition-all placeholder:text-outline/70"
                            id="client-email"
                            placeholder="founder@company.com"
                            required
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Company & Phone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <label
                          className="block text-[14px] text-on-surface font-semibold mb-2"
                          htmlFor="client-company"
                        >
                          Company / Entity Name{" "}
                          <span className="text-primary">*</span>
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined absolute left-4 top-3.5 text-outline text-[18px]">
                            business
                          </span>
                          <input
                            className="w-full pl-11 pr-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/40 focus:border-primary focus:bg-surface-container-lowest focus:outline-none text-[14px] text-on-surface transition-all placeholder:text-outline/70"
                            id="client-company"
                            placeholder="Acme Technologies Inc."
                            required
                            type="text"
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          className="block text-[14px] text-on-surface font-semibold mb-2"
                          htmlFor="client-phone"
                        >
                          Direct Phone (Optional)
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined absolute left-4 top-3.5 text-outline text-[18px]">
                            phone
                          </span>
                          <input
                            className="w-full pl-11 pr-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/40 focus:border-primary focus:bg-surface-container-lowest focus:outline-none text-[14px] text-on-surface transition-all placeholder:text-outline/70"
                            id="client-phone"
                            placeholder="+1 (555) 019-2834"
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Primary Service Selection */}
                    <div>
                      <label className="block text-[14px] text-on-surface font-semibold mb-2.5">
                        Primary Service Needed{" "}
                        <span className="text-primary">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {SERVICES.map((opt) => (
                          <label
                            key={opt.id}
                            className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${service === opt.id
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-outline-variant/40 hover:border-primary/50 bg-surface-container-low"
                              }`}
                          >
                            <input
                              checked={service === opt.id}
                              onChange={() => setService(opt.id)}
                              className="accent-primary w-4 h-4 cursor-pointer"
                              name="service"
                              type="radio"
                              value={opt.id}
                            />
                            <div className="flex flex-col">
                              <span className="text-[14px] text-on-surface font-semibold">
                                {opt.title}
                              </span>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>



                    {/* Project Timeline & Scope Details */}
                    <div>
                      <label
                        className="block text-[14px] text-on-surface font-semibold mb-2"
                        htmlFor="project-details"
                      >
                        Project Timeline &amp; Strategic Deliverables{" "}
                        <span className="text-primary">*</span>
                      </label>
                      <textarea
                        className="w-full px-4 py-3.5 rounded-md bg-surface-container-low border border-outline-variant/40 focus:border-primary focus:bg-surface-container-lowest focus:outline-none text-[14px] text-on-surface transition-all placeholder:text-outline/70 min-h-[110px]"
                        id="project-details"
                        placeholder="Briefly outline your goals, sprint timeframe, key visual styles, target distribution channels, or existing production bottlenecks..."
                        required
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                      />
                    </div>

                    {/* Checkbox: Mutual NDA */}
                    <div className="p-4 rounded-md bg-surface-container-low border border-outline-variant/30 flex items-start gap-3">
                      <input
                        checked={nda}
                        onChange={(e) => setNda(e.target.checked)}
                        className="accent-primary w-4 h-4 mt-1 rounded cursor-pointer"
                        id="mutual-nda"
                        type="checkbox"
                      />
                      <label
                        className="text-[13px] text-on-surface-variant cursor-pointer select-none"
                        htmlFor="mutual-nda"
                      >
                        <span className="font-semibold text-on-surface">
                          Request mutual bilateral NDA before sprint kickoff.
                        </span>{" "}
                        Our counsel will counter-sign and issue bilateral
                        confidentiality documents within 60 minutes of submission.
                      </label>
                    </div>

                    <button
                      disabled={isSubmitting}
                      className="w-full py-4 rounded-full bg-gradient-to-r from-primary to-primary-container text-on-primary text-[16px] font-bold shadow-[0_8px_28px_rgba(112,21,226,0.38)] hover:shadow-[0_12px_36px_rgba(112,21,226,0.55)] transition-all transform hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                      type="submit"
                    >
                      {isSubmitting ? (
                        <>
                          <span className="material-symbols-outlined text-[20px] animate-spin">
                            progress_activity
                          </span>
                          <span>Submitting Project Brief...</span>
                        </>
                      ) : (
                        <>
                          <span>Send Request</span>
                          <span className="text-lg">↗</span>
                        </>
                      )}
                    </button>

                    <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-outline text-[12px]">
                      <span className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-emerald-600">
                          lock
                        </span>
                        256-bit Encrypted
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-primary">
                          schedule
                        </span>
                        Under 2-Hour Response
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-tertiary">
                          check_circle
                        </span>
                        No Long-Term Lock-in
                      </span>
                    </div>
                  </form>
                )}
              </div>
            </RevealOnScroll>
          </div>
        </div>
      </div>
    </section>
  );
}
