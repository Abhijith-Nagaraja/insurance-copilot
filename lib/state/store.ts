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
