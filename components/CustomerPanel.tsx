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
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll the transcript to the latest turn whenever the dialog changes.
  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [session.dialog, session.status]);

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

      <div ref={transcriptRef} className="flex-1 space-y-2 text-sm max-h-80 overflow-y-auto">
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
