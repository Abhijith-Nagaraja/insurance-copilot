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
