begin;
select plan(24);

insert into auth.users (id, email) values
  ('99999999-9999-9999-9999-999999999991', 'remover@test.local'),
  ('99999999-9999-9999-9999-999999999992', 'stranger@test.local');

-- The day it is in `zone` now, or `count` days from it.
create function pg_temp.today(count integer default 0, zone text default 'Europe/Athens')
  returns date
  language sql
as $$
  select (now() at time zone zone)::date + count;
$$;

-- The owner's done thread, and its meal event of 600 kcal, eaten at 13:00 on
-- `day` on `zone`'s clock.
create function pg_temp.meal(meal uuid, meal_name text, day date, zone text default 'Europe/Athens')
  returns void
  language sql
as $$
  insert into public.log_threads (id, user_id, timezone, state, done_at)
    values (meal, '99999999-9999-9999-9999-999999999991', zone, 'done', now());
  insert into public.meal_events (id, user_id, thread_id, name, occasion, eaten_at, timezone)
    values (meal, '99999999-9999-9999-9999-999999999991', meal, meal_name, 'meal',
      (day + time '13:00') at time zone zone, zone);
  insert into public.meal_items
      (id, user_id, meal_event_id, key, name, quantity, unit, kcal, protein_g, carbs_g, fat_g, status)
    values (meal, '99999999-9999-9999-9999-999999999991', meal, 'pasta', 'Pasta', 1, 'plate',
      600, 20, 90, 15, 'stated');
$$;

select pg_temp.meal('01900000-0000-7000-8000-0000000009a1', 'Lunch', pg_temp.today());
select pg_temp.meal('01900000-0000-7000-8000-0000000009a2', 'Dinner', pg_temp.today());
select pg_temp.meal('01900000-0000-7000-8000-0000000009a3', 'Sixth day', pg_temp.today(-6));
select pg_temp.meal('01900000-0000-7000-8000-0000000009a4', 'Seventh day', pg_temp.today(-7));
select pg_temp.meal('01900000-0000-7000-8000-0000000009a5', 'Yesterday', pg_temp.today(-1));
-- 26 hours apart, so today in the first is never today in the second.
select pg_temp.meal('01900000-0000-7000-8000-0000000009a6', 'In Kiritimati',
  pg_temp.today(-6, 'Etc/GMT+12'), 'Pacific/Kiritimati');
select pg_temp.meal('01900000-0000-7000-8000-0000000009a7', 'In the far west',
  pg_temp.today(-6, 'Etc/GMT+12'), 'Etc/GMT+12');

create temp table meals_before as
  select * from public.meal_events where user_id = '99999999-9999-9999-9999-999999999991';

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "99999999-9999-9999-9999-999999999991"}';

select public.mark_day('01900000-0000-7000-8000-000000000901', pg_temp.today(), true, 'Europe/Athens');
select public.mark_day('01900000-0000-7000-8000-000000000902', pg_temp.today(-6), true, 'Europe/Athens');

-- A removal hides the meal and unmarks its day.
select lives_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000911', '01900000-0000-7000-8000-0000000009a1') $$,
  'the owner removes a meal'
);
select results_eq(
  $$ select e.name, sum(i.kcal)::int from public.visible_meal_events e
     join public.meal_items i on i.user_id = e.user_id and i.meal_event_id = e.id
     where e.day = pg_temp.today() and e.timezone = 'Europe/Athens' group by e.name $$,
  $$ values ('Dinner', 600) $$,
  'which takes it out of its day and its totals'
);
select results_eq(
  $$ select id, meal_event_id, replacing_thread_id from public.meal_event_removals $$,
  $$ values ('01900000-0000-7000-8000-000000000911'::uuid,
       '01900000-0000-7000-8000-0000000009a1'::uuid, null::uuid) $$,
  'as a plain remove, with no replacing thread'
);
select results_eq(
  $$ select day from public.completed_days $$,
  $$ values (pg_temp.today(-6)) $$,
  'its day is no longer completed, and the others stay'
);
select results_eq(
  $$ select day, completed, cause from public.day_marks where cause <> 'user' $$,
  $$ values (pg_temp.today(), false, 'meal_removed') $$,
  'unmarked because a meal was removed'
);

