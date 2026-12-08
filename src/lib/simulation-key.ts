import type { PlanId, Scenario } from "@/engine/types";

/** Everything that changes the results, for one plan or for both. Names do not. */
export function simulationKey(scenario: Scenario, plan?: PlanId): string {
  const { seed, town, disease, budget, tolerance, plans } = scenario;
  return JSON.stringify([seed, town, disease, budget, tolerance, plan ? plans[plan] : plans]);
}
