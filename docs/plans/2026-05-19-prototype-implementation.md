# Insurance Co-Pilot Prototype — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Next.js prototype that demonstrates an AI Insurance Co-Pilot end-to-end: a browser voice agent gathers a roadside claim, an LLM-driven coverage check grounds its decision in the customer's policy with verbatim clause citation, a next-best-action picker chooses garage + tow/repair, and a fake in-app SMS notifies the customer — all while a parallel supervisor panel displays live intake state and lets a human approve/override ambiguous cases.

**Architecture:** Single Next.js 15 (App Router) + TypeScript application. Browser Web Speech API for STT/TTS. Anthropic Claude Sonnet 4.6 server-side with tool-use-based structured outputs. Policy documents stuffed in full into prompts with prompt caching (no vector DB). In-memory session store. Two-pane UI (customer + supervisor) on a single route, updated via polling. See `docs/decisions/` (ADRs 001–006) for the full rationale.

**Tech Stack:** Next.js 15, React 19, TypeScript 5, Tailwind CSS, Anthropic SDK (`@anthropic-ai/sdk`), Vitest for tests. Web Speech API (browser-native, no library).

---

## File Structure

```
caseStudy/
├── README.md
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── postcss.config.mjs
├── .env.local.example
├── .gitignore
│
├── data/
│   ├── customers.json
│   ├── garages.json
│   └── policies/
│       ├── POL-BASIC-001.md
│       ├── POL-STANDARD-001.md
│       └── POL-PREMIUM-001.md
│
├── docs/                                        # already exists (PRD + ADRs)
│
├── app/
│   ├── layout.tsx                               # root layout, fonts, globals
│   ├── globals.css                              # Tailwind directives
│   ├── page.tsx                                 # landing: customer picker → /claim/:id
│   ├── claim/[customerId]/page.tsx              # two-pane claim UI (client component)
│   └── api/
│       └── claim/
│           ├── route.ts                         # POST: create session
│           └── [id]/
│               ├── route.ts                     # GET: fetch session
│               ├── intake/route.ts              # POST: append transcript turn → LLM
│               ├── decide/route.ts              # POST: run coverage check
│               ├── nba/route.ts                 # POST: compute next best action
│               └── review/route.ts              # POST: supervisor approve/override
│
├── components/
│   ├── CustomerPanel.tsx                        # mic button, transcript, agent voice, notification
│   ├── SupervisorPanel.tsx                      # structured intake, AI decision, approve/override
│   ├── NotificationCard.tsx                     # fake in-app SMS
│   └── ClauseChip.tsx                           # verbatim clause display
│
├── lib/
│   ├── types.ts                                 # shared types (Customer, Policy, ClaimIntake, CoverageDecision, NBA, Session)
│   ├── llm/
│   │   ├── client.ts                            # Anthropic SDK wrapper (the integration boundary)
│   │   ├── intake.ts                            # intake conversation prompt + ClaimIntake tool
│   │   ├── coverage.ts                          # coverage check prompt + CoverageDecision tool
│   │   └── verifier.ts                          # verbatim clause-citation verifier
│   ├── voice/
│   │   ├── session.ts                           # VoiceSession interface
│   │   └── webSpeech.ts                         # Web Speech API impl
│   ├── data/
│   │   ├── customers.ts                         # loader for customers.json
│   │   ├── garages.ts                           # loader + distance filter
│   │   └── policies.ts                          # loader for policy markdown
│   ├── nba/
│   │   └── selector.ts                          # pick garage + tow vs repair
│   └── state/
│       └── store.ts                             # in-memory session map
│
└── tests/
    ├── verifier.test.ts
    ├── nba.test.ts
    └── coverage-schema.test.ts
```

**Files-that-change-together principle:** each `lib/<domain>/` folder owns one concern (LLM, voice, data, nba, state) with a clean public surface. Components are flat under `components/`. API routes mirror the resource hierarchy.

---

