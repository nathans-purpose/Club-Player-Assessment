"use client";

import { useEffect, useRef, useState } from "react";

// The browser's own speech recognition (Chrome, Edge, Safari). It turns speech
// into text on the device or the browser maker's service; nothing goes through
// the app's server, and no AI key is needed. Hidden where it is missing.

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceInput({ onText }: { onText: (text: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const ref = useRef<Recognition | null>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection after hydration
  useEffect(() => setSupported(recognitionClass() !== null), []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      ref.current?.stop();
      return;
    }
    const Ctor = recognitionClass();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = "sv-SE";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) onText(result[0].transcript.trim());
      }
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    ref.current = recognition;
    recognition.start();
    setListening(true);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-muted aria-pressed:border-danger aria-pressed:text-danger"
    >
      <span aria-hidden="true">{listening ? "■" : "●"}</span>
      {listening ? "Sluta lyssna" : "Prata in"}
    </button>
  );
}
