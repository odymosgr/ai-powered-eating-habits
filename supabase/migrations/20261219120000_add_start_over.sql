-- When Start over abandoned the thread. Only an abandoned thread has one. An
-- abandoned thread is kept, for eval cases, and never scored (spec #10).
ALTER TABLE "public"."log_threads"
  ADD COLUMN "abandoned_at" timestamp with time zone,
  ADD CONSTRAINT "log_threads_abandoned_at_check" CHECK ((state = 'abandoned') = (abandoned_at IS NOT NULL));

-- Start over: abandons the caller's thread if it's still open. A retry, or a
-- thread Done already finished, changes nothing. Clients can't update threads,
-- so this runs as its owner and names the caller.
CREATE FUNCTION private.abandon_log_thread(thread_id uuid)
  RETURNS void
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path = ''
AS $$
  UPDATE public.log_threads t SET state = 'abandoned', abandoned_at = now()
    WHERE t.user_id = auth.uid() AND t.id = abandon_log_thread.thread_id AND t.state = 'open';
$$;

REVOKE ALL ON FUNCTION private.abandon_log_thread FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION private.abandon_log_thread TO "authenticated";

CREATE FUNCTION public.abandon_log_thread(thread_id uuid)
  RETURNS void
  LANGUAGE sql
  SET search_path = ''
AS $$
  SELECT private.abandon_log_thread(abandon_log_thread.thread_id);
$$;

REVOKE ALL ON FUNCTION public.abandon_log_thread FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION public.abandon_log_thread TO "authenticated";
