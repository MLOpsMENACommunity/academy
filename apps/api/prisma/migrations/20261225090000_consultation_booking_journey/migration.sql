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
FROM (VALUES ('aya-nasser-salama', 1), ('eng-sameh-amin', 2), ('hossam-mohsen', 3), ('omar-salah', 4), ('radwa-khattab', 5), ('basem-abusaif', 6), ('mohamed-samy', 7), ('ahmed-abdelaal', 8)) AS o(slug, n),
     "Instructor" i
WHERE c."instructorId" = i."id" AND (i."slug" = o.slug OR o.slug = ANY(i."previousSlugs")) AND c."listOrder" IS NULL;

-- Data: each listed expert's experience, education and "can help with", drawn from their LinkedIn
-- profiles (19 Dec 2026); experts and admins edit them. Each field is filled only while it is blank.
UPDATE "ConsultantProfile" c SET
  "experienceEn" = CASE WHEN c."experienceEn" = '' THEN d.xe ELSE c."experienceEn" END,
  "experienceAr" = CASE WHEN c."experienceAr" = '' THEN d.xa ELSE c."experienceAr" END,
  "educationEn" = CASE WHEN c."educationEn" = '' THEN d.ee ELSE c."educationEn" END,
  "educationAr" = CASE WHEN c."educationAr" = '' THEN d.ea ELSE c."educationAr" END,
  "helpsWithEn" = CASE WHEN c."helpsWithEn" = '' THEN d.he ELSE c."helpsWithEn" END,
  "helpsWithAr" = CASE WHEN c."helpsWithAr" = '' THEN d.ha ELSE c."helpsWithAr" END
