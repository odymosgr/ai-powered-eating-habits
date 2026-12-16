import { supabase } from "@/lib/supabase";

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
