import type { VoiceSession, VoiceSessionEvents } from "./session";

/** Minimal surface of SpeechRecognition that we actually call. */
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onresult:
    | ((e: { results: ({ 0: { transcript: string }; isFinal: boolean })[] }) => void)
    | null;
  start(): void;
  stop(): void;
}

/** Constructor shape — only `new ()` is needed. */
interface SpeechRecognitionCtor {
  new (): SpeechRecognitionLike;
}

/** Extended Window with optional vendor-prefixed recognition constructors. */
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

/**
 * Creates a {@link VoiceSession} backed by the browser's Web Speech API.
 *
 * Recognition uses `SpeechRecognition` (standard) with `webkitSpeechRecognition`
 * as a fallback for Chromium-based browsers.  TTS is always available via the
 * `SpeechSynthesis` API.
 *
 * When recognition is unavailable the returned session immediately fires
 * `onError` on `start()` rather than throwing, keeping callers uniform.
 */
export function createWebSpeechSession(events: VoiceSessionEvents): VoiceSession {
  const w = window as SpeechWindow;
  const Ctor: SpeechRecognitionCtor | undefined =
    w.SpeechRecognition ?? w.webkitSpeechRecognition;

  if (!Ctor) {
    return {
      start: () =>
        events.onError(
          new Error("SpeechRecognition not supported in this browser. Use Chrome."),
        ),
      stop: () => {},
      speak: async (text) => speakInternal(text),
    };
  }

  const recog = new Ctor();
  recog.lang = "en-US";
  recog.interimResults = true;
  recog.continuous = false;

  recog.onstart = () => events.onSpeechStart();
  recog.onend = () => events.onSpeechEnd();
  recog.onerror = (e) => events.onError(new Error(`SpeechRecognition error: ${e.error}`));
  recog.onresult = (e) => {
    const last = e.results[e.results.length - 1];
    if (last.isFinal) {
      events.onFinalTranscript(last[0].transcript);
    } else {
      events.onPartialTranscript(last[0].transcript);
    }
  };

  return {
    start: () => recog.start(),
    stop: () => recog.stop(),
    speak: async (text) => speakInternal(text),
  };
}

function speakInternal(text: string): Promise<void> {
  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.05;
    utter.pitch = 1.0;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}
