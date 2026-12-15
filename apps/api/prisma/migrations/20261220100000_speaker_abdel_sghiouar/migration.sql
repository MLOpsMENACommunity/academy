-- Data only: Abdel Sghiouar's speaker profile (Aya, 15 Dec 2026), from his LinkedIn.
-- Added only when no profile has this slug or name; an existing profile keeps its own text and
-- only blank fields are filled. Photo: apps/web/public/speakers/abdel-sghiouar.webp.
INSERT INTO "Instructor" ("id", "slug", "name", "nameAr", "titleEn", "titleAr", "bioEn", "bioAr", "photoUrl", "linkedinUrl", "createdAt", "updatedAt")
SELECT 'ins' || replace(gen_random_uuid()::text, '-', ''), 'abdel-sghiouar', 'Abdel Sghiouar', $q$عبد صغيور$q$,
  $q$Senior Cloud Developer Advocate at Google · KubeCon Co-Chair · CNCF Ambassador$q$,
  $q$مسؤول علاقات المطوّرين السحابية الأول في Google · الرئيس المشارك لمؤتمر KubeCon · سفير CNCF$q$,
  $q$Abdel is a Senior Cloud Developer Advocate at Google in Stockholm, focused on Kubernetes, GKE and service mesh, and co-hosts the Kubernetes Podcast from Google. He has been at Google for more than 13 years, including five years as a Strategic Cloud Engineer helping companies around the world run on Google Cloud, with a focus on containers, serverless and security. He is Co-Chair of KubeCon + CloudNativeCon (North America 2026, Europe 2027 and North America 2027), a CNCF Ambassador and a Kubestronaut. He co-founded the Cloud Native Community Group in Casablanca, mentored startups in the first Google for Startups Accelerator in MENA, and holds a master's degree in computer science from IGA in Morocco.$q$,
  $q$عبد مسؤول علاقات المطوّرين السحابية الأول في Google بمدينة ستوكهولم، يركّز على Kubernetes وGKE وService Mesh، ويقدّم بودكاست Kubernetes من Google. يعمل في Google منذ أكثر من 13 عامًا، منها خمس سنوات مهندسًا سحابيًا استراتيجيًا ساعد فيها شركات حول العالم على العمل على Google Cloud بتركيز على الحاويات والحوسبة بدون خوادم والأمان. وهو الرئيس المشارك لمؤتمر KubeCon + CloudNativeCon (أمريكا الشمالية 2026 وأوروبا 2027 وأمريكا الشمالية 2027)، وسفير لمؤسسة CNCF، وحاصل على لقب Kubestronaut. شارك في تأسيس مجتمع Cloud Native في الدار البيضاء، ووجّه الشركات الناشئة في أول دفعة من مسرّعة Google for Startups في الشرق الأوسط وشمال أفريقيا، وحاصل على ماجستير علوم الحاسب من IGA بالمغرب.$q$,
  '/speakers/abdel-sghiouar.webp', 'https://www.linkedin.com/in/sabdelfettah/', NOW(), NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM "Instructor" WHERE "slug" = 'abdel-sghiouar' OR 'abdel-sghiouar' = ANY("previousSlugs") OR lower("name") LIKE '%sghiouar%'
);

UPDATE "Instructor" SET
  "photoUrl" = COALESCE(NULLIF("photoUrl", ''), '/speakers/abdel-sghiouar.webp'),
  "linkedinUrl" = COALESCE(NULLIF("linkedinUrl", ''), 'https://www.linkedin.com/in/sabdelfettah/'),
  "updatedAt" = NOW()
WHERE lower("name") LIKE '%sghiouar%' AND ("photoUrl" IS NULL OR "photoUrl" = '' OR "linkedinUrl" IS NULL OR "linkedinUrl" = '');
