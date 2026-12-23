// The parse function (spec #10, Flow): marks the thread pending, reads it,
// has the LLM parse it, and saves the checked parse before replying. The phone
// calls it with the user's JWT; the sweeper with the secret key, naming only
// the thread.
import { anthropic } from "@ai-sdk/anthropic";
import { withSupabase } from "@supabase/server";
import { generateText, Output } from "ai";

import { localTime } from "../../../src/shared/local-day.ts";
import {
  type ParseOutput,
  parseOutputSchema,
} from "../../../src/shared/parse-output.ts";
import {
  PARSE_MODEL,
  PROMPT_VERSION,
} from "../../../src/shared/parse-prompt.ts";
import {
  type Llm,
  parseThread,
  type ThreadChoice,
} from "../../../src/shared/parse-thread.ts";
import type { PartOfDay } from "../../../src/shared/part-of-day.ts";
import {
  contextLabel,
  type ReplacedMeal,
} from "../../../src/shared/replaced-meal.ts";
import { uuidV7 } from "../../../src/shared/uuid-v7.ts";

// Far more than a log's taps: 6 parses of up to 40 chips and questions each.
const MAX_CHOICES = 500;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The key comes from ANTHROPIC_API_KEY in the function's secrets.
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

type ChoiceRow = { kind: string; target_key: string; value: string | null };

const toChoice = (row: ChoiceRow): ThreadChoice => ({
  // The database's check constraint allows only these.
  kind: row.kind as ThreadChoice["kind"],
  targetKey: row.target_key,
  value: row.value,
});

type ReplacedRow = {
  eaten_at: string;
  timezone: string;
  part_of_day: PartOfDay | null;
  thread: {
    // Done writes a meal only from an active parse.
    thread_parses: { output: ParseOutput }[];
    thread_choices: ChoiceRow[];
  };
};

function replacedMeal(row: ReplacedRow | null): ReplacedMeal | null {
  if (!row) return null;
  const [{ output }] = row.thread.thread_parses;
  const choices = row.thread.thread_choices.map(toChoice);
  return {
    time: localTime(row.eaten_at, row.timezone),
    partOfDay: row.part_of_day,
    place: contextLabel("place", output, choices),
    company: contextLabel("company", output, choices),
  };
}

export default {
  fetch: withSupabase({ auth: ["user", "secret"] }, async (req, ctx) => {
    const body = await req.json().catch(() => null);
    const threadId = body?.threadId;
    if (typeof threadId !== "string" || !UUID.test(threadId)) {
      return Response.json(
        { error: "threadId must be a UUID" },
        { status: 400 },
      );
    }
    const isUser = ctx.authMode === "user";
    let userId: string;
    if (isUser) {
      userId = ctx.userClaims!.id;
    } else {
      // The sweeper names only the thread. Thread IDs are made on the phone,
      // so two users' open threads could share one: then neither is swept.
      const owner = await ctx.supabaseAdmin
        .from("log_threads")
        .select("user_id")
        .eq("id", threadId)
        .eq("state", "open")
        .limit(2);
      if (owner.error) throw owner.error;
      if (owner.data.length !== 1) {
        return Response.json({ error: "no such open thread" }, { status: 404 });
      }
      userId = owner.data[0].user_id;
    }
    // A user's reads go through their own client, so RLS checks them too.
    const reader = isUser ? ctx.supabase : ctx.supabaseAdmin;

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

    const [thread, messages, active, choices] = await Promise.all([
      reader
        .from("log_threads")
        // The replaced meal's place and company are in its own thread. Read
        // from meal_events: it may have been removed since.
        .select(
          "timezone, pinned_day, replaced:meal_events!log_threads_replaced_meal_event_fkey(eaten_at, timezone, part_of_day, thread:log_threads!meal_events_thread_fkey(thread_parses(output), thread_choices(kind, target_key, value)))",
        )
        .eq("user_id", userId)
        .eq("id", threadId)
        .eq("replaced.thread.thread_parses.is_active", true)
        .order("made_at", { referencedTable: "replaced.thread.thread_choices" })
        .order("id", { referencedTable: "replaced.thread.thread_choices" })
        .single(),
      reader
        .from("log_messages")
        .select("id, text, sent_at")
        .eq("user_id", userId)
        .eq("thread_id", threadId)
        .order("sent_at")
        .order("id"),
      reader
        .from("thread_parses")
        .select("output")
        .eq("user_id", userId)
        .eq("thread_id", threadId)
        .eq("is_active", true)
        .maybeSingle(),
      // Choices of one save share made_at, so their UUIDv7 IDs order them.
      // The latest ones only: they're user input, so their count is capped.
      reader
        .from("thread_choices")
        .select("kind, target_key, value")
        .eq("user_id", userId)
        .eq("thread_id", threadId)
        .order("made_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(MAX_CHOICES),
    ]);
    if (thread.error) throw thread.error;
    if (messages.error) throw messages.error;
    if (active.error) throw active.error;
    if (choices.error) throw choices.error;

    const result = await parseThread(
      {
        timezone: thread.data.timezone,
        pinnedDay: thread.data.pinned_day,
        replacedMeal: replacedMeal(thread.data.replaced),
        messages: messages.data.map((m) => ({
          id: m.id,
          text: m.text,
          sentAt: m.sent_at,
        })),
        previousParse: active.data?.output ?? null,
        choices: choices.data.toReversed().map(toChoice),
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
      model: PARSE_MODEL,
    });
    if (saved.error) throw saved.error;

    return Response.json({ outcome: result.outcome });
  }),
};
