begin;
select plan(33);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'other@test.local');

-- Done refuses meals outside the week to log, so the tests, whose dates are
-- fixed, set the day it is.
create function pg_temp.set_today(day date)
  returns void
  language plpgsql
as $$
begin
  execute format('create or replace function private.today(timezone text) returns date
    language sql stable set search_path = '''' as $body$ select %L::date $body$', day);
end;
$$;
select pg_temp.set_today('2026-12-07');

-- An open Athens thread, started at `started`, whose active parse eats at `eaten_at`
-- (the parse output's eatenAt) and holds toast with butter, and a coffee.
create function pg_temp.parsed_thread(thread uuid, started timestamptz, eaten_at jsonb)
  returns void
  language sql
as $$
  insert into public.log_threads (id, user_id, timezone, started_at)
    values (thread, '11111111-1111-1111-1111-111111111111', 'Europe/Athens', started);
  insert into public.log_messages (id, user_id, thread_id, text, sent_at)
    values (thread, '11111111-1111-1111-1111-111111111111', thread, 'Toast and coffee', started);
  -- Saving words marks the thread pending; the parse below reads them.
  update public.log_threads set parse_status = 'parsed' where id = thread;
  insert into public.thread_parses
      (id, user_id, thread_id, message_id, outcome, output, prompt_version, model, is_active)
    values (thread, '11111111-1111-1111-1111-111111111111', thread, thread, 'parsed',
      jsonb_build_object(
        'mealName', 'Breakfast',
        'occasion', 'meal',
        'eatenAt', eaten_at,
        'items', jsonb_build_array(
          jsonb_build_object('key', 'butter', 'parentKey', 'toast', 'name', 'Butter',
            'label', 'Butter', 'status', 'inferred',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'pat', 'portion', 'small'),
            'nutrition', jsonb_build_object('kcal', 36, 'proteinG', 0, 'carbsG', 0, 'fatG', 4.1)),
          jsonb_build_object('key', 'toast', 'parentKey', null, 'name', 'Toast',
            'label', '2 slices of toast', 'status', 'stated',
            'amount', jsonb_build_object('quantity', 2, 'unit', 'slice', 'portion', null),
            'nutrition', jsonb_build_object('kcal', 80, 'proteinG', 3, 'carbsG', 15, 'fatG', 1)),
          jsonb_build_object('key', 'coffee', 'parentKey', null, 'name', 'Coffee',
            'label', 'A coffee', 'status', 'stated',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'cup', 'portion', 'normal'),
            'nutrition', jsonb_build_object('kcal', 2, 'proteinG', 0.3, 'carbsG', 0, 'fatG', 0))),
        'context', jsonb_build_array(jsonb_build_object(
          'key', 'home', 'kind', 'place', 'label', 'At home', 'status', 'inferred')),
        'questions', '[]'::jsonb),
      'v1', 'claude-haiku-5-5', true);
$$;

-- Done for the owner, as the phone calls it.
create function pg_temp.done(thread uuid, meal_event uuid)
  returns void
  language plpgsql
as $$
begin
  set local role authenticated;
  set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';
  perform public.finish_log_thread(thread, meal_event);
  reset role;
end;
$$;

-- Done's eaten at for a thread started at `started` with this eatenAt.
create function pg_temp.eaten_at(thread uuid, started timestamptz, eaten jsonb)
  returns table (eaten_at timestamptz, part_of_day text)
  language plpgsql
as $$
begin
  perform pg_temp.parsed_thread(thread, started, eaten);
  perform pg_temp.done(thread, thread);
  return query select e.eaten_at, e.part_of_day from public.meal_events e where e.id = thread;
end;
$$;

select pg_temp.parsed_thread('01900000-0000-7000-8000-0000000000a1', '2026-12-07 10:00+02',
  '{"label": "Today, 08:30", "status": "stated", "daysAgo": 0, "time": "08:30", "partOfDay": null}');

-- Done, by the owner.
select lives_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000e1') $$,
  'Done finishes a parsed thread'
);
select results_eq(
  $$ select id, thread_id, name, occasion, eaten_at, timezone, part_of_day from public.meal_events
     where user_id = '11111111-1111-1111-1111-111111111111' $$,
  $$ values ('01900000-0000-7000-8000-0000000000e1'::uuid, '01900000-0000-7000-8000-0000000000a1'::uuid,
       'Breakfast', 'meal', '2026-12-07 08:30+02'::timestamptz, 'Europe/Athens', null::text) $$,
  'Done writes the meal event from the active parse, eaten at the clock time in the thread''s timezone'
);
select results_eq(
  $$ select key, parent_key, name, quantity, unit, portion, kcal, protein_g, carbs_g, fat_g, status
     from public.meal_items where user_id = '11111111-1111-1111-1111-111111111111' order by key $$,
  $$ values
       ('butter', 'toast', 'Butter', 1::numeric, 'pat', 'small', 36, 0::numeric, 0::numeric, 4.1::numeric, 'confirmed'),
       ('coffee', null, 'Coffee', 1::numeric, 'cup', 'normal', 2, 0.3::numeric, 0::numeric, 0::numeric, 'stated'),
       ('toast', null, 'Toast', 2::numeric, 'slice', null, 80, 3::numeric, 15::numeric, 1::numeric, 'stated') $$,
  'Done writes the meal items, the extra linked to its main item, and a kept guess as confirmed'
);
select ok(
  (select comment in (
     'Good job on logging your meal!',
     E'Logged! Every meal you log\nteaches us more about your habits.',
     E'Nice, that''s one more meal on the map.\nKeep it up!')
   from public.meal_events where id = '01900000-0000-7000-8000-0000000000e1'),
  'Done saves a dietitian comment from the fixed list'
);
select is(
  (select count(distinct meal_event_id) from public.meal_items
   where meal_event_id = '01900000-0000-7000-8000-0000000000e1')::int, 1,
  'the meal items belong to the meal event'
);
select results_eq(
  $$ select state, done_at is not null from public.log_threads
     where id = '01900000-0000-7000-8000-0000000000a1' $$,
  $$ values ('done', true) $$,
  'Done marks the thread done'
);
create temp table first_comment as
  select comment from public.meal_events where id = '01900000-0000-7000-8000-0000000000e1';
select lives_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000e1') $$,
  'a retried Done succeeds'
);
select is(
  (select comment from public.meal_events where id = '01900000-0000-7000-8000-0000000000e1'),
  (select comment from first_comment),
  'a retried Done keeps the comment'
);
select results_eq(
  $$ select (select count(*) from public.meal_events where user_id = '11111111-1111-1111-1111-111111111111')::int,
            (select count(*) from public.meal_items where user_id = '11111111-1111-1111-1111-111111111111')::int $$,
  $$ values (1, 3) $$,
  'a retried Done writes nothing twice'
);
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000e2') $$,
  '23514', null,
  'a done thread cannot be finished again'
);

-- Eaten at, worked out in the thread's timezone.
select results_eq(
  $$ select * from pg_temp.eaten_at('01900000-0000-7000-8000-0000000000b1', '2026-12-07 10:00+02',
       '{"label": "Yesterday morning", "status": "stated", "daysAgo": 1, "time": null, "partOfDay": "morning"}') $$,
  $$ values ('2026-12-06 08:00+02'::timestamptz, 'morning') $$,
  'a part of the day without a clock time is the middle of its band, and is kept'
);
select results_eq(
  $$ select * from pg_temp.eaten_at('01900000-0000-7000-8000-0000000000b2', '2026-12-07 10:00+02',
       '{"label": "Last night", "status": "stated", "daysAgo": 1, "time": null, "partOfDay": "lateNight"}') $$,
  $$ values ('2026-12-06 23:30+02'::timestamptz, 'lateNight') $$,
  'late night is 23:30 on the evening''s day'
);
select results_eq(
  $$ select * from pg_temp.eaten_at('01900000-0000-7000-8000-0000000000b3', '2026-12-07 10:00+02',
       '{"label": "Today", "status": "inferred", "daysAgo": 0, "time": null, "partOfDay": null}') $$,
  $$ values ('2026-12-07 10:00+02'::timestamptz, null::text) $$,
  'with nothing giving a time, the meal takes the log time'
);
-- Athens left summer time (UTC+3) for UTC+2 on 25 October 2026.
select pg_temp.set_today('2026-10-26');
select results_eq(
  $$ select * from pg_temp.eaten_at('01900000-0000-7000-8000-0000000000b4', '2026-10-26 09:00+02',
       '{"label": "2 days ago", "status": "stated", "daysAgo": 2, "time": null, "partOfDay": null}') $$,
  $$ values ('2026-10-24 09:00+03'::timestamptz, null::text) $$,
  'a day without a time keeps the log''s clock time across a daylight-saving change'
);
select results_eq(
  $$ select * from pg_temp.eaten_at('01900000-0000-7000-8000-0000000000b5', '2026-10-26 09:00+02',
       '{"label": "2 days ago, 20:00", "status": "stated", "daysAgo": 2, "time": "20:00", "partOfDay": null}') $$,
  $$ values ('2026-10-24 20:00+03'::timestamptz, null::text) $$,
  'a clock time days ago is read on that day''s clock across a daylight-saving change'
);

select pg_temp.set_today('2026-12-07');

-- Done refuses a thread that isn't parsed.
select pg_temp.parsed_thread('01900000-0000-7000-8000-0000000000c1', '2026-12-07 10:00+02',
  '{"label": "Today", "status": "inferred", "daysAgo": 0, "time": "10:00", "partOfDay": null}');
update public.log_threads set parse_status = 'pending' where id = '01900000-0000-7000-8000-0000000000c1';
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-0000000000c1', '01900000-0000-7000-8000-0000000000e3') $$,
  '23514', null,
  'Done refuses a thread whose words are still being read'
);
update public.log_threads set parse_status = 'failed' where id = '01900000-0000-7000-8000-0000000000c1';
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-0000000000c1', '01900000-0000-7000-8000-0000000000e3') $$,
  '23514', null,
  'Done refuses a thread whose words couldn''t be read'
);
select is(
  (select count(*) from public.meal_events where thread_id = '01900000-0000-7000-8000-0000000000c1')::int, 0,
  'a refused Done writes nothing'
);

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

select is(
  (select count(*) from public.meal_events)::int, 6,
  'the owner sees their meal events'
);
select is(
  (select count(*) from public.meal_items)::int, 18,
  'the owner sees their meal items'
);
select throws_ok(
  $$ insert into public.meal_events (id, thread_id, name, occasion, eaten_at, timezone)
     values ('01900000-0000-7000-8000-0000000000e4', '01900000-0000-7000-8000-0000000000c1',
       'Lunch', 'meal', now(), 'Europe/Athens') $$,
  '42501', null,
  'the owner cannot write a meal event'
);
select throws_ok(
  $$ update public.meal_items set kcal = 1 $$,
  '42501', null,
  'the owner cannot change a meal item'
);
select throws_ok(
  $$ delete from public.meal_events $$,
  '42501', null,
  'the owner cannot delete a meal event'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "22222222-2222-2222-2222-222222222222"}';

select is(
  (select count(*) from public.meal_events)::int + (select count(*) from public.meal_items)::int, 0,
  'a second user sees none of the meal events and meal items'
);
select throws_ok(
  $$ select public.finish_log_thread('01900000-0000-7000-8000-0000000000c1', '01900000-0000-7000-8000-0000000000e5') $$,
  'P0002', null,
  'a second user cannot finish the owner''s thread'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.meal_events $$,
  '42501', 'permission denied for table meal_events',
  'a signed-out request cannot read meal events'
);
select throws_ok(
  $$ select * from public.meal_items $$,
  '42501', 'permission denied for table meal_items',
  'a signed-out request cannot read meal items'
);
select throws_ok(
  $$ select public.finish_log_thread('01900000-0000-7000-8000-0000000000c1', '01900000-0000-7000-8000-0000000000e6') $$,
  '42501', null,
  'a signed-out request cannot finish a thread'
);

-- Done into a completed day unmarks it. The owner completed 5 to 7 December,
-- then took the 5th back; the second user completed the 6th too.
reset role;
-- One thread at a time: this closes the one left unread above.
update public.log_threads set state = 'abandoned', abandoned_at = now()
  where id = '01900000-0000-7000-8000-0000000000c1';
insert into public.day_marks (id, user_id, day, completed, cause) values
  ('01900000-0000-7000-8000-0000000000f1', '11111111-1111-1111-1111-111111111111', '2026-12-05', true, 'user'),
  ('01900000-0000-7000-8000-0000000000f2', '11111111-1111-1111-1111-111111111111', '2026-12-05', false, 'user'),
  ('01900000-0000-7000-8000-0000000000f3', '11111111-1111-1111-1111-111111111111', '2026-12-06', true, 'user'),
  ('01900000-0000-7000-8000-0000000000f4', '11111111-1111-1111-1111-111111111111', '2026-12-07', true, 'user'),
  ('01900000-0000-7000-8000-0000000000f5', '22222222-2222-2222-2222-222222222222', '2026-12-06', true, 'user');

-- Logged just after midnight on the 7th in Athens, still the 6th in UTC.
select pg_temp.eaten_at('01900000-0000-7000-8000-0000000000d1', '2026-12-07 00:30+02',
  '{"label": "Yesterday, 23:30", "status": "stated", "daysAgo": 1, "time": "23:30", "partOfDay": null}');
select results_eq(
  $$ select day, completed, cause from public.day_marks
     where user_id = '11111111-1111-1111-1111-111111111111' and cause <> 'user' $$,
  $$ values ('2026-12-06'::date, false, 'meal_logged') $$,
  'Done unmarks the completed day the meal was eaten on, saying a logged meal did it'
);
select results_eq(
  $$ select user_id, day from public.completed_days
     where user_id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')
     order by user_id $$,
  $$ values
       ('11111111-1111-1111-1111-111111111111'::uuid, '2026-12-07'::date),
       ('22222222-2222-2222-2222-222222222222'::uuid, '2026-12-06'::date) $$,
  'the day of the log and another user''s same day stay completed'
);

insert into public.day_marks (id, user_id, day, completed, cause) values
  ('01900000-0000-7000-8000-0000000000f6', '11111111-1111-1111-1111-111111111111', '2026-12-06', true, 'user');
select pg_temp.done('01900000-0000-7000-8000-0000000000d1', '01900000-0000-7000-8000-0000000000d1');
select ok(
  exists (select 1 from public.completed_days
          where user_id = '11111111-1111-1111-1111-111111111111' and day = '2026-12-06'),
  'a retried Done leaves a day marked again since completed'
);

select pg_temp.eaten_at('01900000-0000-7000-8000-0000000000d2', '2026-12-07 10:00+02',
  '{"label": "2 days ago", "status": "stated", "daysAgo": 2, "time": "20:00", "partOfDay": null}');
select is(
  (select count(*) from public.day_marks
   where user_id = '11111111-1111-1111-1111-111111111111' and day = '2026-12-05')::int, 2,
  'Done writes no mark for a day the user already unmarked'
);
select pg_temp.eaten_at('01900000-0000-7000-8000-0000000000d3', '2026-12-07 10:00+02',
  '{"label": "3 days ago", "status": "stated", "daysAgo": 3, "time": "20:00", "partOfDay": null}');
select is(
  (select count(*) from public.day_marks
   where user_id = '11111111-1111-1111-1111-111111111111' and day = '2026-12-04')::int, 0,
  'nor for a day never marked'
);

select * from finish();
rollback;
