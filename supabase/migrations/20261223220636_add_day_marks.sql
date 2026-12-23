-- Completed days (spec #38, Schema): each mark or unmark of a day is its own
-- row, never changed. The day is named, as bodyweight attempts name theirs.
CREATE TABLE "public"."day_marks" (
  "id"        uuid                     NOT NULL,
  "user_id"   uuid                     NOT NULL DEFAULT auth.uid(),
  "day"       date                     NOT NULL,
  -- False for an unmark.
  "completed" boolean                  NOT NULL,
  -- The clock, not now(): now() is when the transaction started, which could
  -- put a mark that waited for another one's lock before it.
  "marked_at" timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  "cause"     text                     NOT NULL,
  CONSTRAINT "day_marks_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "day_marks_cause_check" CHECK (
    cause IN ('user', 'meal_logged', 'meal_removed', 'meal_replaced')
  ),
  -- Only the user completes a day; a meal change can only unmark it.
  CONSTRAINT "day_marks_completed_by_user_check" CHECK (cause = 'user' OR NOT completed),
  CONSTRAINT "day_marks_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX day_marks_user_id_day_marked_at_idx
  ON public.day_marks USING btree (user_id, day, marked_at DESC, id DESC);

ALTER TABLE "public"."day_marks" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."day_marks" FROM "anon", "authenticated", "service_role";

-- Clients only read: marks arrive through the functions below, which check them.
GRANT SELECT ON TABLE "public"."day_marks" TO "authenticated";

CREATE POLICY "Users see their own day marks" ON "public"."day_marks"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

-- A completed day is one whose latest mark is completed (GLOSSARY.md).
CREATE VIEW "public"."completed_days"
  WITH (security_invoker = true) AS
SELECT user_id, day
FROM (
  SELECT DISTINCT ON (user_id, day) user_id, day, completed
  FROM public.day_marks
  ORDER BY user_id, day, marked_at DESC, id DESC
) AS latest
WHERE completed;

REVOKE ALL ON TABLE "public"."completed_days" FROM "anon", "authenticated", "service_role";

GRANT SELECT ON TABLE "public"."completed_days" TO "authenticated";

-- Marks of one user's day take turns until their transaction ends. Otherwise a
-- Done could miss a mark saved alongside it, leaving the day completed without
-- its new meal.
CREATE FUNCTION private.lock_day_marks(day date)
  RETURNS void
  LANGUAGE sql
  VOLATILE
  SET search_path = ''
AS $$
  SELECT pg_advisory_xact_lock(
    hashtextextended('day_marks ' || auth.uid() || ' ' || lock_day_marks.day, 0));
$$;

-- The user's own mark or unmark, for a day of the week to log: today and the 6
-- days before, in the phone's timezone (plan §3.3). Clients can't write marks,
-- so it runs as its owner, for the signed-in user only. A retry reuses the
-- phone's mark ID, so one whose first try landed writes nothing.
CREATE FUNCTION private.mark_day(mark_id uuid, day date, completed boolean, timezone text)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  today date;
BEGIN
  PERFORM private.lock_day_marks(mark_day.day);
  IF EXISTS (SELECT 1 FROM public.day_marks m
             WHERE m.user_id = uid AND m.id = mark_day.mark_id) THEN
    RETURN;
  END IF;

  -- Only names: AT TIME ZONE also takes offsets, days long, that would move today.
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name = mark_day.timezone) THEN
    RAISE EXCEPTION 'unknown timezone: %', mark_day.timezone USING ERRCODE = 'check_violation';
  END IF;
  today := (now() AT TIME ZONE mark_day.timezone)::date;
  IF mark_day.day NOT BETWEEN today - 6 AND today THEN
    RAISE EXCEPTION 'only today and the 6 days before can be marked'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.day_marks (id, user_id, day, completed, cause)
    VALUES (mark_day.mark_id, uid, mark_day.day, mark_day.completed, 'user');
END;
$$;

