# InsureCo Co-Pilot — Prototype

AI co-pilot for roadside-assistance claims. Voice intake → grounded coverage check → next-best-action → fake SMS, with a live supervisor panel for ambiguous cases.

Built as a take-home for Scale AI (Engineering Manager case study). See [`docs/PRD.md`](docs/PRD.md) for the product spec and [`docs/decisions/`](docs/decisions/) for the ADRs.

## Setup

```bash
cp .env.local.example .env.local       # then paste your ANTHROPIC_API_KEY
npm install
npm run dev
```

Open `http://localhost:3000` in **Chrome** (Web Speech API support).

## Demo script

1. **Happy path:** Pick **Maria Chen** (Premium). Click **Talk**. Say: *"My car won't start, I'm on Highway 101 near mile 23, I think it's the battery."* The agent will ask a couple of follow-ups, then auto-approve coverage and dispatch mobile repair.
2. **Human escalation:** Pick **David Park** (Basic). Click **Talk**. Say: *"I scraped a guardrail. My front bumper is hanging but I can still drive."* The coverage check returns low confidence → supervisor panel becomes active. Approve or deny in the supervisor pane.
3. **Hard deny:** Pick **Sara Williams** (Standard). Click **Talk**. Say: *"I drove down a fire road in the state park and got stuck."* High-confidence deny citing the off-road exclusion clause; partner referral surfaced in the notification.

## Tests

```bash
npm test
```

Tests cover the verbatim-clause verifier and the next-best-action selector — the two pure-logic components where regressions would silently break the demo.

## Architecture

Single Next.js (App Router) app, TypeScript, Tailwind. Anthropic Claude Sonnet 4.6 server-side with tool-use for structured outputs. Browser Web Speech API for voice. In-memory session store. See [`docs/decisions/`](docs/decisions/).
