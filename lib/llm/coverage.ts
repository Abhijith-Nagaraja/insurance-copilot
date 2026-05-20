import type { ClaimIntake, CoverageDecision, Customer, Policy } from "@/lib/types";
import { llmTurn, type ToolDefinition } from "@/lib/llm/client";
import { verifyCitations } from "@/lib/llm/verifier";

const COVERAGE_TOOL: ToolDefinition = {
  name: "decide_coverage",
  description:
    "Decide whether the described roadside claim is covered by the policy in the system prompt.",
  input_schema: {
    type: "object",
    properties: {
      covered: { type: "boolean" },
      reason: { type: "string", description: "One or two sentences explaining the decision in plain language." },
      policy_clauses_cited: {
        type: "array",
        items: { type: "string" },
        description: "VERBATIM substrings of the policy text that directly support the decision. Required: at least one.",
      },
      confidence: { type: "string", enum: ["low", "medium", "high"] },
      requires_human_review: { type: "boolean" },
    },
    required: ["covered", "reason", "policy_clauses_cited", "confidence", "requires_human_review"],
  },
};

const SYSTEM_FIXED = `You are an insurance coverage analyst. Decide whether a roadside-assistance claim is covered by the policy provided.

RULES YOU MUST FOLLOW
1. Base your decision ONLY on the policy text and the structured claim intake. Do not invent terms.
2. Quote at least one VERBATIM substring of the policy in policy_clauses_cited[] that directly supports your decision. Hallucinated quotes will be rejected.
3. Use confidence="high" only when the policy text directly and unambiguously addresses the situation.
4. Set requires_human_review=true whenever:
   - confidence is not "high", OR
   - the situation_category does not map clearly to a policy clause, OR
   - the claim involves injuries or severe outcomes regardless of coverage.
5. Never auto-deny on inference. If the policy is silent, default to requires_human_review=true and confidence="low".`;

const SYSTEM_POLICY_PREFIX = `POLICY DOCUMENT (verbatim, source of truth for citations):

`;

export async function runCoverageCheck(args: {
  customer: Customer;
  policy: Policy;
  intake: ClaimIntake;
}): Promise<CoverageDecision> {
  const userContent = `Customer: ${args.customer.name} (${args.customer.id})
Vehicle: ${args.customer.vehicle.year} ${args.customer.vehicle.make} ${args.customer.vehicle.model}

Structured intake:
${JSON.stringify(args.intake, null, 2)}`;

  const res = await llmTurn({
    system: SYSTEM_FIXED,
    systemCacheable: SYSTEM_POLICY_PREFIX + args.policy.text,
    messages: [{ role: "user", content: userContent }],
    tools: [COVERAGE_TOOL],
    toolChoice: { type: "tool", name: "decide_coverage" },
  });

  if (res.kind !== "tool_use" || res.toolName !== "decide_coverage") {
    throw new Error("coverage LLM did not return the expected tool call");
  }

  const decision = res.input as unknown as CoverageDecision;

  // GUARDRAIL: verify citations, downgrade on failure.
  const verification = verifyCitations(args.policy.text, decision.policy_clauses_cited);
  if (!verification.ok) {
    return {
      ...decision,
      confidence: "low",
      requires_human_review: true,
      reason:
        decision.reason +
        " [system note: one or more cited clauses could not be verified against the source policy, decision forced to human review]",
    };
  }

  return decision;
}