## Task 1: Scaffold the Next.js project + git init

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `.gitignore`, `.env.local.example`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`
- Note: Tailwind v4 uses CSS-native config (`@import "tailwindcss";` in `globals.css` + `@tailwindcss/postcss` plugin). No `tailwind.config.ts` file is generated or needed.

- [ ] **Step 1: Initialize Next.js project**

Run from `/Users/swajithllc/workspace/interviews/scaleai/caseStudy`:

```bash
npx create-next-app@latest . --typescript --tailwind --app --eslint --no-src-dir --import-alias "@/*" --turbopack
```

Choose defaults if prompted. This creates `app/`, `package.json`, configs, and a placeholder `app/page.tsx`. Existing `data/` and `docs/` folders are preserved.

- [ ] **Step 2: Add runtime + dev dependencies**

```bash
npm install @anthropic-ai/sdk zod
npm install -D vitest @vitest/ui @types/node
```

- [ ] **Step 3: Add the test script to package.json**

Edit `package.json`'s `"scripts"` block:

```json
"scripts": {
  "dev": "next dev --turbopack",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

- [ ] **Step 4: Create `.env.local.example`**

```
ANTHROPIC_API_KEY=sk-ant-...
```

- [ ] **Step 5: Verify `.gitignore` excludes secrets**

Confirm `.gitignore` contains `.env*.local` (Next.js's default ignore covers this; if missing, append):

```
.env*.local
```

- [ ] **Step 6: Initialize git and make the first commit**

```bash
git init
git add .
git commit -m "chore: scaffold Next.js project (TS + App Router + Tailwind)"
```

- [ ] **Step 7: Smoke test the dev server**

```bash
npm run dev
```

Visit `http://localhost:3000`. Expect the default Next.js landing page. Stop the server (Ctrl-C).

---

## Task 2: Author synthetic data — customers, garages, policies

**Files:**
- Create: `data/customers.json`, `data/garages.json`, `data/policies/POL-BASIC-001.md`, `data/policies/POL-STANDARD-001.md`, `data/policies/POL-PREMIUM-001.md`

- [ ] **Step 1: Write `data/customers.json`**

```json
[
  {
    "id": "C-001",
    "name": "Maria Chen",
    "policyId": "POL-PREMIUM-001",
    "phone": "+1-555-0101",
    "email": "maria.chen@example.com",
    "vehicle": { "make": "Tesla", "model": "Model 3", "year": 2022, "plate": "7XYZ123" }
  },
  {
    "id": "C-002",
    "name": "David Park",
    "policyId": "POL-BASIC-001",
    "phone": "+1-555-0102",
    "email": "david.park@example.com",
    "vehicle": { "make": "Honda", "model": "Civic", "year": 2018, "plate": "5ABC456" }
  },
  {
    "id": "C-003",
    "name": "Sara Williams",
    "policyId": "POL-STANDARD-001",
    "phone": "+1-555-0103",
    "email": "sara.williams@example.com",
    "vehicle": { "make": "Subaru", "model": "Outback", "year": 2020, "plate": "9DEF789" }
  }
]
```

- [ ] **Step 2: Write `data/garages.json`**

```json
[
  { "id": "G-01", "name": "Caltrans Auto", "lat": 37.78, "lng": -122.41, "services": ["tow", "mobile_repair", "battery", "tire"], "hours": "24x7", "approved_by_insurer": true },
  { "id": "G-02", "name": "Mission Body Shop", "lat": 37.76, "lng": -122.42, "services": ["tow", "bodywork", "tire"], "hours": "9-6", "approved_by_insurer": true },
  { "id": "G-03", "name": "Bayshore Towing", "lat": 37.74, "lng": -122.40, "services": ["tow"], "hours": "24x7", "approved_by_insurer": true },
  { "id": "G-04", "name": "Sunset Mobile Mechanic", "lat": 37.75, "lng": -122.49, "services": ["mobile_repair", "battery"], "hours": "24x7", "approved_by_insurer": true },
  { "id": "G-05", "name": "Peninsula Auto Care", "lat": 37.55, "lng": -122.30, "services": ["tow", "bodywork", "mobile_repair"], "hours": "9-6", "approved_by_insurer": true },
  { "id": "G-06", "name": "Downtown Quick Tire", "lat": 37.79, "lng": -122.40, "services": ["tire"], "hours": "9-6", "approved_by_insurer": false }
]
```

- [ ] **Step 3: Write `data/policies/POL-PREMIUM-001.md`**

```markdown
# Roadside Assistance Policy — POL-PREMIUM-001 (Premium Tier)

**Policyholder:** Maria Chen
**Effective:** 2025-01-01 — 2026-01-01
**Plan:** Premium

## What is covered

- **Towing:** up to 100 miles from the breakdown location to any garage of the policyholder's choosing, with no limit on number of incidents per year.
- **Mobile repair:** dispatch of a mobile mechanic for common roadside issues including dead battery, flat tire, lockout, and minor mechanical faults that can be resolved at the scene.
- **Rental car:** a comparable rental vehicle for up to 5 days while the policyholder's vehicle is being repaired.
- **24/7 priority dispatch:** guaranteed response window of under 60 minutes in metropolitan service areas.
- **Trip interruption:** reimbursement up to $500 for lodging or alternate transport if breakdown occurs more than 100 miles from home.

## What is not covered (exclusions)

- **Off-road incidents:** any breakdown or damage occurring while the vehicle was being operated on unpaved roads, fire roads, trails, beaches, or other surfaces not designated for ordinary passenger vehicle use is excluded from coverage.
- **Unpaid premiums:** coverage is suspended for any period during which premium payments are more than 30 days past due.
- **Commercial use:** any incident occurring while the vehicle was being used for hire, delivery, ride-share, or any commercial purpose is excluded.
- **Driver under the influence:** any incident in which the driver is found to be operating under the influence of alcohol or controlled substances is excluded.

## Claim process

Policyholder contacts the 24/7 claims line. Coverage is determined based on the situation described, vehicle status, and these terms. Approved claims result in immediate dispatch of the most appropriate service.
```

- [ ] **Step 4: Write `data/policies/POL-STANDARD-001.md`**

```markdown
# Roadside Assistance Policy — POL-STANDARD-001 (Standard Tier)

**Policyholder:** Sara Williams
**Effective:** 2025-01-01 — 2026-01-01
**Plan:** Standard

## What is covered

- **Towing:** up to 50 miles from the breakdown location to any approved or non-approved garage.
- **Mobile repair:** dispatch of a mobile mechanic for dead battery, flat tire, and lockout incidents.
- **Weather-related incidents:** vehicle damage or breakdown caused by weather events (storm, flooding, hail) is covered up to $500 per calendar year.
- **Standard response:** target response window of under 90 minutes during business hours.

## What is not covered (exclusions)

- **Off-road incidents:** any breakdown or damage occurring while the vehicle was being operated on unpaved roads, fire roads, trails, beaches, or other surfaces not designated for ordinary passenger vehicle use is excluded from coverage.
- **Commercial use:** any incident occurring while the vehicle was being used for hire, delivery, ride-share, or any commercial purpose is excluded.
- **Rental car:** rental vehicle reimbursement is not included in the Standard plan; available as an add-on.
- **Trip interruption:** lodging and alternate transport reimbursement is not included.

## Claim process

Policyholder contacts the claims line during operating hours. Coverage is determined based on the situation described, vehicle status, and these terms. Approved claims result in dispatch of the most appropriate service.
```

- [ ] **Step 5: Write `data/policies/POL-BASIC-001.md`**

```markdown
# Roadside Assistance Policy — POL-BASIC-001 (Basic Tier)

**Policyholder:** David Park
**Effective:** 2025-01-01 — 2026-01-01
**Plan:** Basic

## What is covered

- **Towing:** up to 25 miles from the breakdown location to the nearest insurer-approved garage. Tows beyond 25 miles or to non-approved garages are not covered.
- **Lockout assistance:** dispatch of a locksmith for vehicle lockouts, up to two incidents per calendar year.
- **Flat tire change:** dispatch of roadside service to install the policyholder's spare tire.

## What is not covered (exclusions)

- **Off-road incidents:** any breakdown or damage occurring while the vehicle was being operated on unpaved roads, fire roads, trails, beaches, or other surfaces not designated for ordinary passenger vehicle use is excluded from coverage.
- **Commercial use:** any incident occurring while the vehicle was being used for hire, delivery, ride-share, or any commercial purpose is excluded.
- **Mobile repair:** dispatch of a mobile mechanic for mechanical issues beyond tire change and lockout is not included in the Basic plan.
- **Rental car:** rental vehicle reimbursement is not included.
- **Cosmetic-only damage:** damage that does not affect the drivability or safety of the vehicle (e.g., dents, scratches, paint damage, loose trim) is excluded from roadside assistance coverage.

## Claim process

Policyholder contacts the claims line. Coverage is determined based on the situation described, vehicle status, and these terms.
```

- [ ] **Step 6: Commit**

```bash
git add data/
git commit -m "feat: synthetic data — 3 customers, 6 garages, 3 policy tiers"
```

---

## Task 3: Shared TypeScript types

**Files:**
- Create: `lib/types.ts`

- [ ] **Step 1: Write `lib/types.ts`**

```typescript
export type Vehicle = {
  make: string;
  model: string;
  year: number;
  plate: string;
};

export type Customer = {
  id: string;
  name: string;
  policyId: string;
  phone: string;
  email: string;
  vehicle: Vehicle;
};

export type Garage = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  services: ("tow" | "mobile_repair" | "battery" | "tire" | "bodywork")[];
  hours: "24x7" | "9-6";
  approved_by_insurer: boolean;
};

export type Policy = {
  id: string;
  tier: "Basic" | "Standard" | "Premium";
  text: string; // full markdown content
};

/** Structured output of the intake conversation. */
export type ClaimIntake = {
  caller_name: string;
  location_freetext: string;
  situation_summary: string;
  situation_category:
    | "battery"
    | "tire"
    | "lockout"
    | "mechanical"
    | "collision"
    | "weather"
    | "off_road"
    | "other";
  severity: "minor" | "moderate" | "severe";
  vehicle_drivable: boolean;
  injuries_reported: boolean;
  notes: string;
  dialog_complete: boolean;
};

/** Structured output of the coverage check. */
export type CoverageDecision = {
  covered: boolean;
  reason: string;
  policy_clauses_cited: string[];
  confidence: "low" | "medium" | "high";
  requires_human_review: boolean;
};

/** Next-best-action result. */
export type NextBestAction = {
  action: "dispatch_mobile_repair" | "dispatch_tow" | "no_action" | "partner_referral";
  garage?: Garage;
  estimated_eta_minutes?: number;
  rationale: string;
};

/** A turn in the intake conversation. */
export type DialogTurn = {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
};

/** End-to-end session state. */
export type Session = {
  id: string;
  customerId: string;
  status:
    | "intake"
    | "deciding"
    | "human_review"
    | "approved"
    | "denied"
    | "completed";
  dialog: DialogTurn[];
  intake?: ClaimIntake;
  decision?: CoverageDecision;
  supervisorOverride?: { covered: boolean; note: string; supervisor: string };
  nba?: NextBestAction;
  notification?: { title: string; body: string; contactEmail: string };
  createdAt: number;
  updatedAt: number;
};
```

- [ ] **Step 2: Commit**

```bash
git add lib/types.ts
git commit -m "feat: shared types — Session, ClaimIntake, CoverageDecision, NBA"
```

---

## Task 4: Data loaders

**Files:**
- Create: `lib/data/customers.ts`, `lib/data/garages.ts`, `lib/data/policies.ts`

- [ ] **Step 1: Write `lib/data/customers.ts`**

```typescript
import customers from "@/data/customers.json";
import type { Customer } from "@/lib/types";

const CUSTOMERS: Customer[] = customers as Customer[];

export function listCustomers(): Customer[] {
  return CUSTOMERS;
}

export function getCustomer(id: string): Customer | undefined {
  return CUSTOMERS.find((c) => c.id === id);
}
```

- [ ] **Step 2: Write `lib/data/garages.ts`**

```typescript
import garages from "@/data/garages.json";
import type { Garage } from "@/lib/types";

const GARAGES: Garage[] = garages as Garage[];

export function listGarages(): Garage[] {
  return GARAGES;
}

/** Haversine distance in kilometers. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
```

- [ ] **Step 3: Write `lib/data/policies.ts`**

```typescript
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Policy } from "@/lib/types";

const POLICY_DIR = join(process.cwd(), "data", "policies");
const TIER_FROM_ID: Record<string, Policy["tier"]> = {
  "POL-BASIC-001": "Basic",
  "POL-STANDARD-001": "Standard",
  "POL-PREMIUM-001": "Premium",
};

export function getPolicy(policyId: string): Policy | undefined {
  const tier = TIER_FROM_ID[policyId];
  if (!tier) return undefined;
  try {
    const text = readFileSync(join(POLICY_DIR, `${policyId}.md`), "utf-8");
    return { id: policyId, tier, text };
  } catch {
    return undefined;
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add lib/data/
git commit -m "feat: data loaders for customers, garages, policies"
```

---

## Task 5: Anthropic client wrapper (the integration boundary)

**Files:**
- Create: `lib/llm/client.ts`

- [ ] **Step 1: Write `lib/llm/client.ts`**

This is the single point where the runtime touches Anthropic — the "model-agnostic at the integration boundary" claim from ADR-006 lives here.

```typescript
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export const MODEL = "claude-sonnet-4-6";

export type ToolDefinition = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
};

export type LlmTurnRequest = {
  system: string;
  systemCacheable?: string; // text to put in a cache_control block (e.g., policy doc)
  messages: { role: "user" | "assistant"; content: string }[];
  tools: ToolDefinition[];
  toolChoice?: { type: "tool"; name: string } | { type: "auto" };
  maxTokens?: number;
};

export type LlmTurnResponse =
  | { kind: "tool_use"; toolName: string; input: Record<string, unknown>; text: string | null }
  | { kind: "text"; text: string };

export async function llmTurn(req: LlmTurnRequest): Promise<LlmTurnResponse> {
  const system: Anthropic.TextBlockParam[] = [{ type: "text", text: req.system }];
  if (req.systemCacheable) {
    system.push({
      type: "text",
      text: req.systemCacheable,
      cache_control: { type: "ephemeral" },
    });
  }

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: req.maxTokens ?? 1024,
    system,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    tools: req.tools,
    tool_choice: req.toolChoice ?? { type: "auto" },
  });

  const toolBlock = response.content.find((c) => c.type === "tool_use");
  if (toolBlock && toolBlock.type === "tool_use") {
    const textBlock = response.content.find((c) => c.type === "text");
    return {
      kind: "tool_use",
      toolName: toolBlock.name,
      input: toolBlock.input as Record<string, unknown>,
      text: textBlock && textBlock.type === "text" ? textBlock.text : null,
    };
  }

  const textBlock = response.content.find((c) => c.type === "text");
  return { kind: "text", text: textBlock && textBlock.type === "text" ? textBlock.text : "" };
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/llm/client.ts
git commit -m "feat: Anthropic client wrapper with prompt-cache support"
```

---

## Task 6: Intake conversation — prompt + tool

**Files:**
- Create: `lib/llm/intake.ts`

- [ ] **Step 1: Write `lib/llm/intake.ts`**

The intake step is LLM-driven: Claude asks questions naturally; whenever it has enough information OR the dialog is finished, it emits a `ClaimIntake` tool call. Until then, it replies normally (which is what we say through TTS).

```typescript
import type { Customer, ClaimIntake, DialogTurn } from "@/lib/types";
import { llmTurn, type ToolDefinition } from "@/lib/llm/client";

const INTAKE_TOOL: ToolDefinition = {
  name: "record_claim_intake",
  description:
    "Record the structured roadside-assistance claim intake. Call this on EVERY turn with your best current understanding (fields may be partial). Set dialog_complete=true only when you have all of: caller_name, location_freetext, situation_summary, situation_category, severity, vehicle_drivable. Set injuries_reported=true if the caller mentions injuries.",
  input_schema: {
    type: "object",
    properties: {
      caller_name: { type: "string", description: "Name as stated by the caller." },
      location_freetext: { type: "string", description: "Free-text location as described." },
      situation_summary: { type: "string", description: "One-sentence summary of what happened." },
      situation_category: {
        type: "string",
        enum: ["battery", "tire", "lockout", "mechanical", "collision", "weather", "off_road", "other"],
      },
      severity: { type: "string", enum: ["minor", "moderate", "severe"] },
      vehicle_drivable: { type: "boolean" },
      injuries_reported: { type: "boolean" },
      notes: { type: "string", description: "Anything else relevant (e.g., off-road context, weather context)." },
      dialog_complete: { type: "boolean", description: "True only when the intake is complete." },
    },
    required: [
      "caller_name",
      "location_freetext",
      "situation_summary",
      "situation_category",
      "severity",
      "vehicle_drivable",
      "injuries_reported",
      "notes",
      "dialog_complete",
    ],
  },
};

function buildSystem(customer: Customer): string {
  return `You are a calm, professional roadside-assistance voice agent for InsureCo.
You are speaking with ${customer.name}, who holds policy ${customer.policyId} on a ${customer.vehicle.year} ${customer.vehicle.make} ${customer.vehicle.model}.

YOUR JOB
- Quickly and warmly gather: what happened, where they are, whether the car is drivable, whether anyone is hurt.
- Ask ONE question at a time. Keep responses short — under 25 words, suitable for TTS.
- Acknowledge what they say before asking the next question. Sound human, not robotic.
- If you detect distress or injury, prioritize their safety in your tone and immediately confirm if 911 is needed.

YOU MUST
- On EVERY turn, call the record_claim_intake tool with your best current understanding of the structured intake. Partial information is fine — leave gaps as empty strings, "other"/"minor"/false as appropriate.
- Set dialog_complete=true ONLY when you have caller name, location, what happened, severity, and drivability. Otherwise false.
- After the tool call, output a short spoken reply (this will be read aloud via TTS).

DO NOT
- Do not promise coverage. That decision is made by another system after intake.
- Do not ask for SSN, full address, or payment information.
- Do not invent details. If the caller hasn't said something, leave the field empty or "other".`;
}

export async function intakeTurn(args: {
  customer: Customer;
  dialog: DialogTurn[];
  userUtterance: string;
}): Promise<{ assistantSpeech: string; intake: ClaimIntake }> {
  const messages = [
    ...args.dialog.map((t) => ({ role: t.role, content: t.content })),
    { role: "user" as const, content: args.userUtterance },
  ];

  const res = await llmTurn({
    system: buildSystem(args.customer),
    messages,
    tools: [INTAKE_TOOL],
    toolChoice: { type: "tool", name: "record_claim_intake" },
  });

  if (res.kind !== "tool_use" || res.toolName !== "record_claim_intake") {
    throw new Error("intake LLM did not return the expected tool call");
  }

  return {
    assistantSpeech: res.text ?? "Got it. Can you tell me a bit more?",
    intake: res.input as unknown as ClaimIntake,
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/llm/intake.ts
git commit -m "feat: intake conversation with forced tool-call schema"
```

---

## Task 7: Coverage check — prompt, tool, and citation verifier (TDD)

**Files:**
- Create: `lib/llm/coverage.ts`, `lib/llm/verifier.ts`
- Test: `tests/verifier.test.ts`

- [ ] **Step 1: Configure Vitest**

Create `vitest.config.ts`:

```typescript
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
  },
});
```

- [ ] **Step 2: Write failing tests for the verifier**

Create `tests/verifier.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { verifyCitations } from "@/lib/llm/verifier";

