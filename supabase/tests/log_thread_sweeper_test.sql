begin;
select plan(11);

-- One user per thread: a user has at most one open thread.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'stalled@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'recent@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'parsed@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'failed@test.local'),
  ('55555555-5555-5555-5555-555555555555', 'done@test.local');

insert into public.log_threads (id, user_id, timezone, state, parse_status, parse_requested_at) values
  ('01900000-0000-7000-8000-0000000000a1', '11111111-1111-1111-1111-111111111111',
   'Europe/Athens', 'open', 'pending', now() - interval '4 minutes'),
  ('01900000-0000-7000-8000-0000000000a2', '22222222-2222-2222-2222-222222222222',
   'Europe/Athens', 'open', 'pending', now() - interval '2 minutes'),
  ('01900000-0000-7000-8000-0000000000a3', '33333333-3333-3333-3333-333333333333',
   'Europe/Athens', 'open', 'parsed', now() - interval '4 minutes'),
  ('01900000-0000-7000-8000-0000000000a4', '44444444-4444-4444-4444-444444444444',
   'Europe/Athens', 'open', 'failed', now() - interval '4 minutes');
insert into public.log_threads (id, user_id, timezone, state, done_at, parse_status, parse_requested_at) values
  ('01900000-0000-7000-8000-0000000000a5', '55555555-5555-5555-5555-555555555555',
   'Europe/Athens', 'done', now(), 'pending', now() - interval '4 minutes');

-- The local stack holds real threads too: the checks below read only these.
create temp table test_thread_ids as
  select id from public.log_threads where user_id in (
    '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
    '33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444',
    '55555555-5555-5555-5555-555555555555');

select results_eq(
  $$ select thread_id from private.stalled_log_threads()
     where thread_id in (select id from test_thread_ids) $$,
  $$ values ('01900000-0000-7000-8000-0000000000a1'::uuid) $$,
  'only an open thread pending for over 3 minutes is stalled'
);

-- The sweep: with no Vault secrets it queues nothing; with them, one call per stalled thread.
delete from vault.secrets where name in ('project_url', 'secret_key');
select private.sweep_log_threads();
select is(
  (select count(*)::integer from net.http_request_queue
   where url like '%/functions/v1/parse-log'
     and convert_from(body, 'utf8')::jsonb->>'threadId' in (select id::text from test_thread_ids)),
  0,
  'without the Vault secrets the sweep calls nothing'
);
select vault.create_secret('http://sweeper.test', 'project_url');
select vault.create_secret('sb_secret_test', 'secret_key');
select private.sweep_log_threads();
select results_eq(
  $$ select url, method::text, headers->>'apikey', convert_from(body, 'utf8')::jsonb
     from net.http_request_queue where url like 'http://sweeper.test/%'
     and convert_from(body, 'utf8')::jsonb->>'threadId' in (select id::text from test_thread_ids) $$,
  $$ values ('http://sweeper.test/functions/v1/parse-log', 'POST', 'sb_secret_test',
             '{"threadId": "01900000-0000-7000-8000-0000000000a1"}'::jsonb) $$,
  'the sweep asks parse-log, with the secret key, to parse each stalled thread'
);

select results_eq(
  $$ select schedule, command from cron.job where jobname = 'sweep-log-threads' $$,
  $$ values ('* * * * *', 'select private.sweep_log_threads()') $$,
  'the sweep runs every minute'
);

set local role authenticated;

select throws_ok(
  $$ select * from private.stalled_log_threads() $$,
  '42501', null,
  'a user can''t list stalled threads'
);
select throws_ok(
  $$ select private.sweep_log_threads() $$,
  '42501', null,
  'a user can''t run the sweep'
);

-- Words sent to a read thread: it waits for a parse again.
set local request.jwt.claims to '{"sub": "33333333-3333-3333-3333-333333333333"}';
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a3',
       '01900000-0000-7000-8000-000000000032', 'and a coffee', 'Europe/Athens') $$,
  'the user adds words to a parsed thread'
);
select results_eq(
  $$ select parse_status, parse_requested_at from public.log_threads $$,
  $$ values ('pending', now()) $$,
  'an Add more marks a parsed thread pending, asked for now'
);

set local request.jwt.claims to '{"sub": "44444444-4444-4444-4444-444444444444"}';
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a4',
       '01900000-0000-7000-8000-000000000042', 'with feta', 'Europe/Athens') $$,
  'the user adds words to a failed thread'
);
select results_eq(
  $$ select parse_status, parse_requested_at from public.log_threads $$,
  $$ values ('pending', now()) $$,
  'an Add more marks a failed thread pending, asked for now'
);

-- A retried send changes nothing: its words were already saved.
reset role;
update public.log_threads set parse_status = 'parsed'
  where id = '01900000-0000-7000-8000-0000000000a4';
set local role authenticated;
select public.send_log_message('01900000-0000-7000-8000-0000000000a4',
  '01900000-0000-7000-8000-000000000042', 'with feta', 'Europe/Athens');
select is(
  (select parse_status from public.log_threads),
  'parsed',
  'a retried send leaves a thread parsed since then alone'
);

select * from finish();
rollback;
