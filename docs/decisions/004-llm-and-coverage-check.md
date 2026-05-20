# ADR-004: LLM choice + coverage-check grounding

- **Status:** Accepted
- **Date:** 2026-05-19
- **Owner:** Abhijith Nagaraja

## Context
The coverage check is the highest-stakes AI step: it decides whether the customer's claim is honored. Three entangled choices: which model, how to ground the decision in policy documents, and what shape the AI's output takes.

## Decision

### Model
- **Claude Sonnet 4.6** for both the intake conversation and the coverage check. Single model across the flow.
- **Prompt caching** enabled on the policy document portion of the coverage-check prompt.

### Grounding (RAG strategy)
- **Policy-ID lookup + full-document prompt stuffing.** When the voice agent has captured the policy ID, the app looks up the matching policy in a local dataset and injects the full policy text into the coverage-check prompt. No embeddings, no vector DB, no chunking.

### Output shape
The coverage check returns a structured `CoverageDecision` via Anthropic tool use:

```ts
type CoverageDecision = {
  covered: boolean;
  reason: string;              // 1-2 sentence explanation, written for the human reviewer
  policy_clauses_cited: string[]; // verbatim quotes from the policy text
  confidence: "low" | "medium" | "high";
  requires_human_review: boolean; // true when confidence != high OR ambiguous coverage
};
```

The app uses `requires_human_review` as a hard gate: when true, the customer is told "we're reviewing your claim with a specialist" and the case lands in the human-observer queue instead of auto-progressing to next-best-action.

## Driving factors
1. **Sonnet 4.6 is the right capability tier** for both tasks — natural dialog and clause-level policy reasoning. Opus would add latency for no measurable quality gain on 2-3 page synthetic policies. Haiku risks being too literal for natural conversation.
2. **Prompt caching makes full-document grounding nearly free.** Policy text is the bulk of the prompt and is reused across turns; the cache hit rate approaches 100% within a single claim flow. This directly addresses the cost objection an interviewer will raise.
3. **RAG with embeddings is architectural theater at this scale.** Three synthetic policies fit in context with room to spare. Building a vector pipeline costs an hour of build time and produces *worse* answers (retrieval errors, context fragmentation) than stuffing the full doc.
4. **Policy ID is a known key.** Real insurance systems pull the exact policy bound to the customer — they don't "search" for it. Modeling the prototype on that reality is more defensible than building a search index that wouldn't exist in production.
5. **Structured output via tool use** gives us audit logs for free: the same payload renders into the human-observer panel, persists as the decision record, and gates the next workflow step. One source of truth.
6. **`requires_human_review` is the human↔AI design point.** It directly maps to the rubric's "how AI is thoughtfully incorporated including human↔AI interaction." The AI never silently denies — borderline cases always escalate. This is the co-pilot, not the autopilot.

## Alternatives considered
- **Sonnet for intake, Opus 4.7 for coverage** — rejected. Overkill on tiny synthetic policies; doubles latency on the most user-visible step.
- **Haiku 4.5 for intake, Sonnet for coverage** — rejected. Haiku may flatten the intake conversation; the per-call savings aren't worth the demo risk.
- **Real RAG with embeddings + vector DB** — rejected for the prototype. Will be named in the PRD as the V1 approach when the policy corpus grows beyond a single document per customer (riders, addenda, prior amendments, claim history).
- **Free-form text output** (no tool use) — rejected. Hard to render in the observer panel; hard to gate downstream actions on; no clean audit trail.
- **Auto-deny on low confidence** — rejected on principle. Wrong default for an insurance product; auto-denials destroy trust. Default to human review.

## Trade-offs accepted
- **No retrieval evaluation harness.** With full-document stuffing there's nothing to retrieve, so we can't measure retrieval recall. Acceptable for the prototype; PRD names this as a V1 deliverable.
- **Single-policy assumption.** Real customers have policies plus riders, addenda, exclusion schedules. The prototype assumes one self-contained policy document per customer.
- **Latency from a single big prompt.** ~2-3k tokens of policy text in every coverage call. Prompt caching mitigates this on the second and later calls; first call eats the full TTFT. Acceptable.
- **Hallucinated clause citations.** Tool-use schema cannot enforce that `policy_clauses_cited[]` strings are verbatim from the policy. Mitigation: post-call verification — substring-match each cited clause against the source policy text; if any miss, downgrade `confidence` to `low` and force `requires_human_review=true`.

## Follow-ups
- [ ] ADR-005: synthetic data (policies, garages, customer scenarios).
- [ ] Implement the post-call clause-citation verifier (`lib/coverage/verifier.ts`).
- [ ] Decide where the policy ID enters the flow — voice agent asks for it, or it's pre-bound to the session for demo simplicity?
- [ ] PRD: in "Technical Risks," call out hallucinated coverage decisions as the top risk; in "AI integration," describe the V1 RAG upgrade and the eval harness.
