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
