begin;
select plan(34);

insert into auth.users (id, email) values
  ('66666666-6666-6666-6666-666666666661', 'replacer@test.local'),
  ('66666666-6666-6666-6666-666666666662', 'stranger@test.local');

-- The day it is in Athens now, or `count` days from it.
create function pg_temp.today(count integer default 0)
  returns date
  language sql
as $$
  select (now() at time zone 'Europe/Athens')::date + count;
$$;

create function pg_temp.act_as(who uuid)
  returns void
  language plpgsql
as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
end;
$$;

-- A user's done thread and its meal event, eaten at `eaten` on `day` in Athens.
create function pg_temp.meal(
  meal uuid, day date, eaten time default '13:00', part text default null,
  owner uuid default '66666666-6666-6666-6666-666666666661'
)
  returns void
  language sql
as $$
  insert into public.log_threads (id, user_id, timezone, state, done_at)
    values (meal, owner, 'Europe/Athens', 'done', now());
  insert into public.meal_events
      (id, user_id, thread_id, name, occasion, eaten_at, timezone, part_of_day)
    values (meal, owner, meal, 'Lunch', 'meal', (day + eaten) at time zone 'Europe/Athens',
      'Europe/Athens', part);
$$;

-- The owner's words, sent as the phone does.
create function pg_temp.send(
  thread uuid, replaced uuid, pinned date, zone text default 'Europe/Athens', message uuid default null
)
  returns void
  language plpgsql
as $$
begin
  perform pg_temp.act_as('66666666-6666-6666-6666-666666666661');
  perform public.send_log_message(thread, coalesce(message, thread), 'Pasta', zone, pinned, replaced);
  reset role;
end;
$$;

-- What the parse function saves for the thread: `eaten` is its eatenAt.
create function pg_temp.read_as(thread uuid, eaten jsonb)
  returns void
  language sql
as $$
  update public.log_threads set parse_status = 'parsed'
    where user_id = '66666666-6666-6666-6666-666666666661' and id = thread;
  insert into public.thread_parses
      (id, user_id, thread_id, message_id, outcome, output, prompt_version, model, is_active)
    values (thread, '66666666-6666-6666-6666-666666666661', thread, thread, 'parsed',
      jsonb_build_object(
        'mealName', 'Pasta', 'occasion', 'meal',
        'eatenAt', '{"label": "Pasta time", "status": "stated", "daysAgo": 0, "time": null, "partOfDay": null}'::jsonb || eaten,
        'items', '[{"key": "pasta", "parentKey": null, "name": "Pasta", "label": "Pasta", "status": "stated",
          "amount": {"quantity": 1, "unit": "plate", "portion": "normal"},
          "nutrition": {"kcal": 600, "proteinG": 20, "carbsG": 90, "fatG": 15}}]'::jsonb,
        'context', '[]'::jsonb, 'questions', '[]'::jsonb),
      'v1', 'claude-haiku-5-5', true);
$$;

create function pg_temp.done(thread uuid)
  returns void
  language plpgsql
as $$
begin
  perform pg_temp.act_as('66666666-6666-6666-6666-666666666661');
  perform public.finish_log_thread(thread, thread);
  reset role;
end;
$$;

create function pg_temp.start_over(thread uuid)
  returns void
  language plpgsql
as $$
begin
  perform pg_temp.act_as('66666666-6666-6666-6666-666666666661');
  perform public.abandon_log_thread(thread);
  reset role;
end;
$$;

-- The owner's visible meals of a day.
create function pg_temp.visible(on_day date)
  returns table (id uuid, eaten_time time, part_of_day text)
  language sql
as $$
  select v.id, v.eaten_time, v.part_of_day from public.visible_meal_events v
    where v.user_id = '66666666-6666-6666-6666-666666666661' and v.day = on_day order by v.id;
$$;

create function pg_temp.unmarks(on_day date)
  returns table (cause text)
  language sql
as $$
  select m.cause from public.day_marks m
    where m.user_id = '66666666-6666-6666-6666-666666666661' and m.day = on_day and not m.completed;
$$;

create function pg_temp.complete(mark uuid, day date)
  returns void
  language sql
as $$
  insert into public.day_marks (id, user_id, day, completed, cause)
    values (mark, '66666666-6666-6666-6666-666666666661', day, true, 'user');
$$;

