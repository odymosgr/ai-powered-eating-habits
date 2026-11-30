begin;
select plan(5);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'other@test.local');

-- Inserted before switching role, so saved_at can be set: within one
-- transaction now() never moves. Lower IDs are saved later, so the view
-- must order by saved_at, not ID.
insert into public.bodyweight_entry_attempts
  (id, user_id, day, weight_kg, confirmed, saved_at, timezone) values
  ('01900000-0000-7000-8000-000000000009', '11111111-1111-1111-1111-111111111111',
   '2026-11-26', 80, true, '2026-11-26 07:00+00', 'Europe/Athens'),
  ('01900000-0000-7000-8000-000000000008', '11111111-1111-1111-1111-111111111111',
   '2026-11-26', 81, true, '2026-11-26 08:00+00', 'Europe/Athens'),
  ('01900000-0000-7000-8000-000000000007', '11111111-1111-1111-1111-111111111111',
   '2026-11-26', 95, false, '2026-11-26 09:00+00', 'Europe/Athens'),
  ('01900000-0000-7000-8000-000000000006', '11111111-1111-1111-1111-111111111111',
   '2026-11-27', 80, true, '2026-11-27 07:00+00', 'Europe/Athens'),
  ('01900000-0000-7000-8000-000000000005', '11111111-1111-1111-1111-111111111111',
   '2026-11-27', null, true, '2026-11-27 08:00+00', 'Europe/Athens');

-- Act as the owner.
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-1111-1111-111111111111"}';

select results_eq(
  $$ select weight_kg from public.bodyweights where day = '2026-11-26' $$,
  $$ values (81::numeric) $$,
  'the owner sees the latest confirmed weight, which a later declined attempt does not change'
);
select is_empty(
  $$ select * from public.bodyweights where day = '2026-11-27' $$,
  'a day whose latest confirmed attempt clears it is absent'
);
select results_eq(
  $$ select user_id from public.bodyweights $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid) $$,
  'the owner sees one bodyweight, their own'
);

-- Act as the second user.
set local request.jwt.claims to '{"sub": "22222222-2222-2222-2222-222222222222"}';

select is_empty(
  $$ select * from public.bodyweights $$,
  'a second user sees none of them'
);

-- Act as a signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.bodyweights $$,
  '42501',
  'permission denied for view bodyweights',
  'a signed-out request is refused'
);

select * from finish();
rollback;
