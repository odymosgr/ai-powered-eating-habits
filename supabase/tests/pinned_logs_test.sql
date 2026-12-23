begin;
select plan(21);

insert into auth.users (id, email) values
  ('77777777-7777-7777-7777-777777777777', 'pinner@test.local'),
  ('88888888-8888-8888-8888-888888888888', 'stranger@test.local');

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

-- The owner's thread, sent as the phone does, pinned to `pinned` (or not, when
-- null), then read as `eaten` (the parse output's eatenAt), asking when.
create function pg_temp.read_thread(thread uuid, pinned date, eaten jsonb)
  returns void
  language plpgsql
as $$
begin
  perform pg_temp.act_as('77777777-7777-7777-7777-777777777777');
  perform public.send_log_message(thread, thread, 'Pasta', 'Europe/Athens', pinned);
  reset role;
  update public.log_threads set parse_status = 'parsed'
    where user_id = '77777777-7777-7777-7777-777777777777' and id = thread;
  insert into public.thread_parses
      (id, user_id, thread_id, message_id, outcome, output, prompt_version, model, is_active)
    values (thread, '77777777-7777-7777-7777-777777777777', thread, thread, 'parsed',
      jsonb_build_object(
        'mealName', 'Pasta', 'occasion', 'meal',
        'eatenAt', '{"label": "Pasta time", "status": "stated", "time": null, "partOfDay": null}'::jsonb || eaten,
        'items', '[{"key": "pasta", "parentKey": null, "name": "Pasta", "label": "Pasta", "status": "stated",
          "amount": {"quantity": 1, "unit": "plate", "portion": "normal"},
          "nutrition": {"kcal": 600, "proteinG": 20, "carbsG": 90, "fatG": 15}}]'::jsonb,
        'context', '[]'::jsonb,
        'questions', '[{"key": "when", "text": "When?", "itemKey": null, "sets": "partOfDay",
          "answers": ["now", "evening"]}]'::jsonb),
      'v1', 'claude-haiku-5-5', true);
end;
$$;

create function pg_temp.done(thread uuid)
  returns void
  language plpgsql
as $$
begin
  perform pg_temp.act_as('77777777-7777-7777-7777-777777777777');
  perform public.finish_log_thread(thread, thread);
  reset role;
end;
$$;

-- The day and clock time Done gives the thread's meal.
create function pg_temp.eaten(thread uuid)
  returns table (day date, eaten_time time)
  language plpgsql
as $$
begin
  perform pg_temp.done(thread);
  return query select v.day, v.eaten_time from public.visible_meal_events v
    where v.user_id = '77777777-7777-7777-7777-777777777777' and v.id = thread;
end;
$$;

-- The owner's Start over, for a thread Done refused.
create function pg_temp.start_over(thread uuid)
  returns void
  language plpgsql
as $$
begin
  perform pg_temp.act_as('77777777-7777-7777-7777-777777777777');
  perform public.abandon_log_thread(thread);
  reset role;
end;
$$;

-- The pinned day beats the words' day.
select pg_temp.read_thread('01900000-0000-7000-8000-000000000701', pg_temp.today(-3),
  '{"daysAgo": 1, "time": "20:15"}');
select results_eq(
  $$ select * from pg_temp.eaten('01900000-0000-7000-8000-000000000701') $$,
  $$ values (pg_temp.today(-3), '20:15'::time) $$,
  'Done puts a pinned thread''s meal on its pinned day, at the words'' time'
);
select pg_temp.read_thread('01900000-0000-7000-8000-000000000702', pg_temp.today(-2),
  '{"daysAgo": 0, "partOfDay": "morning"}');
select results_eq(
  $$ select * from pg_temp.eaten('01900000-0000-7000-8000-000000000702') $$,
  $$ values (pg_temp.today(-2), '08:00'::time) $$,
  'a part of the day is set within the pinned day'
);
select pg_temp.read_thread('01900000-0000-7000-8000-000000000703', pg_temp.today(-2),
  '{"daysAgo": 9}');
select results_eq(
  $$ select * from pg_temp.eaten('01900000-0000-7000-8000-000000000703') $$,
  $$ values (pg_temp.today(-2), (now() at time zone 'Europe/Athens')::time) $$,
  'with no time in the words, the log''s clock time is taken on the pinned day'
);
select pg_temp.read_thread('01900000-0000-7000-8000-000000000704', pg_temp.today(-2),
  '{"daysAgo": 0}');
insert into public.thread_choices (id, user_id, thread_id, parse_id, kind, target_key, value)
  values ('01900000-0000-7000-8000-000000000704', '77777777-7777-7777-7777-777777777777',
    '01900000-0000-7000-8000-000000000704', '01900000-0000-7000-8000-000000000704', 'answer', 'when', 'now');
select results_eq(
  $$ select day from pg_temp.eaten('01900000-0000-7000-8000-000000000704') $$,
  $$ values (pg_temp.today(-2)) $$,
  'even an answer of now stays on the pinned day'
);
insert into public.day_marks (id, user_id, day, completed, cause) values
  ('01900000-0000-7000-8000-0000000007f1', '77777777-7777-7777-7777-777777777777', pg_temp.today(-4), true, 'user');
select pg_temp.read_thread('01900000-0000-7000-8000-000000000705', pg_temp.today(-4),
  '{"daysAgo": 0, "time": "13:00"}');