-- What a thread can replace.
select pg_temp.meal('01900000-0000-7000-8000-0000000006a1', pg_temp.today(-1));
select pg_temp.meal('01900000-0000-7000-8000-0000000006a6', pg_temp.today(-6));
select pg_temp.meal('01900000-0000-7000-8000-0000000006a7', pg_temp.today(-7));
select pg_temp.meal('01900000-0000-7000-8000-0000000006b1', pg_temp.today(-1),
  owner => '66666666-6666-6666-6666-666666666662');
select pg_temp.meal('01900000-0000-7000-8000-0000000006a9', pg_temp.today(-1));
insert into public.meal_event_removals (id, user_id, meal_event_id)
  values ('01900000-0000-7000-8000-0000000006a9', '66666666-6666-6666-6666-666666666661',
    '01900000-0000-7000-8000-0000000006a9');

prepare refused(uuid, date, text) as
  select pg_temp.send('01900000-0000-7000-8000-000000000601', $1, $2, $3);
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006a1', pg_temp.today(), 'Europe/Athens') $$,
  '23514', null, 'the pinned day must be the replaced meal''s day'
);
reset role;
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006a1', null, 'Europe/Athens') $$,
  '23514', null, 'and can''t be left out'
);
reset role;
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006a1', pg_temp.today(-1), 'Europe/Paris') $$,
  '23514', null, 'the thread''s timezone must be the replaced meal''s'
);
reset role;
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006b1', pg_temp.today(-1), 'Europe/Athens') $$,
  '23514', null, 'another user''s meal can''t be replaced'
);
reset role;
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006ff', pg_temp.today(-1), 'Europe/Athens') $$,
  '23514', null, 'nor one that doesn''t exist'
);
reset role;
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006a9', pg_temp.today(-1), 'Europe/Athens') $$,
  '23514', null, 'nor a removed one'
);
reset role;
select throws_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006a7', pg_temp.today(-7), 'Europe/Athens') $$,
  '23514', null, 'nor one of the 7th day before today'
);
reset role;
select lives_ok(
  $$ execute refused('01900000-0000-7000-8000-0000000006a6', pg_temp.today(-6), 'Europe/Athens') $$,
  'one of the 6th day before today can be'
);

-- An abandoned replacement removes nothing.
select pg_temp.complete('01900000-0000-7000-8000-0000000006c6', pg_temp.today(-6));
select pg_temp.start_over('01900000-0000-7000-8000-000000000601');
select results_eq(
  $$ select id from pg_temp.visible(pg_temp.today(-6)) $$,
  $$ values ('01900000-0000-7000-8000-0000000006a6'::uuid) $$,
  'an abandoned replacement leaves the old meal'
);
select is_empty(
  $$ select * from pg_temp.unmarks(pg_temp.today(-6)) $$,
  'and its day completed'
);

-- Done puts the new meal in the old one's place, and unmarks the day once.
select pg_temp.complete('01900000-0000-7000-8000-0000000006c1', pg_temp.today(-1));
select pg_temp.send('01900000-0000-7000-8000-000000000611',
  '01900000-0000-7000-8000-0000000006a1', pg_temp.today(-1));
select results_eq(
  $$ select id from pg_temp.visible(pg_temp.today(-1)) $$,
  $$ values ('01900000-0000-7000-8000-0000000006a1'::uuid) $$,
  'the old meal stays while its replacement is open'
);
select pg_temp.read_as('01900000-0000-7000-8000-000000000611', '{"time": "13:00"}');
select pg_temp.done('01900000-0000-7000-8000-000000000611');
select results_eq(
  $$ select id, eaten_time from pg_temp.visible(pg_temp.today(-1)) $$,
  $$ values ('01900000-0000-7000-8000-000000000611'::uuid, '13:00'::time) $$,
  'Done shows the new meal in place of the old one'
);
select results_eq(
  $$ select meal_event_id, replacing_thread_id from public.meal_event_removals
     where user_id = '66666666-6666-6666-6666-666666666661'
       and id <> '01900000-0000-7000-8000-0000000006a9' $$,
  $$ values ('01900000-0000-7000-8000-0000000006a1'::uuid, '01900000-0000-7000-8000-000000000611'::uuid) $$,
  'the removal names the thread that replaced it'
);
select results_eq(
  $$ select * from pg_temp.unmarks(pg_temp.today(-1)) $$,
  $$ values ('meal_replaced') $$,
  'the completed day gets one unmark, caused by the replacement'
);
select pg_temp.complete('01900000-0000-7000-8000-0000000006c2', pg_temp.today(-1));
select lives_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000611') $$,
  'a retry of a Done that landed succeeds'
);
select is(
  (select count(*) from pg_temp.unmarks(pg_temp.today(-1)))::int, 1,
  'and unmarks nothing again'
);

