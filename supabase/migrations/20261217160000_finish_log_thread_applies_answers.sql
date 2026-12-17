-- Done, now applying the answers (spec #10, Schema): the latest answer or skip
-- per question wins, and counts only when the active parse asks that question
-- and offers that answer. Quantity and portion answers set their item's amount,
-- and a part-of-day answer when the meal was eaten. The rest is as before.

-- The answer that sets `sets` (of the item `item_key`, or of the meal when
-- null), or null when there is none. Should the parse ask twice, its first
-- question counts.
CREATE OR REPLACE FUNCTION private.answer_for(answers jsonb, sets text, item_key text)
  RETURNS text
  LANGUAGE sql
  IMMUTABLE
  SET search_path = ''
AS $$
  SELECT answer->>'value' FROM jsonb_array_elements(answers) WITH ORDINALITY AS a(answer, n)
    WHERE answer->>'sets' = answer_for.sets
      AND (answer->>'itemKey') IS NOT DISTINCT FROM answer_for.item_key
    ORDER BY n
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.answer_for FROM PUBLIC;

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
END;
$$;
