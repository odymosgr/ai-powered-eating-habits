import { supabase } from "@/lib/supabase";
import { EATEN_AT_KEY, type ParseOutput } from "@/shared/parse-output";
import { localDay, localTime } from "@/shared/local-day";
import type { Nutrition, Portion } from "@/shared/meal-nutrition";
import type { PartOfDay } from "@/shared/part-of-day";
import { contextLabel } from "@/shared/replaced-meal";

export type LogMessage = { id: string; text: string };
export type ParseStatus = "pending" | "parsed" | "failed";
export type ChoiceKind = "drop" | "restore" | "lock" | "answer" | "skip";
export type ThreadChoice = {
  // The parse the user saw when they chose.
  parseId: string;
  kind: ChoiceKind;
  targetKey: string;
  // The answer picked; only an answer has one.
  value: string | null;
};
export type ThreadParse = {
  id: string;
  // The latest words it read.
  messageId: string;
  output: ParseOutput;
  // What Done reads; a re-read of the latest words replaces it.
  isActive: boolean;
};
export type OpenThread = {
  id: string;
  // The timezone it was started in, and the day it was there: Done counts
  // days-ago back from it.
  timezone: string;
  startDay: string;
  // The day its meal lands on, whatever the words say; null leaves it to them.
  pinnedDay: string | null;
  // The meal Done puts this one in the place of, if any; its day is the pinned one.
  replacedMealId: string | null;
  parseStatus: ParseStatus;
  messages: LogMessage[];
  // The parses that read the words, oldest first; failed ones are left out.
  parses: ThreadParse[];
  // Oldest first: the latest choice per target key wins.
  choices: ThreadChoice[];
};

export async function getOpenThread(): Promise<OpenThread | null> {
  const { data, error } = await supabase
    .from("log_threads")
    .select(
      "id, timezone, started_at, pinned_day, replaced_meal_event_id, parse_status, log_messages(id, text), thread_parses(id, message_id, output, is_active), thread_choices(parse_id, kind, target_key, value)",
    )
    .eq("state", "open")
    .eq("thread_parses.outcome", "parsed")
    .order("sent_at", { referencedTable: "log_messages" })
    .order("parsed_at", { referencedTable: "thread_parses" })
    // Choices of one save share made_at, so their UUIDv7 IDs order them.
    .order("made_at", { referencedTable: "thread_choices" })
    .order("id", { referencedTable: "thread_choices" })
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    timezone: data.timezone,
    startDay: localDay(data.started_at, data.timezone),
    pinnedDay: data.pinned_day,
    replacedMealId: data.replaced_meal_event_id,
    // The database's check constraints allow only these.
    parseStatus: data.parse_status as ParseStatus,
    messages: data.log_messages,
    parses: data.thread_parses.map((parse) => ({
      id: parse.id,
      messageId: parse.message_id,
      // A parsed parse holds a checked parse output.
      output: parse.output as ParseOutput,
      isActive: parse.is_active,
    })),
    choices: data.thread_choices.map((choice) => ({
      parseId: choice.parse_id,
      kind: choice.kind as ChoiceKind,
      targetKey: choice.target_key,
      value: choice.value,
    })),
  };
}

export type NewLogMessage = {
  threadId: string;
  messageId: string;
  text: string;
  timezone: string;
  // These two count only when the message starts the thread, and never change.
  // A replacement must take the replaced meal's day and timezone.
  pinnedDay: string | null;
  replacedMealId: string | null;
};

// Starts the thread too if it's new. Retries reuse both IDs, so a retry whose
// first try already landed saves nothing twice.
export async function sendLogMessage(message: NewLogMessage): Promise<void> {
  const { error } = await supabase.rpc("send_log_message", {
    thread_id: message.threadId,
    message_id: message.messageId,
    message_text: message.text,
    timezone: message.timezone,
    pinned_day: message.pinnedDay ?? undefined,
    replaced_meal_event_id: message.replacedMealId ?? undefined,
  });

  if (error) throw error;
}

// The function gives the LLM 60 s; past this the call counts as timed out.
const PARSE_TIMEOUT_MS = 75_000;

// Has the parse function read the thread and save a parse, or mark it failed,
// before it replies (spec #10, Flow).
export async function parseLogThread(threadId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("parse-log", {
    body: { threadId },
    timeout: PARSE_TIMEOUT_MS,
  });

  if (error) throw error;
}

export type NewThreadChoice = ThreadChoice & { id: string; threadId: string };

// One insert, so a save lands whole or not at all.
export async function saveThreadChoices(
  choices: NewThreadChoice[],
): Promise<void> {
  const { error } = await supabase.from("thread_choices").insert(
    choices.map((choice) => ({
      id: choice.id,
      thread_id: choice.threadId,
      parse_id: choice.parseId,
      kind: choice.kind,
      target_key: choice.targetKey,
      value: choice.value,
    })),
  );

  // A retry whose first try already landed (only the reply was lost) hits the
  // duplicate key error 23505: it's saved.
  if (error && error.code !== "23505") throw error;
}

// Start over: abandons the open thread, kept but never scored (spec #10). A
// retry whose first try landed changes nothing.
export async function abandonLogThread(threadId: string): Promise<void> {
  const { error } = await supabase.rpc("abandon_log_thread", {
    thread_id: threadId,
  });

  if (error) throw error;
}

export type ThreadToFinish = { threadId: string; mealEventId: string };

