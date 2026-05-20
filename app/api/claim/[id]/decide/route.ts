import { NextResponse } from "next/server";
import { getSession, updateSession } from "@/lib/state/store";
import { getCustomer } from "@/lib/data/customers";
import { getPolicy } from "@/lib/data/policies";
import { runCoverageCheck } from "@/lib/llm/coverage";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);
  if (!session || !session.intake) {
    return NextResponse.json({ error: "Session not ready for decision" }, { status: 400 });
  }
  const customer = getCustomer(session.customerId)!;
  const policy = getPolicy(customer.policyId);
  if (!policy) return NextResponse.json({ error: "Policy not found" }, { status: 500 });

  const decision = await runCoverageCheck({ customer, policy, intake: session.intake });

  const nextStatus = decision.requires_human_review
    ? "human_review"
    : decision.covered
    ? "approved"
    : "denied";

  const next = updateSession(id, { decision, status: nextStatus });
  return NextResponse.json(next);
}
