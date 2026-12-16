begin;
select plan(28);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'other@test.local');

-- A finished thread of the owner's, inserted before switching role: clients can't set the state.
insert into public.log_threads (id, user_id, timezone, state, done_at) values
  ('01900000-0000-7000-8000-0000000000a9', '11111111-1111-1111-1111-111111111111', 'Europe/Athens', 'done', now());

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000001', 'Two eggs and toast', 'Europe/Athens') $$,
  'the owner sends words, starting a thread'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000001', 'Two eggs and toast', 'Europe/Athens') $$,
  'a retried send with the same IDs counts as saved'
);
select results_eq(
  $$ select state, timezone from public.log_threads where state = 'open' $$,
  $$ values ('open', 'Europe/Athens') $$,
  'the owner sees one open thread'
);
select results_eq(
  $$ select text from public.log_messages $$,
  $$ values ('Two eggs and toast') $$,
  'the owner sees the words once'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000002', 'and coffee', 'Europe/Athens') $$,
  'the owner adds words to the open thread'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a2',
       '01900000-0000-7000-8000-000000000003', 'Pasta', 'Europe/Athens') $$,
  '23505', null,
  'a second open thread is refused'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000004', '', 'Europe/Athens') $$,
  '23514', null,
  'empty words are refused'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000005', repeat('a', 501), 'Europe/Athens') $$,
  '23514', null,
  'words over 500 characters are refused'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000006', repeat('a', 500), 'Europe/Athens') $$,
  '500 characters are allowed'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1', m.id, 'more', 'Europe/Athens')
     from (values ('01900000-0000-7000-8000-000000000007'::uuid),
                  ('01900000-0000-7000-8000-000000000008'::uuid),
                  ('01900000-0000-7000-8000-000000000009'::uuid)) as m (id) $$,
  'the owner fills the thread to 6 messages'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000010', 'a 7th', 'Europe/Athens') $$,
  '23514', null,
  'a 7th message in a thread is refused'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a1',
       '01900000-0000-7000-8000-000000000009', 'more', 'Europe/Athens') $$,
  'a retry of the 6th message still counts as saved'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000a9',
       '01900000-0000-7000-8000-000000000012', 'late words', 'Europe/Athens') $$,
  '23514', null,
  'words cannot join a finished thread'
);
select throws_ok(
  $$ insert into public.log_threads (id, timezone, state)
     values ('01900000-0000-7000-8000-0000000000a3', 'Europe/Athens', 'done') $$,
  '42501', null,
  'the state is not the client''s to set'
);
select throws_ok(
  $$ update public.log_threads set timezone = 'UTC' $$,
  '42501', null,
  'the owner cannot update a thread'
);
select throws_ok(
  $$ delete from public.log_messages $$,
  '42501', null,
  'the owner cannot delete a message'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "22222222-2222-2222-2222-222222222222"}';

select is(
  (select count(*) from public.log_threads)::int, 0,
  'a second user sees none of the threads'
);
select is(
  (select count(*) from public.log_messages)::int, 0,
  'a second user sees none of the messages'
);
select throws_ok(
  $$ insert into public.log_messages (id, thread_id, text)
     values ('01900000-0000-7000-8000-000000000011', '01900000-0000-7000-8000-0000000000a1', 'mine now') $$,
  '23503', null,
  'a second user cannot add words to the owner''s thread'
);
select throws_ok(
  $$ insert into public.log_threads (id, user_id, timezone)
     values ('01900000-0000-7000-8000-0000000000a4', '11111111-1111-1111-1111-111111111111', 'UTC') $$,
  '42501', null,
  'a second user cannot start a thread for the owner'
);
select throws_ok(
  $$ delete from public.log_threads $$,
  '42501', null,
  'a second user cannot delete threads'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000b1',
       '01900000-0000-7000-8000-000000000021', 'Soup', 'Mars/Olympus') $$,
  '23514', null,
  'an unknown timezone is refused'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000b1',
       '01900000-0000-7000-8000-000000000021', 'Soup', 'Europe/Athens') $$,
  'a second user has an open thread of their own'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.log_threads $$,
  '42501', 'permission denied for table log_threads',
  'a signed-out request cannot read threads'
);
select throws_ok(
  $$ select * from public.log_messages $$,
  '42501', 'permission denied for table log_messages',
  'a signed-out request cannot read messages'
);
select throws_ok(
  $$ insert into public.log_threads (id, timezone)
     values ('01900000-0000-7000-8000-0000000000c2', 'Europe/Athens') $$,
  '42501', null,
  'a signed-out request cannot start a thread'
);
select throws_ok(
  $$ insert into public.log_messages (id, thread_id, text)
     values ('01900000-0000-7000-8000-000000000032', '01900000-0000-7000-8000-0000000000a1', 'Soup') $$,
  '42501', null,
  'a signed-out request cannot add words'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000000c1',
       '01900000-0000-7000-8000-000000000031', 'Soup', 'Europe/Athens') $$,
  '42501', null,
  'a signed-out request cannot send words'
);

select * from finish();
rollback;
