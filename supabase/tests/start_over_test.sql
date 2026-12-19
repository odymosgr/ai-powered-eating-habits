begin;
select plan(9);

insert into auth.users (id, email) values
  ('33333333-3333-3333-3333-333333333333', 'starter@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'stranger@test.local');

-- Act as the owner, with an open thread.
set local role authenticated;
set local request.jwt.claims to '{"sub": "33333333-3333-3333-3333-333333333333"}';
select public.send_log_message('01900000-0000-7000-8000-0000000003a1',
  '01900000-0000-7000-8000-000000000301', 'Pasta', 'Europe/Athens');

-- A stranger can't abandon it.
set local request.jwt.claims to '{"sub": "44444444-4444-4444-4444-444444444444"}';
select lives_ok(
  $$ select public.abandon_log_thread('01900000-0000-7000-8000-0000000003a1') $$,
  'a stranger''s Start over runs'
);
set local request.jwt.claims to '{"sub": "33333333-3333-3333-3333-333333333333"}';
select results_eq(
  $$ select state from public.log_threads where id = '01900000-0000-7000-8000-0000000003a1' $$,
  $$ values ('open') $$,
  'but leaves the owner''s thread open'
);

select lives_ok(
  $$ select public.abandon_log_thread('01900000-0000-7000-8000-0000000003a1') $$,
  'the owner starts over'
);
select results_eq(
  $$ select state, abandoned_at is not null from public.log_threads $$,
  $$ values ('abandoned', true) $$,
  'the thread is kept, abandoned, with when'
);
select lives_ok(
  $$ select public.abandon_log_thread('01900000-0000-7000-8000-0000000003a1') $$,
  'a retried Start over is harmless'
);
select throws_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000003a1',
       '01900000-0000-7000-8000-000000000302', 'and wine', 'Europe/Athens') $$,
  '23514', null,
  'words cannot join an abandoned thread'
);
select lives_ok(
  $$ select public.send_log_message('01900000-0000-7000-8000-0000000003a2',
       '01900000-0000-7000-8000-000000000303', 'Soup', 'Europe/Athens') $$,
  'a new thread starts beside the abandoned one'
);
select throws_ok(
  $$ select public.finish_log_thread('01900000-0000-7000-8000-0000000003a1',
       '01900000-0000-7000-8000-0000000003e1') $$,
  null, null,
  'Done refuses an abandoned thread'
);

-- Signed out.
set local role anon;
select throws_ok(
  $$ select public.abandon_log_thread('01900000-0000-7000-8000-0000000003a2') $$,
  '42501', null,
  'signed out, Start over is refused'
);

select * from finish();
rollback;
