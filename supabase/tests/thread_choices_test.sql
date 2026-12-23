begin;
select plan(19);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'other@test.local');

-- Done refuses meals outside the week to log, so the test, whose dates are
-- fixed, sets the day it is.
create or replace function private.today(timezone text) returns date
  language sql stable set search_path = '' as $$ select '2026-12-07'::date $$;

-- An open thread of the owner's whose active parse holds toast (a guess) with
-- butter (a guess), a coffee (stated) with milk (a guess), and "At home" (a guess).
create function pg_temp.parsed_thread(thread uuid)
  returns void
  language sql
as $$
  insert into public.log_threads (id, user_id, timezone, started_at)
    values (thread, '11111111-1111-1111-1111-111111111111', 'Europe/Athens', '2026-12-07 10:00+02');
  insert into public.log_messages (id, user_id, thread_id, text)
    values (thread, '11111111-1111-1111-1111-111111111111', thread, 'Breakfast and a coffee');
  -- Saving words marks the thread pending; the parse below reads them.
  update public.log_threads set parse_status = 'parsed' where id = thread;
  insert into public.thread_parses
      (id, user_id, thread_id, message_id, outcome, output, prompt_version, model, is_active)
    values (thread, '11111111-1111-1111-1111-111111111111', thread, thread, 'parsed',
      jsonb_build_object(
        'mealName', 'Breakfast',
        'occasion', 'meal',
        'eatenAt', jsonb_build_object('label', 'Today, 10:00', 'status', 'inferred',
          'daysAgo', 0, 'time', '10:00', 'partOfDay', null),
        'items', jsonb_build_array(
          jsonb_build_object('key', 'toast', 'parentKey', null, 'name', 'Toast',
            'label', 'Toast', 'status', 'inferred',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'slice', 'portion', null),
            'nutrition', jsonb_build_object('kcal', 80, 'proteinG', 3, 'carbsG', 15, 'fatG', 1)),
          jsonb_build_object('key', 'butter', 'parentKey', 'toast', 'name', 'Butter',
            'label', 'Butter', 'status', 'inferred',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'pat', 'portion', 'small'),
            'nutrition', jsonb_build_object('kcal', 36, 'proteinG', 0, 'carbsG', 0, 'fatG', 4.1)),
          jsonb_build_object('key', 'coffee', 'parentKey', null, 'name', 'Coffee',
            'label', 'A coffee', 'status', 'stated',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'cup', 'portion', 'normal'),
            'nutrition', jsonb_build_object('kcal', 2, 'proteinG', 0.3, 'carbsG', 0, 'fatG', 0)),
          jsonb_build_object('key', 'milk', 'parentKey', 'coffee', 'name', 'Milk',
            'label', 'With milk', 'status', 'inferred',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'splash', 'portion', 'normal'),
            'nutrition', jsonb_build_object('kcal', 10, 'proteinG', 0.5, 'carbsG', 1, 'fatG', 0.5))),
        'context', jsonb_build_array(jsonb_build_object(
          'key', 'home', 'kind', 'place', 'label', 'At home', 'status', 'inferred')),
        'questions', '[]'::jsonb),
      'v1', 'claude-haiku-5-5', true);
$$;

-- A user has one open thread at a time: a2 is done before a1 opens.
select pg_temp.parsed_thread('01900000-0000-7000-8000-0000000000a2');
update public.log_threads set state = 'done', done_at = now()
  where id = '01900000-0000-7000-8000-0000000000a2';
select pg_temp.parsed_thread('01900000-0000-7000-8000-0000000000a1');

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

select lives_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key, value) values
       ('01900000-0000-7000-8000-0000000000c1', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'drop', 'milk', null),
       ('01900000-0000-7000-8000-0000000000c2', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'lock', 'home', null) $$,
  'the owner saves their choices'
);
select results_eq(
  $$ select kind, target_key, value, parse_id from public.thread_choices order by id $$,
  $$ values ('drop', 'milk', null::text, '01900000-0000-7000-8000-0000000000a1'::uuid),
            ('lock', 'home', null::text, '01900000-0000-7000-8000-0000000000a1'::uuid) $$,
  'the owner sees each choice with its parse, kind, target key and value'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000c1', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'drop', 'milk') $$,
  '23505', null,
  'a retried choice hits its duplicate key'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000c3', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a2', 'drop', 'milk') $$,
  '23503', null,
  'a choice must point at a parse of its own thread'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000c3', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'delete', 'milk') $$,
  '23514', null,
  'a choice is one of the known kinds'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000c3', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'answer', 'size') $$,
  '23514', null,
  'an answer has a value'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key, value) values
       ('01900000-0000-7000-8000-0000000000c3', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'drop', 'milk', 'yes') $$,
  '23514', null,
  'only an answer has a value'
);
select throws_ok(
  $$ update public.thread_choices set kind = 'lock' $$,
  '42501', null,
  'the owner cannot change a choice'
);
select throws_ok(
  $$ delete from public.thread_choices $$,
  '42501', null,
  'the owner cannot delete a choice'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "22222222-2222-2222-2222-222222222222"}';

