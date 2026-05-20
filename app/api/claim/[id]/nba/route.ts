import { NextResponse } from "next/server";
import { getSession, updateSession } from "@/lib/state/store";
import { getCustomer } from "@/lib/data/customers";
import { getPolicy } from "@/lib/data/policies";
import { selectNextBestAction } from "@/lib/nba/selector";

// Synthetic "where the claim is" — San Francisco-ish.
const CLAIM_LOCATION = { lat: 37.77, lng: -122.42 };
const SUPPORT_EMAIL = "support@insureco-demo.com";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);
  if (!session || !session.intake || !session.decision) {
    return NextResponse.json({ error: "Session not ready for NBA" }, { status: 400 });
  }

  const customer = getCustomer(session.customerId)!;
  const policy = getPolicy(customer.policyId)!;

  // Approved (either by AI or supervisor override).
  const approved =
    session.supervisorOverride?.covered ?? session.decision.covered;

  if (!approved) {
    const notification = {
      title: "Claim update",
      body: `Hi ${customer.name}, unfortunately your plan does not cover this incident. Specifically: ${session.decision.policy_clauses_cited[0] ?? session.decision.reason}. For immediate roadside help, partner services such as AAA, Better World Club, or Allstate Roadside (paid) can usually dispatch within an hour. Questions or appeals: email ${SUPPORT_EMAIL}.`,
      contactEmail: SUPPORT_EMAIL,
    };
    const next = updateSession(id, { notification, status: "completed" });
    return NextResponse.json(next);
  }

  const mobileRepairAllowed = policy.tier !== "Basic";
  const maxTowMiles = policy.tier === "Premium" ? 100 : policy.tier === "Standard" ? 50 : 25;

  const nba = selectNextBestAction({
    intake: session.intake,
    claimLocation: CLAIM_LOCATION,
    mobileRepairAllowed,
    maxTowMiles,
  });

  const notification = {
    title: "Help is on the way",
    body: nba.garage
      ? `Hi ${customer.name}, ${nba.action === "dispatch_mobile_repair" ? "mobile repair" : "a tow"} from ${nba.garage.name} has been dispatched, ETA ~${nba.estimated_eta_minutes} minutes. Questions: ${SUPPORT_EMAIL}.`
      : `Hi ${customer.name}, we couldn't find an approved garage in range. A partner roadside service will be in touch shortly. Questions: ${SUPPORT_EMAIL}.`,
    contactEmail: SUPPORT_EMAIL,
  };

  const next = updateSession(id, { nba, notification, status: "completed" });
  return NextResponse.json(next);
}