-- A Done that fails removes nothing: one transaction.
select pg_temp.send('01900000-0000-7000-8000-000000000612',
  '01900000-0000-7000-8000-000000000611', pg_temp.today(-1));
select pg_temp.read_as('01900000-0000-7000-8000-000000000612', '{"time": "13:00"}');
update public.thread_parses set output = jsonb_set(output, '{items,0,nutrition,kcal}', '-1')
  where user_id = '66666666-6666-6666-6666-666666666661' and id = '01900000-0000-7000-8000-000000000612';
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000612') $$,
  '23514', null, 'a Done whose meal can''t be written fails'
);
reset role;
select results_eq(
  $$ select id from pg_temp.visible(pg_temp.today(-1)) $$,
  $$ values ('01900000-0000-7000-8000-000000000611'::uuid) $$,
  'and leaves the old meal'
);
select pg_temp.start_over('01900000-0000-7000-8000-000000000612');

-- The old meal is removed while its replacement is open.
select pg_temp.meal('01900000-0000-7000-8000-0000000006a2', pg_temp.today(-2));
select pg_temp.send('01900000-0000-7000-8000-000000000621',
  '01900000-0000-7000-8000-0000000006a2', pg_temp.today(-2));
select pg_temp.act_as('66666666-6666-6666-6666-666666666661');
select public.remove_meal('01900000-0000-7000-8000-0000000006d2', '01900000-0000-7000-8000-0000000006a2');
reset role;
select lives_ok(
  $$ select pg_temp.send('01900000-0000-7000-8000-000000000621',
       '01900000-0000-7000-8000-0000000006a2', pg_temp.today(-2),
       message => '01900000-0000-7000-8000-000000000620') $$,
  'words still join a replacement whose old meal was removed'
);
delete from public.log_messages where user_id = '66666666-6666-6666-6666-666666666661'
  and id = '01900000-0000-7000-8000-000000000620';
select pg_temp.read_as('01900000-0000-7000-8000-000000000621', '{"time": "13:00"}');
select pg_temp.complete('01900000-0000-7000-8000-0000000006c3', pg_temp.today(-2));
select lives_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000621') $$,
  'and Done still works'
);
select results_eq(
  $$ select id from pg_temp.visible(pg_temp.today(-2)) $$,
  $$ values ('01900000-0000-7000-8000-000000000621'::uuid) $$,
  'saving the new meal'
);
select results_eq(
  $$ select id, replacing_thread_id from public.meal_event_removals
     where user_id = '66666666-6666-6666-6666-666666666661'
       and meal_event_id = '01900000-0000-7000-8000-0000000006a2' $$,
  $$ values ('01900000-0000-7000-8000-0000000006d2'::uuid, null::uuid) $$,
  'the removal stays the user''s own'
);
select results_eq(
  $$ select * from pg_temp.unmarks(pg_temp.today(-2)) $$,
  $$ values ('meal_logged') $$,
  'and the day, completed again since, is unmarked as by any log'
);
select pg_temp.meal('01900000-0000-7000-8000-0000000006a3', pg_temp.today(-3));
select pg_temp.send('01900000-0000-7000-8000-000000000631',
  '01900000-0000-7000-8000-0000000006a3', pg_temp.today(-3));
select pg_temp.read_as('01900000-0000-7000-8000-000000000631', '{"time": "13:00"}');
insert into public.meal_event_removals (id, user_id, meal_event_id, replacing_thread_id)
  values ('01900000-0000-7000-8000-0000000006d3', '66666666-6666-6666-6666-666666666661',
    '01900000-0000-7000-8000-0000000006a3', '01900000-0000-7000-8000-000000000601');
select pg_temp.done('01900000-0000-7000-8000-000000000631');
select results_eq(
  $$ select id from pg_temp.visible(pg_temp.today(-3)) $$,
  $$ values ('01900000-0000-7000-8000-000000000631'::uuid) $$,
  'an old meal replaced meanwhile by another thread doesn''t stop Done either'
);

