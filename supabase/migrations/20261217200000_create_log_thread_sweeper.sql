-- The sweeper (spec #10, Flow): every minute, threads left pending for over 3
-- minutes are sent to parse-log again, so they're read while the user is away.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- New words always wait for a parse, an Add more's too: otherwise words saved
-- just before the app died would leave the thread parsed without them. A
-- trigger, so words inserted directly can't skip it, running as its owner
-- because users can't set a thread's parse status. A retried message inserts
-- nothing, so it changes nothing.
CREATE FUNCTION private.mark_log_thread_pending()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
BEGIN
  UPDATE public.log_threads t
    SET parse_status = 'pending', parse_requested_at = now()
    WHERE t.user_id = NEW.user_id AND t.id = NEW.thread_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.mark_log_thread_pending FROM PUBLIC;

CREATE TRIGGER log_messages_mark_thread_pending
  AFTER INSERT ON public.log_messages
  FOR EACH ROW EXECUTE FUNCTION private.mark_log_thread_pending();

-- Reads across users, so only the sweep may call it. A parse stamps the time
-- it was asked for, and the phone waits 75 s for one: past 3 minutes, none is
-- still in flight.
CREATE FUNCTION private.stalled_log_threads()
  RETURNS TABLE (thread_id uuid)
  LANGUAGE sql
  STABLE
  SET search_path = ''
AS $$
  SELECT t.id FROM public.log_threads t
    WHERE t.state = 'open' AND t.parse_status = 'pending'
      AND t.parse_requested_at < now() - interval '3 minutes'
    ORDER BY t.parse_requested_at;
$$;

-- Each environment keeps its URL and secret key in Vault, never in a migration:
--   select vault.create_secret('<project URL>', 'project_url');
--   select vault.create_secret('<secret key>', 'secret_key');
-- Locally the URL is http://host.docker.internal:54321, reached from the
-- database's container. Until both exist, the sweep does nothing.
CREATE FUNCTION private.sweep_log_threads()
  RETURNS void
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
DECLARE
  project_url text;
  secret_key text;
BEGIN
  SELECT s.decrypted_secret INTO project_url FROM vault.decrypted_secrets s
    WHERE s.name = 'project_url';
  SELECT s.decrypted_secret INTO secret_key FROM vault.decrypted_secrets s
    WHERE s.name = 'secret_key';
  IF project_url IS NULL OR secret_key IS NULL THEN
    RETURN;
  END IF;

  -- The phone waits 75 s for the same call (the LLM's limit is 60 s).
  PERFORM net.http_post(
    url := project_url || '/functions/v1/parse-log',
    body := jsonb_build_object('threadId', s.thread_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', secret_key),
    timeout_milliseconds := 75000
  ) FROM private.stalled_log_threads() s;
END;
$$;

REVOKE ALL ON FUNCTION private.stalled_log_threads FROM PUBLIC;
REVOKE ALL ON FUNCTION private.sweep_log_threads FROM PUBLIC;

SELECT cron.schedule('sweep-log-threads', '* * * * *', 'select private.sweep_log_threads()');

-- A run every minute logs about 1,400 rows a day: keep a week of them.
SELECT cron.schedule('purge-cron-run-details', '0 4 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
