-- Consultation promo codes (per expert, or for every expert) and the time a student picks
-- before paying (held while the payment is reviewed).

-- CreateTable
CREATE TABLE "ConsultationCoupon" (
    "id" TEXT NOT NULL,
    "consultantId" TEXT,
    "code" TEXT NOT NULL,
    "discountType" "CouponDiscountType" NOT NULL,
    "value" INTEGER NOT NULL,
    "maxUses" INTEGER,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConsultationCoupon_code_key" ON "ConsultationCoupon"("code");
CREATE INDEX "ConsultationCoupon_consultantId_idx" ON "ConsultationCoupon"("consultantId");

-- AddForeignKey
ALTER TABLE "ConsultationCoupon" ADD CONSTRAINT "ConsultationCoupon_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "ConsultantProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ConsultationCoupon" ADD CONSTRAINT "ConsultationCoupon_value_check" CHECK ("value" >= 1 AND ("discountType" <> 'PERCENT' OR "value" <= 99));

-- AlterTable
ALTER TABLE "ConsultationBooking" ADD COLUMN "requestedStartsAt" TIMESTAMP(3),
ADD COLUMN "requestedEndsAt" TIMESTAMP(3),
ADD COLUMN "couponId" TEXT,
ADD COLUMN "couponCode" TEXT,
ADD COLUMN "discountEgp" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "ConsultationBooking_couponId_idx" ON "ConsultationBooking"("couponId");
-- Held times are looked up per expert while payments are under review.
CREATE INDEX "ConsultationBooking_consultantId_requestedStartsAt_idx" ON "ConsultationBooking"("consultantId", "requestedStartsAt");

ALTER TABLE "ConsultationBooking" ADD CONSTRAINT "ConsultationBooking_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "ConsultationCoupon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ConsultationBooking" ADD CONSTRAINT "ConsultationBooking_requested_check" CHECK ("requestedStartsAt" IS NULL OR "requestedEndsAt" > "requestedStartsAt");

-- The consultations page: an order set by admins, and what each expert can help with.
ALTER TABLE "ConsultantProfile" ADD COLUMN "listOrder" INTEGER,
ADD COLUMN "helpsWithEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "helpsWithAr" TEXT NOT NULL DEFAULT '',
ADD COLUMN "experienceEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "experienceAr" TEXT NOT NULL DEFAULT '',
ADD COLUMN "educationEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "educationAr" TEXT NOT NULL DEFAULT '';

-- Data: the order Aya asked for on 19 Dec 2026 (Sameh, Aya, Hossam; Omar Salah, Radwa, Basem;
-- then Mohamed Samy and Ahmed Abdelaal behind "See more"). Only fills an order nobody set.
UPDATE "ConsultantProfile" c SET "listOrder" = o.n
FROM (VALUES ('eng-sameh-amin', 1), ('aya-nasser-salama', 2), ('hossam-mohsen', 3), ('omar-salah', 4), ('radwa-khattab', 5), ('basem-abusaif', 6), ('mohamed-samy', 7), ('ahmed-abdelaal', 8)) AS o(slug, n),
     "Instructor" i
WHERE c."instructorId" = i."id" AND (i."slug" = o.slug OR o.slug = ANY(i."previousSlugs")) AND c."listOrder" IS NULL;

-- Data: each listed expert's experience, education and "can help with", drawn from their speaker
-- bios (from LinkedIn); experts and admins edit them. Each field is filled only while it is blank.
UPDATE "ConsultantProfile" c SET
  "experienceEn" = CASE WHEN c."experienceEn" = '' THEN d.xe ELSE c."experienceEn" END,
  "experienceAr" = CASE WHEN c."experienceAr" = '' THEN d.xa ELSE c."experienceAr" END,
  "educationEn" = CASE WHEN c."educationEn" = '' THEN d.ee ELSE c."educationEn" END,
  "educationAr" = CASE WHEN c."educationAr" = '' THEN d.ea ELSE c."educationAr" END,
  "helpsWithEn" = CASE WHEN c."helpsWithEn" = '' THEN d.he ELSE c."helpsWithEn" END,
  "helpsWithAr" = CASE WHEN c."helpsWithAr" = '' THEN d.ha ELSE c."helpsWithAr" END
FROM (VALUES
  ('eng-sameh-amin',
   'Head of Artificial Intelligence, Unifonic' || chr(10) || 'Building an AI startup inside Unifonic' || chr(10) || '15+ years leading AI, MLOps and ML teams',
   'رئيس قسم الذكاء الاصطناعي في Unifonic' || chr(10) || 'يبني شركة ناشئة للذكاء الاصطناعي داخل Unifonic' || chr(10) || 'أكثر من 15 عامًا في قيادة فرق الذكاء الاصطناعي وMLOps',
   '',
   '',
   'AI strategy and building an AI department' || chr(10) || 'Leading and hiring AI and ML teams' || chr(10) || 'LLMs, RAG and agentic AI products for business' || chr(10) || 'Moving from engineer to AI leader',
   'استراتيجية الذكاء الاصطناعي وبناء قسم AI' || chr(10) || 'قيادة فرق الذكاء الاصطناعي وتوظيفها' || chr(10) || 'منتجات LLMs وRAG والوكلاء الذكية للشركات' || chr(10) || 'الانتقال من مهندس إلى قائد في الذكاء الاصطناعي'),
  ('aya-nasser-salama',
   'Senior MLOps & LLMOps Engineer, Unifonic' || chr(10) || 'Instructor, Production ML Engineering, ITI' || chr(10) || 'Built Valeo''s first production RAG system' || chr(10) || 'Founder, MLOps MENA Community',
   'مهندسة MLOps وLLMOps أولى في Unifonic' || chr(10) || 'مدرّبة مادة Production ML Engineering في ITI' || chr(10) || 'بنت أول نظام RAG في الإنتاج في Valeo' || chr(10) || 'مؤسسة مجتمع MLOps MENA',
   '',
   '',
   'MLOps and ML automation pipelines' || chr(10) || 'Computer vision in production' || chr(10) || 'Deploying ML models and LLMs, on-premises and on the cloud' || chr(10) || 'Serving large models on Kubernetes' || chr(10) || 'LLM evaluation and observability' || chr(10) || 'Starting a career in MLOps',
   'MLOps وأتمتة خطوط تعلّم الآلة' || chr(10) || 'الرؤية الحاسوبية في الإنتاج' || chr(10) || 'نشر نماذج تعلّم الآلة والـ LLMs على سيرفرات الشركة وعلى السحابة' || chr(10) || 'تشغيل النماذج الكبيرة على Kubernetes' || chr(10) || 'تقييم ومراقبة الـ LLMs' || chr(10) || 'بداية مسارك في MLOps'),
  ('hossam-mohsen',
   'Senior Backend Engineer, TestaViva (Copenhagen, remote)' || chr(10) || 'Senior Software Engineer, Kodepedia' || chr(10) || 'Payments and wallet microservices, Cassbana' || chr(10) || '8 years building APIs and microservices',
   'مهندس Backend أول في TestaViva (كوبنهاجن، عن بُعد)' || chr(10) || 'مهندس برمجيات أول في Kodepedia' || chr(10) || 'خدمات الدفع والمحفظة في Cassbana' || chr(10) || '8 سنوات في بناء الـ APIs والـ Microservices',
   'Master''s in Computer Software Engineering, Helwan University',
   'ماجستير هندسة البرمجيات، جامعة حلوان',
   'Backend architecture: APIs and microservices' || chr(10) || 'Payments, billing and wallet systems' || chr(10) || 'Integrating AI with your CRM or ERP' || chr(10) || 'Getting remote senior backend roles',
   'معمارية الـ Backend: الـ APIs والـ Microservices' || chr(10) || 'أنظمة الدفع والفواتير والمحافظ' || chr(10) || 'ربط الذكاء الاصطناعي بأنظمة CRM وERP' || chr(10) || 'الوصول لوظائف Backend أول عن بُعد'),
  ('omar-salah',
   'Senior AI Software Engineer, UST (Canada)' || chr(10) || 'Led real-time voice AI, Ford Motor Company' || chr(10) || 'Taught at Ontario Tech and Assiut universities',
   'مهندس برمجيات ذكاء اصطناعي أول في UST (كندا)' || chr(10) || 'قاد الذكاء الاصطناعي الصوتي في Ford' || chr(10) || 'درّس في جامعتي Ontario Tech وأسيوط',
   'M.A.Sc. Software Engineering (AI), Ontario Tech University',
   'ماجستير العلوم التطبيقية في هندسة البرمجيات (AI)، جامعة Ontario Tech',
   'Voice AI agents (speech-to-text, text-to-speech, LiveKit)' || chr(10) || 'Multi-agent systems with LangGraph, MCP and A2A' || chr(10) || 'Fine-tuning LLMs on your own data' || chr(10) || 'AI in healthcare' || chr(10) || 'Moving into AI engineering in Canada',
   'وكلاء الذكاء الاصطناعي الصوتيون (STT وTTS وLiveKit)' || chr(10) || 'أنظمة متعددة الوكلاء بـ LangGraph وMCP وA2A' || chr(10) || 'ضبط الـ LLMs على بياناتك (Fine-tuning)' || chr(10) || 'الذكاء الاصطناعي في الرعاية الصحية' || chr(10) || 'الانتقال لهندسة الذكاء الاصطناعي في كندا'),
  ('radwa-khattab',
   'Senior AI Platform Engineer, Azure AI platforms for European clients' || chr(10) || 'Ex-Microsoft: agentic Microsoft Shopping with Copilot' || chr(10) || 'Taught at Cairo University, Nile University and Udacity',
   'مهندسة منصات ذكاء اصطناعي أولى لعملاء أوروبيين على Azure' || chr(10) || 'عملت في Microsoft على منصة Microsoft Shopping مع Copilot' || chr(10) || 'درّست في جامعة القاهرة وجامعة النيل وUdacity',
   'M.Sc. and BEng in Computer Engineering, Cairo University',
   'ماجستير وبكالوريوس هندسة الحاسبات، جامعة القاهرة',
   'Production AI agents and multi-agent systems' || chr(10) || 'RAG, guardrails and PII protection' || chr(10) || 'AI platforms on Azure and Azure OpenAI' || chr(10) || 'MLOps, Docker and CI/CD for AI' || chr(10) || 'Career coaching in AI engineering',
   'وكلاء الذكاء الاصطناعي والأنظمة متعددة الوكلاء في الإنتاج' || chr(10) || 'RAG والحماية (Guardrails) وحماية البيانات الشخصية' || chr(10) || 'منصات الذكاء الاصطناعي على Azure وAzure OpenAI' || chr(10) || 'MLOps وDocker وCI/CD للذكاء الاصطناعي' || chr(10) || 'توجيه مهني في هندسة الذكاء الاصطناعي'),
  ('basem-abusaif',
   'Senior Data Scientist & AI Engineer, Prinkipia (Germany)' || chr(10) || 'Led 3D perception, Wakeb Data' || chr(10) || 'Generative models for LiDAR simulation, Valeo',
   'عالم بيانات ومهندس ذكاء اصطناعي أول في Prinkipia (ألمانيا)' || chr(10) || 'قاد الإدراك ثلاثي الأبعاد في Wakeb Data' || chr(10) || 'نماذج توليدية لمحاكاة LiDAR في Valeo',
   'M.Sc. Informatics (Generative AI), Nile University, in progress' || chr(10) || 'B.Sc. Electronics and Communications, Cairo University',
   'ماجستير المعلوماتية (الذكاء الاصطناعي التوليدي)، جامعة النيل، قيد الدراسة' || chr(10) || 'بكالوريوس الإلكترونيات والاتصالات، جامعة القاهرة',
   'Computer vision and 3D perception' || chr(10) || 'Generative AI: diffusion, GANs, LLM fine-tuning' || chr(10) || 'Multi-agent systems with LangChain and LangGraph' || chr(10) || 'Production ML on GCP Vertex AI and AWS' || chr(10) || 'Working with European companies',
   'الرؤية الحاسوبية والإدراك ثلاثي الأبعاد' || chr(10) || 'الذكاء الاصطناعي التوليدي: Diffusion وGANs وضبط الـ LLMs' || chr(10) || 'أنظمة متعددة الوكلاء بـ LangChain وLangGraph' || chr(10) || 'تعلّم الآلة في الإنتاج على GCP Vertex AI وAWS' || chr(10) || 'العمل مع شركات أوروبية'),
  ('mohamed-samy',
   'AI Engineer & Data Scientist' || chr(10) || 'Production AI systems, from data to deployment and monitoring',
   'مهندس ذكاء اصطناعي وعالم بيانات' || chr(10) || 'أنظمة ذكاء اصطناعي في الإنتاج، من البيانات حتى النشر والمراقبة',
   '',
   '',
   'Generative AI, LLMs and RAG' || chr(10) || 'NLP and computer vision' || chr(10) || 'Predictive modelling and time-series forecasting' || chr(10) || 'Taking a model from notebook to production',
   'الذكاء الاصطناعي التوليدي والـ LLMs وRAG' || chr(10) || 'معالجة اللغة الطبيعية والرؤية الحاسوبية' || chr(10) || 'النمذجة التنبؤية والتنبؤ بالسلاسل الزمنية' || chr(10) || 'نقل النموذج من الـ Notebook للإنتاج'),
  ('ahmed-abdelaal',
   'AI Instructor and Curriculum Developer' || chr(10) || 'Teaching Assistant, Mechatronics and Robotics, Helwan National University' || chr(10) || 'Freelance Java, Android and Flutter developer since 2018',
   'مدرّب ومطوّر مناهج ذكاء اصطناعي' || chr(10) || 'معيد في هندسة الميكاترونكس والروبوتات، جامعة حلوان الأهلية' || chr(10) || 'مطوّر Java وAndroid وFlutter مستقل منذ 2018',
   'B.Sc. Mechatronics Engineering, Helwan University' || chr(10) || 'M.Sc. research in control, automation and ML',
   'بكالوريوس هندسة الميكاترونكس، جامعة حلوان' || chr(10) || 'ماجستير في التحكم والأتمتة وتعلّم الآلة، قيد الدراسة',
   'Starting your path in AI and machine learning' || chr(10) || 'NLP and Transformers, explained from the basics' || chr(10) || 'AI training and curricula for teams' || chr(10) || 'Hands-on AI projects and hackathons',
   'بداية طريقك في الذكاء الاصطناعي وتعلّم الآلة' || chr(10) || 'معالجة اللغة الطبيعية والـ Transformers من الأساس' || chr(10) || 'تدريب ومناهج ذكاء اصطناعي للفرق' || chr(10) || 'مشاريع ذكاء اصطناعي عملية وهاكاثونات')
) AS d(slug, xe, xa, ee, ea, he, ha),
     "Instructor" i
WHERE c."instructorId" = i."id" AND (i."slug" = d.slug OR d.slug = ANY(i."previousSlugs"));
