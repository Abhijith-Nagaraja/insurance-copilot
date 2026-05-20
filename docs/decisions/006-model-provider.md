# ADR-006: Model provider choice — Anthropic for prototype, multi-vendor in production

- **Status:** Accepted
- **Date:** 2026-05-19
- **Owner:** Abhijith Nagaraja

## Context
ADR-004 fixed the model *tier* (Sonnet 4.6) within Anthropic, but did not justify the provider choice itself. Four credible options exist: Anthropic Claude, OpenAI GPT, Google Gemini, xAI Grok. Each has different strengths against this product's specific needs — structured-decision reliability, prompt caching for full-document grounding, voice quality, regulated-industry posture, and operational cost. This decision deserves its own record because the interviewer will probe it.

## Decision

- **Prototype:** Anthropic Claude Sonnet 4.6 for all LLM calls (intake + coverage check).
- **Production:** model-agnostic at the integration boundary. Every LLM call goes through `lib/llm/client.ts`. The choice of provider is per-step and evaluated continuously:
  - **Coverage decision:** Anthropic Claude (default — reasons below).
  - **Voice agent:** OpenAI Realtime API (already named in ADR-003 as the V1 voice upgrade).
  - **High-volume intake** (if cost pressure justifies): candidate for Gemini Flash or GPT-4o-mini, decided by eval.
  - **Vision (V2 damage assessment):** decided by eval against a labeled damage-photo dataset; no a priori preference.

The architecture is **multi-vendor by design** even at the prototype stage; the prototype just happens to instantiate one vendor.

## Driving factors (for picking Anthropic for the prototype)

1. **Tool-use reliability for the structured `CoverageDecision` schema.** Claude reliably emits exactly the schema we define via tool use. GPT-4o is broadly comparable. Gemini and Grok are less battle-tested under our schema patterns. In a regulated product where the structured output *is* the audit trail, lowest schema-drift wins.
2. **Explicit prompt caching.** Anthropic exposes `cache_control` per content block. We can pin the full policy document and pay near-zero incremental cost on every turn within a claim. OpenAI's caching is implicit (less observable, harder to defend cost projections). Gemini has context caching with different semantics. For our "stuff the whole policy into the prompt" grounding pattern, explicit caching matters.
3. **Operational coherence with the build environment.** The prototype is being built with Claude Code. Running the Anthropic SDK at runtime extends the same vendor relationship — one contract, one billing surface, one rate-limit model. Material for a 5h build budget.
4. **Strong instruction-following on safety/refusal.** "Never auto-deny on inference" is a hard product rule (ADR-005). Claude's adherence to negative constraints is a measurable risk reducer for an insurance product where wrong denies cause regulatory and reputational harm.

## Alternatives considered

| Provider | Strengths | Weaknesses for this use case | Verdict |
|---|---|---|---|
| **Anthropic Claude (Sonnet 4.6)** | Reliable tool use; explicit prompt caching; strong instruction-following; mature TS SDK | No native voice; slightly higher unit cost than some alternatives | **Chosen for prototype + coverage in prod** |
| **OpenAI (GPT-4o / GPT-4.1)** | Best voice solution (Realtime API); strong tool use; wide ecosystem; cheaper at low end | Implicit caching (less controllable); occasional schema drift on tool use | **Chosen for voice in prod (V1)** |
| **Google Gemini (2.5 Pro / Flash)** | Massive context (1M+); aggressive Flash pricing; strong on long-doc reasoning | Tool use historically less reliable; TS SDK less mature; 1M context is overkill for our 2–3 page policies | **Candidate for high-volume intake step in prod, post-eval** |
| **xAI Grok** | Competitive reasoning benchmarks; reasonable pricing | Smallest ecosystem; less mature tool use; insufficient track record for regulated insurance work | **Rejected for production; revisit in 12 months** |

## Trade-offs accepted

- **Single-vendor prototype.** We will not demonstrate multi-provider routing in the prototype — the abstraction is in place, but only one impl. Acceptable: the interview discussion can defend the architecture; the demo doesn't need to prove the architecture's flexibility.
- **No native voice from the chosen provider.** Web Speech + Anthropic LLM is the prototype path (ADR-003). Production migrates voice to OpenAI Realtime independently of the coverage-decision provider. This is multi-vendor from day one in production.
- **Slightly higher unit cost than Gemini Flash** for the intake step. Mitigated by prompt caching on the policy document. Re-evaluate at production traffic levels.
- **Vendor risk.** Single-vendor dependency in the prototype is acceptable; the production design's integration-layer abstraction is what mitigates this long-term.

## Follow-ups

- [ ] Implement `lib/llm/client.ts` as the single integration boundary. Even with one impl, the seam is the architectural point.
- [ ] Define an eval harness (P1) that runs the same claim against multiple providers and reports decision agreement, latency, and cost. Without this, "multi-vendor in production" is unfounded talk.
- [ ] Capture model + version + prompt-hash in the audit log for every decision, so a future eval can replay historical claims against alternative providers.
- [ ] If the interview pushes on Grok specifically: the honest answer is "track record in regulated industries is the gap, not capability — we'd revisit in 12 months."
