import type {
  ApplicationStatus,
  AudienceLevel,
  Area,
  CloudPlatform,
  CompanySize,
  CourseAvailability,
  CourseLanguage,
  CourseLevel,
  CourseStatus,
  CourseType,
  DeliveryPlatform,
  EducationLevel,
  EmploymentStatus,
  EventCategory,
  EventKind,
  EventMode,
  EventProjectStatus,
  EventSpeakerRole,
  EventStatus,
  ExperienceRange,
  Industry,
  LearningFormat,
  LearningGoal,
  Locale,
  PaymentMethod,
  PaymentStatus,
  QuestionType,
  RecordingsPlatform,
  ReferralSource,
  Seniority,
  SessionTime,
  Skill,
  Topic,
  WeeklyHours,
} from './enums';

export type Localized = { en: string; ar: string; fr: string };
type LabelMap<T extends string> = Record<T, Localized>;

export const employmentStatusLabels: LabelMap<EmploymentStatus> = {
  EMPLOYED_FULL_TIME: { en: 'Employed full-time', ar: 'موظف بدوام كامل', fr: 'Salarié à temps plein' },
  EMPLOYED_PART_TIME: { en: 'Employed part-time', ar: 'موظف بدوام جزئي', fr: 'Salarié à temps partiel' },
  FREELANCER: { en: 'Freelancer', ar: 'عمل حر (Freelancer)', fr: 'Freelance' },
  STUDENT: { en: 'Student', ar: 'طالب', fr: 'Étudiant' },
  JOB_SEEKING: { en: 'Looking for a job', ar: 'أبحث عن عمل', fr: 'En recherche d\'emploi' },
  OTHER: { en: 'Other', ar: 'أخرى', fr: 'Autre' },
};

export const experienceRangeLabels: LabelMap<ExperienceRange> = {
  Y0_1: { en: '0–1 years', ar: '0–1 سنة', fr: '0–1 an' },
  Y1_3: { en: '1–3 years', ar: '1–3 سنوات', fr: '1–3 ans' },
  Y3_5: { en: '3–5 years', ar: '3–5 سنوات', fr: '3–5 ans' },
  Y5_10: { en: '5–10 years', ar: '5–10 سنوات', fr: '5–10 ans' },
  Y10_PLUS: { en: '10+ years', ar: 'أكثر من 10 سنوات', fr: 'Plus de 10 ans' },
};

export const areaLabels: LabelMap<Area> = {
  ML_ENGINEERING: { en: 'ML Engineering', ar: 'هندسة تعلم الآلة (ML Engineering)', fr: 'Ingénierie ML' },
  MLOPS: { en: 'MLOps', ar: 'MLOps', fr: 'MLOps' },
  LLMOPS_AI_ENGINEERING: { en: 'LLMOps / AI Engineering', ar: 'LLMOps / هندسة الذكاء الاصطناعي', fr: 'LLMOps / Ingénierie IA' },
  DATA_SCIENCE: { en: 'Data Science', ar: 'علم البيانات', fr: 'Science des données' },
  DATA_ENGINEERING: { en: 'Data Engineering', ar: 'هندسة البيانات', fr: 'Ingénierie des données' },
  SOFTWARE_BACKEND: { en: 'Software / Backend', ar: 'هندسة البرمجيات / Backend', fr: 'Logiciel / Backend' },
  DEVOPS_PLATFORM_SRE: { en: 'DevOps / Platform / SRE', ar: 'DevOps / Platform / SRE', fr: 'DevOps / Plateforme / SRE' },
  RESEARCH: { en: 'Research', ar: 'بحث علمي', fr: 'Recherche' },
  STUDENT: { en: 'Student', ar: 'طالب', fr: 'Étudiant' },
  OTHER: { en: 'Other', ar: 'أخرى', fr: 'Autre' },
};

