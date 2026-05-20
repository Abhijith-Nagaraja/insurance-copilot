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
