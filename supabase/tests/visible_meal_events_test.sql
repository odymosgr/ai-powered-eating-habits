begin;
select plan(5);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'other@test.local');

-- A done thread and its meal event, eaten at `eaten` on `zone`'s clock.
create function pg_temp.meal(meal uuid, owner uuid, meal_name text, eaten timestamptz, zone text)
  returns void
  language sql
as $$
  insert into public.log_threads (id, user_id, timezone, state, done_at)
    values (meal, owner, zone, 'done', now());
  insert into public.meal_events (id, user_id, thread_id, name, occasion, eaten_at, timezone)
    values (meal, owner, meal, meal_name, 'meal', eaten, zone);
$$;

select pg_temp.meal('01900000-0000-7000-8000-0000000000a1', '11111111-1111-1111-1111-111111111111',
  'Before midnight', '2026-12-06 21:59+00', 'Europe/Athens');
select pg_temp.meal('01900000-0000-7000-8000-0000000000a2', '11111111-1111-1111-1111-111111111111',
  'At midnight', '2026-12-06 22:00+00', 'Europe/Athens');
-- The same moment, on two clocks a calendar day apart.
select pg_temp.meal('01900000-0000-7000-8000-0000000000a3', '11111111-1111-1111-1111-111111111111',
  'In New York', '2026-12-07 03:30+00', 'America/New_York');
select pg_temp.meal('01900000-0000-7000-8000-0000000000a4', '11111111-1111-1111-1111-111111111111',
  'In Tokyo', '2026-12-07 03:30+00', 'Asia/Tokyo');
-- In summer time, UTC+3 in Athens.
select pg_temp.meal('01900000-0000-7000-8000-0000000000a5', '11111111-1111-1111-1111-111111111111',
  'In summer', '2026-07-01 21:30+00', 'Europe/Athens');
select pg_temp.meal('01900000-0000-7000-8000-0000000000b1', '22222222-2222-2222-2222-222222222222',
  'Not the owner''s', '2026-12-07 10:00+00', 'Europe/Athens');

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

select results_eq(
  $$ select name, day, eaten_time from public.visible_meal_events order by id $$,
  $$ values
       ('Before midnight', '2026-12-06'::date, '23:59'::time),
       ('At midnight', '2026-12-07'::date, '00:00'::time),
       ('In New York', '2026-12-06'::date, '22:30'::time),
       ('In Tokyo', '2026-12-07'::date, '12:30'::time),
       ('In summer', '2026-07-02'::date, '00:30'::time) $$,
  'the owner sees only their meal events, each on the day and time of its own timezone''s clock'
);
select throws_ok(
  $$ delete from public.visible_meal_events $$,
  '42501', null,
  'the owner cannot delete through the view'
);
select throws_ok(
  $$ update public.visible_meal_events set name = 'Changed' $$,
  '42501', null,
  'the owner cannot change a meal event through the view'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "22222222-2222-2222-2222-222222222222"}';

select results_eq(
  $$ select name from public.visible_meal_events $$,
  $$ values ('Not the owner''s') $$,
  'a second user sees only their own'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.visible_meal_events $$,
  '42501', 'permission denied for view visible_meal_events',
  'a signed-out request is refused'
);

select * from finish();
rollback;
