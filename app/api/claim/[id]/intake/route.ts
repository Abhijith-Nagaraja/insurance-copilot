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
