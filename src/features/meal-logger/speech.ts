import {
  type ExpoSpeechRecognitionErrorCode,
  ExpoSpeechRecognitionModule,
} from "expo-speech-recognition";

export type SpeechProblem = "denied" | "no-speech" | "failed";

export type SpeechHandlers = {
  onWords: (words: string, isFinal: boolean) => void;
  onEnd: (problem?: SpeechProblem) => void;
};

export type SpeechSession = { stop: () => void; cancel: () => void };

const problems: Partial<Record<ExpoSpeechRecognitionErrorCode, SpeechProblem>> =
  {
    "not-allowed": "denied",
    "no-speech": "no-speech",
    "speech-timeout": "no-speech",
  };

// The phone's own recognizer, Android's SpeechRecognizer or iOS's
// SFSpeechRecognizer: chosen in #20, whose PR gives the reasons. Listening
// is continuous, so it lasts until stopped: each pause settles a sentence,
// and onWords gets the sentence so far, final once settled. onEnd comes
// once, last. Android 12 and older can't listen continuously and stop at
// the first pause.
export function listen({ onWords, onEnd }: SpeechHandlers): SpeechSession {
  let problem: SpeechProblem | undefined;
  let started = false;
  let over = false;
  const subscriptions = [
    ExpoSpeechRecognitionModule.addListener("result", (event) => {
      const words = event.results[0]?.transcript.trim();
      if (words) onWords(words, event.isFinal);
    }),
    ExpoSpeechRecognitionModule.addListener("nomatch", () => {
      problem ??= "no-speech";
    }),
    ExpoSpeechRecognitionModule.addListener("error", (event) => {
      problem = problems[event.error] ?? "failed";
    }),
    ExpoSpeechRecognitionModule.addListener("end", () => finish(problem)),
  ];

  function close() {
    if (over) return false;
    over = true;
    subscriptions.forEach((subscription) => subscription.remove());
    return true;
  }

  function finish(ending?: SpeechProblem) {
    if (close()) onEnd(ending);
  }

  ExpoSpeechRecognitionModule.requestPermissionsAsync()
    .then(({ granted }) => {
      if (over) return;
      if (!granted) return finish("denied");
      ExpoSpeechRecognitionModule.start({
        lang: "en-US",
        interimResults: true,
        continuous: true,
      });
      started = true;
    })
    .catch(() => finish("failed"));

  return {
    // Stopped before the permission answer: recognition never starts.
    stop: () =>
      started ? ExpoSpeechRecognitionModule.stop() : finish(undefined),
    cancel: () => {
      if (close() && started) ExpoSpeechRecognitionModule.abort();
    },
  };
}
