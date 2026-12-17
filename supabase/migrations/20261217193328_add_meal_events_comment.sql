-- An encouraging line from the AI dietitian, picked at random from a short
-- fixed list. Done writes it through the column's default, and a meal event is
-- never updated, so the comment never changes. Personalised comments will come
-- from server code (an Edge Function) instead, and this default goes.
-- A line break sets where the result screen wraps a line.
CREATE FUNCTION private.dietitian_comment()
  RETURNS text
  LANGUAGE sql
  VOLATILE
  SET search_path = ''
AS $$
  SELECT line FROM unnest(ARRAY[
    'Good job on logging your meal!',
    E'Logged! Every meal you log\nteaches us more about your habits.',
    E'Nice, that''s one more meal on the map.\nKeep it up!'
  ]) AS line
  ORDER BY random()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.dietitian_comment FROM PUBLIC;

-- Meal events from before this migration get one too.
ALTER TABLE "public"."meal_events"
  ADD COLUMN "comment" text NOT NULL DEFAULT private.dietitian_comment(),
  ADD CONSTRAINT "meal_events_comment_check" CHECK (char_length(comment) BETWEEN 1 AND 200);
