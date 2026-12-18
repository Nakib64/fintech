"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import CheckoutForm from "./CheckoutForm";
import OrderSummary from "./OrderSummary";
import {
  ALL_PLANS,
  findNearestLargerPlan,
  getPlanByNameOrId,
  Plan,
} from "../../lib/plans";

export default function CheckoutContainer() {
  const searchParams = useSearchParams();
  const planParam = searchParams.get("plan");
  const priceParam = searchParams.get("price");
  const amountParam = searchParams.get("amount");

  const paramKey = `${planParam ?? ""}|${priceParam ?? ""}|${amountParam ?? ""}`;

  const urlDerivedPlan = useMemo(() => {
    if (!planParam && !priceParam && amountParam) {
      const parsed = Number(amountParam);
      if (Number.isFinite(parsed) && parsed > 0) {
        return findNearestLargerPlan(parsed);
      }
    }
    return getPlanByNameOrId(planParam, priceParam);
  }, [planParam, priceParam, amountParam]);

  const [manualSelection, setManualSelection] = useState<{
    key: string;
    plan: Plan;
  } | null>(null);

  const selectedPlan =
    manualSelection && manualSelection.key === paramKey
      ? manualSelection.plan
      : urlDerivedPlan;

  const handlePlanChange = (newPlan: Plan) => {
    setManualSelection({ key: paramKey, plan: newPlan });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start w-full max-w-full">
      {/* Left Column: Form & Interactive Plan Selector (7 cols) */}
      <div className="lg:col-span-7 w-full max-w-full min-w-0">
        <CheckoutForm
          selectedPlan={selectedPlan}
          onPlanChange={handlePlanChange}
          allPlans={ALL_PLANS}
        />
      </div>

      {/* Right Column: Order Summary (5 cols) */}
      <div className="lg:col-span-5 w-full max-w-full min-w-0">
        <OrderSummary selectedPlan={selectedPlan} />
      </div>
    </div>
  );
}
