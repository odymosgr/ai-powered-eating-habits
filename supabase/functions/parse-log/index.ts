// The parse function (spec #10, Flow): marks the thread pending, reads it,
// has the LLM parse it, and saves the checked parse before replying.
import { anthropic } from "@ai-sdk/anthropic";
import { withSupabase } from "@supabase/server";
import { generateText, Output } from "ai";

import { parseOutputSchema } from "../../../src/shared/parse-output.ts";
import { PROMPT_VERSION } from "../../../src/shared/parse-prompt.ts";
import { type Llm, parseThread } from "../../../src/shared/parse-thread.ts";
import { uuidV7 } from "../../../src/shared/uuid-v7.ts";

const MODEL = "claude-haiku-5-5";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The key comes from ANTHROPIC_API_KEY in the function's secrets.
const llm: Llm = async ({ system, prompt }) => {
  const { output } = await generateText({
    model: anthropic(MODEL),
    system,
    prompt,
    output: Output.object({ schema: parseOutputSchema }),
    abortSignal: AbortSignal.timeout(60_000),
  });
  return output;
};

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    const body = await req.json().catch(() => null);
    const threadId = body?.threadId;
    if (typeof threadId !== "string" || !UUID.test(threadId)) {
      return Response.json(
        { error: "threadId must be a UUID" },
        { status: 400 },
      );
    }
    const userId = ctx.userClaims!.id;

    // The secret-key client bypasses RLS, so every query names the user.
    const marked = await ctx.supabaseAdmin
      .from("log_threads")
      .update({
        parse_status: "pending",
        parse_requested_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .eq("id", threadId)
      .eq("state", "open")
      .select("id");
    if (marked.error) throw marked.error;
    if (marked.data.length === 0) {
      return Response.json({ error: "no such open thread" }, { status: 404 });
    }

    // Reads go through the user's own client, so RLS checks them too.
    const [thread, messages, active] = await Promise.all([
      ctx.supabase
        .from("log_threads")
        .select("timezone")
        .eq("id", threadId)
        .single(),
      ctx.supabase
        .from("log_messages")
        .select("id, text, sent_at")
        .eq("thread_id", threadId)
        .order("sent_at")
        .order("id"),
      ctx.supabase
        .from("thread_parses")
        .select("output")
        .eq("thread_id", threadId)
        .eq("is_active", true)
        .maybeSingle(),
    ]);
    if (thread.error) throw thread.error;
    if (messages.error) throw messages.error;
    if (active.error) throw active.error;

    const result = await parseThread(
      {
        timezone: thread.data.timezone,
        messages: messages.data.map((m) => ({
          id: m.id,
          text: m.text,
          sentAt: m.sent_at,
        })),
        previousParse: active.data?.output ?? null,
      },
      llm,
    );
    if (result.outcome === "failed")
      console.error("parse failed:", result.error);

    const saved = await ctx.supabaseAdmin.rpc("save_thread_parse", {
      user_id: userId,
      thread_id: threadId,
      parse_id: uuidV7(Date.now(), crypto.getRandomValues(new Uint8Array(10))),
      message_id: messages.data.at(-1)!.id,
      outcome: result.outcome,
      output: result.outcome === "parsed" ? result.output : null,
      error: result.outcome === "failed" ? result.error.slice(0, 2000) : null,
      prompt_version: PROMPT_VERSION,
      model: MODEL,
    });
    if (saved.error) throw saved.error;

    return Response.json({ outcome: result.outcome });
  }),
};
