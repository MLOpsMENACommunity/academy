-- Data only: Basem Abusaif's consultation hours (Aya, 15 Dec 2026), Cairo time.
-- Saturday and Sunday 6-10 PM; Monday to Friday 9-11 PM. Does nothing where he has no profile.
UPDATE "ConsultantProfile" SET
  "timezone" = 'Africa/Cairo',
  "availability" = '[{"weekday":6,"start":"18:00","end":"22:00"},{"weekday":0,"start":"18:00","end":"22:00"},{"weekday":1,"start":"21:00","end":"23:00"},{"weekday":2,"start":"21:00","end":"23:00"},{"weekday":3,"start":"21:00","end":"23:00"},{"weekday":4,"start":"21:00","end":"23:00"},{"weekday":5,"start":"21:00","end":"23:00"}]'::jsonb,
  "updatedAt" = NOW()
WHERE "instructorId" = (SELECT "id" FROM "Instructor" WHERE "slug" = 'basem-abusaif' LIMIT 1);