// Done: writes the meal event and its meal items from the active parse, and
// marks the thread done, in one transaction. A retry reuses the meal event's
// ID, so one whose first try landed writes nothing twice.
export async function finishLogThread(done: ThreadToFinish): Promise<void> {
  const { error } = await supabase.rpc("finish_log_thread", {
    thread_id: done.threadId,
    meal_event_id: done.mealEventId,
  });

  if (error) throw error;
}

export type LoggedMealItem = {
  key: string;
  parentKey: string | null;
  // The food alone, e.g. "Toast".
  name: string;
  // The chip text from the parse, e.g. "2 slices of toast".
  label: string;
  quantity: number;
  // What one counts, e.g. "slice".
  unit: string;
  portion: Portion | null;
  // For one unit at a normal portion.
  nutrition: Nutrition;
};
export type LoggedMeal = {
  id: string;
  // The day its log was started: an answer about the day counts back from it.
  startDay: string;
  // The calendar day it was eaten, on its own timezone's clock.
  day: string;
  timezone: string;
  // "HH:MM" on that clock, approximate when it came from a part of the day.
  time: string;
  partOfDay: PartOfDay | null;
  isRemoved: boolean;
  name: string;
  // In the parse's order.
  items: LoggedMealItem[];
  // When, then where and with whom: chip texts from the parse.
  context: {
    key: string;
    kind: "eatenAt" | ParseOutput["context"][number]["kind"];
    label: string;
    status: "stated" | "inferred";
  }[];
  // What a replacement keeps, as chip texts, e.g. "At work"; null for none.
  place: string | null;
  company: string | null;
  // The active parse's questions, and the answers (or null for a skip) to
  // them and to earlier ones, oldest first: the latest per question wins.
  questions: ParseOutput["questions"];
  replies: { targetKey: string; value: string | null }[];
  // The drops, restores and locks of guesses, oldest first.
  guessChoices: { kind: "drop" | "restore" | "lock"; targetKey: string }[];
  // The dietitian's comment, saved by Done so it never changes.
  comment: string;
};

// A meal event with its meal items. Context stays in the thread's active
// parse, as do the chip texts, and the answers in the choices (spec #10, Schema).
export async function getLoggedMeal(id: string): Promise<LoggedMeal> {
  const { data, error } = await supabase
    .from("meal_events")
    .select(
      "id, name, comment, eaten_at, timezone, part_of_day, meal_event_removals(id), meal_items(key, parent_key, name, quantity, unit, portion, kcal, protein_g, carbs_g, fat_g), log_threads!meal_events_thread_fkey(started_at, timezone, thread_parses(output), thread_choices(kind, target_key, value))",
    )
    .eq("id", id)
    .eq("log_threads.thread_parses.is_active", true)
    // Choices of one save share made_at, so their UUIDv7 IDs order them.
    .order("made_at", { referencedTable: "log_threads.thread_choices" })
    .order("id", { referencedTable: "log_threads.thread_choices" })
    .single();

  if (error) throw error;
  // Done writes a meal only from an active parse, which holds a checked parse
  // output, and a done thread's active parse never changes.
  const thread = data.log_threads;
  const output = thread?.thread_parses[0]?.output;
  if (!thread || !output)
    throw new Error(`meal event ${id} has no active parse`);
  const parse = output as ParseOutput;
  const choices = thread.thread_choices.map((choice) => ({
    kind: choice.kind as ChoiceKind,
    targetKey: choice.target_key,
    value: choice.value,
  }));
  const order = parse.items.map((item) => item.key);
  const labels = new Map(parse.items.map((item) => [item.key, item.label]));
  return {
    id: data.id,
    startDay: localDay(thread.started_at, thread.timezone),
    day: localDay(data.eaten_at, data.timezone),
    timezone: data.timezone,
    time: localTime(data.eaten_at, data.timezone),
    // The database's check constraint allows only these.
    partOfDay: data.part_of_day as PartOfDay | null,
    isRemoved: data.meal_event_removals !== null,
    name: data.name,
    items: data.meal_items
      .map((item) => ({
        key: item.key,
        parentKey: item.parent_key,
        name: item.name,
        label: labels.get(item.key) ?? item.name,
        quantity: item.quantity,
        unit: item.unit,
        // The database's check constraint allows only these.
        portion: item.portion as Portion | null,
        nutrition: {
          kcal: item.kcal,
          proteinG: item.protein_g,
          carbsG: item.carbs_g,
          fatG: item.fat_g,
        },
      }))
      .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)),
    context: [
      {
        key: EATEN_AT_KEY,
        kind: "eatenAt",
        label: parse.eatenAt.label,
        status: parse.eatenAt.status,
      },
      ...parse.context.map(({ key, kind, label, status }) => ({
        key,
        kind,
        label,
        status,
      })),
    ],
    place: contextLabel("place", parse, choices),
    company: contextLabel("company", parse, choices),
    questions: parse.questions,
    replies: choices
      .filter((choice) => choice.kind === "answer" || choice.kind === "skip")
      .map(({ targetKey, value }) => ({ targetKey, value })),
    guessChoices: choices.flatMap((choice) =>
      choice.kind === "drop" ||
      choice.kind === "restore" ||
      choice.kind === "lock"
        ? [{ kind: choice.kind, targetKey: choice.targetKey }]
        : [],
    ),
    comment: data.comment,
  };
}
