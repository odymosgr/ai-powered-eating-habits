import { supabase } from "@/lib/supabase";

export type BodyweightEntryAttempt = {
  id: string;
  day: string;
  weightKg: number | null;
  confirmed: boolean;
  timezone: string;
};

export async function saveBodyweightEntryAttempt(
  attempt: BodyweightEntryAttempt,
): Promise<void> {
  const { error } = await supabase.from("bodyweight_entry_attempts").insert({
    id: attempt.id,
    day: attempt.day,
    weight_kg: attempt.weightKg,
    confirmed: attempt.confirmed,
    timezone: attempt.timezone,
  });

  // Retries reuse the attempt's id, so one whose first try already landed
  // (only the reply was lost) hits the duplicate key error 23505: it's saved.
  if (error && error.code !== "23505") throw error;
}

export type Bodyweight = { day: string; weightKg: number };

export async function listBodyweights(): Promise<Bodyweight[]> {
  const { data, error } = await supabase
    .from("bodyweights")
    .select("day, weight_kg")
    .order("day");

  if (error) throw error;
  // The generated types can't see the view's `weight_kg is not null` filter.
  return data.map((row) => ({ day: row.day, weightKg: row.weight_kg! }));
}