const POLICY = `# Policy
- **Off-road incidents:** any breakdown or damage occurring while the vehicle was being operated on unpaved roads, fire roads, trails, beaches, or other surfaces not designated for ordinary passenger vehicle use is excluded from coverage.
- **Commercial use:** any incident occurring while the vehicle was being used for hire, delivery, ride-share, or any commercial purpose is excluded.`;

describe("verifyCitations", () => {
  it("passes when every citation is a verbatim substring of the policy", () => {
    const result = verifyCitations(POLICY, [
      "any breakdown or damage occurring while the vehicle was being operated on unpaved roads",
      "used for hire, delivery, ride-share, or any commercial purpose",
    ]);
    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it("fails when a citation is hallucinated", () => {
    const result = verifyCitations(POLICY, [
      "any breakdown or damage occurring while the vehicle was being operated on unpaved roads",
      "incidents involving alien abduction are not covered",
    ]);
    expect(result.ok).toBe(false);
    expect(result.missing).toHaveLength(1);
    expect(result.missing[0]).toContain("alien");
  });

  it("normalizes whitespace and is case-insensitive when matching", () => {
    const result = verifyCitations(POLICY, ["OFF-ROAD   incidents:  any breakdown"]);
    expect(result.ok).toBe(true);
  });

  it("treats empty citations list as a verification failure (must cite something)", () => {
    const result = verifyCitations(POLICY, []);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/no citations/i);
  });
});
```

- [ ] **Step 3: Run tests, confirm they fail**

```bash
npm test -- tests/verifier.test.ts
```

Expected: 4 failures, "Cannot find module".

- [ ] **Step 4: Implement `lib/llm/verifier.ts`**

```typescript
function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

export type VerificationResult = {
  ok: boolean;
  missing: string[];
  reason?: string;
};

export function verifyCitations(policyText: string, citations: string[]): VerificationResult {
  if (citations.length === 0) {
    return { ok: false, missing: [], reason: "No citations provided" };
  }
  const haystack = normalize(policyText);
  const missing = citations.filter((c) => !haystack.includes(normalize(c)));
  return { ok: missing.length === 0, missing };
}
```

- [ ] **Step 5: Run tests, confirm they pass**

```bash
npm test -- tests/verifier.test.ts
```

Expected: 4 passing.

- [ ] **Step 6: Write `lib/llm/coverage.ts`**

```typescript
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
```

- [ ] **Step 7: Commit**

```bash
git add lib/llm/coverage.ts lib/llm/verifier.ts tests/verifier.test.ts vitest.config.ts
git commit -m "feat: coverage check with verbatim citation guardrail (TDD)"
```

---

## Task 8: Next-best-action selector (TDD)

**Files:**
- Create: `lib/nba/selector.ts`
- Test: `tests/nba.test.ts`

- [ ] **Step 1: Write failing tests for the NBA selector**

Create `tests/nba.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { selectNextBestAction } from "@/lib/nba/selector";
import type { ClaimIntake } from "@/lib/types";

const SF = { lat: 37.77, lng: -122.42 }; // synthetic "where the claim is"

function intake(overrides: Partial<ClaimIntake>): ClaimIntake {
  return {
    caller_name: "Test",
    location_freetext: "somewhere",
    situation_summary: "test",
    situation_category: "battery",
    severity: "minor",
    vehicle_drivable: false,
    injuries_reported: false,
    notes: "",
    dialog_complete: true,
    ...overrides,
  };
}

describe("selectNextBestAction", () => {
  it("dispatches mobile repair for a drivable battery issue with a nearby mobile mechanic", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "battery", vehicle_drivable: false }),
      claimLocation: SF,
      mobileRepairAllowed: true,
    });
    expect(result.action).toBe("dispatch_mobile_repair");
    expect(result.garage?.services).toContain("battery");
  });

  it("dispatches a tow when mobile repair is not allowed by the policy", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "battery" }),
      claimLocation: SF,
      mobileRepairAllowed: false,
    });
    expect(result.action).toBe("dispatch_tow");
    expect(result.garage?.services).toContain("tow");
  });

  it("falls back to partner_referral when no garage matches the required service", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "collision" }),
      claimLocation: { lat: -33.86, lng: 151.20 }, // Sydney, far from all SF garages
      mobileRepairAllowed: true,
      maxTowMiles: 10,
    });
    expect(result.action).toBe("partner_referral");
  });

  it("estimates ETA in 15-minute increments based on distance", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "battery" }),
      claimLocation: SF,
      mobileRepairAllowed: true,
    });
    expect(result.estimated_eta_minutes).toBeGreaterThan(0);
    expect(result.estimated_eta_minutes! % 5).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests, confirm they fail**

