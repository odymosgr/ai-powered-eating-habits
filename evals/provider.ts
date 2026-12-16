// Runs each eval case through the same parse the Edge Function runs: the real
// prompt and model, then the code checks. Only the thread comes from the case.
import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import type { ApiProvider, CallApiContextParams } from "promptfoo";

import { parseOutputSchema } from "../src/shared/parse-output.ts";
import { PARSE_MODEL } from "../src/shared/parse-prompt.ts";
import {
  type Llm,
  parseThread,
  type ThreadToParse,
} from "../src/shared/parse-thread.ts";

// Keep in step with the llm in supabase/functions/parse-log/index.ts.
const llm: Llm = async ({ system, prompt }) => {
  const { output } = await generateText({
    model: anthropic(PARSE_MODEL),
    system,
    prompt,
    output: Output.object({ schema: parseOutputSchema }),
    abortSignal: AbortSignal.timeout(60_000),
  });
  return output;
};

export default class ParseLogProvider implements ApiProvider {
  id() {
    return `parse-log:${PARSE_MODEL}`;
  }

  async callApi(_prompt: string, context?: CallApiContextParams) {
    // Without a key every case would fail as a "failed parse": say why instead.
    if (!process.env.ANTHROPIC_API_KEY) {
      return {
        error: "ANTHROPIC_API_KEY is missing from supabase/functions/.env",
      };
    }
    const thread = context?.test?.metadata?.thread as ThreadToParse;
    return { output: await parseThread(thread, llm) };
  }
}
