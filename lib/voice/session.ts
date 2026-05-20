export type VoiceSessionEvents = {
  onPartialTranscript: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onSpeechStart: () => void;
  onSpeechEnd: () => void;
  onError: (err: Error) => void;
};

export interface VoiceSession {
  start(): void;
  stop(): void;
  speak(text: string): Promise<void>;
}
