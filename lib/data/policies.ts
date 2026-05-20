import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Policy } from "@/lib/types";

const POLICY_DIR = join(process.cwd(), "data", "policies");
const TIER_FROM_ID: Record<string, Policy["tier"]> = {
  "POL-BASIC-001": "Basic",
  "POL-STANDARD-001": "Standard",
  "POL-PREMIUM-001": "Premium",
};

export function getPolicy(policyId: string): Policy | undefined {
  const tier = TIER_FROM_ID[policyId];
  if (!tier) return undefined;
  try {
    const text = readFileSync(join(POLICY_DIR, `${policyId}.md`), "utf-8");
    return { id: policyId, tier, text };
  } catch {
    return undefined;
  }
}
