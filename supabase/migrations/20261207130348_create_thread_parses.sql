-- Where the thread's parse stands, and when it was last asked for (the sweeper
-- re-parses threads left pending, spec #10). A new thread arrives with its first
-- words, so it starts pending.
ALTER TABLE "public"."log_threads"
  ADD COLUMN "parse_status"       text                     NOT NULL DEFAULT 'pending',
  ADD COLUMN "parse_requested_at" timestamp with time zone NOT NULL DEFAULT now(),
  ADD CONSTRAINT "log_threads_parse_status_check" CHECK (parse_status IN ('pending', 'parsed', 'failed'));

-- Lets a parse name the message it followed within its own thread.
ALTER TABLE "public"."log_messages"
  ADD CONSTRAINT "log_messages_user_id_thread_id_id_key" UNIQUE (user_id, thread_id, id);

-- Every parse attempt, failed ones included, written only by the parse function.
CREATE TABLE "public"."thread_parses" (
  "id"             uuid                     NOT NULL,
  "user_id"        uuid                     NOT NULL DEFAULT auth.uid(),
  "thread_id"      uuid                     NOT NULL,
  -- The thread's latest message when the parse read it.
  "message_id"     uuid                     NOT NULL,
  "outcome"        text                     NOT NULL,
  -- The validated parse output (src/shared/parse-output.ts), or why it failed.
  "output"         jsonb,
  "error"          text,
  "prompt_version" text                     NOT NULL,
  "model"          text                     NOT NULL,
  "is_active"      boolean                  NOT NULL DEFAULT false,
  "parsed_at"      timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "thread_parses_pkey" PRIMARY KEY (user_id, id),
  CONSTRAINT "thread_parses_outcome_check" CHECK (
    (outcome = 'parsed' AND output IS NOT NULL AND error IS NULL)
    OR (outcome = 'failed' AND output IS NULL AND char_length(error) BETWEEN 1 AND 2000 AND NOT is_active)
  ),
  CONSTRAINT "thread_parses_thread_fkey" FOREIGN KEY (user_id, thread_id)
    REFERENCES public.log_threads(user_id, id) ON DELETE CASCADE,
  CONSTRAINT "thread_parses_message_fkey" FOREIGN KEY (user_id, thread_id, message_id)
    REFERENCES public.log_messages(user_id, thread_id, id) ON DELETE CASCADE
);

CREATE INDEX thread_parses_user_id_thread_id_message_id_idx
  ON public.thread_parses USING btree (user_id, thread_id, message_id);

CREATE UNIQUE INDEX thread_parses_one_active_per_thread_idx
  ON public.thread_parses USING btree (user_id, thread_id) WHERE is_active;

ALTER TABLE "public"."thread_parses" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."thread_parses" FROM "anon", "authenticated", "service_role";

-- Clients only read parses. The parse function, signed in with the secret key
-- as service_role, marks threads pending and saves parses through the RPC below.
GRANT SELECT ON TABLE "public"."thread_parses" TO "authenticated";
GRANT SELECT, INSERT, UPDATE ("is_active") ON TABLE "public"."thread_parses" TO "service_role";
GRANT SELECT, UPDATE ("parse_status", "parse_requested_at") ON TABLE "public"."log_threads" TO "service_role";
GRANT SELECT ON TABLE "public"."log_messages" TO "service_role";

CREATE POLICY "Users see their own thread parses" ON "public"."thread_parses"
  FOR SELECT TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = user_id));

-- Saves a parse in one transaction. Only a parse of an open thread's latest
-- words changes the thread: a parsed one becomes the active parse, a failed one marks
-- the thread failed. An older parse that finished late is kept, changing nothing.
CREATE FUNCTION public.save_thread_parse(
  user_id uuid, thread_id uuid, parse_id uuid, message_id uuid,
  outcome text, output jsonb, error text, prompt_version text, model text
)
  RETURNS void
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
DECLARE
  thread_state text;
  latest_message_id uuid;
BEGIN
  -- Serializes saves into one thread, so two at once can't both turn active.
  SELECT t.state INTO thread_state FROM public.log_threads t
    WHERE t.user_id = save_thread_parse.user_id AND t.id = save_thread_parse.thread_id
    FOR UPDATE;

  SELECT m.id INTO latest_message_id FROM public.log_messages m
    WHERE m.user_id = save_thread_parse.user_id AND m.thread_id = save_thread_parse.thread_id
    ORDER BY m.sent_at DESC, m.id DESC
    LIMIT 1;

  IF thread_state IS DISTINCT FROM 'open'
     OR latest_message_id IS DISTINCT FROM save_thread_parse.message_id THEN
    INSERT INTO public.thread_parses
      (id, user_id, thread_id, message_id, outcome, output, error, prompt_version, model)
      VALUES (parse_id, save_thread_parse.user_id, save_thread_parse.thread_id,
        save_thread_parse.message_id, save_thread_parse.outcome, save_thread_parse.output,
        save_thread_parse.error, save_thread_parse.prompt_version, save_thread_parse.model);
    RETURN;
  END IF;

  IF save_thread_parse.outcome = 'parsed' THEN
    UPDATE public.thread_parses p SET is_active = false
      WHERE p.user_id = save_thread_parse.user_id AND p.thread_id = save_thread_parse.thread_id
        AND p.is_active;
  END IF;

  INSERT INTO public.thread_parses
    (id, user_id, thread_id, message_id, outcome, output, error, prompt_version, model, is_active)
    VALUES (parse_id, save_thread_parse.user_id, save_thread_parse.thread_id,
      save_thread_parse.message_id, save_thread_parse.outcome, save_thread_parse.output,
      save_thread_parse.error, save_thread_parse.prompt_version, save_thread_parse.model,
      save_thread_parse.outcome = 'parsed');

  UPDATE public.log_threads t SET parse_status = save_thread_parse.outcome
    WHERE t.user_id = save_thread_parse.user_id AND t.id = save_thread_parse.thread_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_thread_parse FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION public.save_thread_parse TO "service_role";