FROM (VALUES
  ('eng-sameh-amin',
   'Leads AI at Unifonic (Dubai): built its AI department from zero' || chr(10) || 'Building an agentic AI startup inside Unifonic (2026)' || chr(10) || 'Senior Engineering Manager, AI & Automation, DocuSign (Sweden, remote)' || chr(10) || 'Engineering Manager, AI, Etisalat (Dubai): first NLP chatbot, recommendation engine' || chr(10) || '20+ years in software, 10+ leading AI teams',
   'يقود الذكاء الاصطناعي في Unifonic (دبي): أسّس قسم الذكاء الاصطناعي من الصفر' || chr(10) || 'يبني شركة ناشئة للوكلاء الذكية داخل Unifonic (2026)' || chr(10) || 'مدير هندسة أول للذكاء الاصطناعي والأتمتة في DocuSign (السويد، عن بُعد)' || chr(10) || 'مدير هندسة الذكاء الاصطناعي في اتصالات (دبي): أول Chatbot ومحرك توصيات' || chr(10) || 'أكثر من 20 عامًا في البرمجيات، منها أكثر من 10 أعوام في قيادة فرق الذكاء الاصطناعي',
   'M.S. Artificial Intelligence, University of Colorado Boulder' || chr(10) || 'Engineering Leadership, Cornell University' || chr(10) || 'Mini-MBA, European Institute of Leadership and Management',
   'ماجستير الذكاء الاصطناعي، جامعة كولورادو بولدر' || chr(10) || 'شهادة القيادة الهندسية، جامعة كورنيل' || chr(10) || 'Mini-MBA، المعهد الأوروبي للقيادة والإدارة',
   'AI strategy and building an AI department' || chr(10) || 'Hiring and leading AI and engineering teams' || chr(10) || 'LLMs, RAG and agentic AI products for business' || chr(10) || 'Turning AI proofs of concept into products' || chr(10) || 'Moving from engineer to engineering manager',
   'استراتيجية الذكاء الاصطناعي وبناء قسم AI' || chr(10) || 'توظيف فرق الذكاء الاصطناعي والهندسة وقيادتها' || chr(10) || 'منتجات LLMs وRAG والوكلاء الذكية للشركات' || chr(10) || 'تحويل نماذج الـ POC إلى منتجات' || chr(10) || 'الانتقال من مهندس إلى مدير هندسة'),
  ('aya-nasser-salama',
   'Senior MLOps & GenAI Engineer, Unifonic (remote)' || chr(10) || 'Founder, MLOps MENA Community' || chr(10) || 'MLOps instructor, ITI: Production ML Engineering' || chr(10) || 'Senior MLOps & LLMOps Engineer, Valeo: first production RAG system' || chr(10) || 'Computer vision & MLOps engineer, Aiactive and Advanced Programs',
   'مهندسة MLOps وGenAI أولى في Unifonic (عن بُعد)' || chr(10) || 'مؤسسة مجتمع MLOps MENA' || chr(10) || 'مدرّبة MLOps في ITI: مادة Production ML Engineering' || chr(10) || 'مهندسة MLOps وLLMOps أولى في Valeo: أول نظام RAG في الإنتاج' || chr(10) || 'مهندسة رؤية حاسوبية وMLOps في Aiactive وAdvanced Programs',
   'Master''s in Informatics, Nile University (in progress)' || chr(10) || 'M.Sc. Data Science, University of East London' || chr(10) || 'B.Sc. Biomedical Engineering, Helwan University',
   'ماجستير المعلوماتية، جامعة النيل (قيد الدراسة)' || chr(10) || 'ماجستير علوم البيانات، جامعة شرق لندن' || chr(10) || 'بكالوريوس الهندسة الطبية الحيوية، جامعة حلوان',
   'MLOps and ML automation pipelines' || chr(10) || 'Computer vision in production (TensorRT, OpenVINO, DeepStream)' || chr(10) || 'Deploying ML models and LLMs, on-premises and on the cloud' || chr(10) || 'Serving models on Kubernetes (EKS, OKE, GKE)' || chr(10) || 'LLM evaluation and observability (Langfuse, RAGAS)' || chr(10) || 'Starting a career in MLOps',
   'MLOps وأتمتة خطوط تعلّم الآلة' || chr(10) || 'الرؤية الحاسوبية في الإنتاج (TensorRT وOpenVINO وDeepStream)' || chr(10) || 'نشر نماذج تعلّم الآلة والـ LLMs على خوادم الشركة وعلى السحابة' || chr(10) || 'تشغيل النماذج على Kubernetes (EKS وOKE وGKE)' || chr(10) || 'تقييم الـ LLMs ومراقبتها (Langfuse وRAGAS)' || chr(10) || 'بداية مسارك في MLOps'),
  ('hossam-mohsen',
   'Senior Software Engineer, Kodepedia (Cairo)' || chr(10) || 'Senior Backend Engineer, TestaViva (Copenhagen, remote)' || chr(10) || 'Backend Engineer, Cassbana: payment, billing and wallet microservices' || chr(10) || 'Backend Developer, Fabrica Creative Studio: Laravel, Node.js, Linux servers' || chr(10) || '8 years building APIs and microservices',
   'مهندس برمجيات أول في Kodepedia (القاهرة)' || chr(10) || 'مهندس Backend أول في TestaViva (كوبنهاجن، عن بُعد)' || chr(10) || 'مهندس Backend في Cassbana: خدمات الدفع والفواتير والمحفظة' || chr(10) || 'مطوّر Backend في Fabrica Creative Studio: Laravel وNode.js وخوادم Linux' || chr(10) || '8 سنوات في بناء الـ APIs والـ Microservices',
   'Master''s in Computer Software Engineering, Helwan University' || chr(10) || 'B.Sc. Computer Science, Higher Technological Institute',
   'ماجستير هندسة البرمجيات، جامعة حلوان' || chr(10) || 'بكالوريوس علوم الحاسب، المعهد التكنولوجي العالي',
   'Backend architecture: APIs and microservices' || chr(10) || 'Payments, billing and wallet systems' || chr(10) || 'Integrating AI with your CRM or ERP' || chr(10) || 'Laravel, Node.js, Redis and MongoDB in production' || chr(10) || 'Getting remote senior backend roles',
   'معمارية الـ Backend: الـ APIs والـ Microservices' || chr(10) || 'أنظمة الدفع والفواتير والمحافظ' || chr(10) || 'ربط الذكاء الاصطناعي بأنظمة CRM وERP' || chr(10) || 'Laravel وNode.js وRedis وMongoDB في الإنتاج' || chr(10) || 'الوصول إلى وظائف Backend أولى عن بُعد'),
  ('omar-salah',
   'Senior AI Software Engineer, UST (Toronto): multi-agent AI for 50M+ users' || chr(10) || 'Senior AI Engineer & project lead, Ford Motor Company: real-time voice AI' || chr(10) || 'AI Engineer, GPROSYS: domain-specific LLM fine-tuning' || chr(10) || 'Research & teaching assistant, Ontario Tech and Assiut universities' || chr(10) || 'Creator of RAWI, open-source Arabic speech AI',
   'مهندس برمجيات ذكاء اصطناعي أول في UST (تورونتو): نظام متعدد الوكلاء لأكثر من 50 مليون مستخدم' || chr(10) || 'مهندس ذكاء اصطناعي أول وقائد مشروع في Ford: ذكاء اصطناعي صوتي لحظي' || chr(10) || 'مهندس ذكاء اصطناعي في GPROSYS: ضبط LLMs متخصصة' || chr(10) || 'مساعد بحث وتدريس في جامعتي Ontario Tech وأسيوط' || chr(10) || 'مبتكر RAWI، أداة مفتوحة المصدر للكلام العربي',
   'M.A.Sc. Software Engineering (AI), Ontario Tech University' || chr(10) || 'B.Sc. Software Engineering, Assiut University',
   'ماجستير العلوم التطبيقية في هندسة البرمجيات (AI)، جامعة Ontario Tech' || chr(10) || 'بكالوريوس هندسة البرمجيات، جامعة أسيوط',
   'Voice AI agents (speech-to-text, text-to-speech, LiveKit)' || chr(10) || 'Multi-agent systems with LangGraph, MCP and A2A' || chr(10) || 'Text-to-SQL and RAG on enterprise data' || chr(10) || 'Fine-tuning LLMs on your own data' || chr(10) || 'AI in healthcare' || chr(10) || 'Moving into AI engineering in Canada',
   'وكلاء الذكاء الاصطناعي الصوتيون (STT وTTS وLiveKit)' || chr(10) || 'أنظمة متعددة الوكلاء بـ LangGraph وMCP وA2A' || chr(10) || 'Text-to-SQL وRAG على بيانات الشركات' || chr(10) || 'ضبط الـ LLMs على بياناتك (Fine-tuning)' || chr(10) || 'الذكاء الاصطناعي في الرعاية الصحية' || chr(10) || 'الانتقال إلى هندسة الذكاء الاصطناعي في كندا'),
  ('radwa-khattab',
   'AI Solution Architect & Senior Agentic AI Engineer, Proxify (Europe, remote)' || chr(10) || 'AI Engineer (Applied Scientist), Microsoft: agentic shopping platform' || chr(10) || 'AI Engineer, EJADA: time-series Transformers' || chr(10) || 'Machine Learning Engineer, SilverKey: computer vision' || chr(10) || 'Teaching Assistant, Pattern Recognition & AI, Cairo University',
   'مهندسة حلول ذكاء اصطناعي ومهندسة وكلاء ذكية أولى في Proxify (أوروبا، عن بُعد)' || chr(10) || 'مهندسة ذكاء اصطناعي (Applied Scientist) في Microsoft: منصة تسوّق بالوكلاء الذكية' || chr(10) || 'مهندسة ذكاء اصطناعي في EJADA: نماذج Transformer للسلاسل الزمنية' || chr(10) || 'مهندسة تعلّم آلة في SilverKey: الرؤية الحاسوبية' || chr(10) || 'معيدة في مادة التعرّف على الأنماط والذكاء الاصطناعي، جامعة القاهرة',
   'Pre-Master''s in Artificial Intelligence, Cairo University' || chr(10) || 'B.Eng. Computer Engineering, Cairo University',
   'تمهيدي ماجستير الذكاء الاصطناعي، جامعة القاهرة' || chr(10) || 'بكالوريوس هندسة الحاسبات، جامعة القاهرة',
   'Production AI agents and multi-agent systems' || chr(10) || 'AI solution architecture on Azure and Azure OpenAI' || chr(10) || 'Fine-tuning small language models (SLMs)' || chr(10) || 'Speech-to-text and multilingual AI pipelines' || chr(10) || 'MLOps, Docker and CI/CD for AI' || chr(10) || 'Career coaching in AI engineering',
   'وكلاء الذكاء الاصطناعي والأنظمة متعددة الوكلاء في الإنتاج' || chr(10) || 'معمارية حلول الذكاء الاصطناعي على Azure وAzure OpenAI' || chr(10) || 'ضبط نماذج اللغة الصغيرة (SLMs)' || chr(10) || 'تحويل الكلام إلى نص وخطوط ذكاء اصطناعي متعددة اللغات' || chr(10) || 'MLOps وDocker وCI/CD للذكاء الاصطناعي' || chr(10) || 'توجيه مهني في هندسة الذكاء الاصطناعي'),
  ('basem-abusaif',
   'Senior Data Scientist & AI Engineer, Prinkipia (Germany)' || chr(10) || 'Senior AI Software Engineer, Wakeb Data: 3D perception for autonomous driving' || chr(10) || 'LiDAR Algorithm Engineer, Valeo: generative models for LiDAR simulation' || chr(10) || 'Computer Vision Engineer, Techibeez: multi-camera tracking' || chr(10) || 'AI Community Director, MLOps MENA',
   'عالم بيانات ومهندس ذكاء اصطناعي أول في Prinkipia (ألمانيا)' || chr(10) || 'مهندس برمجيات ذكاء اصطناعي أول في Wakeb Data: الإدراك ثلاثي الأبعاد للقيادة الذاتية' || chr(10) || 'مهندس خوارزميات LiDAR في Valeo: نماذج توليدية لمحاكاة LiDAR' || chr(10) || 'مهندس رؤية حاسوبية في Techibeez: التتبع بكاميرات متعددة' || chr(10) || 'مدير مجتمع الذكاء الاصطناعي في MLOps MENA',
   'M.Sc. Informatics (Generative AI), Nile University (in progress)' || chr(10) || 'B.Eng. Electronics and Communications, Cairo University',
   'ماجستير المعلوماتية (الذكاء الاصطناعي التوليدي)، جامعة النيل (قيد الدراسة)' || chr(10) || 'بكالوريوس هندسة الإلكترونيات والاتصالات، جامعة القاهرة',
   'Computer vision, LiDAR and 3D perception' || chr(10) || 'Generative AI: diffusion, GANs, LLM fine-tuning' || chr(10) || 'Agentic systems on simulators (CARLA, Unreal Engine)' || chr(10) || 'Production ML with ONNX Runtime, Docker and CI/CD' || chr(10) || 'Working with European companies',
   'الرؤية الحاسوبية وLiDAR والإدراك ثلاثي الأبعاد' || chr(10) || 'الذكاء الاصطناعي التوليدي: Diffusion وGANs وضبط الـ LLMs' || chr(10) || 'أنظمة الوكلاء الذكية على المحاكيات (CARLA وUnreal Engine)' || chr(10) || 'تعلّم الآلة في الإنتاج بـ ONNX Runtime وDocker وCI/CD' || chr(10) || 'العمل مع شركات أوروبية'),
  ('mohamed-samy',
   'Mid-Senior Data Scientist, Andalusia Health Egypt' || chr(10) || 'Data Scientist, e& Egypt: document AI for 600K+ files, LLM assistants' || chr(10) || 'Generative AI Engineer, PentaValue' || chr(10) || 'AI Instructor Lead, MLOps MENA Community',
   'عالم بيانات في أندلسية للرعاية الصحية - مصر' || chr(10) || 'عالم بيانات في e& مصر: ذكاء اصطناعي لأكثر من 600 ألف مستند ومساعدات LLM' || chr(10) || 'مهندس ذكاء اصطناعي توليدي في PentaValue' || chr(10) || 'قائد مدرّبي الذكاء الاصطناعي في مجتمع MLOps MENA',
   'B.Eng. Computer and Control Systems Engineering, Mansoura University' || chr(10) || 'AWS Machine Learning Nanodegree, Udacity',
   'بكالوريوس هندسة الحاسبات والنظم، جامعة المنصورة' || chr(10) || 'Nanodegree تعلّم الآلة على AWS، Udacity',
   'Generative AI, LLMs and RAG' || chr(10) || 'Document AI: OCR, classification and extraction' || chr(10) || 'AI agents with LangChain and LangGraph' || chr(10) || 'Predictive models and customer analytics' || chr(10) || 'Taking a model from notebook to production',
   'الذكاء الاصطناعي التوليدي والـ LLMs وRAG' || chr(10) || 'ذكاء المستندات: OCR والتصنيف واستخراج البيانات' || chr(10) || 'وكلاء ذكية بـ LangChain وLangGraph' || chr(10) || 'النماذج التنبؤية وتحليلات العملاء' || chr(10) || 'نقل النموذج من الـ Notebook إلى الإنتاج'),
  ('ahmed-abdelaal',
   'Teaching Assistant, Mechatronics and Robotics, Helwan National University' || chr(10) || 'AI Instructor & Researcher, MLOps MENA Community' || chr(10) || 'Technical trainer and mentor in robotics' || chr(10) || 'Freelance Java, Android and Flutter developer since 2018',
   'معيد في هندسة الميكاترونكس والروبوتات، جامعة حلوان الأهلية' || chr(10) || 'مدرّب وباحث ذكاء اصطناعي في مجتمع MLOps MENA' || chr(10) || 'مدرّب ومرشد تقني في الروبوتات' || chr(10) || 'مطوّر Java وAndroid وFlutter مستقل منذ 2018',
   'B.Eng. Mechatronics Engineering, Helwan University' || chr(10) || 'Advanced Embedded Systems Nanodegree, Udacity',
   'بكالوريوس هندسة الميكاترونكس، جامعة حلوان' || chr(10) || 'Nanodegree الأنظمة المدمجة المتقدمة، Udacity',
   'Starting your path in AI and machine learning' || chr(10) || 'AI for robotics and embedded systems' || chr(10) || 'AI training and curricula for teams' || chr(10) || 'Hands-on AI projects and hackathons',
   'بداية طريقك في الذكاء الاصطناعي وتعلّم الآلة' || chr(10) || 'الذكاء الاصطناعي للروبوتات والأنظمة المدمجة' || chr(10) || 'تدريب ومناهج ذكاء اصطناعي للفرق' || chr(10) || 'مشاريع ذكاء اصطناعي عملية وهاكاثونات')
) AS d(slug, xe, xa, ee, ea, he, ha),
     "Instructor" i
WHERE c."instructorId" = i."id" AND (i."slug" = d.slug OR d.slug = ANY(i."previousSlugs"));

-- Session types (offerings) may last 15 to 120 minutes; plain calls stay 30 or 60 (price30Egp/price60Egp).
ALTER TABLE "ConsultationOffering" DROP CONSTRAINT "ConsultationOffering_duration_check";
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_duration_check" CHECK ("durationMin" IN (15, 30, 45, 60, 90, 120));
ALTER TABLE "ConsultationBooking" DROP CONSTRAINT "ConsultationBooking_duration_check";
ALTER TABLE "ConsultationBooking" ADD CONSTRAINT "ConsultationBooking_duration_check" CHECK ("durationMin" IN (15, 30, 45, 60, 90, 120));
