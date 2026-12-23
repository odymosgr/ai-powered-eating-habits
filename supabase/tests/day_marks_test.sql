begin;
select plan(24);

insert into auth.users (id, email) values
  ('55555555-5555-5555-5555-555555555555', 'marker@test.local'),
  ('66666666-6666-6666-6666-666666666666', 'stranger@test.local');

-- The day it is in `zone` now, or `count` days from it.
create function pg_temp.today(count integer default 0, zone text default 'Europe/Athens')
  returns date
  language sql
as $$
  select (now() at time zone zone)::date + count;
$$;

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "55555555-5555-5555-5555-555555555555"}';

-- The latest mark wins.
select lives_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000501', pg_temp.today(), true, 'Europe/Athens') $$,
  'the owner marks today completed'
);
select results_eq(
  $$ select day from public.completed_days $$,
  $$ values (pg_temp.today()) $$,
  'which makes it a completed day'
);
select lives_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000502', pg_temp.today(), false, 'Europe/Athens') $$,
  'the owner unmarks it'
);
select is_empty(
  $$ select day from public.completed_days $$,
  'which makes it no longer completed'
);
-- Its ID sorts before the others: the time decides, not the ID.
select public.mark_day('01900000-0000-7000-8000-000000000500', pg_temp.today(), true, 'Europe/Athens');
select results_eq(
  $$ select day from public.completed_days $$,
  $$ values (pg_temp.today()) $$,
  'a day marked again is completed again'
);
select results_eq(
  $$ select id, day, completed, cause from public.day_marks order by marked_at $$,
  $$ values
       ('01900000-0000-7000-8000-000000000501'::uuid, pg_temp.today(), true, 'user'),
       ('01900000-0000-7000-8000-000000000502'::uuid, pg_temp.today(), false, 'user'),
       ('01900000-0000-7000-8000-000000000500'::uuid, pg_temp.today(), true, 'user') $$,
  'each mark and unmark is its own row, caused by the user'
);
select public.mark_day('01900000-0000-7000-8000-000000000502', pg_temp.today(), false, 'Europe/Athens');
select results_eq(
  $$ select (select count(*) from public.day_marks)::int, (select count(*) from public.completed_days)::int $$,
  $$ values (3, 1) $$,
  'a retried mark changes nothing'
);

-- The week to log: today and the 6 days before.
select lives_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000511', pg_temp.today(-6), true, 'Europe/Athens') $$,
  'the 6th day before today can be marked'
);
select throws_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000512', pg_temp.today(-7), true, 'Europe/Athens') $$,
  '23514', null,
  'the 7th day before today is refused'
);
select throws_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000513', pg_temp.today(1), true, 'Europe/Athens') $$,
  '23514', null,
  'tomorrow is refused'
);
-- 26 hours apart, so never on the same day.
select lives_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000514',
       pg_temp.today(0, 'Pacific/Kiritimati'), true, 'Pacific/Kiritimati') $$,
  'today is the user''s timezone''s today'
);
select throws_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000515',
       pg_temp.today(0, 'Pacific/Kiritimati'), true, 'Etc/GMT+12') $$,
  '23514', null,
  'the same day is refused where it hasn''t started'
);
-- Postgres would read this one as an offset of 7 days.
select throws_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000516', pg_temp.today(-7), true, 'X+167') $$,
  '23514', null,
  'an unknown timezone is refused'
);
select throws_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000517', pg_temp.today(-7), true, null) $$,
  '23514', null,
  'a missing timezone is refused'
);

-- Marks arrive only through the function, and are never changed.
select throws_ok(
  $$ insert into public.day_marks (id, day, completed, cause)
     values ('01900000-0000-7000-8000-000000000518', '2020-01-01', true, 'user') $$,
  '42501', null,
  'the owner cannot write a mark directly'
);
select throws_ok(
  $$ update public.day_marks set completed = false $$,
  '42501', null,
  'the owner cannot change a mark'
);
select throws_ok(
  $$ delete from public.day_marks $$,
  '42501', null,
  'the owner cannot delete a mark'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "66666666-6666-6666-6666-666666666666"}';

select is(
  (select count(*) from public.day_marks)::int + (select count(*) from public.completed_days)::int, 0,
  'a second user sees none of them'
);
select public.mark_day('01900000-0000-7000-8000-000000000502', pg_temp.today(), false, 'Europe/Athens');
set local request.jwt.claims to '{"sub": "55555555-5555-5555-5555-555555555555"}';
select ok(
  exists (select 1 from public.completed_days where day = pg_temp.today()),
  'a second user''s unmark leaves the owner''s day completed'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.day_marks $$,
  '42501', 'permission denied for table day_marks',
  'a signed-out request cannot read marks'
);
select throws_ok(
  $$ select * from public.completed_days $$,
  '42501', 'permission denied for view completed_days',
  'a signed-out request cannot read completed days'
);
select throws_ok(
  $$ select public.mark_day('01900000-0000-7000-8000-000000000519', current_date, true, 'Europe/Athens') $$,
  '42501', null,
  'a signed-out request cannot mark a day'
);

reset role;
select throws_ok(
  $$ insert into public.day_marks (id, user_id, day, completed, cause)
     values ('01900000-0000-7000-8000-000000000520', '55555555-5555-5555-5555-555555555555',
       '2026-12-07', true, 'meal_logged') $$,
  '23514', null,
  'a meal change can only unmark a day'
);
select throws_ok(
  $$ insert into public.day_marks (id, user_id, day, completed, cause)
     values ('01900000-0000-7000-8000-000000000521', '55555555-5555-5555-5555-555555555555',
       '2026-12-07', false, 'other') $$,
  '23514', null,
  'an unknown cause is refused'
);

select * from finish();
rollback;
