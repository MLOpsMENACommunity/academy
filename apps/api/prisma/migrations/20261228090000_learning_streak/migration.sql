-- Learning streak milestone badges (FEATURES.md 8.2). The streak itself is derived from existing
-- learning records, so no table is added. Re-running is harmless.
INSERT INTO "Badge" ("id", "code", "nameEn", "nameAr", "descriptionEn", "descriptionAr", "icon", "kind") VALUES
  ('badge_streak_7', 'streak-7', '7-day streak', 'سلسلة ٧ أيام', 'Learned something 7 days in a row.', 'تعلّمت شيئًا ٧ أيام متتالية.', '🔥', 'AUTO'),
  ('badge_streak_30', 'streak-30', '30-day streak', 'سلسلة ٣٠ يومًا', 'Learned something 30 days in a row.', 'تعلّمت شيئًا ٣٠ يومًا متتاليًا.', '⚡', 'AUTO'),
  ('badge_streak_100', 'streak-100', '100-day streak', 'سلسلة ١٠٠ يوم', 'Learned something 100 days in a row.', 'تعلّمت شيئًا ١٠٠ يوم متتالية.', '🌟', 'AUTO')
ON CONFLICT ("code") DO NOTHING;