export const industryLabels: LabelMap<Industry> = {
  FINTECH: { en: 'Fintech', ar: 'التقنية المالية', fr: 'Fintech' },
  TELECOM: { en: 'Telecom', ar: 'الاتصالات', fr: 'Télécoms' },
  HEALTHCARE: { en: 'Healthcare', ar: 'الرعاية الصحية', fr: 'Santé' },
  ECOMMERCE: { en: 'E-commerce', ar: 'التجارة الإلكترونية', fr: 'E-commerce' },
  GOVERNMENT: { en: 'Government', ar: 'القطاع الحكومي', fr: 'Secteur public' },
  CONSULTING: { en: 'Consulting', ar: 'الاستشارات', fr: 'Conseil' },
  ACADEMIA: { en: 'Academia', ar: 'الأوساط الأكاديمية', fr: 'Milieu universitaire' },
  OTHER: { en: 'Other', ar: 'أخرى', fr: 'Autre' },
};

export const companySizeLabels: LabelMap<CompanySize> = {
  S1_10: { en: '1–10 employees', ar: '1–10 موظفين', fr: '1–10 employés' },
  S11_50: { en: '11–50 employees', ar: '11–50 موظفًا', fr: '11–50 employés' },
  S51_200: { en: '51–200 employees', ar: '51–200 موظف', fr: '51–200 employés' },
  S201_1000: { en: '201–1,000 employees', ar: '201–1,000 موظف', fr: '201–1 000 employés' },
  S1000_PLUS: { en: '1,000+ employees', ar: 'أكثر من 1,000 موظف', fr: 'Plus de 1 000 employés' },
};

export const seniorityLabels: LabelMap<Seniority> = {
  INTERN: { en: 'Intern', ar: 'متدرب', fr: 'Stagiaire' },
  JUNIOR: { en: 'Junior', ar: 'مبتدئ (Junior)', fr: 'Junior' },
  MID: { en: 'Mid-level', ar: 'متوسط الخبرة (Mid)', fr: 'Confirmé' },
  SENIOR: { en: 'Senior', ar: 'خبير (Senior)', fr: 'Senior' },
  LEAD_STAFF: { en: 'Lead / Staff', ar: 'Lead / Staff', fr: 'Lead / Staff' },
  MANAGER: { en: 'Manager', ar: 'مدير فريق', fr: 'Manager' },
  HEAD_DIRECTOR: { en: 'Head / Director', ar: 'رئيس قسم / مدير', fr: 'Responsable / Directeur' },
};

export const educationLevelLabels: LabelMap<EducationLevel> = {
  HIGH_SCHOOL: { en: 'High school', ar: 'ثانوية عامة', fr: 'Lycée' },
  DIPLOMA: { en: 'Diploma', ar: 'دبلوم', fr: 'Diplôme' },
  BACHELORS: { en: "Bachelor's", ar: 'بكالوريوس', fr: 'Licence' },
  MASTERS: { en: "Master's", ar: 'ماجستير', fr: 'Master' },
  PHD: { en: 'PhD', ar: 'دكتوراه', fr: 'Doctorat' },
  BOOTCAMP_SELF_TAUGHT: { en: 'Bootcamp / self-taught', ar: 'معسكر تدريبي / تعلم ذاتي', fr: 'Bootcamp / autodidacte' },
};

