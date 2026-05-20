# ADR-005: Synthetic data set + demo scenarios

- **Status:** Accepted
- **Date:** 2026-05-19
- **Owner:** Abhijith Nagaraja

## Context
The brief allows (and expects) synthetic data. The data set isn't just test fixtures — it defines which features the live demo actually shows and shapes the PRD's "Key Features" section. The wrong choice produces a demo that exercises one code path; the right choice exercises the full coverage-decision tree in three minutes.

## Decision

### Customers (3)

| ID | Name | Policy ID | Tier |
|---|---|---|---|
| C-001 | Maria Chen | POL-PREMIUM-001 | Premium |
| C-002 | David Park | POL-BASIC-001 | Basic |
| C-003 | Sara Williams | POL-STANDARD-001 | Standard |

### Policies (3 synthetic markdown docs, ~1.5–2 pages each)

- **POL-PREMIUM-001 (Premium):** tow up to 100mi to any garage, mobile repair, rental car up to 5 days, 24/7 priority. Excludes: off-road incidents, unpaid premiums.
- **POL-STANDARD-001 (Standard):** tow up to 50mi, mobile repair, no rental, weather-related incidents covered up to $500/year. Excludes: off-road, commercial use.
- **POL-BASIC-001 (Basic):** tow up to 25mi to approved garages only, no mobile repair, no rental. Excludes: off-road, commercial use, cosmetic-only damage.

Three tiers mirror how real consumer auto insurance stacks (Basic/Standard/Premium). The policy-ID lookup feels like a real system, not a two-row toy.

### Garages (6, geo-distributed)

JSON list shape:
```ts
type Garage = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  services: ("tow" | "mobile_repair" | "tire" | "battery" | "bodywork")[];
  hours: "24x7" | "9-6";
  approved_by_insurer: boolean;
};
```

Six is enough that the "nearest qualifying garage" call has multiple candidates without making the data feel scripted.

### Three demo scenarios

These are the live-walkthrough script. Each exercises a different branch of the coverage decision tree.

**1. Happy path — Maria (Premium), battery dead on the highway**
- Intake: "My car won't start, I'm on Highway 101 near mile 23, I think it's the battery."
- Coverage: ✅ covered, `confidence: high`, `requires_human_review: false`.
- NBA: dispatch mobile-repair from nearest garage offering `battery` service.
- Notification (fake in-app SMS): "Mobile repair from Caltrans Auto, ETA 35 min. Questions: support@insureco-demo.com."
- **Demo talking point:** end-to-end automated path. The ROI story — minutes instead of a 15-min phone call.

**2. Human-escalation — David (Basic), front bumper scrape, drivable**
- Intake: "I scraped a guardrail, the bumper is hanging but I can drive. I'm in a parking lot off Mission St."
- Coverage: ⚠️ `confidence: low`, `requires_human_review: true`. The Basic plan excludes cosmetic-only damage; whether the bumper is structural or cosmetic is judgment.
- NBA: blocked. Case appears in the supervisor queue with: full transcript, structured intake, AI's draft decision + reasoning + cited clause, and Approve / Override / Request more info actions.
- Notification: "A specialist is reviewing your case, you'll hear back in about 5 minutes."
- **Demo talking point:** *this is the co-pilot.* Show the supervisor UI, let the human review the AI's draft and override. Maps directly to the "human↔AI interaction" rubric line.

**3. Hard deny — Sara (Standard), off-road in a state park**
- Intake: "I drove down a fire road in the state park and got stuck in a ditch."
- Coverage: ❌ not covered, `confidence: high`, `requires_human_review: false`. Off-road exclusion is a verbatim, unambiguous clause; customer's words match it directly.
- NBA: not applicable. Surface a partner service (paid third-party roadside) as a graceful next step.
- Notification: "Unfortunately your plan doesn't cover off-road incidents [cited clause]. Here's a partner roadside service you can use. Questions or appeal? Email support@insureco-demo.com."
- **Demo talking point:** the AI doesn't just say "denied" — it cites the exact clause, explains the gap, offers a partner option, and provides a human contact for appeals. The "always provide an off-ramp" product principle.

### Product rule: when does the AI auto-decide vs. escalate?

- **Auto-approve** (high confidence + clear coverage): proceed to NBA, customer gets dispatch notification.
- **Auto-deny** (high confidence + clearly excluded by a verbatim policy clause): customer is denied *with* the cited clause and a contact email for follow-up. The clause citation + email are non-negotiable — they're what keeps auto-deny defensible.
- **Human review** (any case where `confidence != high`, OR where the AI's reasoning isn't directly supported by a verbatim policy clause): blocked from auto-progression; routed to supervisor queue.

This rule is what we defend in the interview against "what if the AI is wrong?" — the AI is allowed to be confident *only* when it can point at the exact policy clause that produced its answer.

## Driving factors
1. **Three scenarios cover the three branches.** Happy / escalate / deny exercises every code path. A fourth scenario would be polish, not coverage.
2. **Three tiers make policy lookup feel real.** Two-tier data reads as "demo;" three reads as "system."
3. **Verbatim clause citation is the guardrail that lets auto-deny exist.** Without it, a wrong AI deny is an unaccountable AI deny. With it, every deny is auditable.
4. **The follow-up email is a customer-trust off-ramp.** It also flags to the interviewer that we understand insurance products are regulated and customers have appeal rights.

## Alternatives considered
- **Two policies only** — rejected, makes the lookup feel trivial.
- **Adding a "lapsed payment" policy** as the third — rejected. It tests an admin-status exclusion, which is interesting but redundant with the off-road exclusion already covered by scenarios 2/3. A Standard tier expands the product story instead.
- **Route all denials through human review on principle** — rejected. Floods the supervisor queue with trivial decisions, collapses the AI's value, and is operationally unrealistic. The right principle is "never auto-deny *ambiguous* cases," not "never auto-deny."
- **Adding a fraud scenario** — rejected. Big topic, deserves a real treatment, doesn't fit the 5h budget. Named in the PRD as a V1+ deliverable.

## Trade-offs accepted
- **No claim history per customer.** Real systems weight frequent claimants; the prototype doesn't.
- **No geocoding.** "Highway 101 mile 23" is captured as a free-text string and matched to a synthetic lat/lng. PRD names real geocoding as V1.
- **English only.** No multi-language. Flagged in PRD.
- **No fraud detection.** Flagged in PRD as V1+.
- **Static garage data.** No real-time availability, no live ETA. Synthetic lat/lng + static ETA estimate. Flagged in PRD.

## Follow-ups
- [ ] Author the three policy documents as `data/policies/POL-*.md`.
- [ ] Author the garage list as `data/garages.json`.
- [ ] Author the customer list as `data/customers.json`.
- [ ] Pre-bind a customer to the demo session via URL param (`?customer=C-001`) so the voice agent doesn't have to ask for a policy ID — saves 20 seconds in every demo run.
- [ ] Define the partner-service redirect URL/text for scenario 3.
- [ ] PRD "Key Features" section anchors on these three scenarios.