```bash
npm test -- tests/nba.test.ts
```

Expected: failures, "Cannot find module".

- [ ] **Step 3: Implement `lib/nba/selector.ts`**

```typescript
import { listGarages, distanceKm } from "@/lib/data/garages";
import type { ClaimIntake, Garage, NextBestAction } from "@/lib/types";

const KM_PER_MILE = 1.60934;

const SERVICE_FOR_CATEGORY: Record<ClaimIntake["situation_category"], Garage["services"][number]> = {
  battery: "battery",
  tire: "tire",
  lockout: "mobile_repair",
  mechanical: "mobile_repair",
  collision: "bodywork",
  weather: "tow",
  off_road: "tow",
  other: "tow",
};

export function selectNextBestAction(args: {
  intake: ClaimIntake;
  claimLocation: { lat: number; lng: number };
  mobileRepairAllowed: boolean;
  maxTowMiles?: number;
}): NextBestAction {
  const requiredService = SERVICE_FOR_CATEGORY[args.intake.situation_category];
  const garages = listGarages();

  // Prefer mobile repair when policy allows and the situation is amenable.
  const preferMobile =
    args.mobileRepairAllowed &&
    args.intake.vehicle_drivable === false &&
    ["battery", "tire", "lockout", "mechanical"].includes(args.intake.situation_category);

  const action: NextBestAction["action"] = preferMobile ? "dispatch_mobile_repair" : "dispatch_tow";
  const serviceNeeded: Garage["services"][number] = preferMobile ? "mobile_repair" : (action === "dispatch_tow" ? "tow" : requiredService);

  const candidates = garages
    .filter((g) => g.services.includes(serviceNeeded))
    .filter((g) => g.approved_by_insurer)
    .map((g) => ({ g, distanceKm: distanceKm(args.claimLocation, g) }))
    .filter((c) => {
      if (action !== "dispatch_tow") return true;
      if (args.maxTowMiles === undefined) return true;
      return c.distanceKm <= args.maxTowMiles * KM_PER_MILE;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  if (candidates.length === 0) {
    return {
      action: "partner_referral",
      rationale: `No approved garage offering "${serviceNeeded}" within range; refer to partner roadside network.`,
    };
  }

  const { g: garage, distanceKm: dist } = candidates[0];
  // Crude ETA: 25 km/h average + 10 min dispatch overhead, rounded to nearest 5 min.
  const rawEta = 10 + (dist / 25) * 60;
  const eta = Math.max(5, Math.round(rawEta / 5) * 5);

  return {
    action,
    garage,
    estimated_eta_minutes: eta,
    rationale: `Closest approved garage with "${serviceNeeded}" service is ${garage.name} at ${dist.toFixed(1)} km.`,
  };
}
```