export const skillLabels: LabelMap<Skill> = {
  PYTHON: { en: 'Python', ar: 'Python', fr: 'Python' },
  SQL: { en: 'SQL', ar: 'SQL', fr: 'SQL' },
  LINUX_BASH: { en: 'Linux / Bash', ar: 'Linux / Bash', fr: 'Linux / Bash' },
  GIT: { en: 'Git', ar: 'Git', fr: 'Git' },
  DOCKER: { en: 'Docker', ar: 'Docker', fr: 'Docker' },
  KUBERNETES: { en: 'Kubernetes', ar: 'Kubernetes', fr: 'Kubernetes' },
  CI_CD: { en: 'CI/CD', ar: 'CI/CD', fr: 'CI/CD' },
  AWS: { en: 'AWS', ar: 'AWS', fr: 'AWS' },
  GCP: { en: 'Google Cloud (GCP)', ar: 'Google Cloud (GCP)', fr: 'Google Cloud (GCP)' },
  AZURE: { en: 'Azure', ar: 'Azure', fr: 'Azure' },
  ML_FUNDAMENTALS: { en: 'ML fundamentals', ar: 'أساسيات تعلم الآلة', fr: 'Fondamentaux du ML' },
  DEEP_LEARNING: { en: 'Deep learning', ar: 'التعلم العميق', fr: 'Apprentissage profond' },
  LLMS_RAG: { en: 'LLMs / RAG', ar: 'LLMs / RAG', fr: 'LLM / RAG' },
  AGENTS: { en: 'AI agents', ar: 'الوكلاء الذكيون (Agents)', fr: 'Agents IA' },
  MLOPS_TOOLING: {
    en: 'MLOps tooling (MLflow, Kubeflow, Airflow…)',
    ar: 'أدوات MLOps (MLflow وKubeflow وAirflow…)', fr: 'Outils MLOps (MLflow, Kubeflow, Airflow…)',
  },
  MONITORING_OBSERVABILITY: { en: 'Monitoring / observability', ar: 'المراقبة (Observability)', fr: 'Supervision / observabilité' },
};

/** Shown next to the 1–5 skill scale. */
export const skillLevelLabels: Record<1 | 2 | 3 | 4 | 5, Localized> = {
  1: { en: 'Aware: read about it, never used it', ar: 'معرفة نظرية: قرأت عنه ولم أستخدمه', fr: 'Notions : lu à ce sujet, jamais utilisé' },
  2: { en: 'Beginner: followed tutorials', ar: 'مبتدئ: طبقت دروسًا تعليمية', fr: 'Débutant : a suivi des tutoriels' },
  3: { en: 'Working: used it in a real project', ar: 'عملي: استخدمته في مشروع حقيقي', fr: 'Pratique : utilisé dans un vrai projet' },
  4: { en: 'Proficient: use it in production', ar: 'متمكن: أستخدمه في بيئة الإنتاج', fr: 'Maîtrise : utilisé en production' },
  5: { en: 'Expert: could teach it', ar: 'خبير: أستطيع تدريسه', fr: 'Expert : pourrait l\'enseigner' },
};

export const cloudPlatformLabels: LabelMap<CloudPlatform> = {
  AWS: { en: 'AWS', ar: 'AWS', fr: 'AWS' },
  GCP: { en: 'Google Cloud', ar: 'Google Cloud', fr: 'Google Cloud' },
  AZURE: { en: 'Azure', ar: 'Azure', fr: 'Azure' },
  ORACLE: { en: 'Oracle Cloud', ar: 'Oracle Cloud', fr: 'Oracle Cloud' },
  ALIBABA: { en: 'Alibaba Cloud', ar: 'Alibaba Cloud', fr: 'Alibaba Cloud' },
  OTHER: { en: 'Other', ar: 'أخرى', fr: 'Autre' },
};

export const learningGoalLabels: LabelMap<LearningGoal> = {
  FIRST_ML_JOB: { en: 'Get my first ML job', ar: 'الحصول على أول وظيفة في تعلم الآلة', fr: 'Décrocher mon premier emploi en ML' },
  MOVE_TO_MLOPS: { en: 'Move into MLOps', ar: 'الانتقال إلى مجال MLOps', fr: 'Me reconvertir dans le MLOps' },
  LEVEL_UP_SENIOR: { en: 'Level up to senior', ar: 'الترقي إلى مستوى Senior', fr: 'Évoluer vers un poste senior' },
  LEAD_TEAM: { en: 'Lead a team', ar: 'قيادة فريق', fr: 'Diriger une équipe' },
  BUILD_PRODUCT: { en: 'Build a product', ar: 'بناء منتج', fr: 'Créer un produit' },
  FREELANCING: { en: 'Freelancing', ar: 'العمل الحر', fr: 'Freelance' },
  RESEARCH: { en: 'Research', ar: 'البحث العلمي', fr: 'Recherche' },
};

