import {
  type ExpoSpeechRecognitionErrorCode,
  ExpoSpeechRecognitionModule,
} from "expo-speech-recognition";

export type SpeechProblem = "denied" | "no-speech" | "failed";

export type Hearing = {
  onWords: (words: string) => void;
  onEnd: (problem?: SpeechProblem) => void;
};

export type Listening = { stop: () => void; cancel: () => void };

const problems: Partial<Record<ExpoSpeechRecognitionErrorCode, SpeechProblem>> =
  {
    "not-allowed": "denied",
    "no-speech": "no-speech",
    "speech-timeout": "no-speech",
  };

// The phone's own recognizer, Android's SpeechRecognizer or iOS's
// SFSpeechRecognizer: chosen in #20, whose PR gives the reasons. onWords
// gets the whole sentence so far each time; onEnd comes once, last.
export function listen({ onWords, onEnd }: Hearing): Listening {
  let problem: SpeechProblem | undefined;
  let cancelled = false;
  const subscriptions = [
    ExpoSpeechRecognitionModule.addListener("result", (event) => {
      onWords(event.results[0]?.transcript ?? "");
    }),
    ExpoSpeechRecognitionModule.addListener("error", (event) => {
      problem = problems[event.error] ?? "failed";
    }),
    ExpoSpeechRecognitionModule.addListener("end", () => finish(problem)),
  ];

  function finish(ending?: SpeechProblem) {
    subscriptions.forEach((subscription) => subscription.remove());
    if (!cancelled) onEnd(ending);
  }

  ExpoSpeechRecognitionModule.requestPermissionsAsync().then(
    ({ granted }) => {
      if (cancelled) return;
      if (!granted) return finish("denied");
      ExpoSpeechRecognitionModule.start({
        lang: "en-US",
        interimResults: true,
      });
    },
    () => finish("failed"),
  );

  return {
    stop: () => ExpoSpeechRecognitionModule.stop(),
    cancel: () => {
      cancelled = true;
      ExpoSpeechRecognitionModule.abort();
      subscriptions.forEach((subscription) => subscription.remove());
    },
  };
}
