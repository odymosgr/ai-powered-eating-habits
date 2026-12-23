begin;
select plan(11);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local');

-- Done refuses meals outside the week to log, so the test, whose dates are
-- fixed, sets the day it is.
create or replace function private.today(timezone text) returns date
  language sql stable set search_path = '' as $$ select '2026-12-07'::date $$;

-- An open Athens thread of the owner's, started at 21:00 on 7 December, whose
-- active parse reads "some eggs and rice earlier": eggs and a serving of rice,
-- eaten at a time it asks about, and a question of each kind.
create function pg_temp.asked_thread(thread uuid)
  returns void
  language sql
as $$
  insert into public.log_threads (id, user_id, timezone, started_at)
    values (thread, '11111111-1111-1111-1111-111111111111', 'Europe/Athens', '2026-12-07 21:00+02');
  insert into public.log_messages (id, user_id, thread_id, text, sent_at)
    values (thread, '11111111-1111-1111-1111-111111111111', thread, 'Some eggs and rice earlier', '2026-12-07 21:00+02');
  -- Read: set after the message, which may mark its thread pending.
  update public.log_threads set parse_status = 'parsed' where id = thread;
  insert into public.thread_parses
      (id, user_id, thread_id, message_id, outcome, output, prompt_version, model, is_active)
    values (thread, '11111111-1111-1111-1111-111111111111', thread, thread, 'parsed',
      jsonb_build_object(
        'mealName', 'Eggs and rice',
        'occasion', 'meal',
        'eatenAt', jsonb_build_object('label', 'Earlier today', 'status', 'inferred',
          'daysAgo', 0, 'time', null, 'partOfDay', null),
        'items', jsonb_build_array(
          jsonb_build_object('key', 'eggs', 'parentKey', null, 'name', 'Eggs',
            'label', 'Eggs', 'status', 'stated',
            'amount', jsonb_build_object('quantity', 2, 'unit', 'egg', 'portion', null),
            'nutrition', jsonb_build_object('kcal', 70, 'proteinG', 6, 'carbsG', 0.5, 'fatG', 5)),
          jsonb_build_object('key', 'rice', 'parentKey', null, 'name', 'Rice',
            'label', 'Rice', 'status', 'stated',
            'amount', jsonb_build_object('quantity', 1, 'unit', 'serving', 'portion', 'normal'),
            'nutrition', jsonb_build_object('kcal', 200, 'proteinG', 4, 'carbsG', 45, 'fatG', 0.5))),
        'context', '[]'::jsonb,
        'questions', jsonb_build_array(
          jsonb_build_object('key', 'how-many-eggs', 'text', 'How many eggs?',
            'itemKey', 'eggs', 'sets', 'quantity', 'answers', jsonb_build_array('1', '2', '3', '4')),
          jsonb_build_object('key', 'how-much-rice', 'text', 'How much rice?',
            'itemKey', 'rice', 'sets', 'portion', 'answers', jsonb_build_array('small', 'normal', 'large')),
          jsonb_build_object('key', 'when', 'text', 'When did you eat this?',
            'itemKey', null, 'sets', 'partOfDay',
            'answers', jsonb_build_array('now', 'morning', 'lunchtime', 'afternoon', 'evening')),
          jsonb_build_object('key', 'where', 'text', 'Where did you eat?',
            'itemKey', null, 'sets', 'place', 'answers', jsonb_build_array('home', 'work')))),
      'v1', 'claude-haiku-5-5', true);
$$;

-- The owner's answer, or skip when value is null, against the thread's parse.
create function pg_temp.choose(thread uuid, choice uuid, question text, value text)
  returns void
  language sql
as $$
  insert into public.thread_choices (id, user_id, thread_id, parse_id, kind, target_key, value)
    values (choice, '11111111-1111-1111-1111-111111111111', thread, thread,
      case when value is null then 'skip' else 'answer' end, question, value);
$$;

-- Done for the owner, as the phone calls it. The meal event takes the thread's ID.
create function pg_temp.done(thread uuid)
  returns void
  language plpgsql
as $$
begin
  set local role authenticated;
  set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';
  perform public.finish_log_thread(thread, thread);
  reset role;
end;
$$;

-- Answered: 3 eggs, a large serving of rice.
select pg_temp.asked_thread('01900000-0000-7000-8000-0000000000a1');
select pg_temp.choose('01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000c1', 'how-many-eggs', '3');
select pg_temp.choose('01900000-0000-7000-8000-0000000000a1', '01900000-0000-7000-8000-0000000000c2', 'how-much-rice', 'large');

select lives_ok(
  $$ select pg_temp.done('01900000-0000-7000-8000-0000000000a1') $$,
  'Done finishes a thread with answers'
);
select results_eq(
  $$ select key, quantity, portion from public.meal_items
     where meal_event_id = '01900000-0000-7000-8000-0000000000a1' order by key $$,
  $$ values ('eggs', 3::numeric, null::text), ('rice', 1::numeric, 'large') $$,
  'Done applies quantity and portion answers to their items'
);

