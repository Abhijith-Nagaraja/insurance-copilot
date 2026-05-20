# ADR-003: Voice tech — browser Web Speech API; conversation — LLM-driven with structured tool calls

- **Status:** Accepted
- **Date:** 2026-05-19
- **Owner:** Abhijith Nagaraja

## Context
"Voice agent conversation" is a named deliverable in the brief. Voice quality and conversational behavior are both visible during the live demo. Two orthogonal choices: (1) how audio is captured and produced, and (2) how the conversation is driven.

## Decision
1. **Voice I/O:** browser-native `SpeechRecognition` (STT) + `SpeechSynthesis` (TTS) via the Web Speech API. No third-party voice service in the prototype.
2. **Conversation control:** LLM-driven dialog. Claude conducts the intake, asks follow-ups naturally, and emits a structured `ClaimIntake` object via Anthropic tool use (structured output). Slot-filling state lives in the tool-call payload, not in app code.
3. **Abstraction:** a `VoiceSession` interface in `lib/voice.ts` (`start()`, `onTranscript()`, `speak()`, `stop()`) so the Web Speech implementation can later be swapped for OpenAI Realtime / LiveKit / Vapi without touching app code.

## Driving factors
1. **Zero infra, zero keys** for voice. Saves 1–2h of setup that doesn't change the rubric score.
2. **Demo controllability.** We run the demo in Chrome on a known laptop — Web Speech's weak spots (Chrome-only, mediocre TTS) don't matter in that environment.
3. **LLM-driven feels like a voice agent, not a phone tree.** Slot-filling scripts read as "bot;" natural turn-taking with intelligent follow-ups is the entire product thesis ("co-pilot").
4. **Structured tool calls make the human-observer panel free.** The same tool-call payload that drives state also renders directly into the observer UI — no parallel parser, no drift.
5. **Production upgrade path is clean.** Naming `VoiceSession` as an interface signals to the interviewer that we know Web Speech is a prototype-grade choice and we've designed for the upgrade. The PRD will name OpenAI Realtime / LiveKit as the V1 path.

## Alternatives considered

**For voice I/O:**
- **OpenAI Realtime API** — best live latency and quality, but ~$0.06/min, needs a second vendor key, and the demo becomes network-dependent. Rejected for the prototype; named as the V1 upgrade.
- **Whisper STT + ElevenLabs TTS turn-based** — best component quality but worst end-to-end latency (record → upload → transcribe → LLM → TTS → play). Two API keys. Rejected on latency and budget.

**For conversation control:**
- **Slot-filling state machine** (fixed questions, LLM only parses answers) — more reliable but visibly scripted. Rejected because it undercuts the "intelligent agent" pitch the brief asks us to make.
- **Free-form LLM with no schema** — natural but produces unstructured output that's hard to display in the observer panel and hard to feed into the coverage-check step downstream. Rejected.

## Trade-offs accepted
- **Chrome-only.** Safari and Firefox have partial/no support for `SpeechRecognition`. Demo runs in Chrome — fine. Flagged in PRD as a V1 concern.
- **TTS voices are basic.** OS-default voices, not human-quality. Acceptable for a prototype; flagged.
- **STT errors on noisy input or accents.** Mitigated by always rendering the interim transcript in the observer panel — the human supervisor can see misrecognitions before they propagate to the AI decision. This *is* the co-pilot design point.
- **No barge-in.** The user can't interrupt the agent mid-sentence (Web Speech doesn't support it cleanly). We accept turn-based for the prototype.

## Follow-ups
- [ ] ADR-004: LLM + RAG approach (Claude model choice, prompt-caching strategy, how policy docs are grounded).
- [ ] ADR-005: synthetic data (policies, garages, customer scenarios).
- [ ] Define the `ClaimIntake` tool schema (fields: caller name, policy id, vehicle, location {lat/lng or address}, situation type, severity, towable y/n, free-text notes).
- [ ] Define a `dialog_complete` signal in the tool schema so the app knows when to advance from intake → coverage check.
- [ ] Observer panel renders three streams in parallel: live transcript (STT), live tool-call payload (structured intake state), agent's spoken response (TTS text).
