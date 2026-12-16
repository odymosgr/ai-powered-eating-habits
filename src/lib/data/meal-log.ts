import { supabase } from "@/lib/supabase";
import type { ParseOutput } from "@/shared/parse-output";
import type { Nutrition, Portion } from "@/shared/meal-nutrition";

export type LogMessage = { id: string; text: string };
export type ParseStatus = "pending" | "parsed" | "failed";
export type OpenThread = {
  id: string;
  parseStatus: ParseStatus;
  messages: LogMessage[];
};

export async function getOpenThread(): Promise<OpenThread | null> {
  const { data, error } = await supabase
    .from("log_threads")
    .select("id, parse_status, log_messages(id, text)")
    .eq("state", "open")
    .order("sent_at", { referencedTable: "log_messages" })
    .maybeSingle();

  if (error) throw error;
  return (
    data && {
      id: data.id,
      // The database's check constraint allows only these.
      parseStatus: data.parse_status as ParseStatus,
      messages: data.log_messages,
    }
  );
}

export type NewLogMessage = {
  threadId: string;
  messageId: string;
  text: string;
  timezone: string;
};

// Starts the thread too if it's new. Retries reuse both IDs, so a retry whose
// first try already landed saves nothing twice.
export async function sendLogMessage(message: NewLogMessage): Promise<void> {
  const { error } = await supabase.rpc("send_log_message", {
    thread_id: message.threadId,
    message_id: message.messageId,
    message_text: message.text,
    timezone: message.timezone,
  });

  if (error) throw error;
}

// Has the parse function read the thread and save a parse, or mark it failed,
// before it replies (spec #10, Flow).
export async function parseLogThread(threadId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("parse-log", {
    body: { threadId },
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
  // The chip text from the parse, e.g. "2 slices of toast".
  label: string;
  quantity: number;
  portion: Portion | null;
  // For one unit at a normal portion.
  nutrition: Nutrition;
};
export type LoggedMeal = {
  id: string;
  name: string;
  // In the parse's order.
  items: LoggedMealItem[];
  // When, then where and with whom: chip texts from the parse.
  context: string[];
};

// A meal event with its meal items. Context stays in the thread's active
// parse, as do the chip texts (spec #10, Schema).
export async function getLoggedMeal(id: string): Promise<LoggedMeal> {
  const { data, error } = await supabase
    .from("meal_events")
    .select(
      "id, name, meal_items(key, parent_key, name, quantity, portion, kcal, protein_g, carbs_g, fat_g), log_threads(thread_parses(output))",
    )
    .eq("id", id)
    .eq("log_threads.thread_parses.is_active", true)
    .single();

  if (error) throw error;
  // Done writes a meal only from an active parse, which holds a checked parse
  // output, and a done thread's active parse never changes.
  const output = data.log_threads?.thread_parses[0]?.output;
  if (!output) throw new Error(`meal event ${id} has no active parse`);
  const parse = output as ParseOutput;
  const order = parse.items.map((item) => item.key);
  const labels = new Map(parse.items.map((item) => [item.key, item.label]));
  return {
    id: data.id,
    name: data.name,
    items: data.meal_items
      .map((item) => ({
        key: item.key,
        parentKey: item.parent_key,
        label: labels.get(item.key) ?? item.name,
        quantity: item.quantity,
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
    context: [parse.eatenAt.label, ...parse.context.map((chip) => chip.label)],
  };
}
