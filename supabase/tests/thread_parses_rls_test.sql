begin;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'other@test.local');

insert into public.log_threads (id, user_id, timezone) values
  ('01900000-0000-7000-8000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'Europe/Athens');
insert into public.log_messages (id, user_id, thread_id, text, sent_at) values
  ('01900000-0000-7000-8000-000000000001', '11111111-1111-1111-1111-111111111111',
   '01900000-0000-7000-8000-0000000000a1', 'Two eggs', '2026-12-07 08:00+02'),
  ('01900000-0000-7000-8000-000000000002', '11111111-1111-1111-1111-111111111111',
   '01900000-0000-7000-8000-0000000000a1', 'and a coffee', '2026-12-07 08:01+02');

select is(
  (select parse_status from public.log_threads
   where id = '01900000-0000-7000-8000-0000000000a1'), 'pending',
  'a new thread waits for its parse'
);

-- The parse function: it signs in with the secret key, as service_role.
set local role service_role;

select lives_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000e1', '01900000-0000-7000-8000-000000000002',
       'parsed', '{"mealName": "Breakfast"}', null, 'v1', 'claude-haiku-5-5') $$,
  'the function saves a parse'
);
select results_eq(
  $$ select t.parse_status, p.is_active, p.output->>'mealName', p.prompt_version, p.model
     from public.log_threads t join public.thread_parses p on p.thread_id = t.id
     where t.id = '01900000-0000-7000-8000-0000000000a1' $$,
  $$ values ('parsed', true, 'Breakfast', 'v1', 'claude-haiku-5-5') $$,
  'the saved parse is the thread''s active one, with its prompt version and model'
);
select lives_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000e2', '01900000-0000-7000-8000-000000000002',
       'parsed', '{"mealName": "Big breakfast"}', null, 'v1', 'claude-haiku-5-5') $$,
  'the function saves a second parse'
);
select results_eq(
  $$ select id, is_active from public.thread_parses where thread_id = '01900000-0000-7000-8000-0000000000a1' order by id $$,
  $$ values ('01900000-0000-7000-8000-0000000000e1'::uuid, false),
            ('01900000-0000-7000-8000-0000000000e2'::uuid, true) $$,
  'parses are kept side by side, the latest one active'
);
select lives_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000e3', '01900000-0000-7000-8000-000000000002',
       'failed', null, 'overloaded', 'v1', 'claude-haiku-5-5') $$,
  'the function saves a failed parse'
);
select results_eq(
  $$ select t.parse_status, p.id
     from public.log_threads t join public.thread_parses p on p.thread_id = t.id and p.is_active
     where t.id = '01900000-0000-7000-8000-0000000000a1' $$,
  $$ values ('failed', '01900000-0000-7000-8000-0000000000e2'::uuid) $$,
  'a failed parse marks the thread failed and leaves the active parse alone'
);
select lives_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000e4', '01900000-0000-7000-8000-000000000001',
       'parsed', '{"mealName": "Eggs"}', null, 'v1', 'claude-haiku-5-5') $$,
  'the function saves a parse that missed the latest words'
);
select results_eq(
  $$ select t.parse_status, p.id
     from public.log_threads t join public.thread_parses p on p.thread_id = t.id and p.is_active
     where t.id = '01900000-0000-7000-8000-0000000000a1' $$,
  $$ values ('failed', '01900000-0000-7000-8000-0000000000e2'::uuid) $$,
  'a parse that missed the latest words is kept, but changes nothing'
);
select throws_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000e5', '01900000-0000-7000-8000-000000000099',
       'parsed', '{}', null, 'v1', 'claude-haiku-5-5') $$,
  '23503', null,
  'a parse must follow a message of its own thread'
);
select throws_ok(
  $$ insert into public.thread_parses
       (id, user_id, thread_id, message_id, outcome, output, prompt_version, model, is_active)
     values ('01900000-0000-7000-8000-0000000000e6', '11111111-1111-1111-1111-111111111111',
       '01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-000000000002',
       'parsed', '{}', 'v1', 'claude-haiku-5-5', true) $$,
  '23505', null,
  'a thread has one active parse'
);
select throws_ok(
  $$ insert into public.thread_parses
       (id, user_id, thread_id, message_id, outcome, output, prompt_version, model)
     values ('01900000-0000-7000-8000-0000000000e7', '11111111-1111-1111-1111-111111111111',
       '01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-000000000002',
       'parsed', null, 'v1', 'claude-haiku-5-5') $$,
  '23514', null,
  'a saved parse holds its output'
);

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

select is(
  (select count(*) from public.thread_parses)::int, 4,
  'the owner sees their parses'
);
select throws_ok(
  $$ insert into public.thread_parses
       (id, thread_id, message_id, outcome, output, prompt_version, model)
     values ('01900000-0000-7000-8000-0000000000e8', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000002', 'parsed', '{}', 'v1', 'mine') $$,
  '42501', null,
  'the owner cannot write a parse'
);
select throws_ok(
  $$ update public.thread_parses set is_active = true $$,
  '42501', null,
  'the owner cannot change a parse'
);
select throws_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000e9', '01900000-0000-7000-8000-000000000002',
       'parsed', '{}', null, 'v1', 'mine') $$,
  '42501', null,
  'the owner cannot save a parse through the function''s RPC'
);
select throws_ok(
  $$ update public.log_threads set parse_status = 'parsed' $$,
  '42501', null,
  'the owner cannot set a thread''s parse status'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "22222222-2222-2222-2222-222222222222"}';

select is(
  (select count(*) from public.thread_parses)::int, 0,
  'a second user sees none of the parses'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.thread_parses $$,
  '42501', 'permission denied for table thread_parses',
  'a signed-out request cannot read parses'
);
select throws_ok(
  $$ select public.save_thread_parse(
       '11111111-1111-1111-1111-111111111111', '01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-0000000000ea', '01900000-0000-7000-8000-000000000002',
       'parsed', '{}', null, 'v1', 'mine') $$,
  '42501', null,
  'a signed-out request cannot save a parse'
);

select * from finish();
rollback;
