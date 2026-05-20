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