-- A retry, and a second removal.
select public.mark_day('01900000-0000-7000-8000-000000000903', pg_temp.today(), true, 'Europe/Athens');
select lives_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000911', '01900000-0000-7000-8000-0000000009a1') $$,
  'a retry of the same removal is accepted'
);
select ok(
  exists (select 1 from public.completed_days where day = pg_temp.today()),
  'and changes nothing: a day marked again since stays completed'
);
select throws_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000912', '01900000-0000-7000-8000-0000000009a1') $$,
  '23505', null,
  'a second removal of the same meal is refused'
);

-- A day that isn't completed gets no unmark.
select public.remove_meal('01900000-0000-7000-8000-000000000913', '01900000-0000-7000-8000-0000000009a5');
select is_empty(
  $$ select * from public.day_marks where day = pg_temp.today(-1) $$,
  'removing from a day that isn''t completed marks nothing'
);

-- The week to log: today and the 6 days before, on the meal's own clock.
select lives_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000914', '01900000-0000-7000-8000-0000000009a3') $$,
  'a meal of the 6th day before today can be removed'
);
select throws_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000915', '01900000-0000-7000-8000-0000000009a4') $$,
  '23514', null,
  'a meal of the 7th day before today is refused'
);
select throws_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000916', '01900000-0000-7000-8000-0000000009a6') $$,
  '23514', null,
  'a meal is refused once a week has passed in its own timezone'
);
select lives_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000917', '01900000-0000-7000-8000-0000000009a7') $$,
  'and the same day can still change where the week hasn''t passed'
);
select throws_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000918', '01900000-0000-7000-8000-0000000009ff') $$,
  'P0002', null,
  'a meal that doesn''t exist is refused'
);

-- Removals arrive only through the function, and are never changed.
select throws_ok(
  $$ insert into public.meal_event_removals (id, meal_event_id)
     values ('01900000-0000-7000-8000-000000000919', '01900000-0000-7000-8000-0000000009a4') $$,
  '42501', null,
  'the owner cannot write a removal directly'
);
select throws_ok(
  $$ update public.meal_event_removals set removed_at = now() $$,
  '42501', null,
  'the owner cannot change a removal'
);
select throws_ok(
  $$ delete from public.meal_event_removals $$,
  '42501', null,
  'the owner cannot delete a removal'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "99999999-9999-9999-9999-999999999992"}';

select is_empty(
  $$ select * from public.meal_event_removals $$,
  'a second user sees no removal'
);
select throws_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000920', '01900000-0000-7000-8000-0000000009a2') $$,
  'P0002', null,
  'a second user cannot remove the owner''s meal'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.meal_event_removals $$,
  '42501', 'permission denied for table meal_event_removals',
  'a signed-out request cannot read removals'
);
select throws_ok(
  $$ select public.remove_meal('01900000-0000-7000-8000-000000000921', '01900000-0000-7000-8000-0000000009a2') $$,
  '42501', null,
  'a signed-out request cannot remove a meal'
);

reset role;
select results_eq(
  $$ select * from public.meal_events
     where user_id = '99999999-9999-9999-9999-999999999991' order by id $$,
  $$ select * from meals_before order by id $$,
  'the meal events themselves never changed'
);
-- The replacing thread, which only Done will write.
select throws_ok(
  $$ insert into public.meal_event_removals (id, user_id, meal_event_id, replacing_thread_id)
     values ('01900000-0000-7000-8000-000000000922', '99999999-9999-9999-9999-999999999991',
       '01900000-0000-7000-8000-0000000009a2', '01900000-0000-7000-8000-0000000009ff') $$,
  '23503', null,
  'a replacing thread must be one of the user''s'
);
insert into public.meal_event_removals (id, user_id, meal_event_id, replacing_thread_id)
  values ('01900000-0000-7000-8000-000000000923', '99999999-9999-9999-9999-999999999991',
    '01900000-0000-7000-8000-0000000009a2', '01900000-0000-7000-8000-0000000009a5');
select throws_ok(
  $$ insert into public.meal_event_removals (id, user_id, meal_event_id, replacing_thread_id)
     values ('01900000-0000-7000-8000-000000000924', '99999999-9999-9999-9999-999999999991',
       '01900000-0000-7000-8000-0000000009a4', '01900000-0000-7000-8000-0000000009a5') $$,
  '23505', null,
  'a thread replaces one meal at most'
);

select * from finish();
rollback;
