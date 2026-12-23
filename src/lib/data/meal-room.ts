import { supabase } from "@/lib/supabase";
import type { ScalableItem } from "@/shared/meal-nutrition";
import type { PartOfDay } from "@/shared/part-of-day";

export type DayMeal = {
  id: string;
  // The calendar day and the minute after midnight, where it was eaten.
  day: string;
  minute: number;
  // Only when the time came from it, which makes the minute approximate.
  partOfDay: PartOfDay | null;
  name: string;
  // The names of the main items, in the parse's order.
  mainItems: string[];
  // Every item, extras included, for the totals.
  items: ScalableItem[];
};

// The meals of a range of days, both ends included, in the order they were logged.
export async function listMeals(from: string, to: string): Promise<DayMeal[]> {
  const { data, error } = await supabase
    .from("visible_meal_events")
    .select(
      // Only the parse knows its items' order.
      "id, day, eaten_time, part_of_day, name, meal_items(key, parent_key, name, quantity, portion, kcal, protein_g, carbs_g, fat_g), log_threads!meal_events_thread_fkey(thread_parses(items:output->items))",
    )
    .eq("log_threads.thread_parses.is_active", true)
    .gte("day", from)
    .lte("day", to)
    .order("logged_at")
    .order("id");

  if (error) throw error;
  return data.map((meal) => {
    const parsedItems = (meal.log_threads?.thread_parses[0]?.items ?? []) as {
      key: string;
    }[];
    const order = parsedItems.map((item) => item.key);
    return {
      id: meal.id,
      // The generated types can't see that eaten_at and timezone, which these
      // come from, are never null.
      day: meal.day!,
      minute: minuteOf(meal.eaten_time!),
      // The database's check constraint allows only these.
      partOfDay: meal.part_of_day as PartOfDay | null,
      name: meal.name,
      mainItems: meal.meal_items
        .filter((item) => item.parent_key === null)
        .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
        .map((item) => item.name),
      items: meal.meal_items.map((item) => ({
        quantity: item.quantity,
        portion: item.portion as ScalableItem["portion"],
        nutrition: {
          kcal: item.kcal,
          proteinG: item.protein_g,
          carbsG: item.carbs_g,
          fatG: item.fat_g,
        },
      })),
    };
  });
}

// A Postgres time, e.g. "08:30:00".
function minuteOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

// The completed days of a range of days, both ends included.
export async function listCompletedDays(
  from: string,
  to: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("completed_days")
    .select("day")
    .gte("day", from)
    .lte("day", to)
    .order("day");

  if (error) throw error;
  return data.map(({ day }) => day);
}

export type DayMark = {
  id: string;
  day: string;
  // False to unmark the day.
  completed: boolean;
  timezone: string;
};

// A retry with the same ID changes nothing if its first try landed.
export async function markDay(mark: DayMark): Promise<void> {
  const { error } = await supabase.rpc("mark_day", {
    mark_id: mark.id,
    day: mark.day,
    completed: mark.completed,
    timezone: mark.timezone,
  });

  if (error) throw error;
}

export type MealRemoval = { id: string; mealEventId: string };

// A retry with the same ID changes nothing if its first try landed.
export async function removeMeal(removal: MealRemoval): Promise<void> {
  const { error } = await supabase.rpc("remove_meal", {
    removal_id: removal.id,
    meal_event_id: removal.mealEventId,
  });

  // The duplicate key error 23505: the meal was already removed, e.g. on
  // another phone, so trying again could never help.
  if (error && error.code !== "23505") throw error;
}

export type UnfinishedMeal = {
  startedAt: string;
  timezone: string;
  // The day it's pinned to, if it is.
  pinnedDay: string | null;
  // When the meal it replaces was eaten, which it's pinned to too; null if none.
  replaced: { eatenAt: string; partOfDay: PartOfDay | null } | null;
};

// The open log thread, if there is one: when it was started, and the timezone
// Done will work its day out in.
export async function getUnfinishedMeal(): Promise<UnfinishedMeal | null> {
  const { data, error } = await supabase
    .from("log_threads")
    .select(
      "started_at, timezone, pinned_day, replaced:meal_events!log_threads_replaced_meal_event_fkey(eaten_at, part_of_day)",
    )
    .eq("state", "open")
    .maybeSingle();

  if (error) throw error;
  return (
    data && {
      startedAt: data.started_at,
      timezone: data.timezone,
      pinnedDay: data.pinned_day,
      replaced: data.replaced && {
        eatenAt: data.replaced.eaten_at,
        // The database's check constraint allows only these.
        partOfDay: data.replaced.part_of_day as PartOfDay | null,
      },
    }
  );
}
