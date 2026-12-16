-- When Done finished the thread. Only a done thread has one.
ALTER TABLE "public"."log_threads"
  ADD COLUMN "done_at" timestamp with time zone,
  ADD CONSTRAINT "log_threads_done_at_check" CHECK ((state = 'done') = (done_at IS NOT NULL));

-- One eating occasion, written only by Done. Its day is derived from eaten_at
-- and timezone, never stored (plan §9.2).
CREATE TABLE "public"."meal_events" (
  "id"          uuid                     NOT NULL,
  "user_id"     uuid                     NOT NULL DEFAULT auth.uid(),
  "thread_id"   uuid                     NOT NULL,
  "name"        text                     NOT NULL,
  "occasion"    text                     NOT NULL,
  "eaten_at"    timestamp with time zone NOT NULL,
  -- The thread's IANA timezone, e.g. Europe/Athens.
  "timezone"    text                     NOT NULL,
  -- Only when the time came from it, which marks eaten_at as approximate.
  "part_of_day" text,
  "logged_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "meal_events_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "meal_events_user_id_thread_id_key" UNIQUE (user_id, thread_id),
  CONSTRAINT "meal_events_name_check" CHECK (char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT "meal_events_occasion_check" CHECK (occasion IN ('meal', 'snack')),
  CONSTRAINT "meal_events_part_of_day_check" CHECK (
    part_of_day IN ('morning', 'lunchtime', 'afternoon', 'evening', 'lateNight')
  ),
  CONSTRAINT "meal_events_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT "meal_events_thread_fkey" FOREIGN KEY (user_id, thread_id)
    REFERENCES public.log_threads(user_id, id) ON DELETE CASCADE
);

-- A meal event's parts, written only by Done. Nutrition is for one unit at a
-- normal portion; shown values are scaled on read (src/shared/meal-nutrition.ts).
CREATE TABLE "public"."meal_items" (
  "id"            uuid    NOT NULL,
  "user_id"       uuid    NOT NULL DEFAULT auth.uid(),
  "meal_event_id" uuid    NOT NULL,
  -- The item's key in the parse it came from.
  "key"           text    NOT NULL,
  -- An extra (butter) names its main item (toast); null for a main item.
  "parent_key"    text,
  "name"          text    NOT NULL,
  "quantity"      numeric NOT NULL,
  "unit"          text    NOT NULL,
  "portion"       text,
  "kcal"          integer NOT NULL,
  "protein_g"     numeric(4, 1) NOT NULL,
  "carbs_g"       numeric(4, 1) NOT NULL,
  "fat_g"         numeric(4, 1) NOT NULL,
  -- A guess kept through Lock info is confirmed; dropped guesses are never written.
  "status"        text    NOT NULL,
  CONSTRAINT "meal_items_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "meal_items_user_id_meal_event_id_key_key" UNIQUE (user_id, meal_event_id, key),
  CONSTRAINT "meal_items_key_check" CHECK (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(key) <= 40),
  CONSTRAINT "meal_items_name_check" CHECK (char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT "meal_items_unit_check" CHECK (char_length(unit) BETWEEN 1 AND 80),
  CONSTRAINT "meal_items_quantity_check" CHECK (quantity > 0 AND quantity <= 100),
  CONSTRAINT "meal_items_portion_check" CHECK (portion IN ('small', 'normal', 'large', 'xl')),
  CONSTRAINT "meal_items_kcal_check" CHECK (kcal BETWEEN 0 AND 5000),
  CONSTRAINT "meal_items_grams_check" CHECK (
    protein_g BETWEEN 0 AND 500 AND carbs_g BETWEEN 0 AND 500 AND fat_g BETWEEN 0 AND 500
  ),
  CONSTRAINT "meal_items_status_check" CHECK (status IN ('stated', 'confirmed')),
  CONSTRAINT "meal_items_meal_event_fkey" FOREIGN KEY (user_id, meal_event_id)
    REFERENCES public.meal_events(user_id, id) ON DELETE CASCADE,
  -- The parent is an item of the same meal event.
  CONSTRAINT "meal_items_parent_fkey" FOREIGN KEY (user_id, meal_event_id, parent_key)
    REFERENCES public.meal_items(user_id, meal_event_id, key) ON DELETE CASCADE
);

ALTER TABLE "public"."meal_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."meal_items" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."meal_events" FROM "anon", "authenticated", "service_role";
REVOKE ALL ON TABLE "public"."meal_items" FROM "anon", "authenticated", "service_role";

-- Clients only read: meals arrive only through Done's RPC below.
GRANT SELECT ON TABLE "public"."meal_events" TO "authenticated";
GRANT SELECT ON TABLE "public"."meal_items" TO "authenticated";

CREATE POLICY "Users see their own meal events" ON "public"."meal_events"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "Users see their own meal items" ON "public"."meal_items"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

-- Functions the API doesn't expose.
CREATE SCHEMA IF NOT EXISTS "private";
REVOKE ALL ON SCHEMA "private" FROM PUBLIC;

-- Postgres 17 has no uuidv7(): the 48-bit Unix milliseconds over a random
-- UUID, with its version bits turned from 4 to 7 (RFC 9562).
CREATE FUNCTION private.uuid_v7()
  RETURNS uuid
  LANGUAGE sql
  VOLATILE
  SET search_path = ''
AS $$
  SELECT encode(
    set_bit(set_bit(
      overlay(uuid_send(gen_random_uuid())
        PLACING substring(int8send((extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
        FROM 1 FOR 6),
      52, 1), 53, 1),
    'hex')::uuid;
$$;

-- Done, in one transaction (spec #10, Flow): reads the active parse, writes
-- the meal event and its meal items, and marks the thread done. Clients can't
-- write meals, so it runs as its owner, for the signed-in user only. A retry
-- reuses the phone's meal event ID, so one whose first try landed writes nothing.
CREATE FUNCTION private.finish_log_thread(thread_id uuid, meal_event_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  thread public.log_threads%ROWTYPE;
  parse jsonb;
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

  -- Every guess still in the parse at Done was kept: dropping one comes with
  -- the user's choices (#17).
  INSERT INTO public.meal_items
    (id, user_id, meal_event_id, key, parent_key, name, quantity, unit, portion,
     kcal, protein_g, carbs_g, fat_g, status)
    SELECT private.uuid_v7(), uid, finish_log_thread.meal_event_id,
      item->>'key', item->>'parentKey', item->>'name',
      (item->'amount'->>'quantity')::numeric, item->'amount'->>'unit', item->'amount'->>'portion',
      (item->'nutrition'->>'kcal')::integer, (item->'nutrition'->>'proteinG')::numeric,
      (item->'nutrition'->>'carbsG')::numeric, (item->'nutrition'->>'fatG')::numeric,
      CASE item->>'status' WHEN 'stated' THEN 'stated' ELSE 'confirmed' END
    FROM jsonb_array_elements(parse->'items') AS item;

  UPDATE public.log_threads t SET state = 'done', done_at = now()
    WHERE t.user_id = uid AND t.id = finish_log_thread.thread_id;
END;
$$;

REVOKE ALL ON FUNCTION private.uuid_v7 FROM PUBLIC;
REVOKE ALL ON FUNCTION private.finish_log_thread FROM PUBLIC;
GRANT USAGE ON SCHEMA "private" TO "authenticated";
GRANT EXECUTE ON FUNCTION private.finish_log_thread TO "authenticated";

-- What the phone calls: the signed-in user's Done.
CREATE FUNCTION public.finish_log_thread(thread_id uuid, meal_event_id uuid)
  RETURNS void
  LANGUAGE sql
  SET search_path = ''
AS $$
  SELECT private.finish_log_thread(finish_log_thread.thread_id, finish_log_thread.meal_event_id);
$$;

REVOKE ALL ON FUNCTION public.finish_log_thread FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION public.finish_log_thread TO "authenticated";
