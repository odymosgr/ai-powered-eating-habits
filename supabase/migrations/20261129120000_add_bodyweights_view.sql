-- A day's bodyweight: the weight of its latest confirmed attempt (GLOSSARY.md).
-- Days whose latest confirmed attempt clears them have none, so they're left out.
CREATE VIEW "public"."bodyweights"
  WITH (security_invoker = true) AS
SELECT user_id, day, weight_kg
FROM (
  SELECT DISTINCT ON (user_id, day) user_id, day, weight_kg
  FROM public.bodyweight_entry_attempts
  WHERE confirmed
  ORDER BY user_id, day, saved_at DESC, id DESC
) AS latest
WHERE weight_kg IS NOT NULL;

REVOKE ALL ON TABLE "public"."bodyweights" FROM "anon";

REVOKE ALL ON TABLE "public"."bodyweights" FROM "authenticated";

GRANT SELECT ON TABLE "public"."bodyweights" TO "authenticated";