-- Eggs answered, then skipped; rice answered off its list; a question the
-- parse doesn't ask answered.
select pg_temp.asked_thread('01900000-0000-7000-8000-0000000000a2');
select pg_temp.choose('01900000-0000-7000-8000-0000000000a2', '01900000-0000-7000-8000-0000000000c3', 'how-many-eggs', '3');
select pg_temp.choose('01900000-0000-7000-8000-0000000000a2', '01900000-0000-7000-8000-0000000000c4', 'how-many-eggs', null);
select pg_temp.choose('01900000-0000-7000-8000-0000000000a2', '01900000-0000-7000-8000-0000000000c5', 'how-much-rice', 'xl');
select pg_temp.choose('01900000-0000-7000-8000-0000000000a2', '01900000-0000-7000-8000-0000000000c6', 'eggs-count', '4');
select pg_temp.done('01900000-0000-7000-8000-0000000000a2');

select results_eq(
  $$ select key, quantity, portion from public.meal_items
     where meal_event_id = '01900000-0000-7000-8000-0000000000a2' order by key $$,
  $$ values ('eggs', 2::numeric, null::text), ('rice', 1::numeric, 'normal') $$,
  'Done ignores skipped answers, and answers the parse didn''t offer'
);

-- When eaten: a part of the day answered is the middle of its band; "now"
-- and a skip are the log time (spec #10, When eaten).
create function pg_temp.eaten_when(thread uuid, answer text)
  returns table (eaten_at timestamptz, part_of_day text)
  language plpgsql
as $$
begin
  perform pg_temp.asked_thread(thread);
  perform pg_temp.choose(thread, thread, 'when', answer);
  perform pg_temp.done(thread);
  return query select e.eaten_at, e.part_of_day from public.meal_events e where e.id = thread;
end;
$$;

select results_eq(
  $$ select * from pg_temp.eaten_when('01900000-0000-7000-8000-0000000000b1', 'lunchtime') $$,
  $$ values ('2026-12-07 13:00+02'::timestamptz, 'lunchtime') $$,
  'Done eats at the middle of the part of the day answered'
);
select results_eq(
  $$ select * from pg_temp.eaten_when('01900000-0000-7000-8000-0000000000b2', 'now') $$,
  $$ values ('2026-12-07 21:00+02'::timestamptz, null::text) $$,
  'Done eats at the log time when the answer is now'
);
select results_eq(
  $$ select * from pg_temp.eaten_when('01900000-0000-7000-8000-0000000000b3', null) $$,
  $$ values ('2026-12-07 21:00+02'::timestamptz, null::text) $$,
  'Done eats at the log time when the time question is skipped'
);

-- The day question, for words that point more than a week back: its answer is
-- a days-ago counted from the day the log was started, whenever it's picked.
create function pg_temp.eaten_day(thread uuid, answer text, days_ago integer)
  returns timestamptz
  language plpgsql
as $$
begin
  perform pg_temp.asked_thread(thread);
  update public.thread_parses set output = output || jsonb_build_object(
      'eatenAt', jsonb_build_object('label', 'At 21:00', 'status', 'inferred',
        'daysAgo', days_ago, 'time', '21:00', 'partOfDay', null),
      'questions', jsonb_build_array(jsonb_build_object('key', 'eaten-at-day', 'text', 'When did you eat it?',
        'itemKey', null, 'sets', 'day', 'answers', jsonb_build_array('0', '1', '2', '3', '4', '5', '6'))))
    where user_id = '11111111-1111-1111-1111-111111111111' and id = thread;
  if answer is not null then
    perform pg_temp.choose(thread, thread, 'eaten-at-day', answer);
  end if;
  perform pg_temp.done(thread);
  return (select e.eaten_at from public.meal_events e
    where e.user_id = '11111111-1111-1111-1111-111111111111' and e.id = thread);
end;
$$;

select is(
  pg_temp.eaten_day('01900000-0000-7000-8000-0000000000d1', '3', 10), '2026-12-04 21:00+02'::timestamptz,
  'Done applies a day answer as the meal''s days-ago'
);
select throws_ok(
  $$ select pg_temp.eaten_day('01900000-0000-7000-8000-0000000000d2', null, 10) $$,
  '23514', null,
  'Done refuses a meal more than a week back whose day wasn''t answered'
);

-- Midnight passes with the log still open: it's the 8th.
create or replace function private.today(timezone text) returns date
  language sql stable set search_path = '' as $$ select '2026-12-08'::date $$;
select is(
  pg_temp.eaten_day('01900000-0000-7000-8000-0000000000d3', '0', 10), '2026-12-07 21:00+02'::timestamptz,
  'after midnight, a day answer still counts from the day the log was started'
);
select is(
  pg_temp.eaten_day('01900000-0000-7000-8000-0000000000d4', '5', 10), '2026-12-02 21:00+02'::timestamptz,
  'the oldest day still in the week is logged'
);
select throws_ok(
  $$ select pg_temp.eaten_day('01900000-0000-7000-8000-0000000000d5', '6', 10) $$,
  '23514', null,
  'Done refuses a day answer that has left the week since the log was started'
);

select * from finish();
rollback;
