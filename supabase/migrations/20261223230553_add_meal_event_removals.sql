-- Removed meals (spec #38, Schema): the meal event itself is never changed or
-- deleted, and a removal of it is its own row, never changed either.
CREATE TABLE "public"."meal_event_removals" (
  "id"                  uuid                     NOT NULL,
  "user_id"             uuid                     NOT NULL DEFAULT auth.uid(),
  "meal_event_id"       uuid                     NOT NULL,
  "removed_at"          timestamp with time zone NOT NULL DEFAULT now(),
  -- The log thread whose meal took this one's place; null for a plain remove.
  "replacing_thread_id" uuid,
  CONSTRAINT "meal_event_removals_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "meal_event_removals_user_id_meal_event_id_key" UNIQUE (user_id, meal_event_id),
  CONSTRAINT "meal_event_removals_user_id_replacing_thread_id_key" UNIQUE (user_id, replacing_thread_id),
  CONSTRAINT "meal_event_removals_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT "meal_event_removals_meal_event_fkey" FOREIGN KEY (user_id, meal_event_id)
    REFERENCES public.meal_events(user_id, id) ON DELETE CASCADE,
  CONSTRAINT "meal_event_removals_replacing_thread_fkey" FOREIGN KEY (user_id, replacing_thread_id)
    REFERENCES public.log_threads(user_id, id) ON DELETE CASCADE
);

ALTER TABLE "public"."meal_event_removals" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."meal_event_removals" FROM "anon", "authenticated", "service_role";

-- Clients only read: removals arrive through the function below, which checks them.
GRANT SELECT ON TABLE "public"."meal_event_removals" TO "authenticated";

CREATE POLICY "Users see their own meal event removals" ON "public"."meal_event_removals"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

-- The meal events every screen and total reads, now without the removed ones.
CREATE OR REPLACE VIEW "public"."visible_meal_events"
  WITH (security_invoker = true) AS
SELECT user_id, id, thread_id, name, occasion, eaten_at, timezone, part_of_day, logged_at, comment,
  (eaten_at AT TIME ZONE timezone)::date AS day,
  (eaten_at AT TIME ZONE timezone)::time AS eaten_time
FROM public.meal_events e
WHERE NOT EXISTS (
  SELECT 1 FROM public.meal_event_removals r
  WHERE r.user_id = e.user_id AND r.meal_event_id = e.id
);

-- The user's own remove, for a meal of the week to log: today and the 6 days
-- before, in the meal's timezone (plan §3.3). Clients can't write removals, so
-- it runs as its owner, for the signed-in user only. A retry reuses the phone's
-- removal ID, so one whose first try landed writes nothing.
CREATE FUNCTION private.remove_meal(removal_id uuid, meal_event_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  meal public.meal_events%ROWTYPE;
  eaten_day date;
  today date;
BEGIN
  -- Serializes removals of one meal, so a retry racing its first try waits for it.
  SELECT * INTO meal FROM public.meal_events e
    WHERE e.user_id = uid AND e.id = remove_meal.meal_event_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such meal event' USING ERRCODE = 'no_data_found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.meal_event_removals r
             WHERE r.user_id = uid AND r.id = remove_meal.removal_id
               AND r.meal_event_id = remove_meal.meal_event_id) THEN
    RETURN;
  END IF;

  eaten_day := (meal.eaten_at AT TIME ZONE meal.timezone)::date;
  today := private.today(meal.timezone);
  IF eaten_day NOT BETWEEN today - 6 AND today THEN
    RAISE EXCEPTION 'a meal can be removed only for today and the 6 days before'
      USING ERRCODE = 'check_violation';
  END IF;

  -- The unique key refuses a second removal of the same meal.
  INSERT INTO public.meal_event_removals (id, user_id, meal_event_id)
    VALUES (remove_meal.removal_id, uid, meal.id);

  PERFORM private.unmark_changed_day(eaten_day, 'meal_removed');
END;
$$;

REVOKE ALL ON FUNCTION private.remove_meal FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.remove_meal TO "authenticated";

-- What the phone calls.
CREATE FUNCTION public.remove_meal(removal_id uuid, meal_event_id uuid)
  RETURNS void
  LANGUAGE sql
  SET search_path = ''
AS $$
  SELECT private.remove_meal(remove_meal.removal_id, remove_meal.meal_event_id);
$$;

REVOKE ALL ON FUNCTION public.remove_meal FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION public.remove_meal TO "authenticated";
