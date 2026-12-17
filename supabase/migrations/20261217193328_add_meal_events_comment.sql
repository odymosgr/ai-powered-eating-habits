-- An encouraging line from the AI dietitian, picked at random from a short
-- fixed list (personalising it is later). Done writes it through the column's
-- default, and a meal event is never updated, so the comment never changes.
CREATE FUNCTION private.dietitian_comment()
  RETURNS text
  LANGUAGE sql
  VOLATILE
  SET search_path = ''
AS $$
  SELECT (ARRAY[
    'Good job on logging your meal!',
    'Logged! Every meal you log teaches us more about your habits.',
    'Nice, that''s one more meal on the map. Keep it up!'
  ])[1 + floor(random() * 3)::int];
$$;

REVOKE ALL ON FUNCTION private.dietitian_comment FROM PUBLIC;

-- Meal events from before this migration get one too.
ALTER TABLE "public"."meal_events"
  ADD COLUMN "comment" text NOT NULL DEFAULT private.dietitian_comment(),
  ADD CONSTRAINT "meal_events_comment_check" CHECK (char_length(comment) BETWEEN 1 AND 200);
