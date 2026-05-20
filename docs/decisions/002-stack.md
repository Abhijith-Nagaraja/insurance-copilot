# ADR-002: Stack — Next.js (TypeScript)

- **Status:** Accepted
- **Date:** 2026-05-19
- **Owner:** Abhijith Nagaraja

## Context
With positioning fixed as a balanced, end-to-end prototype (ADR-001), the stack must let us land voice + AI + UI + a co-pilot panel inside a 5–6h budget. The brief names AI coding tools (Replit, Lovable, Cursor) and rewards "effective use" of them on the rubric.

## Decision
We will build a single **Next.js (App Router) + TypeScript** application. Server routes (Route Handlers / Server Actions) replace a separate backend. UI is React on the same project. Anthropic SDK is called server-side. State is in-memory for the prototype.

## Driving factors
1. **One stack, one deploy.** Next.js collapses frontend, API, and server-side AI calls into a single codebase, which is the only realistic way to ship the four required features (claim intake UI, voice, AI flow, observer panel) in 5–6 hours.
2. **AI-coding-tool fit.** The named tools in the brief generate Next.js/TS code more reliably than any other stack — this directly maps to the "effective use of AI coding tool" rubric line.
3. **Browser voice APIs are native here.** Web Speech API runs in the React client without bridging layers; same code path for a future hosted-voice upgrade.
4. **Anthropic SDK first-class in TS.** Prompt caching, structured output (tool use), and streaming all work cleanly server-side with no Python interop.

## Alternatives considered
- **Python (FastAPI) + React/Streamlit** — rejected. Two languages, two runtimes, more glue. Streamlit ships fast but can't do the co-pilot multi-panel UI cleanly; React+FastAPI doubles the build time.
- **Java/Spring Boot + React** — rejected. Spring Boot's verbosity and slower iteration loop don't survive a 5h budget. Java's voice/AI ecosystem is weaker; the choice would read as "picked what I know" rather than "picked the right tool."

## Trade-offs accepted
- TypeScript isn't the owner's primary language. Mitigated by AI coding tools handling most boilerplate; the interesting logic (AI orchestration, RAG, state) is small and isolated.
- No real persistence layer (in-memory). Acceptable for a single-session demo; flagged as a production risk in the PRD.
- Vendor lock-in to the Next.js model (Server Components, App Router). Fine for a prototype.

## Follow-ups
- [ ] ADR-003: voice tech choice.
- [ ] ADR-004: LLM + RAG approach.
- [ ] Project scaffolding: `npx create-next-app@latest` with TS, App Router, Tailwind (Tailwind is the lowest-effort styling, doesn't count as "polish").
- [ ] Define folder structure: `app/` (routes + UI), `lib/` (AI, RAG, voice helpers), `data/` (synthetic policies, garages).
