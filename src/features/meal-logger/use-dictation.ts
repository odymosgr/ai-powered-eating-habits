import { useEffect, useRef, useState } from "react";

import { type SpeechSession, listen, type SpeechProblem } from "./speech";

const messages: Record<SpeechProblem, string> = {
  denied: "Turn on the microphone in Settings, or type instead.",
  "no-speech": "Didn't catch that. Tap the mic to try again.",
  failed: "Couldn't listen. Try again, or type instead.",
};

export function useDictation(onWords: (words: string) => void) {
  const session = useRef<SpeechSession | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [problem, setProblem] = useState<SpeechProblem>();

  useEffect(() => () => session.current?.cancel(), []);

  function start() {
    setProblem(undefined);
    setIsListening(true);
    session.current = listen({
      onWords,
      onEnd: (ending) => {
        session.current = null;
        setIsListening(false);
        setProblem(ending);
      },
    });
  }

  return {
    isListening,
    problem: problem && messages[problem],
    start,
    stop: () => session.current?.stop(),
  };
}