-- Unmarks the signed-in user's day if it's completed, because a meal changed.
-- Called inside the change's own transaction.
CREATE FUNCTION private.unmark_changed_day(day date, cause text)
  RETURNS void
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  PERFORM private.lock_day_marks(unmark_changed_day.day);
  IF EXISTS (SELECT 1 FROM public.completed_days c
             WHERE c.user_id = uid AND c.day = unmark_changed_day.day) THEN
    INSERT INTO public.day_marks (id, user_id, day, completed, cause)
      VALUES (private.uuid_v7(), uid, unmark_changed_day.day, false, unmark_changed_day.cause);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.lock_day_marks FROM PUBLIC;
REVOKE ALL ON FUNCTION private.unmark_changed_day FROM PUBLIC;
REVOKE ALL ON FUNCTION private.mark_day FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.mark_day TO "authenticated";

-- What the phone calls.
CREATE FUNCTION public.mark_day(mark_id uuid, day date, completed boolean, timezone text)
  RETURNS void
  LANGUAGE sql
  SET search_path = ''
AS $$
  SELECT private.mark_day(mark_day.mark_id, mark_day.day, mark_day.completed, mark_day.timezone);
$$;

REVOKE ALL ON FUNCTION public.mark_day FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION public.mark_day TO "authenticated";

-- Done, now also unmarking the meal's day when it's completed. The rest is as before.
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
  -- The answers that count, each with its question's sets and itemKey.
  answers jsonb;
  when_answer text;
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

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'sets', question->>'sets', 'itemKey', question->>'itemKey', 'value', latest.value)
      ORDER BY question_n), '[]')
    INTO answers
    FROM (
      SELECT DISTINCT ON (c.target_key) c.target_key, c.kind, c.value
        FROM public.thread_choices c
        WHERE c.user_id = uid AND c.thread_id = finish_log_thread.thread_id
          AND c.kind IN ('answer', 'skip')
        ORDER BY c.target_key, c.made_at DESC, c.id DESC
    ) latest
    JOIN jsonb_array_elements(parse->'questions') WITH ORDINALITY AS q(question, question_n)
      ON question->>'key' = latest.target_key
    WHERE latest.kind = 'answer' AND question->'answers' ? latest.value;

  -- Eaten at, on the clock of the thread's timezone (spec #10, When eaten): the
  -- day is counted back on the calendar, so a daylight-saving change between
  -- then and the log doesn't shift the hour. A part-of-day answer wins over
  -- the words; "now" is the log time.
  log_clock := thread.started_at AT TIME ZONE thread.timezone;
  eaten_day := log_clock::date - (parse->'eatenAt'->>'daysAgo')::integer;
  when_answer := private.answer_for(answers, 'partOfDay', null);
  IF when_answer = 'now' THEN
    eaten_clock := log_clock;
  ELSIF when_answer IS NULL AND parse->'eatenAt'->>'time' IS NOT NULL THEN
    eaten_clock := eaten_day + (parse->'eatenAt'->>'time')::time;
  ELSIF coalesce(when_answer, parse->'eatenAt'->>'partOfDay') IS NOT NULL THEN
    part := coalesce(when_answer, parse->'eatenAt'->>'partOfDay');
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
      coalesce(private.answer_for(answers, 'quantity', item->>'key')::numeric,
        (item->'amount'->>'quantity')::numeric),
      item->'amount'->>'unit',
      coalesce(private.answer_for(answers, 'portion', item->>'key'), item->'amount'->>'portion'),
      (item->'nutrition'->>'kcal')::integer, (item->'nutrition'->>'proteinG')::numeric,
      (item->'nutrition'->>'carbsG')::numeric, (item->'nutrition'->>'fatG')::numeric,
      CASE item->>'status' WHEN 'stated' THEN 'stated' ELSE 'confirmed' END
    FROM jsonb_array_elements(parse->'items') AS item
    WHERE NOT item->>'key' = ANY (dropped)
      AND NOT coalesce(item->>'parentKey' = ANY (dropped), false);

  UPDATE public.log_threads t SET state = 'done', done_at = now()
    WHERE t.user_id = uid AND t.id = finish_log_thread.thread_id;

  PERFORM private.unmark_changed_day(eaten_clock::date, 'meal_logged');
END;
$$;
