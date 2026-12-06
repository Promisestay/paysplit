import { percentageOfSalaryKobo, toBasisPoints } from "@/lib/money/kobo";

export type RuleDestinationType = "wallet" | "beneficiary";
export type RuleMethod = "fixed" | "percentage";
export type RuleStatus = "active" | "paused";

export interface SplitRuleInput {
  id: string;
  name: string;
  destinationType: RuleDestinationType;
  destinationId: string;
  destinationName: string;
  method: RuleMethod;
  value: number;
  priority: number;
  status: RuleStatus;
  createdAt: string;
}

export interface PlannedAllocationItem {
  ruleId: string;
  ruleName: string;
  destinationType: RuleDestinationType;
  destinationId: string;
  destinationName: string;
  priority: number;
  method: RuleMethod;
  value: number;
  requestedKobo: number;
  actualKobo: number;
  availableBeforeKobo: number;
  status: "allocated" | "skipped_insufficient_funds";
  skipReason?: string;
}

export interface SplitSimulationResult {
  originalSalaryKobo: number;
  startingAvailableKobo: number;
  totalRequestedKobo: number;
  totalAllocatedKobo: number;
  totalToWalletsKobo: number;
  totalToBeneficiariesKobo: number;
  remainderKobo: number;
  totalPercentageBps: number;
  isOverAllocatedPercentage: boolean;
  items: PlannedAllocationItem[];
}

export function sortRulesDeterministically(rules: SplitRuleInput[]): SplitRuleInput[] {
  return [...rules].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    const timeA = Date.parse(a.createdAt) || 0;
    const timeB = Date.parse(b.createdAt) || 0;
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    return a.id.localeCompare(b.id);
  });
}

export function computeTotalPercentageBps(rules: Pick<SplitRuleInput, "method" | "value" | "status">[]): number {
  return rules.reduce((sum, rule) => {
    if (rule.status !== "active" || rule.method !== "percentage") {
      return sum;
    }
    return sum + toBasisPoints(rule.value);
  }, 0);
}

export function simulateSplitExecution({
  rules,
  originalSalaryKobo,
  availableFundsKobo = originalSalaryKobo,
  includePaused = false,
}: {
  rules: SplitRuleInput[];
  originalSalaryKobo: number;
  availableFundsKobo?: number;
  includePaused?: boolean;
}): SplitSimulationResult {
  const safeOriginal = Math.max(0, Math.trunc(originalSalaryKobo));
  const safeAvailable = Math.max(0, Math.trunc(availableFundsKobo));
  const candidateRules = sortRulesDeterministically(
    includePaused ? rules : rules.filter((r) => r.status === "active"),
  );

  const totalPercentageBps = candidateRules.reduce((sum, r) => {
    return r.method === "percentage" ? sum + toBasisPoints(r.value) : sum;
  }, 0);

  let remainingKobo = safeAvailable;
  let totalRequestedKobo = 0;
  let totalAllocatedKobo = 0;
  let totalToWalletsKobo = 0;
  let totalToBeneficiariesKobo = 0;

  const items: PlannedAllocationItem[] = candidateRules.map((rule) => {
    const requestedKobo =
      rule.method === "fixed"
        ? Math.max(0, Math.trunc(rule.value))
        : percentageOfSalaryKobo(safeOriginal, rule.value);

    totalRequestedKobo += requestedKobo;
    const availableBeforeKobo = remainingKobo;

    if (requestedKobo > 0 && requestedKobo <= remainingKobo) {
      remainingKobo -= requestedKobo;
      totalAllocatedKobo += requestedKobo;
      if (rule.destinationType === "wallet") {
        totalToWalletsKobo += requestedKobo;
      } else {
        totalToBeneficiariesKobo += requestedKobo;
      }
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        destinationType: rule.destinationType,
        destinationId: rule.destinationId,
        destinationName: rule.destinationName,
        priority: rule.priority,
        method: rule.method,
        value: rule.value,
        requestedKobo,
        actualKobo: requestedKobo,
        availableBeforeKobo,
        status: "allocated",
      };
    }

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      destinationType: rule.destinationType,
      destinationId: rule.destinationId,
      destinationName: rule.destinationName,
      priority: rule.priority,
      method: rule.method,
      value: rule.value,
      requestedKobo,
      actualKobo: 0,
      availableBeforeKobo,
      status: "skipped_insufficient_funds",
      skipReason: "Skipped: Insufficient Funds",
    };
  });

  return {
    originalSalaryKobo: safeOriginal,
    startingAvailableKobo: safeAvailable,
    totalRequestedKobo,
    totalAllocatedKobo,
    totalToWalletsKobo,
    totalToBeneficiariesKobo,
    remainderKobo: remainingKobo,
    totalPercentageBps,
    isOverAllocatedPercentage: totalPercentageBps > 10000,
    items,
  };
}