export const topicLabels: LabelMap<Topic> = {
  MLOPS: { en: 'MLOps', ar: 'MLOps', fr: 'MLOps' },
  LLMOPS: { en: 'LLMOps', ar: 'LLMOps', fr: 'LLMOps' },
  KUBERNETES: { en: 'Kubernetes', ar: 'Kubernetes', fr: 'Kubernetes' },
  RAG: { en: 'RAG', ar: 'RAG', fr: 'RAG' },
  AGENTS: { en: 'AI agents', ar: 'الوكلاء الذكيون (Agents)', fr: 'Agents IA' },
  AI_ARCHITECTURE: { en: 'AI architecture', ar: 'معمارية أنظمة الذكاء الاصطناعي', fr: 'Architecture IA' },
  CLOUD: { en: 'Cloud', ar: 'الحوسبة السحابية', fr: 'Cloud' },
  DATA_ENGINEERING: { en: 'Data engineering', ar: 'هندسة البيانات', fr: 'Ingénierie des données' },
  COMPUTER_VISION: { en: 'Computer vision', ar: 'الرؤية الحاسوبية', fr: 'Vision par ordinateur' },
  NLP: { en: 'NLP', ar: 'معالجة اللغات الطبيعية (NLP)', fr: 'TAL (NLP)' },
  DEEP_LEARNING: { en: 'Deep learning', ar: 'التعلم العميق', fr: 'Apprentissage profond' },
  MONITORING: { en: 'Monitoring & observability', ar: 'المراقبة (Observability)', fr: 'Supervision et observabilité' },
  SECURITY_GOVERNANCE: { en: 'AI security & governance', ar: 'أمن وحوكمة الذكاء الاصطناعي', fr: 'Sécurité et gouvernance de l\'IA' },
};

export const weeklyHoursLabels: LabelMap<WeeklyHours> = {
  H_LT_2: { en: 'Less than 2 hours', ar: 'أقل من ساعتين', fr: 'Moins de 2 heures' },
  H_2_5: { en: '2–5 hours', ar: '2–5 ساعات', fr: '2–5 heures' },
  H_5_10: { en: '5–10 hours', ar: '5–10 ساعات', fr: '5–10 heures' },
  H_10_PLUS: { en: '10+ hours', ar: 'أكثر من 10 ساعات', fr: 'Plus de 10 heures' },
};

export const sessionTimeLabels: LabelMap<SessionTime> = {
  WEEKDAY_MORNINGS: { en: 'Weekday mornings', ar: 'صباح أيام الأسبوع', fr: 'Matins de semaine' },
  WEEKDAY_EVENINGS: { en: 'Weekday evenings', ar: 'مساء أيام الأسبوع', fr: 'Soirs de semaine' },
  WEEKEND_MORNINGS: { en: 'Weekend mornings', ar: 'صباح عطلة نهاية الأسبوع', fr: 'Matins de week-end' },
  WEEKEND_EVENINGS: { en: 'Weekend evenings', ar: 'مساء عطلة نهاية الأسبوع', fr: 'Soirs de week-end' },
};

export const learningFormatLabels: LabelMap<LearningFormat> = {
  LIVE: { en: 'Live', ar: 'مباشر', fr: 'En direct' },
  RECORDED: { en: 'Recorded', ar: 'مسجل', fr: 'Enregistré' },
  HYBRID: { en: 'Hybrid', ar: 'مختلط', fr: 'Hybride' },
};

