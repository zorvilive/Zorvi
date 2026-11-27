'use strict';
// Identity-based return rates on completed Los Angeles calendar periods.
// Converted guest days are already transferred to member activity by the
// signup transaction; exclude converted guests to avoid counting twice.
const retentionSql=`WITH bounds AS (
  SELECT (now() AT TIME ZONE 'America/Los_Angeles')::date AS today
), visits AS (
  SELECT 'm:'||a.user_id::text AS identity,a.day
  FROM zorvi_user_activity_pacific_daily a CROSS JOIN bounds b
  WHERE a.day>=b.today-14 AND a.day<b.today
  UNION ALL
  SELECT 'g:'||d.guest_id,d.day
  FROM zorvi_guest_pacific_daily d JOIN zorvi_guests g ON g.id=d.guest_id CROSS JOIN bounds b
  WHERE g.converted_user_id IS NULL AND d.day>=b.today-14 AND d.day<b.today
), flags AS (
  SELECT identity,
    bool_or(day=b.today-2) AS previous_day,
    bool_or(day=b.today-1) AS recent_day,
    bool_or(day<b.today-7) AS previous_week,
    bool_or(day>=b.today-7) AS recent_week
  FROM visits CROSS JOIN bounds b GROUP BY identity
)
SELECT COUNT(*) FILTER (WHERE previous_day)::integer AS day_base,
  COUNT(*) FILTER (WHERE previous_day AND recent_day)::integer AS day_returned,
  COUNT(*) FILTER (WHERE previous_week)::integer AS week_base,
  COUNT(*) FILTER (WHERE previous_week AND recent_week)::integer AS week_returned,
  COUNT(*) FILTER (WHERE recent_week)::integer AS week_active
FROM flags`;
module.exports={retentionSql};