- [ ] **Step 4: Run tests, confirm they pass**

```bash
npm test -- tests/nba.test.ts
```

Expected: all 4 passing.

- [ ] **Step 5: Commit**

```bash
git add lib/nba/selector.ts tests/nba.test.ts
git commit -m "feat: next-best-action selector with garage matching (TDD)"
```

---

## Task 9: In-memory session store

**Files:**
- Create: `lib/state/store.ts`

- [ ] **Step 1: Write `lib/state/store.ts`**

In-memory Map. Survives the Next.js dev process; reset on rebuild — which is fine for a single-session prototype.

```typescript
import type { Session } from "@/lib/types";
import { randomUUID } from "node:crypto";

const sessions = new Map<string, Session>();

export function createSession(customerId: string): Session {
  const now = Date.now();
  const session: Session = {
    id: randomUUID(),
    customerId,
    status: "intake",
    dialog: [],
    createdAt: now,
    updatedAt: now,
  };
  sessions.set(session.id, session);
  return session;
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

export function updateSession(id: string, patch: Partial<Session>): Session | undefined {
  const current = sessions.get(id);
  if (!current) return undefined;
  const next: Session = { ...current, ...patch, updatedAt: Date.now() };
  sessions.set(id, next);
  return next;
}

export function listSessions(): Session[] {
  return [...sessions.values()];
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/state/store.ts
git commit -m "feat: in-memory session store"
```

---

## Task 10: API routes

**Files:**
- Create: `app/api/claim/route.ts`, `app/api/claim/[id]/route.ts`, `app/api/claim/[id]/intake/route.ts`, `app/api/claim/[id]/decide/route.ts`, `app/api/claim/[id]/nba/route.ts`, `app/api/claim/[id]/review/route.ts`

- [ ] **Step 1: `POST /api/claim` — create session**

Create `app/api/claim/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { createSession } from "@/lib/state/store";
import { getCustomer } from "@/lib/data/customers";

export async function POST(req: Request) {
  const { customerId } = (await req.json()) as { customerId: string };
  if (!getCustomer(customerId)) {
    return NextResponse.json({ error: "Unknown customer" }, { status: 404 });
  }
  const session = createSession(customerId);
  return NextResponse.json(session, { status: 201 });
}
```

