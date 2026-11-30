import { supabase } from "@/lib/supabase";

/** Terms: GLOSSARY.md. `day` is "YYYY-MM-DD"; `weightKg` is null when the attempt clears the day. */
export type BodyweightEntryAttempt = {
  id: string;
  day: string;
  weightKg: number | null;
  confirmed: boolean;
  timezone: string;
};

/**
 * `id` comes from newId(), made once per attempt and reused on every retry.
 * A retry whose first try already landed (only the reply was lost) hits
 * the duplicate key error 23505, so that counts as saved. The server sets
 * the save time.
 */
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

  if (error && error.code !== "23505") throw error;
}

/** Terms: GLOSSARY.md. `day` is "YYYY-MM-DD". */
export type Bodyweight = { day: string; weightKg: number };

/** The user's bodyweights, oldest first. */
export async function listBodyweights(): Promise<Bodyweight[]> {
  const { data, error } = await supabase
    .from("bodyweights")
    .select("day, weight_kg")
    .order("day");

  if (error) throw error;
  // The generated types can't see the view's `weight_kg is not null` filter.
  return data.map((row) => ({ day: row.day, weightKg: row.weight_kg! }));
}