select is(
  (select count(*) from public.thread_choices)::int, 0,
  'a second user sees none of the owner''s choices'
);
select throws_ok(
  $$ insert into public.thread_choices (id, user_id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000c4', '11111111-1111-1111-1111-111111111111',
        '01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000a1', 'drop', 'toast') $$,
  '42501', null,
  'a second user cannot add a choice to the owner''s thread'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000c4', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'drop', 'toast') $$,
  '23503', null,
  'a second user cannot point a choice of theirs at the owner''s parse'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.thread_choices $$,
  '42501', 'permission denied for table thread_choices',
  'a signed-out request cannot read choices'
);

-- Back as the owner: Done honours the choices. Toast is dropped, then restored,
-- then locked; milk was dropped; "At home" locked; butter dropped, then restored and dropped again.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
  ('01900000-0000-7000-8000-0000000000d1', '01900000-0000-7000-8000-0000000000a1',
   '01900000-0000-7000-8000-0000000000a1', 'drop', 'butter'),
  ('01900000-0000-7000-8000-0000000000d2', '01900000-0000-7000-8000-0000000000a1',
   '01900000-0000-7000-8000-0000000000a1', 'restore', 'butter'),
  ('01900000-0000-7000-8000-0000000000d3', '01900000-0000-7000-8000-0000000000a1',
   '01900000-0000-7000-8000-0000000000a1', 'drop', 'butter'),
  ('01900000-0000-7000-8000-0000000000d4', '01900000-0000-7000-8000-0000000000a1',
   '01900000-0000-7000-8000-0000000000a1', 'drop', 'toast'),
  ('01900000-0000-7000-8000-0000000000d5', '01900000-0000-7000-8000-0000000000a1',
   '01900000-0000-7000-8000-0000000000a1', 'restore', 'toast'),
  ('01900000-0000-7000-8000-0000000000d6', '01900000-0000-7000-8000-0000000000a1',
   '01900000-0000-7000-8000-0000000000a1', 'lock', 'toast');

select lives_ok(
  $$ select public.finish_log_thread('01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000e1') $$,
  'Done finishes a thread with choices'
);
select results_eq(
  $$ select key, parent_key, status from public.meal_items order by key $$,
  $$ values ('coffee', null, 'stated'), ('toast', null, 'confirmed') $$,
  'Done leaves out dropped guesses, the latest choice winning, and saves a kept guess as confirmed'
);

-- A dropped main item takes its extras with it, even a kept one.
reset role;
select pg_temp.parsed_thread('01900000-0000-7000-8000-0000000000a3');
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';
insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
  ('01900000-0000-7000-8000-0000000000f1', '01900000-0000-7000-8000-0000000000a3',
   '01900000-0000-7000-8000-0000000000a3', 'drop', 'toast'),
  ('01900000-0000-7000-8000-0000000000f2', '01900000-0000-7000-8000-0000000000a3',
   '01900000-0000-7000-8000-0000000000a3', 'lock', 'butter'),
  ('01900000-0000-7000-8000-0000000000f3', '01900000-0000-7000-8000-0000000000a3',
   '01900000-0000-7000-8000-0000000000a3', 'lock', 'milk');
select lives_ok(
  $$ select public.finish_log_thread('01900000-0000-7000-8000-0000000000a3', '01900000-0000-7000-8000-0000000000e3') $$,
  'Done finishes a thread whose main item was dropped'
);
select results_eq(
  $$ select key, parent_key, status from public.meal_items
     where meal_event_id = '01900000-0000-7000-8000-0000000000e3' order by key $$,
  $$ values ('coffee', null, 'stated'), ('milk', 'coffee', 'confirmed') $$,
  'Done leaves out the extras of a dropped main item'
);

-- Clients cannot write choices beside the table's own rules.
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key, made_at) values
       ('01900000-0000-7000-8000-0000000000f4', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'drop', 'milk', now()) $$,
  '42501', null,
  'the server sets when a choice was made'
);
select throws_ok(
  $$ insert into public.thread_choices (id, thread_id, parse_id, kind, target_key) values
       ('01900000-0000-7000-8000-0000000000f5', '01900000-0000-7000-8000-0000000000a1',
        '01900000-0000-7000-8000-0000000000a1', 'drop', 'Not A Key') $$,
  '23514', null,
  'a target key is a slug'
);

select * from finish();
rollback;
