CREATE TABLE "public"."log_threads" (
  "id"         uuid                     NOT NULL,
  "user_id"    uuid                     NOT NULL DEFAULT auth.uid(),
  "started_at" timestamp with time zone NOT NULL DEFAULT now(),
  -- The phone's IANA timezone, e.g. Europe/Athens.
  "timezone"   text                     NOT NULL,
  "state"      text                     NOT NULL DEFAULT 'open',
  CONSTRAINT "log_threads_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "log_threads_state_check" CHECK (state IN ('open', 'done', 'abandoned')),
  CONSTRAINT "log_threads_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX log_threads_one_open_per_user_idx
  ON public.log_threads USING btree (user_id) WHERE state = 'open';

CREATE TABLE "public"."log_messages" (
  "id"        uuid                     NOT NULL,
  "user_id"   uuid                     NOT NULL DEFAULT auth.uid(),
  "thread_id" uuid                     NOT NULL,
  "text"      text                     NOT NULL,
  "sent_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "log_messages_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "log_messages_text_check" CHECK (char_length(text) BETWEEN 1 AND 500),
  CONSTRAINT "log_messages_thread_fkey" FOREIGN KEY (user_id, thread_id)
    REFERENCES public.log_threads(user_id, id) ON DELETE CASCADE
);

CREATE INDEX log_messages_user_id_thread_id_sent_at_idx
  ON public.log_messages USING btree (user_id, thread_id, sent_at);

-- A check constraint can't read the list of timezones, so a trigger does:
-- Done works out when a meal was eaten in the thread's timezone (spec #10).
CREATE FUNCTION public.check_log_thread_timezone()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'unknown timezone: %', NEW.timezone
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER log_threads_check_timezone
  BEFORE INSERT ON public.log_threads
  FOR EACH ROW EXECUTE FUNCTION public.check_log_thread_timezone();

-- Words join only an open thread, and at most 6 of them: the first words plus
-- 5 Add mores (spec #10).
CREATE FUNCTION public.check_log_message_fits_thread()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  -- Serializes inserts into one thread, so two at once can't both pass the count.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.thread_id::text, 0));
  -- A retry of a saved message: its insert does nothing, so it adds none.
  IF EXISTS (SELECT 1 FROM public.log_messages
             WHERE user_id = NEW.user_id AND id = NEW.id) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.log_threads
             WHERE user_id = NEW.user_id AND id = NEW.thread_id AND state <> 'open') THEN
    RAISE EXCEPTION 'words join only an open log thread'
      USING ERRCODE = 'check_violation';
  END IF;
  IF (SELECT count(*) FROM public.log_messages
      WHERE user_id = NEW.user_id AND thread_id = NEW.thread_id) >= 6 THEN
    RAISE EXCEPTION 'a log thread holds at most 6 messages'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER log_messages_check_fits_thread
  BEFORE INSERT ON public.log_messages
  FOR EACH ROW EXECUTE FUNCTION public.check_log_message_fits_thread();

ALTER TABLE "public"."log_threads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."log_messages" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."log_threads" FROM "anon", "authenticated";
REVOKE ALL ON TABLE "public"."log_messages" FROM "anon", "authenticated";

-- Insert only, raw input: the server sets the times, and the state's changes come later.
GRANT SELECT ON TABLE "public"."log_threads" TO "authenticated";
GRANT INSERT ("id", "user_id", "timezone") ON TABLE "public"."log_threads" TO "authenticated";
GRANT SELECT ON TABLE "public"."log_messages" TO "authenticated";
GRANT INSERT ("id", "user_id", "thread_id", "text") ON TABLE "public"."log_messages" TO "authenticated";

CREATE POLICY "Users add their own log threads" ON "public"."log_threads"
  FOR INSERT TO "authenticated"
  WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "Users see their own log threads" ON "public"."log_threads"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "Users add their own log messages" ON "public"."log_messages"
  FOR INSERT TO "authenticated"
  WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

CREATE POLICY "Users see their own log messages" ON "public"."log_messages"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

-- Saves the words, and the thread first if it's new. Retries reuse both IDs,
-- so one whose first try already landed changes nothing.
CREATE FUNCTION public.send_log_message(
  thread_id uuid, message_id uuid, message_text text, timezone text
)
  RETURNS void
  LANGUAGE sql
  SET search_path = ''
AS $$
  INSERT INTO public.log_threads (id, timezone)
    VALUES (send_log_message.thread_id, send_log_message.timezone)
    ON CONFLICT (user_id, id) DO NOTHING;
  INSERT INTO public.log_messages (id, thread_id, text)
    VALUES (send_log_message.message_id, send_log_message.thread_id, send_log_message.message_text)
    ON CONFLICT (user_id, id) DO NOTHING;
$$;

REVOKE ALL ON FUNCTION public.send_log_message FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION public.send_log_message TO "authenticated";