export const referralSourceLabels: LabelMap<ReferralSource> = {
  MAIN_SITE: { en: 'mlopsmena.com', ar: 'موقع mlopsmena.com', fr: 'mlopsmena.com' },
  LINKEDIN: { en: 'LinkedIn', ar: 'LinkedIn', fr: 'LinkedIn' },
  FACEBOOK: { en: 'Facebook', ar: 'Facebook', fr: 'Facebook' },
  X_TWITTER: { en: 'X (Twitter)', ar: 'X (تويتر)', fr: 'X (Twitter)' },
  YOUTUBE: { en: 'YouTube', ar: 'YouTube', fr: 'YouTube' },
  DISCORD: { en: 'Discord', ar: 'Discord', fr: 'Discord' },
  TELEGRAM: { en: 'Telegram', ar: 'Telegram', fr: 'Telegram' },
  WHATSAPP: { en: 'WhatsApp', ar: 'WhatsApp', fr: 'WhatsApp' },
  FRIEND_COLLEAGUE: { en: 'A friend or colleague', ar: 'صديق أو زميل', fr: 'Un ami ou un collègue' },
  EVENT: { en: 'An event or meetup', ar: 'فعالية أو لقاء', fr: 'Un événement ou un meetup' },
  SEARCH: { en: 'Search engine', ar: 'محرك بحث', fr: 'Moteur de recherche' },
  OTHER: { en: 'Other', ar: 'أخرى', fr: 'Autre' },
};

export const courseTypeLabels: LabelMap<CourseType> = {
  FREE: { en: 'Free', ar: 'مجاني', fr: 'Gratuit' },
  PAID: { en: 'Paid', ar: 'مدفوع', fr: 'Payant' },
};

/** The catalog's price filter (see catalogPrice): "Paid" means a price is set. */
export const catalogPriceLabels: Record<CourseType | 'TBA', Localized> = {
  ...courseTypeLabels,
  TBA: { en: 'Price to be announced', ar: 'يُعلن السعر لاحقًا', fr: 'Prix à annoncer' },
};

export const courseStatusLabels: LabelMap<CourseStatus> = {
  DRAFT: { en: 'Draft', ar: 'مسودة', fr: 'Brouillon' },
  COMING_SOON: { en: 'Coming soon', ar: 'قريبًا', fr: 'Bientôt disponible' },
  OPEN: { en: 'Open', ar: 'مفتوح', fr: 'Ouvert' },
  CLOSED: { en: 'Closed', ar: 'مغلق', fr: 'Fermé' },
  ARCHIVED: { en: 'Archived', ar: 'مؤرشف', fr: 'Archivé' },
  COMPLETED: { en: 'Completed', ar: 'مكتمل', fr: 'Terminé' },
};

export const eventSpeakerRoleLabels: LabelMap<EventSpeakerRole> = {
  SPEAKER: { en: 'Speaker', ar: 'متحدث', fr: 'Intervenant' },
  HOST: { en: 'Host', ar: 'مضيف', fr: 'Animateur' },
  GUEST: { en: 'Guest', ar: 'ضيف', fr: 'Invité' },
};

export const eventStatusLabels: LabelMap<EventStatus> = {
  DRAFT: { en: 'Draft', ar: 'مسودة', fr: 'Brouillon' },
  PUBLISHED: { en: 'Published', ar: 'منشورة', fr: 'Publié' },
  CANCELLED: { en: 'Cancelled', ar: 'ملغاة', fr: 'Annulé' },
};

export const courseAvailabilityLabels: LabelMap<CourseAvailability> = {
  OPEN: { en: 'Applications open', ar: 'التسجيل مفتوح', fr: 'Candidatures ouvertes' },
  UPCOMING: { en: 'Opening soon', ar: 'يفتح قريبًا', fr: 'Ouverture prochaine' },
  CLOSED: { en: 'Applications closed', ar: 'التسجيل مغلق', fr: 'Candidatures fermées' },
};

