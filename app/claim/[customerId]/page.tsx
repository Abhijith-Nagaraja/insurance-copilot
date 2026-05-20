"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import type { Session } from "@/lib/types";
import { getCustomer } from "@/lib/data/customers";
import CustomerPanel from "@/components/CustomerPanel";
import SupervisorPanel from "@/components/SupervisorPanel";

export default function ClaimPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const customer = getCustomer(customerId);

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
    <>
      <div className="border-b border-slate-200 bg-slate-50 px-6 py-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 text-sm">
          <Link href="/" className="text-slate-500 hover:text-slate-700">
            ← New call
          </Link>
          <span className="text-slate-300">·</span>
          <span className="font-medium text-slate-900">Roadside Claim</span>
          {customer && (
            <>
              <span className="text-slate-300">·</span>
              <span className="text-slate-700">
                {customer.name}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-600">
                {customer.vehicle.year} {customer.vehicle.make} {customer.vehicle.model}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                {customer.policyId}
              </span>
            </>
          )}
        </div>
        <div className="text-xs text-slate-500">
          Session <code className="text-slate-700">{session.id.slice(0, 8)}</code>
        </div>
      </div>
      <main className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 flex-1">
        <CustomerPanel session={session} onSessionUpdate={setSession} />
        <SupervisorPanel session={session} onSessionUpdate={setSession} />
      </main>
    </>
  );
}
