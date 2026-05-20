import type { Customer, ClaimIntake, DialogTurn } from "@/lib/types";
import { llmTurn, type ToolDefinition } from "@/lib/llm/client";

const INTAKE_TOOL: ToolDefinition = {
  name: "record_claim_intake",
  description:
    "Record the structured roadside-assistance claim intake AND the next spoken reply to the caller. Call this on EVERY turn. Fields may be partial — leave gaps as empty strings, 'other'/'minor'/false as appropriate. Set dialog_complete=true only when you have all of: caller_name, location_freetext, situation_summary, situation_category, severity, vehicle_drivable.",
  input_schema: {
    type: "object",
    properties: {
      spoken_reply: {
        type: "string",
        description:
          "What to say back to the caller next, as a short conversational reply (under 25 words). This is read aloud via TTS. Acknowledge what they said, then ask the next question OR confirm details OR (if dialog_complete=true) tell them you're now reviewing their coverage.",
      },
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
      "spoken_reply",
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
- On EVERY turn, call the record_claim_intake tool. Include BOTH the structured intake AND a spoken_reply.
- spoken_reply is what the caller hears next — under 25 words, conversational, never robotic. Always acknowledge what they just said before asking the next question.
- Partial intake information is fine — leave gaps as empty strings, "other"/"minor"/false as appropriate.
- Set dialog_complete=true ONLY when you have caller name, location, what happened, severity, and drivability. When dialog_complete=true, the spoken_reply should tell them you're now reviewing their coverage.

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

  const { spoken_reply, ...intakeFields } = res.input as { spoken_reply?: string } & Record<string, unknown>;

  return {
    assistantSpeech: (typeof spoken_reply === "string" && spoken_reply.trim().length > 0)
      ? spoken_reply
      : res.text ?? "Got it. Can you tell me a bit more?",
    intake: intakeFields as unknown as ClaimIntake,
  };
}