/** An open self-paced course has no application window or start date: anyone can begin now. */
export const selfPacedOpenLabel = { en: 'Start any time', ar: 'ابدأ في أي وقت', fr: 'Commencez quand vous voulez' } as const;

/** The status line for a course: "Start any time" for an open self-paced course, otherwise its availability. */
export function courseAvailabilityText(c: { availability: CourseAvailability; selfPaced?: boolean }, locale: Locale): string {
  return c.availability === 'OPEN' && c.selfPaced ? selfPacedOpenLabel[locale] : courseAvailabilityLabels[c.availability][locale];
}

export const courseLevelLabels: LabelMap<CourseLevel> = {
  BEGINNER: { en: 'Beginner', ar: 'مبتدئ', fr: 'Débutant' },
  INTERMEDIATE: { en: 'Intermediate', ar: 'متوسط', fr: 'Intermédiaire' },
  ADVANCED: { en: 'Advanced', ar: 'متقدم', fr: 'Avancé' },
  ALL_LEVELS: { en: 'All levels', ar: 'جميع المستويات', fr: 'Tous niveaux' },
};

export const audienceLevelLabels: LabelMap<AudienceLevel> = {
  JUNIOR: { en: 'Junior', ar: 'مبتدئ', fr: 'Junior' },
  MID: { en: 'Mid', ar: 'متوسط الخبرة', fr: 'Confirmé' },
  SENIOR: { en: 'Senior', ar: 'خبير', fr: 'Senior' },
  LEAD: { en: 'Lead', ar: 'قائد فريق', fr: 'Lead' },
};

export const eventCategoryLabels: LabelMap<EventCategory> = {
  HANDS_ON: { en: 'Hands-on sessions', ar: 'جلسات عملية', fr: 'Sessions pratiques' },
  INDUSTRY: { en: 'From industry', ar: 'من واقع الصناعة', fr: 'Issu de l\'industrie' },
  COURSE_RECORDING: { en: 'Course recordings', ar: 'تسجيلات الدورات', fr: 'Enregistrements du cours' },
  TALK: { en: 'Talks & Q&A', ar: 'محاضرات وأسئلة وأجوبة', fr: 'Conférences et questions-réponses' },
};

export const eventModeLabels: LabelMap<EventMode> = {
  ONLINE: { en: 'Online', ar: 'أونلاين', fr: 'En ligne' },
  OFFLINE: { en: 'Offline', ar: 'حضوري', fr: 'En présentiel' },
  HYBRID: { en: 'Hybrid', ar: 'حضوري وأونلاين', fr: 'Hybride' },
};

export const eventKindLabels: LabelMap<EventKind> = {
  WORKSHOP: { en: 'Workshop', ar: 'ورشة عمل', fr: 'Atelier' },
  BOOTCAMP: { en: 'Bootcamp', ar: 'معسكر تدريبي', fr: 'Bootcamp' },
  CONFERENCE: { en: 'Conference', ar: 'مؤتمر', fr: 'Conférence' },
  MEETUP: { en: 'Meetup', ar: 'لقاء مجتمعي', fr: 'Meetup' },
  TALK: { en: 'Talk', ar: 'محاضرة', fr: 'Conférence' },
};

export const eventProjectStatusLabels: LabelMap<EventProjectStatus> = {
  SUBMITTED: { en: 'Submitted', ar: 'تم التسليم', fr: 'Soumis' },
  CHANGES_REQUESTED: { en: 'Changes requested', ar: 'مطلوب تعديلات', fr: 'Modifications demandées' },
  GRADED: { en: 'Graded', ar: 'تم التقييم', fr: 'Noté' },
};

export const courseLanguageLabels: LabelMap<CourseLanguage> = {
  EN: { en: 'English', ar: 'الإنجليزية', fr: 'Anglais' },
  AR: { en: 'Arabic', ar: 'العربية', fr: 'Arabe' },
  BILINGUAL: { en: 'Arabic & English', ar: 'العربية والإنجليزية', fr: 'Arabe et anglais' },
};

