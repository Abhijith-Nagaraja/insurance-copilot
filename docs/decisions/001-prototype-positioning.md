# ADR-001: Prototype positioning — balanced, working end-to-end

- **Status:** Accepted
- **Date:** 2026-05-19
- **Owner:** Abhijith Nagaraja

## Context
The case study is a 5–6h time-boxed prototype + 2-page PRD for an Insurance Co-Pilot, evaluated in a 60-minute live walkthrough. The brief explicitly de-prioritises UI polish ("focus on UX, how it works"), but the live interview will probe both technical depth and product/business sense. Three plausible positionings exist for what "done" looks like.

## Decision
We will build a **balanced** prototype: voice agent works end-to-end using browser-native voice APIs (no telephony), real RAG over 2–3 synthetic policy documents, a visible human-observer (co-pilot) panel, and a fake in-app SMS for the customer notification. We will not polish UI unless all core features land with time to spare.

## Driving factors
1. **Evaluation weights all three dimensions** — functionality + AI integration + human↔AI interaction. A pure "demo-magic" build is fragile under live questioning; a pure "depth" build doesn't visibly demonstrate the AI flow. Balanced is the only positioning that scores on every rubric line.
2. **5–6h budget is the binding constraint.** Both extremes (real telephony stack OR a production-grade backend) blow the budget on infrastructure that doesn't change the evaluation score.
3. **Live demo risk.** A recorded backup video is allowed; that lets us favor real-but-simple over fake-but-flashy without taking on stage-fright risk.
4. **The "co-pilot" framing is the product thesis.** A human-observer UI is non-negotiable — it's what differentiates this from a generic chatbot and directly maps to the customer's existing workflow.

## Alternatives considered
- **A. Demo-magic** (real voice telephony, slick UI, lighter backend) — rejected. Eats the budget on voice infra and polish; nothing left for the human-observer panel or defensible AI logic.
- **B. Technical depth** (clean backend, real RAG, faked voice via text input + TTS playback) — rejected. The brief explicitly names "voice agent conversation" as a deliverable; faking it undercuts the core demo moment.

## Trade-offs accepted
- Voice quality will be browser-API level (Web Speech), not ElevenLabs/OpenAI Realtime quality. We'll address this in the PRD as a V1 upgrade.
- No persistence layer (in-memory state). Acceptable for a single-session demo; called out as a production risk in the PRD.
- No authentication, no multi-tenant, no real dispatch. All explicitly out-of-scope per the brief.

## Follow-ups
- [ ] ADR-002: stack choice (frontend / backend / language).
- [ ] ADR-003: voice tech (browser STT/TTS vs. hosted realtime API).
- [ ] ADR-004: LLM choice + RAG approach for coverage check.
- [ ] ADR-005: synthetic data set (policies, garages, customer scenarios).
- [ ] If time permits at the end: polish pass on the human-observer UI (most visible during demo).
