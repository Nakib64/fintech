import RevealOnScroll from "../RevealOnScroll";

const comparisonRows = [
  {
    term: "Turnaround SLA",
    brand: "2 – 7 Days",
    marketing: "2 – 3 Days",
    growth: "2 – 5 Days",
  },
  {
    term: "Revision Cycles",
    brand: "2 Rounds to Unlimited",
    marketing: "2 – 3 Rounds",
    growth: "1 – 3 Rounds",
  },
  {
    term: "Dedicated Producer Contact",
    brand: "Brand Lead",
    marketing: "Growth Strategist",
    growth: "SEO & CRO Analyst",
    isIcon: true,
  },
  {
    term: "US Commercial Agreement (MSA)",
    brand: "Included",
    marketing: "Included",
    growth: "Included",
    isBadge: true,
  },
  {
    term: "Full Commercial IP Transfer",
    brand: "100% Client Ownership",
    marketing: "100% Client Ownership",
    growth: "100% Client Ownership",
  },
];

export default function ComparisonTable() {
  return (
    <section className="w-full bg-surface-container-lowest py-20 md:py-28">
      <div className="max-w-[1440px] mx-auto px-5 md:px-margin">
        <div className="max-w-3xl mb-12">
          <RevealOnScroll variant="up">
            <span className="text-[12px] uppercase font-bold text-primary tracking-widest block">
              Comparison
            </span>
          </RevealOnScroll>
          <RevealOnScroll variant="up" delay={80}>
            <h2 className="text-[32px] sm:text-[40px] font-bold text-on-surface mt-2 mb-4 tracking-tight">
              Plan Comparison
            </h2>
          </RevealOnScroll>
          <RevealOnScroll variant="up" delay={160}>
            <p className="text-[15px] leading-[24px] text-on-surface-variant">
              Compare turnarounds, revision rounds, communication, and rights across plans.
            </p>
          </RevealOnScroll>
        </div>

        {/* Matrix Container */}
        <RevealOnScroll variant="up" delay={200}>
          <div className="w-full overflow-x-auto rounded-xl sm:rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.04)] border border-outline-variant/30 bg-surface-container-lowest">
            <table className="w-full text-left min-w-[700px]">
              <thead>
                <tr className="bg-surface-container-low text-on-surface border-b border-outline-variant/20">
                  <th className="py-5 px-6 text-[13px] uppercase tracking-wider font-bold text-outline">
                    Capabilities &amp; Terms
                  </th>
                  <th className="py-5 px-6 text-[13px] uppercase tracking-wider font-bold text-primary">
                    Brand &amp; Design
                  </th>
                  <th className="py-5 px-6 text-[13px] uppercase tracking-wider font-bold text-primary">
                    Marketing &amp; Social
                  </th>
                  <th className="py-5 px-6 text-[13px] uppercase tracking-wider font-bold text-primary">
                    Growth, Web &amp; Audit
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20 text-on-surface text-[14px]">
                {comparisonRows.map((row, idx) => {
                  const cells = [row.brand, row.marketing, row.growth];
                  return (
                    <tr
                      key={row.term}
                      className={`transition-colors ${
                        idx % 2 === 1
                          ? "bg-surface-container-low/30 hover:bg-surface-container-low/60"
                          : "bg-surface-container-lowest hover:bg-surface-container-low/40"
                      }`}
                    >
                      <td className="py-5 px-6 font-semibold text-on-surface">
                        {row.term}
                      </td>
                      {cells.map((value, cellIdx) => (
                        <td key={cellIdx} className="py-5 px-6">
                          {row.isBadge ? (
                            <span className="inline-flex items-center gap-1.5 text-on-surface font-medium">
                              <span className="material-symbols-outlined text-[18px] text-primary">
                                verified_user
                              </span>
                              {value}
                            </span>
                          ) : row.isIcon ? (
                            <span className="inline-flex items-center gap-1.5 text-primary font-medium">
                              <span className="material-symbols-outlined text-[18px]">
                                check
                              </span>
                              {value}
                            </span>
                          ) : (
                            value
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}