export const deliveryPlatformLabels: LabelMap<DeliveryPlatform> = {
  GOOGLE_MEET: { en: 'Google Meet', ar: 'Google Meet', fr: 'Google Meet' },
  YOUTUBE_LIVE: { en: 'YouTube Live', ar: 'YouTube Live', fr: 'YouTube Live' },
};

export const recordingsPlatformLabels: LabelMap<RecordingsPlatform> = {
  YOUTUBE: { en: 'YouTube', ar: 'YouTube', fr: 'YouTube' },
  GOOGLE_DRIVE: { en: 'Google Drive', ar: 'Google Drive', fr: 'Google Drive' },
};

export const questionTypeLabels: LabelMap<QuestionType> = {
  SHORT_TEXT: { en: 'Short text', ar: 'نص قصير', fr: 'Texte court' },
  LONG_TEXT: { en: 'Long text', ar: 'نص طويل', fr: 'Texte long' },
  SINGLE_SELECT: { en: 'Single choice', ar: 'اختيار واحد', fr: 'Choix unique' },
  MULTI_SELECT: { en: 'Multiple choice', ar: 'اختيار متعدد', fr: 'Choix multiple' },
  YES_NO: { en: 'Yes / No', ar: 'نعم / لا', fr: 'Oui / Non' },
  NUMBER: { en: 'Number', ar: 'رقم', fr: 'Nombre' },
};

export const applicationStatusLabels: LabelMap<ApplicationStatus> = {
  SUBMITTED: { en: 'Submitted', ar: 'تم التقديم', fr: 'Soumis' },
  SHORTLISTED: { en: 'Shortlisted', ar: 'في القائمة المختصرة', fr: 'Présélectionné' },
  AWAITING_PAYMENT: { en: 'Awaiting payment', ar: 'في انتظار الدفع', fr: 'En attente de paiement' },
  PAYMENT_SUBMITTED: { en: 'Payment under review', ar: 'الدفع قيد المراجعة', fr: 'Paiement en cours de vérification' },
  PAYMENT_REJECTED: { en: 'Payment not accepted', ar: 'لم يتم قبول الدفع', fr: 'Paiement refusé' },
  ENROLLED: { en: 'Enrolled', ar: 'مسجل', fr: 'Inscrit' },
  REJECTED: { en: 'Not accepted', ar: 'لم يتم القبول', fr: 'Non retenu' },
  WAITLISTED: { en: 'Waitlisted', ar: 'في قائمة الانتظار', fr: 'Sur liste d\'attente' },
  WITHDRAWN: { en: 'Withdrawn', ar: 'تم السحب', fr: 'Retirée' },
};

export const paymentMethodLabels: LabelMap<PaymentMethod> = {
  INSTAPAY: { en: 'InstaPay', ar: 'إنستاباي (InstaPay)', fr: 'InstaPay' },
  VODAFONE_CASH: { en: 'Vodafone Cash', ar: 'فودافون كاش', fr: 'Vodafone Cash' },
  CARD: { en: 'Card', ar: 'بطاقة', fr: 'Carte' },
};

export const paymentStatusLabels: LabelMap<PaymentStatus> = {
  PENDING_REVIEW: { en: 'Pending review', ar: 'قيد المراجعة', fr: 'En attente de vérification' },
  APPROVED: { en: 'Approved', ar: 'مقبول', fr: 'Approuvé' },
  REJECTED: { en: 'Rejected', ar: 'مرفوض', fr: 'Refusé' },
};

/** The text for the locale: `byLocale(locale, { en: 'Save', ar: 'حفظ', fr: 'Enregistrer' })`. */
export function byLocale<T>(locale: Locale, t: { en: T; ar: T; fr: T }): T {
  return t[locale];
}

export function label(map: Record<string, Localized>, value: string, locale: Locale): string {
  return map[value]?.[locale] ?? value;
}
