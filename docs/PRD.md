# Insurance Co-Pilot — Product Requirements Document

**Author:** Abhijith Nagaraja (EM Candidate, Scale AI)

**Date:** 2026-05-19

**Version:** v0.1 (Prototype)

## Vision

Roadside assistance today is a 10–15 minute phone call: a human agent gathers facts by ear, looks up the policy in one system, finds a garage in another, and types notes into a third. Our **co-pilot** collapses that into a ~90-second voice conversation that handles intake, coverage decisioning, dispatch selection, and customer update — while routing every ambiguous case to a human supervisor with full context already structured. The goal is not to replace agents; it is to make each agent 4–5× more productive by automating the routine 80% and giving them a clean queue of the interesting 20%.

## Key Features (MVP)

| # | Feature | Description |
|---|---|---|
| 1 | **Voice intake** | Browser-based voice agent conducts the conversation, asks intelligent follow-ups, extracts a structured claim (location, vehicle, situation, severity, drivability). |
| 2 | **Grounded coverage check** | LLM compares the structured claim against the customer's policy and returns a decision with verbatim policy clauses cited. |
| 3 | **Confidence-gated decisioning** | Every decision includes `confidence` and `requires_human_review`. Ambiguous or low-confidence cases never auto-decide — they land in the supervisor queue. |
| 4 | **Next best action** | If covered, the system selects a garage by distance, service-match, and approval status, and recommends tow vs. mobile repair. |
| 5 | **Customer notification** | In-app SMS-style update with decision, action, ETA, and a contact email for follow-up or appeal. Verbatim clause citation on every denial. |
| 6 | **Supervisor (co-pilot) UI** | Live view of transcript, structured intake state, and AI's draft decision with reasoning; supports approve / override / request-more-info. |

## Prioritization

**P0 — MVP (features 1–6):** not independently shippable. The product thesis requires the full loop — voice → coverage → action → notification, with human override at any step. Riskiest assumption: whether grounded LLM decisioning plus a human override loop is trustworthy on real claims. ROI cannot be validated without closing that loop.

**P1 — production hardening (weeks 6–18):** real telephony (Twilio / LiveKit), production-grade voice (OpenAI Realtime), multi-document RAG (policy + riders + addenda + claim history), live garage / dispatch integrations, evaluation harness, PII redaction, immutable audit log, per-state regulatory config.

**P2 — product expansion (6+ months):** collision claims with photo-based damage assessment, multi-language (Spanish, Mandarin), fraud-pattern detection, self-service mobile entry point.

## Milestones

| Phase | Time frame | Goal | Exit criteria |
|---|---|---|---|
| **Prototype** | Week 0 | Demo end-to-end flow on synthetic data | 3 demo scenarios working live; internal review passed |
| **Pilot** | Weeks 1–6 | One region, one policy product, ~50 real claims/day; human agent shadows every AI decision | ≥90% AI–human decision agreement; <60s p95 intake→decision; zero auto-deny errors |
| **Shadow** | Weeks 7–10 | Production data; AI runs but does not act, humans see suggestions | Agreement holds at scale; audit log + PII redaction validated |
| **Limited GA** | Weeks 11–18 | AI handles auto-approve and unambiguous auto-deny paths; humans review the rest | ≥80% auto-resolution rate; CSAT ≥ baseline; zero regulatory escalations |
| **GA** | Week 19+ | Default channel for roadside assistance | Cost-per-claim down ≥40%; agent capacity 3–4× baseline |

## Technical Risks

| Risk | Mitigation |
|---|---|
| **Hallucinated coverage decision** (AI invents or misreads a policy clause) | Verbatim-clause-citation guardrail + substring verifier against source policy; any failure forces `requires_human_review` |
| **ASR errors on accents, noise, codeswitching** degrade intake quality | Live transcript visible to supervisor; structured intake confirmed back to caller; parser ambiguity escalates |
| **Latency under production load** | Prompt caching on policy docs; streaming responses; per-policy hot path; degrade gracefully to text if voice latency spikes |
| **PII handling + regulatory audit (state-by-state insurance regs)** | Redaction at log boundary; encrypted-at-rest transcripts; immutable decision trail; per-state config layer |
| **Voice agent fails mid-call** | Text-input fallback; supervisor can take over the session live with full context already structured |
| **Customer trust on auto-deny** | Every denial cites verbatim clause + contact email for appeal; ombuds path; never auto-deny on inference, only on direct clause match |

## AI Integration

**Models.** Anthropic Claude Sonnet 4.6 for both intake conversation and coverage reasoning — one model reduces operational surface and is sufficient for both tasks. Haiku 4.5 is a future cost optimization for intake alone, deferred until eval data shows headroom.

**Grounding.** Policy ID is a known key per customer. The system looks up the exact policy document(s) bound to that customer — no semantic search at MVP scale. Full policy text is injected into the coverage-check prompt with prompt caching enabled, so per-call cost approximates the size of the structured intake payload only. V1 evolves to embedded RAG when each customer's corpus exceeds a single document (riders, addenda, prior claim history).

**Decision shape.** All AI outputs are structured via Anthropic tool use. The coverage check returns `{covered, reason, policy_clauses_cited[], confidence, requires_human_review}`. The schema is the contract between the LLM, the supervisor UI, and the downstream workflow — one source of truth, audit-ready by construction.

**Guardrails.**

- Verbatim-clause-citation verifier: each cited clause is substring-matched against the source policy; any failure downgrades confidence and forces human review.
- Confidence gate: any non-`high` confidence escalates to a human supervisor.
- Auto-deny only when an unambiguous clause directly supports the denial; never on inference.
- PII redaction at the log boundary.

**V2 — damage assessment.** For collision claims, customers upload photos via a follow-up link. A vision-capable model (Claude with image input, or a fine-tuned specialist — chosen by eval) classifies damage type and severity, drafts a repair-cost estimate from a parts/labor catalog, and routes a confidence-scored recommendation through the same human-review gate. This expands the product from roadside (~30% of claims volume) to collision (~60%), with damage triage as the central new AI capability.