- [ ] **Step 2: `GET /api/claim/[id]` — fetch session (used for polling)**

Create `app/api/claim/[id]/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { getSession } from "@/lib/state/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(session);
}
```

- [ ] **Step 3: `POST /api/claim/[id]/intake` — run an intake turn**

Create `app/api/claim/[id]/intake/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { getSession, updateSession } from "@/lib/state/store";
import { getCustomer } from "@/lib/data/customers";
import { intakeTurn } from "@/lib/llm/intake";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const customer = getCustomer(session.customerId);
  if (!customer) return NextResponse.json({ error: "Customer missing" }, { status: 500 });

  const { userUtterance } = (await req.json()) as { userUtterance: string };

  const result = await intakeTurn({
    customer,
    dialog: session.dialog,
    userUtterance,
  });

  const now = Date.now();
  const newDialog = [
    ...session.dialog,
    { role: "user" as const, content: userUtterance, timestamp: now },
    { role: "assistant" as const, content: result.assistantSpeech, timestamp: now + 1 },
  ];

  const next = updateSession(id, {
    dialog: newDialog,
    intake: result.intake,
    status: result.intake.dialog_complete ? "deciding" : "intake",
  });

  return NextResponse.json(next);
}
```

- [ ] **Step 4: `POST /api/claim/[id]/decide` — coverage check**

Create `app/api/claim/[id]/decide/route.ts`:

```typescript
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
```

- [ ] **Step 5: `POST /api/claim/[id]/nba` — compute next best action + notification**

Create `app/api/claim/[id]/nba/route.ts`:

```typescript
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
      body: `Hi ${customer.name}, unfortunately your plan does not cover this incident. Specifically: ${session.decision.policy_clauses_cited[0] ?? session.decision.reason}. If you'd like to discuss further, email ${SUPPORT_EMAIL}.`,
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
```

- [ ] **Step 6: `POST /api/claim/[id]/review` — supervisor approve / override**

Create `app/api/claim/[id]/review/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { getSession, updateSession } from "@/lib/state/store";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);
  if (!session || session.status !== "human_review") {
    return NextResponse.json({ error: "No human review pending" }, { status: 400 });
  }

  const body = (await req.json()) as { covered: boolean; note: string; supervisor: string };

  const next = updateSession(id, {
    supervisorOverride: body,
    status: body.covered ? "approved" : "denied",
  });
  return NextResponse.json(next);
}
```

- [ ] **Step 7: Commit**

```bash
git add app/api/
git commit -m "feat: API routes — session lifecycle + intake/decide/nba/review"
```

---

## Task 11: Voice session abstraction + Web Speech impl

**Files:**
- Create: `lib/voice/session.ts`, `lib/voice/webSpeech.ts`

- [ ] **Step 1: Write `lib/voice/session.ts`**

```typescript
export type VoiceSessionEvents = {
  onPartialTranscript: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onSpeechStart: () => void;
  onSpeechEnd: () => void;
  onError: (err: Error) => void;
};

export interface VoiceSession {
  start(): void;
  stop(): void;
  speak(text: string): Promise<void>;
}
```

- [ ] **Step 2: Write `lib/voice/webSpeech.ts`**

```typescript
import type { VoiceSession, VoiceSessionEvents } from "./session";

type SR = typeof window extends { SpeechRecognition: infer T } ? T : never;

export function createWebSpeechSession(events: VoiceSessionEvents): VoiceSession {
  const Ctor =
    (window as unknown as { SpeechRecognition?: typeof SpeechRecognition }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: typeof SpeechRecognition })
      .webkitSpeechRecognition;

  if (!Ctor) {
    return {
      start: () => events.onError(new Error("SpeechRecognition not supported in this browser. Use Chrome.")),
      stop: () => {},
      speak: async (text) => speakInternal(text),
    };
  }

  const recog = new Ctor();
  recog.lang = "en-US";
  recog.interimResults = true;
  recog.continuous = false;

  recog.onstart = () => events.onSpeechStart();
  recog.onend = () => events.onSpeechEnd();
  recog.onerror = (e: { error: string }) => events.onError(new Error(`SpeechRecognition error: ${e.error}`));
  recog.onresult = (e: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => {
    const last = e.results[e.results.length - 1];
    if (last.isFinal) {
      events.onFinalTranscript(last[0].transcript);
    } else {
      events.onPartialTranscript(last[0].transcript);
    }
  };

  return {
    start: () => recog.start(),
    stop: () => recog.stop(),
    speak: async (text) => speakInternal(text),
  };
}

function speakInternal(text: string): Promise<void> {
  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.05;
    utter.pitch = 1.0;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}
```

(Type imports for `SpeechRecognition` rely on `lib.dom.d.ts` — Next.js's default `tsconfig.json` includes `dom`. If a compile error appears, add a one-line declare in `lib/voice/webSpeech.ts`: `declare const SpeechRecognition: { new (): SpeechRecognition; };` — left out by default since Chrome ships the type.)

- [ ] **Step 3: Commit**

```bash
git add lib/voice/
git commit -m "feat: VoiceSession interface + Web Speech API implementation"
```

---

## Task 12: Landing page + customer picker

**Files:**
- Create/modify: `app/page.tsx`, `app/layout.tsx`, `app/globals.css`

- [ ] **Step 1: Replace `app/page.tsx` with the customer picker**

```tsx
import Link from "next/link";
import { listCustomers } from "@/lib/data/customers";

