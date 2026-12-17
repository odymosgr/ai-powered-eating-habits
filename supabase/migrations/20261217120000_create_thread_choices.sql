-- Lets a choice name a parse within its own thread.
ALTER TABLE "public"."thread_parses"
  ADD CONSTRAINT "thread_parses_user_id_thread_id_id_key" UNIQUE (user_id, thread_id, id);

-- Each user action on a parse as its own row, never overwritten (spec #10,
-- Schema): the latest choice per target key wins. Raw input, from the phone only.
CREATE TABLE "public"."thread_choices" (
  "id"         uuid                     NOT NULL,
  "user_id"    uuid                     NOT NULL DEFAULT auth.uid(),
  "thread_id"  uuid                     NOT NULL,
  -- The parse the user saw when they chose: an audit trail. Done finds targets
  -- by key, not by parse.
  "parse_id"   uuid                     NOT NULL,
  "kind"       text                     NOT NULL,
  -- A key in the parse: a guess's chip, or a question.
  "target_key" text                     NOT NULL,
  -- The answer picked; only an answer has one.
  "value"      text,
  "made_at"    timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "thread_choices_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "thread_choices_kind_check" CHECK (kind IN ('drop', 'restore', 'lock', 'answer', 'skip')),
  CONSTRAINT "thread_choices_target_key_check" CHECK (
    target_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(target_key) <= 40
  ),
  CONSTRAINT "thread_choices_value_check" CHECK (
    (kind = 'answer') = (value IS NOT NULL) AND char_length(value) BETWEEN 1 AND 80
  ),
  CONSTRAINT "thread_choices_thread_fkey" FOREIGN KEY (user_id, thread_id)
    REFERENCES public.log_threads(user_id, id) ON DELETE CASCADE,
  CONSTRAINT "thread_choices_parse_fkey" FOREIGN KEY (user_id, thread_id, parse_id)
    REFERENCES public.thread_parses(user_id, thread_id, id) ON DELETE CASCADE
);

-- Serves the parse foreign key, and Done reading a thread's choices.
CREATE INDEX thread_choices_user_id_thread_id_parse_id_idx
  ON public.thread_choices USING btree (user_id, thread_id, parse_id);

ALTER TABLE "public"."thread_choices" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."thread_choices" FROM "anon", "authenticated", "service_role";

-- Insert only: the server sets when a choice was made.
GRANT SELECT ON TABLE "public"."thread_choices" TO "authenticated";
GRANT INSERT ("id", "user_id", "thread_id", "parse_id", "kind", "target_key", "value")
  ON TABLE "public"."thread_choices" TO "authenticated";

CREATE POLICY "Users add their own thread choices" ON "public"."thread_choices"
  FOR INSERT TO "authenticated"
  WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "Users see their own thread choices" ON "public"."thread_choices"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

-- Done, now honouring the choices: a guess whose latest choice is a drop is
-- left out, and so are the extras of a dropped main item. The rest is as before.
CREATE OR REPLACE FUNCTION private.finish_log_thread(thread_id uuid, meal_event_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  thread public.log_threads%ROWTYPE;
  parse jsonb;
  dropped text[];
  log_clock timestamp;
  eaten_day date;
  eaten_clock timestamp;
  part text;
BEGIN
  -- Serializes Dones on one thread, so a retry racing its first try waits for it.
  SELECT * INTO thread FROM public.log_threads t
    WHERE t.user_id = uid AND t.id = finish_log_thread.thread_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such log thread' USING ERRCODE = 'no_data_found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.meal_events e
             WHERE e.user_id = uid AND e.id = finish_log_thread.meal_event_id
               AND e.thread_id = finish_log_thread.thread_id) THEN
    RETURN;
  END IF;
  IF thread.state <> 'open' THEN
    RAISE EXCEPTION 'only an open log thread can be finished' USING ERRCODE = 'check_violation';
  END IF;
  IF thread.parse_status <> 'parsed' THEN
    RAISE EXCEPTION 'a log thread can be finished only once its words are read'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT p.output INTO parse FROM public.thread_parses p
    WHERE p.user_id = uid AND p.thread_id = finish_log_thread.thread_id
      AND p.is_active;

  -- The keys whose latest drop, restore or lock is a drop. Choices of one save
  -- share made_at, so the phone's UUIDv7 IDs order them.
  SELECT coalesce(array_agg(latest.target_key), '{}') INTO dropped
    FROM (
      SELECT DISTINCT ON (c.target_key) c.target_key, c.kind
        FROM public.thread_choices c
        WHERE c.user_id = uid AND c.thread_id = finish_log_thread.thread_id
          AND c.kind IN ('drop', 'restore', 'lock')
        ORDER BY c.target_key, c.made_at DESC, c.id DESC
    ) latest
    WHERE latest.kind = 'drop';

  -- Eaten at, on the clock of the thread's timezone (spec #10, When eaten): the
  -- day is counted back on the calendar, so a daylight-saving change between
  -- then and the log doesn't shift the hour.
  log_clock := thread.started_at AT TIME ZONE thread.timezone;
  eaten_day := log_clock::date - (parse->'eatenAt'->>'daysAgo')::integer;
  IF parse->'eatenAt'->>'time' IS NOT NULL THEN
    eaten_clock := eaten_day + (parse->'eatenAt'->>'time')::time;
  ELSIF parse->'eatenAt'->>'partOfDay' IS NOT NULL THEN
    part := parse->'eatenAt'->>'partOfDay';
    -- The middle of each band of src/shared/part-of-day.ts; late night is
    -- 23:30 on the evening's day.
    eaten_clock := eaten_day + CASE part
      WHEN 'morning'   THEN time '08:00'
      WHEN 'lunchtime' THEN time '13:00'
      WHEN 'afternoon' THEN time '16:30'
      WHEN 'evening'   THEN time '20:00'
      WHEN 'lateNight' THEN time '23:30'
    END;
  ELSE
    eaten_clock := eaten_day + log_clock::time;
  END IF;

  INSERT INTO public.meal_events
    (id, user_id, thread_id, name, occasion, eaten_at, timezone, part_of_day)
    VALUES (finish_log_thread.meal_event_id, uid, thread.id,
      parse->>'mealName', parse->>'occasion', eaten_clock AT TIME ZONE thread.timezone,
      thread.timezone, part);

  -- A guess still here was kept through Lock info, so it's confirmed.
  INSERT INTO public.meal_items
    (id, user_id, meal_event_id, key, parent_key, name, quantity, unit, portion,
     kcal, protein_g, carbs_g, fat_g, status)
    SELECT private.uuid_v7(), uid, finish_log_thread.meal_event_id,
      item->>'key', item->>'parentKey', item->>'name',
      (item->'amount'->>'quantity')::numeric, item->'amount'->>'unit', item->'amount'->>'portion',
      (item->'nutrition'->>'kcal')::integer, (item->'nutrition'->>'proteinG')::numeric,
      (item->'nutrition'->>'carbsG')::numeric, (item->'nutrition'->>'fatG')::numeric,
      CASE item->>'status' WHEN 'stated' THEN 'stated' ELSE 'confirmed' END
    FROM jsonb_array_elements(parse->'items') AS item
    WHERE NOT item->>'key' = ANY (dropped)
      AND NOT coalesce(item->>'parentKey' = ANY (dropped), false);

  UPDATE public.log_threads t SET state = 'done', done_at = now()
    WHERE t.user_id = uid AND t.id = finish_log_thread.thread_id;
END;
$$;