-- The old meal's time, exact or a part of the day, stays as it was.
select pg_temp.meal('01900000-0000-7000-8000-0000000006a4', pg_temp.today(-4), '00:30:41.5');
select pg_temp.send('01900000-0000-7000-8000-000000000641',
  '01900000-0000-7000-8000-0000000006a4', pg_temp.today(-4));
select pg_temp.read_as('01900000-0000-7000-8000-000000000641', '{"daysAgo": 4, "time": "00:30"}');
select pg_temp.done('01900000-0000-7000-8000-000000000641');
select results_eq(
  $$ select * from pg_temp.visible(pg_temp.today(-4)) $$,
  $$ values ('01900000-0000-7000-8000-000000000641'::uuid, '00:30:41.5'::time, null::text) $$,
  'a kept clock time is the old meal''s exact moment, on its day'
);
select pg_temp.meal('01900000-0000-7000-8000-0000000006a5', pg_temp.today(-5), '23:30', 'lateNight');
select pg_temp.send('01900000-0000-7000-8000-000000000651',
  '01900000-0000-7000-8000-0000000006a5', pg_temp.today(-5));
select pg_temp.read_as('01900000-0000-7000-8000-000000000651', '{"daysAgo": 5, "partOfDay": "lateNight"}');
select pg_temp.done('01900000-0000-7000-8000-000000000651');
select results_eq(
  $$ select * from pg_temp.visible(pg_temp.today(-5)) $$,
  $$ values ('01900000-0000-7000-8000-000000000651'::uuid, '23:30'::time, 'lateNight') $$,
  'a kept late night stays a late night, on its own day'
);
select pg_temp.send('01900000-0000-7000-8000-000000000652',
  '01900000-0000-7000-8000-000000000651', pg_temp.today(-5));
select pg_temp.read_as('01900000-0000-7000-8000-000000000652', '{"daysAgo": 1, "time": "09:15"}');
select pg_temp.done('01900000-0000-7000-8000-000000000652');
select results_eq(
  $$ select * from pg_temp.visible(pg_temp.today(-5)) $$,
  $$ values ('01900000-0000-7000-8000-000000000652'::uuid, '09:15'::time, null::text) $$,
  'a time in the new words wins, on the old meal''s day; a replacement can be replaced too'
);

-- The replaced meal is set when the thread is created, and never changes.
select pg_temp.act_as('66666666-6666-6666-6666-666666666661');
select throws_ok(
  $$ update public.log_threads set replaced_meal_event_id = null $$,
  '42501', null,
  'the owner cannot change what a thread replaces'
);
select throws_ok(
  $$ insert into public.log_threads (id, timezone, pinned_day, replaced_meal_event_id)
     values ('01900000-0000-7000-8000-000000000661', 'Europe/Athens', pg_temp.today(),
       '01900000-0000-7000-8000-0000000006a6') $$,
  '23514', null,
  'nor get around the check without the function'
);

-- Act as the second user.
select pg_temp.act_as('66666666-6666-6666-6666-666666666662');
select is_empty(
  $$ select * from public.log_threads where replaced_meal_event_id is not null $$,
  'a second user sees none of the replacements'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-000000000671',
       '01900000-0000-7000-8000-000000000671', 'Soup', 'Europe/Athens', pg_temp.today(-6),
       '01900000-0000-7000-8000-0000000006a6') $$,
  '23514', null,
  'nor can they replace the owner''s meal'
);

-- Act as a signed-out visitor.
set local role anon;
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-000000000681',
       '01900000-0000-7000-8000-000000000681', 'Soup', 'Europe/Athens', current_date,
       '01900000-0000-7000-8000-0000000006a6') $$,
  '42501', null,
  'a signed-out request cannot replace a meal'
);

-- The parse function, reading for the sweeper.
set local role service_role;
select lives_ok(
  $$ select e.eaten_at, c.target_key from public.meal_events e
     left join public.thread_choices c on c.user_id = e.user_id and c.thread_id = e.thread_id limit 1 $$,
  'the parse function can read a replaced meal''s time and choices'
);

-- Deleting an account deletes its replacements with its meals.
reset role;
select lives_ok(
  $$ delete from auth.users where id = '66666666-6666-6666-6666-666666666661' $$,
  'an account with replaced meals can be deleted'
);

select * from finish();
rollback;