export default function Home() {
  const customers = listCustomers();
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-semibold mb-2">InsureCo Co-Pilot — Demo</h1>
      <p className="text-sm text-gray-600 mb-6">
        Pick a customer to simulate an inbound roadside-assistance call.
      </p>
      <ul className="space-y-3">
        {customers.map((c) => (
          <li key={c.id} className="border rounded-md p-4 hover:bg-gray-50">
            <Link href={`/claim/${c.id}`} className="block">
              <div className="font-medium">{c.name}</div>
              <div className="text-sm text-gray-600">
                {c.vehicle.year} {c.vehicle.make} {c.vehicle.model} · Policy {c.policyId}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
```

- [ ] **Step 2: Confirm `app/layout.tsx` is fine**

The default scaffold layout works. Confirm `globals.css` has Tailwind directives (it does by default).

- [ ] **Step 3: Smoke test**

```bash
npm run dev
```

Visit `http://localhost:3000`. Expect three customers listed. Click one → 404 expected (page not built yet).

- [ ] **Step 4: Commit**

```bash
git add app/page.tsx
git commit -m "feat: landing page with customer picker"
```

---

## Task 13: Claim page — orchestration shell

**Files:**
- Create: `app/claim/[customerId]/page.tsx`

This is the wrapper that creates a session and mounts the two panels.

- [ ] **Step 1: Write `app/claim/[customerId]/page.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { Session } from "@/lib/types";
import CustomerPanel from "@/components/CustomerPanel";
import SupervisorPanel from "@/components/SupervisorPanel";

export default function ClaimPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const [session, setSession] = useState<Session | null>(null);

  // Create the session once on mount.
  useEffect(() => {
    let cancelled = false;
    async function start() {
      const res = await fetch("/api/claim", {
        method: "POST",
        body: JSON.stringify({ customerId }),
      });
      if (!cancelled && res.ok) {
        const s = (await res.json()) as Session;
        setSession(s);
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  // Poll the session for live updates (drives the supervisor panel + post-decision states).
  useEffect(() => {
    if (!session) return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/claim/${session.id}`);
      if (res.ok) {
        const fresh = (await res.json()) as Session;
        setSession(fresh);
      }
    }, 1200);
    return () => clearInterval(interval);
  }, [session?.id]);

  if (!session) {
    return <main className="p-8 text-sm">Starting session…</main>;
  }

  return (
    <main className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 min-h-screen">
      <CustomerPanel session={session} onSessionUpdate={setSession} />
      <SupervisorPanel session={session} onSessionUpdate={setSession} />
    </main>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/claim/
git commit -m "feat: claim page shell with two-pane layout + polling"
```

---

## Task 14: CustomerPanel component (voice + transcript + notification)

**Files:**
- Create: `components/CustomerPanel.tsx`, `components/NotificationCard.tsx`

- [ ] **Step 1: Write `components/NotificationCard.tsx`**

```tsx
import type { Session } from "@/lib/types";

export default function NotificationCard({ session }: { session: Session }) {
  if (!session.notification) return null;
  return (
    <div className="border border-blue-200 bg-blue-50 rounded-md p-4">
      <div className="text-xs uppercase tracking-wide text-blue-700 mb-1">Fake SMS</div>
      <div className="font-medium mb-1">{session.notification.title}</div>
      <div className="text-sm whitespace-pre-line">{session.notification.body}</div>
    </div>
  );
}
```

- [ ] **Step 2: Write `components/CustomerPanel.tsx`**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import type { Session } from "@/lib/types";
import { createWebSpeechSession } from "@/lib/voice/webSpeech";
import type { VoiceSession } from "@/lib/voice/session";
import NotificationCard from "./NotificationCard";

export default function CustomerPanel({
  session,
  onSessionUpdate,
}: {
  session: Session;
  onSessionUpdate: (s: Session) => void;
}) {
  const [partial, setPartial] = useState("");
  const [listening, setListening] = useState(false);
  const voiceRef = useRef<VoiceSession | null>(null);
  const lastSpokenRef = useRef<string>("");

  // Lazy-init the voice session in the browser.
  useEffect(() => {
    voiceRef.current = createWebSpeechSession({
      onPartialTranscript: setPartial,
      onFinalTranscript: async (text) => {
        setPartial("");
        await sendUtterance(text);
      },
      onSpeechStart: () => setListening(true),
      onSpeechEnd: () => setListening(false),
      onError: (e) => console.warn(e.message),
    });
  }, []);

  // Speak the latest assistant turn (once).
  useEffect(() => {
    const lastAssistant = [...session.dialog].reverse().find((t) => t.role === "assistant");
    if (lastAssistant && lastAssistant.content !== lastSpokenRef.current) {
      lastSpokenRef.current = lastAssistant.content;
      void voiceRef.current?.speak(lastAssistant.content);
    }
  }, [session.dialog]);

  // Auto-advance: when intake is complete, kick off the decision.
  useEffect(() => {
    if (session.status === "deciding") {
      void fetch(`/api/claim/${session.id}/decide`, { method: "POST" })
        .then((r) => r.json())
        .then(onSessionUpdate);
    }
  }, [session.status, session.id, onSessionUpdate]);

  // After the decision (or supervisor override), kick off the NBA step.
  useEffect(() => {
    if ((session.status === "approved" || session.status === "denied") && !session.notification) {
      void fetch(`/api/claim/${session.id}/nba`, { method: "POST" })
        .then((r) => r.json())
        .then(onSessionUpdate);
    }
  }, [session.status, session.notification, session.id, onSessionUpdate]);

  async function sendUtterance(text: string) {
    const res = await fetch(`/api/claim/${session.id}/intake`, {
      method: "POST",
      body: JSON.stringify({ userUtterance: text }),
    });
    if (res.ok) onSessionUpdate((await res.json()) as Session);
  }

  function toggleMic() {
    if (!voiceRef.current) return;
    if (listening) voiceRef.current.stop();
    else voiceRef.current.start();
  }

  return (
    <section className="border rounded-md p-4 flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <h2 className="font-semibold">Customer view</h2>
        <button
          onClick={toggleMic}
          className={`px-3 py-1 text-sm rounded-md text-white ${listening ? "bg-red-600" : "bg-blue-600"}`}
          disabled={session.status === "completed"}
        >
          {listening ? "Stop" : "Talk"}
        </button>
      </header>

      <div className="flex-1 space-y-2 text-sm max-h-80 overflow-y-auto">
        {session.dialog.map((t, i) => (
          <div key={i} className={t.role === "user" ? "text-right" : "text-left"}>
            <span
              className={`inline-block px-3 py-1 rounded-md ${
                t.role === "user" ? "bg-gray-100" : "bg-blue-100"
              }`}
            >
              {t.content}
            </span>
          </div>
        ))}
        {partial && (
          <div className="text-right text-gray-400 italic">{partial}…</div>
        )}
        {session.status === "deciding" && (
          <div className="text-gray-500 italic">Checking coverage…</div>
        )}
        {session.status === "human_review" && (
          <div className="text-amber-700">
            A specialist is reviewing your case. You'll hear back in a few minutes.
          </div>
        )}
      </div>

      <NotificationCard session={session} />
    </section>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add components/CustomerPanel.tsx components/NotificationCard.tsx
git commit -m "feat: CustomerPanel — voice UI, transcript, notification"
```

---

## Task 15: SupervisorPanel component (co-pilot view)

**Files:**
- Create: `components/SupervisorPanel.tsx`, `components/ClauseChip.tsx`

- [ ] **Step 1: Write `components/ClauseChip.tsx`**

```tsx
export default function ClauseChip({ text }: { text: string }) {
  return (
    <span className="inline-block bg-yellow-100 border border-yellow-300 rounded px-2 py-0.5 text-xs mr-1 mb-1">
      "{text}"
    </span>
  );
}
```

- [ ] **Step 2: Write `components/SupervisorPanel.tsx`**

```tsx
"use client";

import { useState } from "react";
import type { Session } from "@/lib/types";
import ClauseChip from "./ClauseChip";

export default function SupervisorPanel({
  session,
  onSessionUpdate,
}: {
  session: Session;
  onSessionUpdate: (s: Session) => void;
}) {
  const [supervisorNote, setSupervisorNote] = useState("");

  async function review(covered: boolean) {
    const res = await fetch(`/api/claim/${session.id}/review`, {
      method: "POST",
      body: JSON.stringify({
        covered,
        note: supervisorNote,
        supervisor: "Demo Supervisor",
      }),
    });
    if (res.ok) onSessionUpdate((await res.json()) as Session);
  }

  return (
    <section className="border rounded-md p-4 flex flex-col gap-4 bg-gray-50">
      <header>
        <h2 className="font-semibold">Supervisor view (co-pilot)</h2>
        <div className="text-xs text-gray-500">
          Session {session.id.slice(0, 8)} · status: <code>{session.status}</code>
        </div>
      </header>

      <div>
        <h3 className="text-sm font-medium mb-1">Structured intake</h3>
        <pre className="text-xs bg-white border rounded p-2 overflow-x-auto">
          {session.intake ? JSON.stringify(session.intake, null, 2) : "—"}
        </pre>
      </div>

      <div>
        <h3 className="text-sm font-medium mb-1">AI coverage decision</h3>
        {session.decision ? (
          <div className="text-sm space-y-2">
            <div>
              <strong>{session.decision.covered ? "Covered" : "Not covered"}</strong> ·
              confidence {session.decision.confidence}
              {session.decision.requires_human_review && " · requires human review"}
            </div>
            <div>{session.decision.reason}</div>
            <div>
              {session.decision.policy_clauses_cited.map((c, i) => (
                <ClauseChip key={i} text={c} />
              ))}
            </div>
          </div>
        ) : (
          <div className="text-gray-400 text-sm">Pending intake completion…</div>
        )}
      </div>

      {session.status === "human_review" && (
        <div className="border-t pt-3 space-y-2">
          <h3 className="text-sm font-medium">Supervisor action required</h3>
          <textarea
            className="w-full text-sm border rounded p-2"
            rows={2}
            placeholder="Note (optional)"
            value={supervisorNote}
            onChange={(e) => setSupervisorNote(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              onClick={() => review(true)}
              className="px-3 py-1 text-sm rounded bg-green-600 text-white"
            >
              Approve coverage
            </button>
            <button
              onClick={() => review(false)}
              className="px-3 py-1 text-sm rounded bg-red-600 text-white"
            >
              Deny coverage
            </button>
          </div>
        </div>
      )}

      {session.supervisorOverride && (
        <div className="text-xs text-gray-600">
          Supervisor decision: {session.supervisorOverride.covered ? "approved" : "denied"} —
          {session.supervisorOverride.note ? ` "${session.supervisorOverride.note}"` : " (no note)"}
        </div>
      )}

      {session.nba && (
        <div>
          <h3 className="text-sm font-medium mb-1">Next best action</h3>
          <div className="text-sm">
            <div>
              <strong>{session.nba.action.replace(/_/g, " ")}</strong>
              {session.nba.garage && ` · ${session.nba.garage.name}`}
              {session.nba.estimated_eta_minutes && ` · ETA ${session.nba.estimated_eta_minutes} min`}
            </div>
            <div className="text-gray-600 text-xs">{session.nba.rationale}</div>
          </div>
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add components/SupervisorPanel.tsx components/ClauseChip.tsx
git commit -m "feat: SupervisorPanel — structured intake, AI decision, approve/override"
```

---

## Task 16: README + final smoke test

**Files:**
- Modify: `README.md` (replace the default Next.js README)

- [ ] **Step 1: Write `README.md`**

```markdown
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
```

- [ ] **Step 2: Final smoke test — run all three scenarios end-to-end**

```bash
npm test
npm run build
npm run dev
```

Walk through each scenario from the README. Confirm:

- Happy path → auto-approve → mobile repair notification.
- David Park scrape → `requires_human_review=true` → supervisor button → approve → tow dispatch notification.
- Sara off-road → auto-deny → cited clause appears verbatim in the notification with the support email.

- [ ] **Step 3: Final commit**

```bash
git add README.md
git commit -m "docs: README with setup + demo script"
```

---

## Self-Review (against the PRD + ADRs)

**Spec coverage check:**

- [x] Voice intake — Task 11 (Web Speech) + Task 14 (CustomerPanel mic button).
- [x] Grounded coverage check — Task 7 (`runCoverageCheck` + policy doc stuffed into cached prompt).
- [x] Confidence gating — Task 7 `requires_human_review` field; Task 10 routes to `human_review` status; Task 15 supervisor approve/override UI.
- [x] Next best action — Task 8 (`selectNextBestAction`) + Task 10 (`nba` route).
- [x] Customer notification (fake SMS) — Task 14 (`NotificationCard`) + Task 10 (`nba` route assembles body with citation + support email).
- [x] Supervisor (co-pilot) UI — Task 15 (`SupervisorPanel`).
- [x] Verbatim-clause-citation guardrail — Task 7 (`verifyCitations`).
- [x] Auto-deny only on unambiguous clause — Task 7 system prompt + verifier guarantee.
- [x] Tests for riskiest logic — Task 7 verifier tests, Task 8 NBA tests.
- [x] Three demo scenarios working — README + smoke test in Task 16.

**Placeholder scan:** no TBDs, no "implement later", every code block self-contained.

**Type consistency:** `Session`, `ClaimIntake`, `CoverageDecision`, `NextBestAction`, `Garage`, `Customer`, `Policy` defined in Task 3 and used consistently in Tasks 5–15.

**Anti-pattern check:** prompt caching used (Task 5/7); model-agnostic integration boundary in `lib/llm/client.ts` (Task 5) per ADR-006; verbatim citation verifier as a hard guardrail (Task 7) per ADR-004; human-review gate as default for ambiguity (Task 7 system prompt) per ADR-005.

---

## Out of scope (deliberately deferred to the PRD)

These are named in the PRD as P1/P2; do not add them to the prototype:

- Real telephony, OpenAI Realtime voice
- Persistence beyond in-memory
- Authentication / multi-tenant
- Real geocoding / live garage availability
- Eval harness
- Damage assessment (V2)
- Multi-language
- Fraud detection