select pg_temp.done('01900000-0000-7000-8000-000000000705');
select is_empty(
  $$ select day from public.completed_days where user_id = '77777777-7777-7777-7777-777777777777' $$,
  'Done unmarks the pinned day when it''s completed'
);

-- The week to log, pinned or not.
select pg_temp.read_thread('01900000-0000-7000-8000-000000000711', pg_temp.today(-6),
  '{"daysAgo": 0, "time": "00:00"}');
select results_eq(
  $$ select day from pg_temp.eaten('01900000-0000-7000-8000-000000000711') $$,
  $$ values (pg_temp.today(-6)) $$,
  'a meal pinned to the 6th day before today is logged'
);
select pg_temp.read_thread('01900000-0000-7000-8000-000000000712', pg_temp.today(-7),
  '{"daysAgo": 0, "time": "23:59"}');
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000712') $$,
  '23514', null,
  'Done refuses a meal pinned to the 7th day before today'
);
select results_eq(
  $$ select state from public.log_threads where user_id = '77777777-7777-7777-7777-777777777777'
       and id = '01900000-0000-7000-8000-000000000712' $$,
  $$ values ('open') $$,
  'and leaves its thread open'
);
select pg_temp.start_over('01900000-0000-7000-8000-000000000712');
select pg_temp.read_thread('01900000-0000-7000-8000-000000000713', pg_temp.today(1),
  '{"daysAgo": 0, "time": "00:00"}');
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000713') $$,
  '23514', null,
  'Done refuses a meal pinned to tomorrow'
);
select pg_temp.start_over('01900000-0000-7000-8000-000000000713');
select pg_temp.read_thread('01900000-0000-7000-8000-000000000714', null,
  '{"daysAgo": 7, "time": "23:59"}');
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000714') $$,
  '23514', null,
  'Done refuses an unpinned meal eaten 7 days ago'
);
select pg_temp.start_over('01900000-0000-7000-8000-000000000714');
select pg_temp.read_thread('01900000-0000-7000-8000-000000000715', null,
  '{"daysAgo": 6, "time": "12:00"}');
select results_eq(
  $$ select day from pg_temp.eaten('01900000-0000-7000-8000-000000000715') $$,
  $$ values (pg_temp.today(-6)) $$,
  'an unpinned meal eaten 6 days ago is logged'
);
-- Counted from now, not from when the thread was started.
select pg_temp.read_thread('01900000-0000-7000-8000-000000000716', null,
  '{"daysAgo": 5, "time": "12:00"}');
update public.log_threads set started_at = started_at - interval '2 days'
  where user_id = '77777777-7777-7777-7777-777777777777' and id = '01900000-0000-7000-8000-000000000716';
select throws_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000716') $$,
  '23514', null,
  'Done refuses a meal that fell out of the week while its thread was open'
);
select pg_temp.start_over('01900000-0000-7000-8000-000000000716');
-- A landed Done retried a week later: the day has left the week since.
create or replace function private.today(timezone text) returns date
  language sql stable set search_path = '' as $$ select (now() at time zone timezone)::date + 7 $$;
select lives_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-000000000701') $$,
  'a retry of a Done that landed still succeeds'
);

-- The pin is set when the thread is created, and never changes.
select pg_temp.act_as('77777777-7777-7777-7777-777777777777');
select public.send_log_message('01900000-0000-7000-8000-000000000721',
  '01900000-0000-7000-8000-000000000721', 'Soup', 'Europe/Athens', pg_temp.today(-1));
select public.send_log_message('01900000-0000-7000-8000-000000000721',
  '01900000-0000-7000-8000-000000000722', 'and bread', 'Europe/Athens', pg_temp.today(-5));
select results_eq(
  $$ select pinned_day from public.log_threads where state = 'open' $$,
  $$ values (pg_temp.today(-1)) $$,
  'words added with another day leave the pin as it was'
);
select throws_ok(
  $$ update public.log_threads set pinned_day = pg_temp.today() $$,
  '42501', null,
  'the owner cannot change the pin'
);
select is(
  (select pinned_day from public.log_threads where id = '01900000-0000-7000-8000-000000000715'), null,
  'words sent without a day start an unpinned thread'
);

-- Act as the second user.
select pg_temp.act_as('88888888-8888-8888-8888-888888888888');
select is(
  (select count(*) from public.log_threads where pinned_day is not null)::int, 0,
  'a second user sees none of the pinned threads'
);
select throws_ok(
  $$ insert into public.log_threads (id, user_id, timezone, pinned_day)
     values ('01900000-0000-7000-8000-000000000731', '77777777-7777-7777-7777-777777777777',
       'Europe/Athens', pg_temp.today()) $$,
  '42501', null,
  'a second user cannot start a pinned thread for the owner'
);
select throws_ok(
  $$ select private.today('Europe/Athens') $$,
  '42501', null,
  'clients cannot call the helper that says what day it is'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-000000000732',
       '01900000-0000-7000-8000-000000000732', 'Soup', 'Europe/Athens', pg_temp.today()) $$,
  'a second user pins a thread of their own'
);

-- Act as a signed-out visitor.
set local role anon;
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-000000000741',
       '01900000-0000-7000-8000-000000000741', 'Soup', 'Europe/Athens', current_date) $$,
  '42501', null,
  'a signed-out request cannot start a pinned thread'
);

select * from finish();
rollback;
