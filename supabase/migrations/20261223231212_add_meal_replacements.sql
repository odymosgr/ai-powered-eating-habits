-- Replacing a meal (spec #38, Schema): a log thread can name the meal event its
-- own will take the place of. Set when the thread is created, like its pinned
-- day: clients can insert it but never update it. Null for any other thread.
ALTER TABLE "public"."log_threads"
  ADD COLUMN "replaced_meal_event_id" uuid,
  ADD CONSTRAINT "log_threads_replaced_meal_event_fkey" FOREIGN KEY (user_id, replaced_meal_event_id)
    REFERENCES public.meal_events(user_id, id) ON DELETE SET NULL (replaced_meal_event_id);

CREATE INDEX log_threads_user_id_replaced_meal_event_id_idx
  ON public.log_threads USING btree (user_id, replaced_meal_event_id)
  WHERE replaced_meal_event_id IS NOT NULL;

GRANT INSERT ("replaced_meal_event_id") ON TABLE "public"."log_threads" TO "authenticated";

-- The parse function reads the replaced meal's time, and the choices that say
-- where it was eaten and with whom. For the sweeper it reads as service_role,
-- which until now couldn't read even the thread's own choices.
GRANT SELECT ON TABLE "public"."meal_events" TO "service_role";
GRANT SELECT ON TABLE "public"."thread_choices" TO "service_role";

-- A thread replaces only a meal the user can still see and change, and takes its
-- day and its timezone, so its time means the same on both. It reads as the
-- user, so another user's meal looks like none.
CREATE FUNCTION public.check_log_thread_replaced_meal()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
DECLARE
  today date;
BEGIN
  -- Later words, or a retry: the insert does nothing. The meal may have been
  -- removed since, or its day may have left the week.
  IF EXISTS (SELECT 1 FROM public.log_threads t
             WHERE t.user_id = NEW.user_id AND t.id = NEW.id) THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.visible_meal_events e
                 WHERE e.user_id = NEW.user_id AND e.id = NEW.replaced_meal_event_id
                   AND e.day = NEW.pinned_day AND e.timezone = NEW.timezone) THEN
    RAISE EXCEPTION 'a log thread can replace only a meal not removed, on its day and in its timezone'
      USING ERRCODE = 'check_violation';
  END IF;
  -- Not private.today, which clients can't call.
  today := (now() AT TIME ZONE NEW.timezone)::date;
  IF NEW.pinned_day NOT BETWEEN today - 6 AND today THEN
    RAISE EXCEPTION 'a meal can be replaced only for today and the 6 days before'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER log_threads_check_replaced_meal
  BEFORE INSERT ON public.log_threads
  FOR EACH ROW WHEN (NEW.replaced_meal_event_id IS NOT NULL)
  EXECUTE FUNCTION public.check_log_thread_replaced_meal();

-- Saves the words, and the thread first if it's new: only then do pinned_day
-- and replaced_meal_event_id count. Dropped first, since a new parameter makes
-- a new function.
DROP FUNCTION public.send_log_message(uuid, uuid, text, text, date);

CREATE FUNCTION public.send_log_message(
  thread_id uuid, message_id uuid, message_text text, timezone text,
  pinned_day date DEFAULT NULL, replaced_meal_event_id uuid DEFAULT NULL
)
  RETURNS void
  LANGUAGE sql
  SET search_path = ''
AS $$
  INSERT INTO public.log_threads (id, timezone, pinned_day, replaced_meal_event_id)
    VALUES (send_log_message.thread_id, send_log_message.timezone, send_log_message.pinned_day,
      send_log_message.replaced_meal_event_id)
    ON CONFLICT (user_id, id) DO NOTHING;
  INSERT INTO public.log_messages (id, thread_id, text)
    VALUES (send_log_message.message_id, send_log_message.thread_id, send_log_message.message_text)
    ON CONFLICT (user_id, id) DO NOTHING;
$$;

REVOKE ALL ON FUNCTION public.send_log_message FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION public.send_log_message TO "authenticated";

-- Done, now also removing the meal the thread replaces, in the same
-- transaction. The rest is as before.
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
  day_answer integer;
  log_clock timestamp;
  eaten_day date;
  eaten_clock timestamp;
  eaten_at timestamptz;
  part text;
  replaced public.meal_events%ROWTYPE;
  unmark_cause text := 'meal_logged';
  today date;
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
  -- then and the log doesn't shift the hour. A pinned day beats the words, as
  -- does the answer to code's question about the day: also a days-ago, counted
  -- from the log's day whenever it's picked. A part-of-day answer wins over the
  -- words; "now" is the log time.
  log_clock := thread.started_at AT TIME ZONE thread.timezone;
  day_answer := private.answer_for(answers, 'day', null)::integer;
  eaten_day := coalesce(thread.pinned_day,
    log_clock::date - coalesce(day_answer, (parse->'eatenAt'->>'daysAgo')::integer));
  when_answer := private.answer_for(answers, 'partOfDay', null);
  IF when_answer = 'now' THEN
    eaten_clock := coalesce(thread.pinned_day, log_clock::date) + log_clock::time;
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

  -- The week to log (plan §3.3), whatever day the thread was started on.
  today := private.today(thread.timezone);
  IF eaten_clock::date NOT BETWEEN today - 6 AND today THEN
    RAISE EXCEPTION 'a meal can be logged only for today and the 6 days before'
      USING ERRCODE = 'check_violation';
  END IF;

  -- With no time in the new words, the parse holds the replaced meal's, to the
  -- minute: the meal then keeps the exact moment.
  eaten_at := eaten_clock AT TIME ZONE thread.timezone;
  SELECT * INTO replaced FROM public.meal_events e
    WHERE e.user_id = uid AND e.id = thread.replaced_meal_event_id;
  IF part IS NOT DISTINCT FROM replaced.part_of_day
    AND eaten_clock = date_trunc('minute', replaced.eaten_at AT TIME ZONE replaced.timezone) THEN
    eaten_at := replaced.eaten_at;
  END IF;

  INSERT INTO public.meal_events
    (id, user_id, thread_id, name, occasion, eaten_at, timezone, part_of_day)
    VALUES (finish_log_thread.meal_event_id, uid, thread.id,
      parse->>'mealName', parse->>'occasion', eaten_at,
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

  -- The new meal is in, so the old one goes, unless it was removed meanwhile:
  -- then nothing is replaced, and this is a log like any other.
  IF thread.replaced_meal_event_id IS NOT NULL THEN
    INSERT INTO public.meal_event_removals (id, user_id, meal_event_id, replacing_thread_id)
      VALUES (private.uuid_v7(), uid, thread.replaced_meal_event_id, thread.id)
      ON CONFLICT ON CONSTRAINT meal_event_removals_user_id_meal_event_id_key DO NOTHING;
    IF FOUND THEN
      unmark_cause := 'meal_replaced';
    END IF;
  END IF;

  -- Both meals are on the same day, so it's unmarked once.
  PERFORM private.unmark_changed_day(eaten_clock::date, unmark_cause);
END;
$$;
