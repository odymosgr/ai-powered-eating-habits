-- The meal events every screen and total reads. For now that's all of them;
-- removed ones will be left out here once meals can be removed (spec #38).
-- day and eaten_time are the calendar day and clock time where the meal was
-- eaten, derived from eaten_at and timezone, never stored (plan §9.2).
CREATE VIEW "public"."visible_meal_events"
  WITH (security_invoker = true) AS
SELECT user_id, id, thread_id, name, occasion, eaten_at, timezone, part_of_day, logged_at, comment,
  (eaten_at AT TIME ZONE timezone)::date AS day,
  (eaten_at AT TIME ZONE timezone)::time AS eaten_time
FROM public.meal_events;

REVOKE ALL ON TABLE "public"."visible_meal_events" FROM "anon", "authenticated", "service_role";

GRANT SELECT ON TABLE "public"."visible_meal_events" TO "authenticated";
