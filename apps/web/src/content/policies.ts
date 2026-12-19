import type { Locale } from '@academy/shared';

/**
 * Policy texts. They describe what the platform actually does (retention, storage,
 * recordings, payments). They are launch drafts, not legal advice, so have them
 * reviewed when you can. "{contact}" is replaced on the page by the support email from
 * Admin → Settings, or by a link to the contact page while none is set. Text marked
 * "[PLACEHOLDER]" shows a "pending review" banner, so never ship any.
 */

export const POLICY_SLUGS = ['about', 'privacy', 'terms', 'refund-policy', 'delivery-policy', 'code-of-conduct', 'contact'] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

interface Section {
  heading: string;
  body: string[];
  /** Shown only when a support email is set in Admin → Settings. */
  needsEmail?: boolean;
  /** Followed by links to the community channels (Discord, Telegram, LinkedIn, YouTube). */
  communityLinks?: boolean;
  /** Followed by the business email, phone and location (content/business-details.ts). */
  businessDetails?: boolean;
  /** Anchor id, for links to this section (e.g. /privacy#analytics). */
  id?: string;
}
interface Policy {
  title: string;
  description: string;
  updated: string;
  sections: Section[];
}

const UPDATED_EN = 'Last updated: 10 October 2026';
const UPDATED_AR = 'آخر تحديث: 10 أكتوبر 2026';
const UPDATED_FR = 'Dernière mise à jour : 10 octobre 2026';
/** The privacy policy changed later (course invitations; waiting lists need an account; Telegram and Discord usernames; assessments, attendance and certificates; where you stopped in each video; study plans; challenges; visitor analytics; connected Telegram accounts; the academy's own page analytics; Google Calendar for consultation experts). */
const PRIVACY_UPDATED_EN = 'Last updated: 19 December 2026';
const PRIVACY_UPDATED_AR = 'آخر تحديث: 19 ديسمبر 2026';
const PRIVACY_UPDATED_FR = 'Dernière mise à jour : 19 décembre 2026';
/** The refund policy changed later (consultations; cancellation; full refunds within 7 days of the start). */
/** Full refund within this many days after a paid course's first session (self-paced: after enrolment). */
const REFUND_DAYS = 7;
/** Refunds are sent within this many days of the request. */
const REFUND_PAYOUT_DAYS = 14;
const REFUND_UPDATED_EN = 'Last updated: 19 November 2026';
const REFUND_UPDATED_AR = 'آخر تحديث: 19 نوفمبر 2026';
const REFUND_UPDATED_FR = 'Dernière mise à jour : 19 novembre 2026';
/** About us and the delivery policy were added for the payment provider's checklist. */
const ABOUT_UPDATED_EN = 'Last updated: 19 November 2026';
const ABOUT_UPDATED_AR = 'آخر تحديث: 19 نوفمبر 2026';
const ABOUT_UPDATED_FR = 'Dernière mise à jour : 19 novembre 2026';

/**
 * How long it normally takes, after a payment is verified, for access to show in the student's
 * account (business days). Shown in the delivery policy and About us: edit it here.
 */
export const ACCESS_DELIVERY_BUSINESS_DAYS = { min: 1, max: 2 } as const;
const DAYS_EN = `${ACCESS_DELIVERY_BUSINESS_DAYS.min}–${ACCESS_DELIVERY_BUSINESS_DAYS.max} business days`;
const DAYS_AR = `${ACCESS_DELIVERY_BUSINESS_DAYS.min} إلى ${ACCESS_DELIVERY_BUSINESS_DAYS.max} يوم عمل`;
const DAYS_FR = `${ACCESS_DELIVERY_BUSINESS_DAYS.min} à ${ACCESS_DELIVERY_BUSINESS_DAYS.max} jours ouvrés`;

export const policies: Record<PolicySlug, Record<Locale, Policy>> = {
  about: {
    en: {
      title: 'About us',
      description: 'Who runs MLOps MENA Academy, what it offers and how paid courses work.',
      updated: ABOUT_UPDATED_EN,
      sections: [
        {
          heading: 'Who we are',
          body: [
            'MLOps MENA Academy (academy.mlopsmena.com) is the course platform of MLOps MENA Community, a community for ML, MLOps and AI engineers across the Middle East and North Africa, based in Cairo, Egypt.',
            'Our courses are taught in English, in Arabic or in both, by practitioners from the region, and focus on building and running ML and AI systems in production.',
          ],
        },
        {
          heading: 'What we offer',
          body: [
            'Free and paid courses, with live sessions on Google Meet and recordings for enrolled students.',
            'Assignments, quizzes and projects, and a digital certificate for students who meet a course\'s certificate rule. Every certificate can be checked on its public verification page.',
            'Free community live sessions, and paid one-to-one consultations with experts.',
          ],
        },
        {
          heading: 'How paid courses work',
          body: [
            'Each paid course shows its price in Egyptian pounds (EGP) on its course page. You apply from that page; some courses review applications first.',
            `Once you are accepted, you pay by one of the methods shown on the payment page and upload the payment proof. The academy team verifies the payment, normally within ${DAYS_EN}, and then enrols you: the course appears in your academy account with its live-session links and recordings.`,
            'Refunds and cancellations follow our Refund & Cancellation Policy, and how access is delivered is described in our Delivery & Shipping Policy.',
          ],
        },
        {
          heading: 'Contact us',
          businessDetails: true,
          body: ['Questions about a course, a payment or your account? Write to us through {contact}, or use the details below.'],
        },
      ],
    },
    ar: {
      title: 'من نحن',
      description: 'من يدير أكاديمية MLOps MENA، وما الذي تقدمه، وكيف تعمل الدورات المدفوعة.',
      updated: ABOUT_UPDATED_AR,
      sections: [
        {
          heading: 'من نحن',
          body: [
            'أكاديمية MLOps MENA (academy.mlopsmena.com) هي منصة الدورات التابعة لمجتمع MLOps MENA، وهو مجتمع لمهندسي تعلم الآلة وMLOps والذكاء الاصطناعي في الشرق الأوسط وشمال أفريقيا، مقره القاهرة، مصر.',
            'تُقدَّم دوراتنا بالإنجليزية أو بالعربية أو باللغتين، على يد ممارسين من المنطقة، وتركز على بناء أنظمة تعلم الآلة والذكاء الاصطناعي وتشغيلها في بيئة الإنتاج.',
          ],
        },
        {
          heading: 'ما الذي نقدمه',
          body: [
            'دورات مجانية ومدفوعة، بجلسات مباشرة على Google Meet وتسجيلات للطلاب المسجلين.',
            'تكليفات واختبارات ومشروعات، وشهادة رقمية للطلاب الذين يستوفون شروط الشهادة في الدورة. ويمكن التحقق من كل شهادة عبر صفحة التحقق العامة الخاصة بها.',
            'جلسات مجتمعية مباشرة مجانية، واستشارات فردية مدفوعة مع خبراء.',
          ],
        },
        {
          heading: 'كيف تعمل الدورات المدفوعة',
          body: [
            'تعرض كل دورة مدفوعة سعرها بالجنيه المصري (EGP) في صفحتها. تقدّم من تلك الصفحة، وبعض الدورات تراجع الطلبات أولًا.',
            `بعد قبولك، تدفع بإحدى الطرق المعروضة في صفحة الدفع وترفع إثبات الدفع. يتحقق فريق الأكاديمية من الدفع، عادةً خلال ${DAYS_AR}، ثم يسجّلك في الدورة: تظهر الدورة في حسابك على الأكاديمية مع روابط الجلسات المباشرة والتسجيلات.`,
            'يخضع الاسترداد والإلغاء لسياسة الاسترداد والإلغاء، وتشرح سياسة التسليم والشحن كيف تصلك الخدمة.',
          ],
        },
        {
          heading: 'تواصل معنا',
          businessDetails: true,
          body: ['لديك سؤال عن دورة أو عملية دفع أو حسابك؟ راسلنا عبر {contact}، أو استخدم البيانات التالية.'],
        },
      ],
    },
    fr: {
      title: 'À propos',
      description: 'Qui gère MLOps MENA Academy, ce qu’elle propose et comment fonctionnent les cours payants.',
      updated: ABOUT_UPDATED_FR,
      sections: [
        {
          heading: 'Qui sommes-nous',
          body: [
            'MLOps MENA Academy (academy.mlopsmena.com) est la plateforme de cours de MLOps MENA Community, une communauté d’ingénieurs ML, MLOps et IA du Moyen-Orient et d’Afrique du Nord, basée au Caire, en Égypte.',
            'Nos cours sont donnés en anglais, en arabe ou dans les deux langues, par des praticiens de la région, et portent sur la conception et l’exploitation de systèmes de ML et d’IA en production.',
          ],
        },
        {
          heading: 'Ce que nous proposons',
          body: [
            'Des cours gratuits et payants, avec des sessions en direct sur Google Meet et des enregistrements pour les étudiants inscrits.',
            'Des devoirs, des quiz et des projets, et un certificat numérique pour les étudiants qui remplissent les conditions du certificat d’un cours. Chaque certificat peut être vérifié sur sa page de vérification publique.',
            'Des sessions communautaires gratuites en direct, et des consultations individuelles payantes avec des experts.',
          ],
        },
        {
          heading: 'Comment fonctionnent les cours payants',
          body: [
            'Chaque cours payant affiche son prix en livres égyptiennes (EGP) sur sa page. Vous postulez depuis cette page ; certains cours examinent d’abord les candidatures.',
            `Une fois accepté, vous payez avec l’un des moyens indiqués sur la page de paiement et vous téléversez la preuve de paiement. L’équipe de l’académie vérifie le paiement, normalement sous ${DAYS_FR}, puis vous inscrit : le cours apparaît dans votre compte avec les liens des sessions en direct et les enregistrements.`,
            'Les remboursements et annulations suivent notre Politique de remboursement et d’annulation, et la façon dont l’accès vous est fourni est décrite dans notre Politique de livraison.',
          ],
        },
        {
          heading: 'Nous contacter',
          businessDetails: true,
          body: ['Une question sur un cours, un paiement ou votre compte ? Écrivez-nous via {contact}, ou utilisez les coordonnées ci-dessous.'],
        },
      ],
    },
  },

  privacy: {
    en: {
      title: 'Privacy Policy',
      description: 'How MLOps MENA Academy collects, uses and protects your personal data.',
      updated: PRIVACY_UPDATED_EN,
      sections: [
        {
          heading: 'Who we are',
          body: [
            `MLOps MENA Academy (academy.mlopsmena.com) is run by MLOps MENA Community, a volunteer-led community for ML, MLOps and AI practitioners across the Middle East and North Africa. We are responsible for the personal data described here and process it in line with Egypt's Personal Data Protection Law (Law No. 151 of 2020). You can reach us through {contact}.`,
          ],
        },
        {
          heading: 'What we collect',
          body: [
            'Account data: your email address, a hashed password (or your Google account identifier if you sign in with Google), and your language preference.',
            'Profile data you choose to give us: name, phone, country and city, professional background, education, skills, learning goals, links (LinkedIn, GitHub and similar), your Telegram and Discord usernames, and an optional CV.',
            'We ask for your Telegram and Discord usernames once you are in a course: course groups and community help happen there. The academy team uses them to add you to your course\'s groups and to recognise you in the community channels; they are shown to the team only, never on public pages or leaderboards.',
            'If you connect your Telegram account to the academy\'s bot (Profile → Community), we store its Telegram account id and when you connected it, so the bot can let you into the groups of the courses you are enrolled in. You can disconnect it at any time; it is removed when your account is deleted.',
            'Course data: your applications and answers to screening questions (with a copy of your profile as it was when you applied, for the team reviewing it), your enrolment, session progress, where you stopped in each course video (so the learn page can resume it) and the feedback you submit through the academy and, for self-paced courses, the study plan you set (study days, time per day, start date and reminder time), which we use to schedule your lessons, add study days to your private calendar link and send the reminders you asked for.',
            'Assessments and attendance: your quiz answers, the links and files you submit for labs and assignments, your scores and the course team\'s feedback, and your attendance in live sessions (minutes and share of each session, from the Google Meet attendance report the team uploads). Uploaded files are deleted after the retention period set by the academy (180 days by default); scores stay with your course record.',
            'Certificates: the name printed on your certificate, the course, the date and the grade. Each certificate has a public verification page at its serial number, showing that name, the course and the date, so employers can check it; it is kept out of search engines. After your account is deleted and anonymised, the page only says the certificate is no longer available.',
            'Payment proof for paid courses: method, amount, transaction reference, sender name and phone, payment date and a screenshot.',
            'Consultations: the expert, time, length, price and status of each call you book, and the note you write for the expert. The payment method, transfer reference and screenshot you upload (seen only by the academy\'s finance team, and deleted after the retention period). The expert sees your name and note, never your email address or payment details. If the expert has connected Google Calendar, the call is added to their calendar with your email address as a guest, so Google sends you the invitation and the Meet link; the academy reads only when the expert is busy, never what is in their calendar.',
            'Waiting lists: if you ask to be told when a course opens ("Notify me"), your account email address and language. Joining needs an academy account; an entry made without one before that is kept, and linked to your account when you confirm the same address.',
            'Course invitations: if the academy team adds you to a course by your email address, that address, the course, who added you and when, and whether you joined. If you have no account yet, we email you to invite you, a few times at most; you are enrolled only after you sign up and confirm that same address.',
            'Accounts the team creates: the academy team can create a student account for your email address (for example after accepting you outside the site). We email you a link to choose your own password; nobody else sets or knows it. You can delete the account from your profile at any time.',
            'Technical data: basic request logs (page or API route, status and timing) used to keep the service secure and working. Our own logs do not contain your email address, IP address or the content you submit. Our hosting provider (Cloudflare) processes IP addresses to deliver and protect the site.',
          ],
        },
        {
          heading: 'Why we use it, and on what basis',
          body: [
            'To run the courses you apply to (screening applications, verifying payments, giving enrolled students their session links, sending course emails and reminders). This is necessary to provide the service you asked for.',
            'To plan future courses for the community, using aggregated and anonymised profile data. This is in our legitimate interest and does not single you out.',
            'Only with your consent: emailing you about new courses and events. It is off by default and you can withdraw consent at any time from your profile.',
            'We no longer ask whether you are open to job opportunities or want your profile shared with MLOps MENA hiring partners. An answer you gave before stays on your record; to withdraw it, write to us through {contact} and the team will clear it.',
          ],
        },
        {
          heading: 'Points, badges and leaderboards',
          body: [
            'The academy keeps a record of the points you earn (from assessment scores, completed sessions, certificates, and community help that the team adds by hand) and the badges you receive. You see all of it on your dashboard and profile; academy administrators can see it too.',
            "Each course has a leaderboard. You only appear on it if you choose \"Show me on the leaderboard\", and you can hide yourself again at any time. When you appear, other students in that course see only your first name, the first letter of your last name, your points and your badges, never your email or full name. If you don't opt in, you are counted in the number of participants but not named, and only you can see where you would rank.",
            'Leaderboard badges (such as "Top of the week") are given to the top students whether or not they opted in. They stay private to you unless you choose to appear on the leaderboard.',
            'Your points, badges and leaderboard choices are included in your data download and are deleted when your account is anonymised after deletion. A deleted account disappears from leaderboards straight away.',
            'Challenges: when you enter one, we keep the link and note you send and the team\'s review. The academy team and the course staff who review challenges see them. The public challenges page shows how many people finished each challenge, and your first name and the first letter of your last name only if you tick "Show my name on the public challenges page" (off by default; you can untick it at any time). Your entries are in your data download and are deleted when your account is anonymised.',
          ],
        },
        {
          heading: 'Live sessions and recordings',
          body: [
            'Live sessions are held on Google Meet and are usually recorded. Recordings of free courses are published on YouTube; recordings of paid courses are shared only with enrolled students. If you speak, turn on your camera or write in the chat during a recorded session, that may appear in the recording. You can take part with your camera and microphone off and ask questions in the chat under any display name.',
          ],
        },
        {
          heading: 'Speakers',
          body: [
            'If you sign up as a speaker, we keep your speaker application (name, phone or WhatsApp, LinkedIn, an optional GitHub link, title and company, country, short bio, an optional photo link, how you heard about us and, if a community member referred you, that member\'s name, topics, whether you propose a session, a course or a podcast and its optional details, format, language and preferred months), the team\'s decision and note, and the slots you book with the title, abstract and details you give.',
            'We use it to review your application, plan and announce your session, and contact you about it. When you book or cancel a slot, the academy\'s session team is emailed your name, email, the time and the session details. When we approve you, we create a public speaker page from your name, title, bio, photo and LinkedIn; you can ask us to change it at any time.',
            'Your application and bookings are included when you download your data. Deleting your account releases your upcoming bookings and, after 30 days, removes your application. Your public speaker page and past sessions stay as part of the community\'s session history unless you ask us to remove them through {contact}.',
          ],
        },
        {
          heading: 'Google Calendar for consultation experts',
          body: [
            'Experts who give consultation calls can connect their Google Calendar from their expert page. Students never connect a calendar. When an expert connects, Google asks them to allow two things: seeing when they are busy (free/busy only, without event titles, guests or details), and creating, changing and deleting events in calendars they own.',
            'We use this only to run the expert\'s calls: busy times hide the slots the expert cannot take, and for each confirmed call we add one event to the expert\'s calendar, with a Google Meet link and the student as the guest, then move or delete that same event if the call is moved or cancelled. We never read, list or change the expert\'s other events.',
            'We keep the Google account email the expert connected and an access token that lets us do the above, encrypted in our database, plus the id of each event we created. We do not share this data, sell it, use it for advertising, or use it to train AI or machine-learning models, and no one at the academy can read the expert\'s calendar. The expert can disconnect at any time from their expert page or from their Google Account\'s third-party access settings; we then delete the token and stop using their calendar.',
            "MLOps MENA Academy's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
          ],
        },
        {
          heading: 'Payment screenshots and CVs',
          body: [
            'Screenshots and CVs are stored in a private storage bucket. Only academy administrators can open them, through links that expire within five minutes, and every view is logged.',
            'Payment screenshots and CVs are deleted automatically after 180 days. The payment record itself (amount, reference, method, dates and decision) is kept for accounting.',
          ],
        },
        {
          heading: 'Who we share it with',
          body: [
            'We do not sell your data. We use service providers to operate the academy: hosting and private file storage (Cloudflare), the database (Neon), email delivery (Resend), error tracking without personal details (Sentry, when enabled), and Google (Meet, YouTube and Drive) to deliver sessions and recordings. Some of these providers process data outside Egypt; we only use providers that protect it with appropriate security and contractual safeguards.',
            "The academy team who screen applications (administrators, who may include course instructors) can see your application and profile. For paid courses, your Google account email is shared with the course's Drive folder so you can access recordings.",
          ],
        },
        {
          heading: 'How long we keep it',
          body: [
            'Your account and profile are kept until you delete your account (an uploaded CV is deleted after 180 days). Applications and enrolments are kept for course records and certificates. Deleted accounts are blocked immediately and anonymised after 30 days; payment records are kept in anonymised form for accounting.',
            'You stay on a waiting list until you leave it (every waiting-list email has a link to leave) or delete your account. We email you about that course only.',
            'A course invitation that is never used is deleted after 180 days, or when you delete your account. Once you join through it, it is kept with your enrolment and deleted when your account is anonymised.',
            'Encrypted database backups are kept for up to 30 days, so deleted data disappears from them within 30 days after anonymisation.',
          ],
        },
        {
          heading: 'Your rights',
          body: [
            'You can view and edit your profile at any time, download all your data as a JSON file, and delete your account from your profile page. You can also ask us to correct, restrict or explain how we process your data.',
            'The academy team (administrators) can also correct or remove details in your profile or speaker application, or delete your account, for example when you ask them to. They never accept the Terms or give a consent for you, and every change is recorded in an internal audit log (who changed what, never the values).',
            `To exercise any right or raise a concern, write to us through {contact}. We respond within the time limits set by law. You may also complain to Egypt's Personal Data Protection Center.`,
          ],
        },
        {
          heading: 'Age',
          body: ['The academy is for adults. You must be at least 18 to use it, and you confirm this when you accept the Terms while completing your profile.'],
        },
        {
          heading: 'Cookies',
          body: [
            'We use essential cookies for your sign-in session and your language preference. Microsoft Clarity (below) may set its own analytics cookies; it sets none for visitors from the EEA, the UK and Switzerland. We use no advertising cookies.',
          ],
        },
        {
          id: 'analytics',
          heading: 'Visitor analytics',
          body: [
            'To improve the academy we measure how its public pages are used. We never measure the admin and teaching screens, sign-in and password pages, your profile and dashboard, applications and payment proof, contact and booking forms, or quizzes and exams, and we never send your name, email or account id to these tools.',
            'Umami (umami.is, data stored in the EU) counts page views and a few actions: which courses are opened, which catalog filters are used, clicks on "Apply" or "Enrol", and when a lesson video starts. It uses no cookies and does not identify you. Its data is kept for 6 months.',
            'Microsoft Clarity (clarity.microsoft.com) shows where visitors click and scroll on public pages (heatmaps and anonymised recordings). Anything you type is hidden, it does not run on the pages listed above, and it does not run if Do Not Track or Global Privacy Control is on. Its data is kept for 30 days.',
            'The academy also keeps its own page analytics, in its own database and shared with no one: which pages are opened, for how long, how far down they are scrolled, and where on the page people click (never what you type). Your browser keeps a random id for this, with no cookie. If you are signed in, these page views are linked to your account, so the academy team can follow up when someone stops at the payment step; only one team account can see them. Admin and teaching screens and secret links are never recorded, and on personal pages only the position of a click is kept. We respect "Do Not Track" and Global Privacy Control. This data is kept for 180 days.',
          ],
        },
        {
          heading: 'Changes',
          body: ['If we change this policy in a way that matters, we will tell you by email or on the site before it takes effect.'],
        },
      ],
    },
    ar: {
      title: 'سياسة الخصوصية',
      description: 'كيف تجمع أكاديمية MLOps MENA بياناتك الشخصية وتستخدمها وتحميها.',
      updated: PRIVACY_UPDATED_AR,
      sections: [
        {
          heading: 'من نحن',
          body: [
            `يدير مجتمع MLOps MENA أكاديمية MLOps MENA ‏(academy.mlopsmena.com)، وهو مجتمع تطوعي لممارسي تعلم الآلة وMLOps والذكاء الاصطناعي في منطقة الشرق الأوسط وشمال أفريقيا. نحن المسؤولون عن البيانات الشخصية الموضحة هنا، ونعالجها وفقًا لقانون حماية البيانات الشخصية المصري (القانون رقم 151 لسنة 2020). يمكنك التواصل معنا عبر {contact}.`,
          ],
        },
        {
          heading: 'ما الذي نجمعه',
          body: [
            'بيانات الحساب: بريدك الإلكتروني، وكلمة مرور مشفرة (أو معرّف حساب Google إذا سجلت الدخول عبر Google)، ولغتك المفضلة.',
            'بيانات الملف الشخصي التي تختار مشاركتها: الاسم والهاتف والدولة والمدينة والخلفية المهنية والتعليم والمهارات وأهداف التعلم والروابط (مثل LinkedIn وGitHub) واسما المستخدم على Telegram وDiscord وسيرة ذاتية اختيارية.',
            'نطلب اسمي المستخدم على Telegram وDiscord بعد انضمامك إلى دورة، لأن مجموعات الدورات ومساعدة المجتمع تتم هناك. يستخدمهما فريق الأكاديمية لإضافتك إلى مجموعات دورتك والتعرف عليك في قنوات المجتمع، ولا يظهران إلا للفريق، ولا يُعرضان أبدًا في الصفحات العامة أو لوحات المتصدرين.',
            'إذا ربطت حسابك على Telegram ببوت الأكاديمية (الملف الشخصي ← المجتمع)، نحفظ معرّف حسابك على Telegram وتاريخ الربط، ليتمكن البوت من إدخالك إلى مجموعات الدورات المسجّل فيها. يمكنك إلغاء الربط في أي وقت، ويُحذف عند حذف حسابك.',
            'بيانات الدورات: طلباتك وإجاباتك على أسئلة القبول (مع نسخة من ملفك الشخصي كما كان وقت التقديم، للفريق الذي يراجع طلبك)، وتسجيلك، وتقدمك في الجلسات، والموضع الذي توقفت عنده في كل فيديو من فيديوهات الدورة (لتكمل المشاهدة من عنده)، والتقييمات التي ترسلها عبر الأكاديمية، وفي الدورات الذاتية خطة الدراسة التي تضعها (أيام الدراسة والوقت اليومي وتاريخ البدء ووقت التذكير)، ونستخدمها لجدولة دروسك وإضافة أيام الدراسة إلى رابط تقويمك الخاص وإرسال التذكيرات التي طلبتها.',
            'التقييمات والحضور: إجاباتك في الاختبارات، والروابط والملفات التي ترسلها للمعامل والواجبات، ودرجاتك وملاحظات فريق الدورة، وحضورك في الجلسات المباشرة (الدقائق ونسبة كل جلسة، من تقرير حضور Google Meet الذي يرفعه الفريق). تُحذف الملفات المرفوعة بعد مدة الاحتفاظ التي تحددها الأكاديمية (180 يومًا افتراضيًا)، وتبقى الدرجات ضمن سجل دورتك.',
            'الشهادات: الاسم المطبوع على شهادتك والدورة والتاريخ والتقدير. لكل شهادة صفحة تحقق عامة برقمها التسلسلي تعرض ذلك الاسم والدورة والتاريخ ليتمكن أصحاب العمل من التحقق منها، وهي مستبعدة من محركات البحث. بعد حذف حسابك وتجهيل بياناته، تكتفي الصفحة بالإشارة إلى أن الشهادة لم تعد متاحة.',
            'إثبات الدفع للدورات المدفوعة: طريقة الدفع والمبلغ والرقم المرجعي للعملية واسم المرسل ورقمه وتاريخ الدفع ولقطة شاشة.',
            'الاستشارات: الخبير وموعد كل مكالمة تحجزها ومدتها وسعرها وحالتها، والملاحظة التي تكتبها للخبير. وطريقة الدفع والرقم المرجعي للتحويل وصورة التحويل التي ترفعها (لا يراها إلا فريق المالية بالأكاديمية، وتُحذف بعد مدة الاحتفاظ). يرى الخبير اسمك وملاحظتك فقط، ولا يرى بريدك الإلكتروني ولا بيانات الدفع. إذا ربط الخبير تقويم Google، تُضاف المكالمة إلى تقويمه وبريدك ضيفًا فيها، فيرسل Google إليك الدعوة ورابط Meet؛ ولا تقرأ الأكاديمية من تقويمه إلا أوقات انشغاله، لا محتواه.',
            'قوائم الانتظار: إذا طلبت إبلاغك عند فتح التسجيل في دورة («أبلغني»)، بريد حسابك الإلكتروني ولغتك. الانضمام يحتاج إلى حساب في الأكاديمية؛ وما سُجّل قبل ذلك بدون حساب نحتفظ به، ونربطه بحسابك عندما تؤكد العنوان نفسه.',
            'دعوات الدورات: إذا أضافك فريق الأكاديمية إلى دورة بعنوان بريدك الإلكتروني، نحفظ هذا العنوان والدورة ومن أضافك ومتى، وهل انضممت. إن لم يكن لديك حساب بعد، نراسلك لدعوتك بضع مرات على الأكثر، ولا نسجّلك إلا بعد أن تنشئ حسابًا وتؤكد العنوان نفسه.',
            'الحسابات التي ينشئها الفريق: يمكن لفريق الأكاديمية إنشاء حساب طالب بعنوان بريدك (مثلًا بعد قبولك خارج الموقع). نرسل إليك رابطًا لتختار كلمة مرورك بنفسك، ولا أحد غيرك يضعها أو يعرفها. ويمكنك حذف الحساب من ملفك الشخصي في أي وقت.',
            'بيانات تقنية: سجلات طلبات أساسية (الصفحة أو مسار الواجهة البرمجية، وحالة الطلب، ومدته) لإبقاء الخدمة آمنة وتعمل. لا تتضمن سجلاتنا بريدك الإلكتروني أو عنوان IP أو المحتوى الذي ترسله. ويعالج مزود الاستضافة لدينا (Cloudflare) عناوين IP لتقديم الموقع وحمايته.',
          ],
        },
        {
          heading: 'لماذا نستخدمها وعلى أي أساس',
          body: [
            'لتشغيل الدورات التي تقدم عليها (مراجعة الطلبات، والتحقق من المدفوعات، وإتاحة روابط الجلسات للطلاب المسجلين، وإرسال رسائل الدورة والتذكيرات). وهذا ضروري لتقديم الخدمة التي طلبتها.',
            'لتخطيط الدورات المستقبلية للمجتمع باستخدام بيانات مجمّعة ومجهولة الهوية، وهذا في إطار مصلحتنا المشروعة ولا يحدد هويتك.',
            'فقط بموافقتك: مراسلتك بشأن الدورات والفعاليات الجديدة. هذا غير مفعّل افتراضيًا، ويمكنك سحب موافقتك في أي وقت من ملفك الشخصي.',
            'لم نعد نسأل إن كنت منفتحًا على فرص العمل أو تريد مشاركة ملفك مع شركاء التوظيف لدى MLOps MENA. تبقى إجابتك السابقة محفوظة في سجلك؛ ولسحبها راسلنا عبر {contact} وسيحذفها الفريق.',
          ],
        },
        {
          heading: 'النقاط والشارات ولوحات الصدارة',
          body: [
            'تحتفظ الأكاديمية بسجل للنقاط التي تكسبها (من درجات التقييمات والجلسات المكتملة والشهادات، ومن مساعدة المجتمع التي يضيفها الفريق يدويًا) وبالشارات التي تحصل عليها. تراها كلها في لوحة التحكم وملفك الشخصي، ويمكن لمسؤولي الأكاديمية الاطلاع عليها أيضًا.',
            'لكل دورة لوحة صدارة، ولا تظهر فيها إلا إذا اخترت «أظهرني في لوحة الصدارة»، ويمكنك إخفاء نفسك مرة أخرى في أي وقت. وعند ظهورك لا يرى طلاب الدورة الآخرون إلا اسمك الأول والحرف الأول من اسم العائلة ونقاطك وشاراتك، ولا يرون بريدك الإلكتروني أو اسمك الكامل أبدًا. وإن لم تختر الظهور فإنك تُحتسب ضمن عدد المشاركين دون ذكر اسمك، ولا يرى ترتيبك المحتمل غيرك.',
            'تُمنح شارات لوحة الصدارة (مثل «الأفضل هذا الأسبوع») لأصحاب أعلى النقاط سواء اختاروا الظهور أم لا، وتبقى خاصة بك ما لم تختر الظهور في اللوحة.',
            'تُضمَّن نقاطك وشاراتك واختياراتك للوحات الصدارة في ملف بياناتك عند تنزيله، وتُحذف عند تجهيل بيانات حسابك بعد حذفه. ويختفي الحساب المحذوف من لوحات الصدارة فورًا.',
            'التحدّيات: عندما تشارك في تحدٍّ نحتفظ بالرابط والملاحظة اللذين ترسلهما وبمراجعة الفريق. يراها فريق الأكاديمية وفريق الدورة الذي يراجع التحدّيات. وتعرض صفحة التحدّيات العامة عدد من أنجزوا كل تحدٍّ، ولا تعرض اسمك الأول والحرف الأول من اسم العائلة إلا إذا اخترت «أظهر اسمي في صفحة التحدّيات العامة» (غير مفعّل افتراضيًا، ويمكنك إلغاؤه في أي وقت). تُضمَّن مشاركاتك في ملف بياناتك عند تنزيله، وتُحذف عند تجهيل بيانات حسابك.',
          ],
        },
        {
          heading: 'الجلسات المباشرة والتسجيلات',
          body: [
            'تُعقد الجلسات المباشرة على Google Meet وتُسجَّل عادةً. تُنشر تسجيلات الدورات المجانية على YouTube، بينما تُتاح تسجيلات الدورات المدفوعة للطلاب المسجلين فقط. إذا تحدثت أو فتحت الكاميرا أو كتبت في المحادثة أثناء جلسة مسجلة، فقد يظهر ذلك في التسجيل. يمكنك المشاركة والكاميرا والميكروفون مغلقان، وطرح أسئلتك في المحادثة بأي اسم عرض تختاره.',
          ],
        },
        {
          heading: 'المتحدثون',
          body: [
            'إذا سجلت متحدثًا، نحتفظ بطلبك (الاسم، والهاتف أو واتساب، وLinkedIn، ورابط GitHub اختياري، والمسمى الوظيفي والشركة، والدولة، ونبذة قصيرة، ورابط صورة اختياري، وكيف عرفت عنا، واسم عضو المجتمع الذي رشّحك إن وُجد، والمجالات، وهل تقترح جلسة أو دورة أو بودكاست وتفاصيله الاختيارية، وشكلها ولغتها، والأشهر المفضلة)، وقرار الفريق وملاحظته، والمواعيد التي تحجزها مع العنوان والملخص والتفاصيل التي تقدمها.',
            'نستخدم هذه البيانات لمراجعة طلبك وتخطيط جلستك والإعلان عنها والتواصل معك بشأنها. عند حجز موعد أو إلغائه، يصل فريقَ الجلسات في الأكاديمية بريدٌ فيه اسمك وبريدك الإلكتروني والموعد وتفاصيل الجلسة. وعند الموافقة على طلبك ننشئ لك صفحة متحدث عامة من اسمك ومسماك الوظيفي ونبذتك وصورتك ورابط LinkedIn، ويمكنك أن تطلب تعديلها في أي وقت.',
            'يُضمَّن طلبك وحجوزاتك عند تنزيل بياناتك. وعند حذف حسابك تُلغى حجوزاتك القادمة، ويُحذف طلبك بعد 30 يومًا. تبقى صفحتك العامة وجلساتك السابقة ضمن سجل جلسات المجتمع ما لم تطلب حذفها عبر {contact}.',
          ],
        },
        {
          heading: 'تقويم Google لخبراء الاستشارات',
          body: [
            'يمكن للخبراء الذين يقدمون مكالمات الاستشارة ربط تقويم Google من صفحة الخبير الخاصة بهم. لا يربط الطلاب أي تقويم. عند الربط، يطلب Google من الخبير السماح بأمرين: معرفة أوقات انشغاله (أوقات الانشغال فقط، دون عناوين المواعيد أو ضيوفها أو تفاصيلها)، وإنشاء المواعيد وتعديلها وحذفها في التقويمات التي يملكها.',
            'نستخدم ذلك لتشغيل مكالمات الخبير فقط: تُخفي أوقات الانشغال المواعيد التي لا يستطيع الخبير أخذها، ولكل مكالمة مؤكدة نضيف موعدًا واحدًا إلى تقويم الخبير برابط Google Meet والطالب ضيفًا فيه، ثم ننقل الموعد نفسه أو نحذفه إذا تغيّر موعد المكالمة أو أُلغيت. لا نقرأ مواعيد الخبير الأخرى ولا نعرضها ولا نغيّرها.',
            'نحتفظ ببريد حساب Google الذي ربطه الخبير، ورمز وصول يتيح لنا ما سبق مشفرًا في قاعدة بياناتنا، ومعرّف كل موعد أنشأناه. لا نشارك هذه البيانات ولا نبيعها ولا نستخدمها للإعلانات ولا لتدريب نماذج الذكاء الاصطناعي أو تعلم الآلة، ولا يستطيع أي شخص في الأكاديمية قراءة تقويم الخبير. يمكن للخبير إلغاء الربط في أي وقت من صفحة الخبير أو من إعدادات وصول الجهات الخارجية في حساب Google، فنحذف الرمز ونتوقف عن استخدام تقويمه.',
            'يلتزم استخدام أكاديمية MLOps MENA للمعلومات التي تتلقاها من واجهات Google البرمجية ونقلها بسياسة بيانات المستخدمين لخدمات Google API (Google API Services User Data Policy)، بما في ذلك متطلبات الاستخدام المحدود (Limited Use).',
          ],
        },
        {
          heading: 'لقطات الدفع والسير الذاتية',
          body: [
            'تُخزَّن لقطات الشاشة والسير الذاتية في مساحة تخزين خاصة. لا يمكن فتحها إلا لمسؤولي الأكاديمية عبر روابط تنتهي صلاحيتها خلال خمس دقائق، ويُسجَّل كل اطلاع عليها.',
            'تُحذف لقطات الدفع والسير الذاتية تلقائيًا بعد 180 يومًا، بينما يُحتفظ بسجل الدفع نفسه (المبلغ والرقم المرجعي والطريقة والتواريخ والقرار) لأغراض محاسبية.',
          ],
        },
        {
          heading: 'مع من نشاركها',
          body: [
            'لا نبيع بياناتك. نستعين بمزودي خدمات لتشغيل الأكاديمية: الاستضافة والتخزين الخاص للملفات (Cloudflare)، وقاعدة البيانات (Neon)، وإرسال البريد (Resend)، وتتبع الأخطاء دون بيانات شخصية (Sentry، عند تفعيله)، وGoogle ‏(Meet وYouTube وDrive) لتقديم الجلسات والتسجيلات. يعالج بعض هؤلاء المزودين البيانات خارج مصر، ولا نستعين إلا بمزودين يحمونها بضمانات أمنية وتعاقدية مناسبة.',
            'يمكن لفريق الأكاديمية الذي يراجع الطلبات (المسؤولون، وقد يكون من بينهم محاضرو الدورة) الاطلاع على طلبك وملفك الشخصي. وفي الدورات المدفوعة، يُشارك بريد حساب Google الخاص بك مع مجلد Drive الخاص بالدورة لتتمكن من الوصول إلى التسجيلات.',
          ],
        },
        {
          heading: 'مدة الاحتفاظ بالبيانات',
          body: [
            'نحتفظ بحسابك وملفك الشخصي حتى تحذف حسابك (وتُحذف السيرة الذاتية المرفوعة بعد 180 يومًا). ونحتفظ بالطلبات والتسجيلات لسجلات الدورات والشهادات. تُوقف الحسابات المحذوفة فورًا وتُجهَّل بياناتها بعد 30 يومًا، مع الاحتفاظ بسجلات الدفع بشكل مجهول الهوية لأغراض محاسبية.',
            'تبقى في قائمة الانتظار حتى تغادرها (كل رسالة من قائمة الانتظار فيها رابط للمغادرة) أو تحذف حسابك. ولا نراسلك إلا بخصوص تلك الدورة.',
            'تُحذف دعوة الدورة التي لا تُستخدم بعد 180 يومًا أو عند حذف حسابك. وإذا انضممت من خلالها، تُحفظ مع تسجيلك وتُحذف عند تجهيل بيانات حسابك.',
            'نحتفظ بنسخ احتياطية مشفرة من قاعدة البيانات لمدة أقصاها 30 يومًا، لذا تختفي البيانات المحذوفة منها خلال 30 يومًا بعد التجهيل.',
          ],
        },
        {
          heading: 'حقوقك',
          body: [
            'يمكنك عرض ملفك الشخصي وتعديله في أي وقت، وتنزيل جميع بياناتك كملف JSON، وحذف حسابك من صفحة ملفك الشخصي. ويمكنك أيضًا أن تطلب منا تصحيح بياناتك أو تقييد معالجتها أو توضيح كيفية معالجتها.',
            'يستطيع فريق الأكاديمية (المشرفون) أيضًا تصحيح بيانات ملفك أو طلبك متحدثًا أو حذف بعضها، أو حذف حسابك، مثلًا عندما تطلب ذلك. لا يقبلون الشروط ولا يمنحون أي موافقة نيابةً عنك، وكل تغيير يُسجَّل في سجل تدقيق داخلي (من غيّر ماذا، دون القيم نفسها).',
            `لممارسة أي حق أو تقديم شكوى، راسلنا عبر {contact}، وسنرد خلال المدد التي يحددها القانون. ويمكنك أيضًا تقديم شكوى إلى مركز حماية البيانات الشخصية في مصر.`,
          ],
        },
        {
          heading: 'السن',
          body: ['الأكاديمية مخصصة للبالغين. يجب ألا يقل عمرك عن 18 عامًا لاستخدامها، وتؤكد ذلك عند موافقتك على الشروط أثناء إكمال ملفك الشخصي.'],
        },
        {
          heading: 'ملفات تعريف الارتباط (Cookies)',
          body: [
            'نستخدم ملفات تعريف الارتباط الأساسية لجلسة تسجيل الدخول وتفضيل اللغة. وقد يضع Microsoft Clarity (انظر أدناه) ملفات تعريف ارتباط تحليلية خاصة به، ولا يضع أيًّا منها لزوار المنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا. لا نستخدم ملفات تعريف ارتباط إعلانية.',
          ],
        },
        {
          id: 'analytics',
          heading: 'تحليل استخدام الموقع',
          body: [
            'لتحسين الأكاديمية نقيس كيف تُستخدم صفحاتها العامة. لا نقيس أبدًا شاشات الإدارة والتدريس، ولا صفحات تسجيل الدخول وكلمة المرور، ولا ملفك الشخصي ولوحتك، ولا الطلبات وإثبات الدفع، ولا نماذج التواصل والحجز، ولا الاختبارات، ولا نرسل اسمك أو بريدك الإلكتروني أو رقم حسابك إلى هذه الأدوات.',
            'يحسب Umami (umami.is، وبياناته محفوظة في الاتحاد الأوروبي) زيارات الصفحات وبعض الأفعال: الدورات التي تُفتح، وفلاتر الكتالوج المستخدمة، والضغط على "التقديم" أو "التسجيل"، وبدء تشغيل فيديو الدرس. لا يستخدم ملفات تعريف الارتباط ولا يحدد هويتك، وتُحفظ بياناته 6 أشهر.',
            'يوضح Microsoft Clarity (clarity.microsoft.com) أين يضغط الزوار وإلى أين يمرّرون في الصفحات العامة (خرائط حرارية وتسجيلات مجهّلة). يخفي أي نص تكتبه، ولا يعمل في الصفحات المذكورة أعلاه، ولا يعمل إذا كان إعداد "عدم التتبع" أو التحكم العالمي في الخصوصية مفعّلًا. تُحفظ بياناته 30 يومًا.',
            'تحتفظ الأكاديمية أيضًا بتحليلاتها الخاصة للصفحات، في قاعدة بياناتها ودون مشاركتها مع أي جهة: الصفحات التي تُفتح، ومدة البقاء عليها، وإلى أي مدى يُمرَّر فيها، وأين يضغط الناس في الصفحة (وليس ما تكتبه أبدًا). يحتفظ متصفحك لهذا الغرض بمعرّف عشوائي دون ملفات تعريف ارتباط. إذا كنت مسجّل الدخول فإن مشاهداتك للصفحات ترتبط بحسابك، ليتمكن فريق الأكاديمية من المتابعة مع من يتوقف عند خطوة الدفع، ولا يراها إلا حساب واحد من الفريق. لا تُسجَّل أبدًا شاشات الإدارة والتدريس والروابط السرية، وفي الصفحات الشخصية يُحفظ موضع الضغطة فقط. نحترم إعداد "عدم التتبع" (Do Not Track) والتحكم العالمي في الخصوصية (GPC). تُحفظ هذه البيانات 180 يومًا.',
          ],
        },
        {
          heading: 'التغييرات',
          body: ['إذا غيّرنا هذه السياسة بشكل مهم، فسنخبرك عبر البريد الإلكتروني أو على الموقع قبل سريان التغيير.'],
        },
      ],
    },
    fr: {
      title: 'Politique de confidentialité',
      description: 'Comment MLOps MENA Academy collecte, utilise et protège vos données personnelles.',
      updated: PRIVACY_UPDATED_FR,
      sections: [
        {
          heading: 'Qui sommes-nous',
          body: [
            `MLOps MENA Academy (academy.mlopsmena.com) est gérée par MLOps MENA Community, une communauté animée par des bénévoles pour les praticiens du ML, du MLOps et de l’IA au Moyen-Orient et en Afrique du Nord. Nous sommes responsables des données personnelles décrites ici et les traitons conformément à la loi égyptienne sur la protection des données personnelles (loi n° 151 de 2020). Vous pouvez nous joindre via {contact}.`,
          ],
        },
        {
          heading: 'Ce que nous collectons',
          body: [
            'Données de compte : votre adresse e-mail, un mot de passe haché (ou l’identifiant de votre compte Google si vous vous connectez avec Google) et votre langue préférée.',
            'Les données de profil que vous choisissez de nous donner : nom, téléphone, pays et ville, parcours professionnel, formation, compétences, objectifs d’apprentissage, liens (LinkedIn, GitHub, etc.), vos noms d’utilisateur Telegram et Discord, et un CV facultatif.',
            'Vos noms d’utilisateur Telegram et Discord sont nécessaires pour postuler à un cours : les groupes de cours et l’entraide de la communauté s’y déroulent. L’équipe de l’académie les utilise pour vous ajouter aux groupes de votre cours et vous reconnaître dans les canaux de la communauté ; ils ne sont visibles que par l’équipe, jamais sur des pages publiques ou des classements.',
            'Si vous connectez votre compte Telegram au bot de l’académie (Profil → Communauté), nous enregistrons l’identifiant de votre compte Telegram et la date de connexion, pour que le bot puisse vous faire entrer dans les groupes des cours auxquels vous êtes inscrit. Vous pouvez le déconnecter à tout moment ; il est supprimé lorsque votre compte est supprimé.',
            'Données de cours : vos candidatures et vos réponses aux questions de sélection (avec une copie de votre profil tel qu’il était au moment de la candidature, pour l’équipe qui l’examine), votre inscription, votre progression dans les sessions, l’endroit où vous vous êtes arrêté dans chaque vidéo de cours (pour que la page d’apprentissage reprenne au bon endroit), les avis que vous envoyez via l’académie et, pour les cours en autonomie, le plan d’étude que vous définissez (jours d’étude, temps par jour, date de début et heure de rappel), que nous utilisons pour planifier vos leçons, ajouter les jours d’étude à votre lien d’agenda privé et envoyer les rappels que vous avez demandés.',
            'Évaluations et présence : vos réponses aux quiz, les liens et fichiers que vous rendez pour les travaux pratiques et les devoirs, vos notes et les retours de l’équipe du cours, ainsi que votre présence aux sessions en direct (minutes et part de chaque session, d’après le rapport de présence Google Meet téléversé par l’équipe). Les fichiers téléversés sont supprimés après la durée de conservation fixée par l’académie (180 jours par défaut) ; les notes restent dans votre dossier de cours.',
            'Certificats : le nom imprimé sur votre certificat, le cours, la date et la mention. Chaque certificat a une page de vérification publique à son numéro de série, qui affiche ce nom, le cours et la date, pour que les employeurs puissent le vérifier ; elle n’est pas indexée par les moteurs de recherche. Une fois votre compte supprimé et anonymisé, la page indique seulement que le certificat n’est plus disponible.',
            'Preuve de paiement pour les cours payants : moyen, montant, référence de transaction, nom et téléphone de l’émetteur, date du paiement et une capture d’écran.',
            'Consultations : l’expert, l’heure, la durée, le prix et le statut de chaque appel que vous réservez, et la note que vous écrivez pour l’expert. Le moyen de paiement, la référence du virement et la capture d’écran que vous téléversez (vus uniquement par l’équipe financière de l’académie, et supprimés après la durée de conservation). L’expert voit votre nom et votre note, jamais votre adresse e-mail ni vos informations de paiement. Si l’expert a connecté Google Agenda, l’appel est ajouté à son agenda avec votre adresse e-mail comme invité, afin que Google vous envoie l’invitation et le lien Meet ; l’académie lit uniquement les créneaux où l’expert est occupé, jamais le contenu de son agenda.',
            'Listes d’attente : si vous demandez à être prévenu à l’ouverture d’un cours (« Me prévenir »), l’adresse e-mail et la langue de votre compte. L’inscription nécessite un compte ; une inscription faite sans compte avant ce changement est conservée et rattachée à votre compte lorsque vous confirmez la même adresse.',
            'Invitations à un cours : si l’équipe de l’académie vous ajoute à un cours par votre adresse e-mail, cette adresse, le cours, qui vous a ajouté et quand, et si vous avez rejoint le cours. Si vous n’avez pas encore de compte, nous vous écrivons pour vous inviter, quelques fois au plus ; vous n’êtes inscrit qu’après avoir créé un compte et confirmé cette même adresse.',
            'Comptes créés par l’équipe : l’équipe de l’académie peut créer un compte étudiant pour votre adresse e-mail (par exemple après vous avoir accepté en dehors du site). Nous vous envoyons un lien pour choisir votre propre mot de passe ; personne d’autre ne le définit ni ne le connaît. Vous pouvez supprimer le compte depuis votre profil à tout moment.',
            'Données techniques : des journaux de requêtes basiques (page ou route d’API, statut et durée) utilisés pour assurer la sécurité et le bon fonctionnement du service. Nos propres journaux ne contiennent ni votre adresse e-mail, ni votre adresse IP, ni le contenu que vous envoyez. Notre hébergeur (Cloudflare) traite les adresses IP pour diffuser et protéger le site.',
          ],
        },
        {
          heading: 'Pourquoi nous les utilisons, et sur quelle base',
          body: [
            'Pour faire fonctionner les cours auxquels vous postulez (sélection des candidatures, vérification des paiements, envoi des liens de session aux étudiants inscrits, e-mails et rappels de cours). C’est nécessaire pour fournir le service que vous avez demandé.',
            'Pour planifier les futurs cours de la communauté, à partir de données de profil agrégées et anonymisées. Cela relève de notre intérêt légitime et ne vous identifie pas individuellement.',
            'Uniquement avec votre consentement : vous écrire au sujet de nouveaux cours et événements. C’est désactivé par défaut et vous pouvez retirer votre consentement à tout moment depuis votre profil.',
            'Nous ne demandons plus si vous êtes ouvert à des opportunités d’emploi ou si vous souhaitez que votre profil soit partagé avec les partenaires recruteurs de MLOps MENA. Une réponse donnée auparavant reste dans votre dossier ; pour la retirer, écrivez-nous via {contact} et l’équipe l’effacera.',
          ],
        },
        {
          heading: 'Points, badges et classements',
          body: [
            'L’académie garde une trace des points que vous gagnez (notes aux évaluations, sessions suivies, certificats et entraide dans la communauté ajoutée manuellement par l’équipe) et des badges que vous recevez. Vous voyez tout cela sur votre tableau de bord et votre profil ; les administrateurs de l’académie peuvent aussi le voir.',
            'Chaque cours a un classement. Vous n’y apparaissez que si vous choisissez « M’afficher dans le classement », et vous pouvez vous masquer à nouveau à tout moment. Lorsque vous apparaissez, les autres étudiants du cours ne voient que votre prénom, l’initiale de votre nom, vos points et vos badges, jamais votre e-mail ni votre nom complet. Si vous ne l’activez pas, vous êtes compté dans le nombre de participants sans être nommé, et vous seul voyez votre rang.',
            'Les badges de classement (comme « Meilleur de la semaine ») sont attribués aux meilleurs étudiants, qu’ils aient choisi d’apparaître ou non. Ils restent privés sauf si vous choisissez d’apparaître dans le classement.',
            'Vos points, badges et choix de classement sont inclus dans le téléchargement de vos données et sont supprimés lorsque votre compte est anonymisé après sa suppression. Un compte supprimé disparaît immédiatement des classements.',
            'Défis : lorsque vous participez à un défi, nous conservons le lien et la note que vous envoyez ainsi que l’évaluation de l’équipe. L’équipe de l’académie et l’équipe pédagogique qui évaluent les défis les voient. La page publique des défis indique combien de personnes ont terminé chaque défi, et affiche votre prénom et l’initiale de votre nom uniquement si vous cochez « Afficher mon nom sur la page publique des défis » (désactivé par défaut ; vous pouvez le décocher à tout moment). Vos participations figurent dans le téléchargement de vos données et sont supprimées lorsque votre compte est anonymisé.',
          ],
        },
        {
          heading: 'Sessions en direct et enregistrements',
          body: [
            'Les sessions en direct ont lieu sur Google Meet et sont généralement enregistrées. Les enregistrements des cours gratuits sont publiés sur YouTube ; ceux des cours payants ne sont partagés qu’avec les étudiants inscrits. Si vous parlez, activez votre caméra ou écrivez dans le chat pendant une session enregistrée, cela peut apparaître dans l’enregistrement. Vous pouvez participer caméra et micro coupés et poser vos questions dans le chat sous n’importe quel nom d’affichage.',
          ],
        },
        {
          heading: 'Intervenants',
          body: [
            'Si vous vous inscrivez comme intervenant, nous conservons votre candidature (nom, téléphone ou WhatsApp, LinkedIn, un lien GitHub facultatif, poste et entreprise, pays, courte biographie, un lien de photo facultatif, comment vous nous avez connus et, si un membre de la communauté vous a recommandé, le nom de ce membre, les thèmes, si vous proposez une session, un cours ou un podcast et ses détails facultatifs, le format, la langue et les mois préférés), la décision et la note de l’équipe, ainsi que les créneaux que vous réservez avec le titre, le résumé et les détails que vous fournissez.',
            'Nous les utilisons pour examiner votre candidature, planifier et annoncer votre session, et vous contacter à son sujet. Lorsque vous réservez ou annulez un créneau, l’équipe des sessions de l’académie reçoit par e-mail votre nom, votre e-mail, l’horaire et les détails de la session. Lorsque nous vous approuvons, nous créons une page publique d’intervenant à partir de votre nom, poste, biographie, photo et LinkedIn ; vous pouvez nous demander de la modifier à tout moment.',
            'Votre candidature et vos réservations sont incluses lorsque vous téléchargez vos données. Supprimer votre compte libère vos réservations à venir et, après 30 jours, supprime votre candidature. Votre page publique d’intervenant et vos sessions passées restent dans l’historique des sessions de la communauté, sauf si vous nous demandez de les retirer via {contact}.',
          ],
        },
        {
          heading: 'Google Agenda pour les experts des consultations',
          body: [
            'Les experts qui donnent des consultations peuvent connecter leur Google Agenda depuis leur page d’expert. Les étudiants ne connectent jamais d’agenda. Lors de la connexion, Google demande à l’expert d’autoriser deux choses : voir quand il est occupé (créneaux occupés uniquement, sans titres, invités ni détails des événements), et créer, modifier et supprimer des événements dans les agendas dont il est propriétaire.',
            'Nous l’utilisons uniquement pour les appels de l’expert : les créneaux occupés masquent les horaires qu’il ne peut pas prendre, et pour chaque appel confirmé nous ajoutons un seul événement à son agenda, avec un lien Google Meet et l’étudiant comme invité, puis nous déplaçons ou supprimons ce même événement si l’appel est déplacé ou annulé. Nous ne lisons, ne listons ni ne modifions jamais ses autres événements.',
            'Nous conservons l’e-mail du compte Google connecté et un jeton d’accès permettant ce qui précède, chiffré dans notre base de données, ainsi que l’identifiant de chaque événement créé. Nous ne partageons ni ne vendons ces données, ne les utilisons pas pour la publicité ni pour entraîner des modèles d’IA ou d’apprentissage automatique, et personne à l’académie ne peut lire l’agenda de l’expert. L’expert peut se déconnecter à tout moment depuis sa page d’expert ou depuis les paramètres d’accès tiers de son compte Google ; nous supprimons alors le jeton et cessons d’utiliser son agenda.',
            'L’utilisation et le transfert par MLOps MENA Academy des informations reçues des API Google respectent la Google API Services User Data Policy, y compris les exigences de Limited Use (utilisation limitée).',
          ],
        },
        {
          heading: 'Captures de paiement et CV',
          body: [
            'Les captures d’écran et les CV sont stockés dans un espace de stockage privé. Seuls les administrateurs de l’académie peuvent les ouvrir, via des liens qui expirent en moins de cinq minutes, et chaque consultation est journalisée.',
            'Les captures de paiement et les CV sont supprimés automatiquement après 180 jours. L’enregistrement du paiement lui-même (montant, référence, moyen, dates et décision) est conservé pour la comptabilité.',
          ],
        },
        {
          heading: 'Avec qui nous les partageons',
          body: [
            'Nous ne vendons pas vos données. Nous faisons appel à des prestataires pour faire fonctionner l’académie : hébergement et stockage de fichiers privé (Cloudflare), base de données (Neon), envoi d’e-mails (Resend), suivi des erreurs sans données personnelles (Sentry, lorsqu’il est activé) et Google (Meet, YouTube et Drive) pour les sessions et les enregistrements. Certains de ces prestataires traitent des données hors d’Égypte ; nous n’utilisons que des prestataires qui les protègent par des garanties de sécurité et contractuelles appropriées.',
            'L’équipe de l’académie qui examine les candidatures (les administrateurs, qui peuvent inclure les formateurs du cours) peut voir votre candidature et votre profil. Pour les cours payants, l’e-mail de votre compte Google est partagé avec le dossier Drive du cours pour que vous puissiez accéder aux enregistrements.',
          ],
        },
        {
          heading: 'Durée de conservation',
          body: [
            'Votre compte et votre profil sont conservés jusqu’à la suppression de votre compte (un CV téléversé est supprimé après 180 jours). Les candidatures et inscriptions sont conservées pour les dossiers de cours et les certificats. Les comptes supprimés sont bloqués immédiatement et anonymisés après 30 jours ; les enregistrements de paiement sont conservés sous forme anonymisée pour la comptabilité.',
            'Vous restez sur une liste d’attente jusqu’à ce que vous la quittiez (chaque e-mail de liste d’attente contient un lien pour la quitter) ou que vous supprimiez votre compte. Nous ne vous écrivons qu’au sujet de ce cours.',
            'Une invitation à un cours jamais utilisée est supprimée après 180 jours, ou lorsque vous supprimez votre compte. Une fois que vous avez rejoint le cours grâce à elle, elle est conservée avec votre inscription et supprimée lorsque votre compte est anonymisé.',
            'Les sauvegardes chiffrées de la base de données sont conservées jusqu’à 30 jours : les données supprimées en disparaissent donc dans les 30 jours suivant l’anonymisation.',
          ],
        },
        {
          heading: 'Vos droits',
          body: [
            'Vous pouvez consulter et modifier votre profil à tout moment, télécharger toutes vos données dans un fichier JSON et supprimer votre compte depuis votre page de profil. Vous pouvez aussi nous demander de rectifier ou de limiter le traitement de vos données, ou de vous l’expliquer.',
            'L’équipe de l’académie (les administrateurs) peut aussi corriger ou supprimer des informations de votre profil ou de votre candidature d’intervenant, ou supprimer votre compte, par exemple à votre demande. Elle n’accepte jamais les Conditions ni ne donne un consentement à votre place, et chaque modification est enregistrée dans un journal d’audit interne (qui a modifié quoi, jamais les valeurs).',
            `Pour exercer un droit ou signaler un problème, écrivez-nous via {contact}. Nous répondons dans les délais fixés par la loi. Vous pouvez aussi déposer une plainte auprès du Centre égyptien de protection des données personnelles.`,
          ],
        },
        {
          heading: 'Âge',
          body: ['L’académie est destinée aux adultes. Vous devez avoir au moins 18 ans pour l’utiliser, et vous le confirmez en acceptant les Conditions lorsque vous complétez votre profil.'],
        },
        {
          heading: 'Cookies',
          body: [
            'Nous utilisons des cookies essentiels pour votre session de connexion et votre langue préférée. Microsoft Clarity (voir ci-dessous) peut déposer ses propres cookies de mesure d’audience ; il n’en dépose aucun pour les visiteurs de l’EEE, du Royaume-Uni et de la Suisse. Nous n’utilisons aucun cookie publicitaire.',
          ],
        },
        {
          id: 'analytics',
          heading: 'Mesure d’audience',
          body: [
            'Pour améliorer l’académie, nous mesurons l’utilisation de ses pages publiques. Nous ne mesurons jamais les écrans d’administration et d’enseignement, les pages de connexion et de mot de passe, votre profil et votre tableau de bord, les candidatures et preuves de paiement, les formulaires de contact et de réservation, ni les quiz et examens, et nous n’envoyons jamais votre nom, votre e-mail ou l’identifiant de votre compte à ces outils.',
            'Umami (umami.is, données stockées dans l’UE) compte les pages vues et quelques actions : quels cours sont ouverts, quels filtres du catalogue sont utilisés, les clics sur « Postuler » ou « S’inscrire », et le démarrage d’une vidéo de leçon. Il n’utilise aucun cookie et ne vous identifie pas. Ses données sont conservées 6 mois.',
            'Microsoft Clarity (clarity.microsoft.com) montre où les visiteurs cliquent et font défiler sur les pages publiques (cartes de chaleur et enregistrements anonymisés). Tout ce que vous saisissez est masqué, il ne s’exécute pas sur les pages citées plus haut, ni si Do Not Track ou Global Privacy Control est activé. Ses données sont conservées 30 jours.',
            'L’académie tient aussi ses propres statistiques de pages, dans sa propre base de données et sans les partager avec quiconque : quelles pages sont ouvertes, pendant combien de temps, jusqu’où elles sont parcourues, et où les gens cliquent sur la page (jamais ce que vous saisissez). Votre navigateur conserve pour cela un identifiant aléatoire, sans cookie. Si vous êtes connecté, ces pages vues sont liées à votre compte, pour que l’équipe de l’académie puisse relancer une personne qui s’arrête à l’étape du paiement ; un seul compte de l’équipe peut les voir. Les écrans d’administration et d’enseignement et les liens secrets ne sont jamais enregistrés, et sur les pages personnelles seule la position d’un clic est conservée. Nous respectons « Do Not Track » et Global Privacy Control. Ces données sont conservées 180 jours.',
          ],
        },
        {
          heading: 'Modifications',
          body: ['Si nous modifions cette politique de façon importante, nous vous en informerons par e-mail ou sur le site avant son entrée en vigueur.'],
        },
      ],
    },
  },

  terms: {
    en: {
      title: 'Terms of Use',
      description: 'The rules for using MLOps MENA Academy.',
      updated: UPDATED_EN,
      sections: [
        {
          heading: 'About these terms',
          body: [
            'By creating an account or applying to a course on academy.mlopsmena.com you agree to these terms, the Privacy Policy and the Code of Conduct. The academy is run by MLOps MENA Community.',
          ],
        },
        {
          heading: 'Your account',
          body: [
            'You must be at least 18. Give accurate profile information, keep your login details private, and use one account per person. You are responsible for activity on your account; tell us at once if you think someone else has used it.',
          ],
        },
        {
          heading: 'Applications and acceptance',
          body: [
            'Applying does not guarantee a place. Instructors screen applications to shape each cohort, and may accept, waitlist or decline an application. Seats can be limited, and the decision is final for that cohort.',
          ],
        },
        {
          heading: 'Courses, schedules and certificates',
          body: [
            "We may change a course's schedule, session links, instructors or content when needed, and will tell enrolled students as early as we can. Each course page lists what is required to earn its certificate; certificates are issued only when those requirements are met.",
          ],
        },
        {
          heading: 'Course content and your work',
          body: [
            'Course materials, slides and recordings belong to their instructors and MLOps MENA Community. Session links and paid-course recordings are for your personal use as an enrolled student: do not share, re-upload or sell them, or give others access. Sharing paid content can lead to removal from the course without a refund.',
            'Work you create during a course (assignments, diagrams, your capstone) stays yours. By submitting it you allow the instructors to review and grade it, and with your permission to show it as an example.',
          ],
        },
        {
          heading: 'Payments',
          body: [
            'Paid courses are paid by InstaPay or Vodafone Cash using the details shown in your application. Your seat is confirmed only after an administrator verifies the payment. Refunds and cancellations follow the Refund & Cancellation Policy (full refund before a course starts and within 7 days after it starts).',
          ],
        },
        {
          heading: 'Acceptable use',
          body: [
            'Do not misuse the academy: no attempts to access other accounts or data, no automated scraping, no uploading of malicious or unlawful content, and no submitting payment proof that is not genuine. We may suspend or close accounts that break these terms or the Code of Conduct.',
          ],
        },
        {
          heading: 'Liability',
          body: [
            'The academy and its courses are provided as they are, largely by volunteers. We work to keep them accurate and available but cannot guarantee uninterrupted service or specific career outcomes. To the extent the law allows, our liability is limited to the amount you paid for the course concerned.',
          ],
        },
        {
          heading: 'Law and changes',
          body: [
            `These terms are governed by the laws of the Arab Republic of Egypt. We may update them; if a change matters, we will tell you before it takes effect. Questions: {contact}.`,
          ],
        },
      ],
    },
    ar: {
      title: 'شروط الاستخدام',
      description: 'قواعد استخدام أكاديمية MLOps MENA.',
      updated: UPDATED_AR,
      sections: [
        {
          heading: 'عن هذه الشروط',
          body: [
            'بإنشاء حساب أو التقديم على دورة في academy.mlopsmena.com فإنك توافق على هذه الشروط وعلى سياسة الخصوصية وقواعد السلوك. يدير الأكاديمية مجتمع MLOps MENA.',
          ],
        },
        {
          heading: 'حسابك',
          body: [
            'يجب ألا يقل عمرك عن 18 عامًا. قدّم معلومات صحيحة في ملفك الشخصي، وحافظ على سرية بيانات الدخول، واستخدم حسابًا واحدًا لكل شخص. أنت مسؤول عن النشاط الذي يتم عبر حسابك، وأبلغنا فورًا إذا اعتقدت أن غيرك استخدمه.',
          ],
        },
        {
          heading: 'الطلبات والقبول',
          body: [
            'التقديم لا يضمن الحصول على مقعد. يراجع المحاضرون الطلبات لتشكيل كل دفعة، وقد يقبلون الطلب أو يضعونه في قائمة الانتظار أو يعتذرون عنه. قد تكون المقاعد محدودة، والقرار نهائي بالنسبة لتلك الدفعة.',
          ],
        },
        {
          heading: 'الدورات والمواعيد والشهادات',
          body: [
            'قد نغيّر مواعيد الدورة أو روابط الجلسات أو المحاضرين أو المحتوى عند الحاجة، وسنُبلغ الطلاب المسجلين في أقرب وقت ممكن. توضح صفحة كل دورة متطلبات الحصول على شهادتها، ولا تُمنح الشهادة إلا عند استيفاء هذه المتطلبات.',
          ],
        },
        {
          heading: 'محتوى الدورات وأعمالك',
          body: [
            'مواد الدورات والعروض والتسجيلات مملوكة لمحاضريها ولمجتمع MLOps MENA. روابط الجلسات وتسجيلات الدورات المدفوعة مخصصة لاستخدامك الشخصي كطالب مسجل: لا تشاركها أو تعيد رفعها أو تبيعها أو تمنح الآخرين الوصول إليها. قد تؤدي مشاركة المحتوى المدفوع إلى الإزالة من الدورة دون استرداد.',
            'الأعمال التي تُنجزها خلال الدورة (الواجبات والمخططات ومشروعك الختامي) تبقى ملكك. وبتسليمها فإنك تسمح للمحاضرين بمراجعتها وتقييمها، وبإذنك عرضها كمثال.',
          ],
        },
        {
          heading: 'المدفوعات',
          body: [
            'تُدفع الدورات المدفوعة عبر InstaPay أو فودافون كاش باستخدام البيانات المعروضة في طلبك. لا يُؤكَّد مقعدك إلا بعد تحقق أحد المسؤولين من الدفع. ويخضع الاسترداد والإلغاء لسياسة الاسترداد والإلغاء (استرداد كامل قبل بدء الدورة وخلال 7 أيام بعد بدئها).',
          ],
        },
        {
          heading: 'الاستخدام المقبول',
          body: [
            'لا تسئ استخدام الأكاديمية: لا محاولات للوصول إلى حسابات أو بيانات الآخرين، ولا جمع آلي للبيانات، ولا رفع لمحتوى ضار أو مخالف للقانون، ولا تقديم إثبات دفع غير حقيقي. قد نوقف أو نغلق الحسابات التي تخالف هذه الشروط أو قواعد السلوك.',
          ],
        },
        {
          heading: 'المسؤولية',
          body: [
            'تُقدَّم الأكاديمية ودوراتها كما هي، ويقوم عليها متطوعون إلى حد كبير. نعمل على إبقائها دقيقة ومتاحة، لكن لا يمكننا ضمان استمرار الخدمة دون انقطاع أو تحقيق نتائج مهنية بعينها. وفي الحدود التي يسمح بها القانون، تقتصر مسؤوليتنا على المبلغ الذي دفعته للدورة المعنية.',
          ],
        },
        {
          heading: 'القانون والتغييرات',
          body: [
            `تخضع هذه الشروط لقوانين جمهورية مصر العربية. قد نحدّثها، وإذا كان التغيير مهمًا فسنخبرك قبل سريانه. للأسئلة: {contact}.`,
          ],
        },
      ],
    },
    fr: {
      title: 'Conditions d’utilisation',
      description: 'Les règles d’utilisation de MLOps MENA Academy.',
      updated: UPDATED_FR,
      sections: [
        {
          heading: 'À propos de ces conditions',
          body: [
            'En créant un compte ou en postulant à un cours sur academy.mlopsmena.com, vous acceptez ces conditions, la Politique de confidentialité et le Code de conduite. L’académie est gérée par MLOps MENA Community.',
          ],
        },
        {
          heading: 'Votre compte',
          body: [
            'Vous devez avoir au moins 18 ans. Donnez des informations de profil exactes, gardez vos identifiants confidentiels et utilisez un seul compte par personne. Vous êtes responsable de l’activité de votre compte ; prévenez-nous immédiatement si vous pensez que quelqu’un d’autre l’a utilisé.',
          ],
        },
        {
          heading: 'Candidatures et admission',
          body: [
            'Postuler ne garantit pas une place. Les formateurs examinent les candidatures pour constituer chaque promotion et peuvent accepter une candidature, la placer en liste d’attente ou la refuser. Les places peuvent être limitées, et la décision est définitive pour cette promotion.',
          ],
        },
        {
          heading: 'Cours, plannings et certificats',
          body: [
            'Nous pouvons modifier le planning d’un cours, les liens des sessions, les formateurs ou le contenu si nécessaire, et nous en informerons les étudiants inscrits le plus tôt possible. Chaque page de cours indique les conditions pour obtenir son certificat ; les certificats ne sont délivrés que lorsque ces conditions sont remplies.',
          ],
        },
        {
          heading: 'Contenu des cours et vos travaux',
          body: [
            'Les supports de cours, diapositives et enregistrements appartiennent à leurs formateurs et à MLOps MENA Community. Les liens des sessions et les enregistrements des cours payants sont réservés à votre usage personnel en tant qu’étudiant inscrit : ne les partagez pas, ne les republiez pas, ne les vendez pas et ne donnez pas accès à d’autres personnes. Le partage de contenu payant peut entraîner l’exclusion du cours sans remboursement.',
            'Les travaux que vous réalisez pendant un cours (devoirs, schémas, votre projet final) restent les vôtres. En les rendant, vous autorisez les formateurs à les examiner et à les noter et, avec votre accord, à les présenter comme exemple.',
          ],
        },
        {
          heading: 'Paiements',
          body: [
            'Les cours payants se règlent par InstaPay ou Vodafone Cash avec les informations indiquées dans votre candidature. Votre place n’est confirmée qu’après vérification du paiement par un administrateur. Les remboursements et annulations suivent la Politique de remboursement et d’annulation (remboursement intégral avant le début d’un cours et dans les 7 jours suivant son début).',
          ],
        },
        {
          heading: 'Utilisation acceptable',
          body: [
            'N’utilisez pas l’académie de manière abusive : aucune tentative d’accès à d’autres comptes ou données, aucune extraction automatisée, aucun téléversement de contenu malveillant ou illicite, et aucune preuve de paiement non authentique. Nous pouvons suspendre ou fermer les comptes qui enfreignent ces conditions ou le Code de conduite.',
          ],
        },
        {
          heading: 'Responsabilité',
          body: [
            'L’académie et ses cours sont fournis en l’état, en grande partie par des bénévoles. Nous veillons à leur exactitude et à leur disponibilité, mais ne pouvons garantir un service ininterrompu ni des résultats de carrière précis. Dans la mesure permise par la loi, notre responsabilité est limitée au montant que vous avez payé pour le cours concerné.',
          ],
        },
        {
          heading: 'Droit applicable et modifications',
          body: [
            `Ces conditions sont régies par les lois de la République arabe d’Égypte. Nous pouvons les mettre à jour ; si un changement est important, nous vous en informerons avant son entrée en vigueur. Questions : {contact}.`,
          ],
        },
      ],
    },
  },

  'refund-policy': {
    en: {
      title: 'Refund & Cancellation Policy',
      description: 'Full refunds before a course starts and within 7 days after it starts, how to cancel, and how refunds are paid.',
      updated: REFUND_UPDATED_EN,
      sections: [
        {
          heading: 'Our promise: full refunds',
          body: [
            `You can get a full refund of what you paid for a course: any time before the course starts, and within ${REFUND_DAYS} days after its first session (for a self-paced course, within ${REFUND_DAYS} days of your enrolment), as long as no certificate has been issued to you for that course. No questions asked and no fees deducted.`,
          ],
        },
        {
          heading: 'Free courses',
          body: ['Free courses involve no payment, so there is nothing to refund. If you can no longer attend, withdraw so your seat can go to someone on the waiting list.'],
        },
        {
          heading: 'Before a paid course starts',
          body: ['Cancel any time before the first session and you receive a full refund.'],
        },
        {
          heading: 'After a paid course starts',
          body: [
            `Cancel within ${REFUND_DAYS} days after the first session (self-paced courses: within ${REFUND_DAYS} days of enrolment) and you receive a full refund, unless a certificate has already been issued to you for the course. After that period, payments are not refunded.`,
          ],
        },
        {
          heading: 'How to cancel',
          body: [
            'Write to us through {contact} with your name, the course and the email of your academy account. Applications to paid courses can’t be withdrawn from the dashboard; the team cancels yours and frees your seat for someone on the waiting list.',
            'If you cancel before paying, nothing is charged.',
            'We confirm your cancellation and your refund by email.',
          ],
        },
        {
          heading: 'If we cancel or change a course',
          body: ['If the academy cancels a course, or moves its start by more than 14 days and the new date does not suit you, you receive a full refund.'],
        },
        {
          heading: 'Consultations',
          body: [
            'You pay for a consultation first and book its time once the academy has confirmed your payment. If we can\'t confirm a payment, we tell you why.',
            'Cancel a booked call at least 24 hours before it starts and you receive a full refund, or you can move it once to another open time of the same expert. Calls cancelled later or missed are not refunded.',
            'If the expert or the academy cancels a paid call, you receive a full refund.',
          ],
        },
        {
          heading: 'How refunds are paid',
          body: [
            `Refunds go back to the method you paid with: to the same card for card payments, or to the same InstaPay account or mobile wallet (such as Vodafone Cash). We send the refund within ${REFUND_PAYOUT_DAYS} days of your request; card refunds can take a few more business days to appear, depending on your bank. To request a refund, contact us through {contact}.`,
          ],
        },
      ],
    },
    ar: {
      title: 'سياسة الاسترداد والإلغاء',
      description: 'استرداد كامل قبل بدء الدورة وخلال 7 أيام بعد بدئها، وكيف تلغي، وكيف يُرد المبلغ.',
      updated: REFUND_UPDATED_AR,
      sections: [
        {
          heading: 'التزامنا: استرداد كامل',
          body: [
            `يمكنك استرداد كامل ما دفعته مقابل دورة: في أي وقت قبل بدء الدورة، وخلال ${REFUND_DAYS} أيام بعد جلستها الأولى (وفي الدورات الذاتية خلال ${REFUND_DAYS} أيام من تسجيلك)، ما دامت لم تُصدر لك شهادة لهذه الدورة. دون أسئلة ودون خصم أي رسوم.`,
          ],
        },
        {
          heading: 'الدورات المجانية',
          body: ['لا تتطلب الدورات المجانية أي دفع، لذا لا يوجد ما يُسترد. إذا لم يعد بإمكانك الحضور، فانسحب ليذهب مقعدك إلى أحد المنتظرين.'],
        },
        {
          heading: 'قبل بدء الدورة المدفوعة',
          body: ['ألغِ في أي وقت قبل الجلسة الأولى وتحصل على استرداد كامل.'],
        },
        {
          heading: 'بعد بدء الدورة المدفوعة',
          body: [
            `ألغِ خلال ${REFUND_DAYS} أيام بعد الجلسة الأولى (الدورات الذاتية: خلال ${REFUND_DAYS} أيام من التسجيل) وتحصل على استرداد كامل، ما لم تكن قد صدرت لك شهادة الدورة. وبعد هذه المدة لا تُسترد المدفوعات.`,
          ],
        },
        {
          heading: 'كيف تلغي',
          body: [
            'راسلنا عبر {contact} باسمك واسم الدورة والبريد الإلكتروني لحسابك في الأكاديمية. لا يمكن سحب طلبات الدورات المدفوعة من لوحة التحكم؛ يلغي الفريق طلبك ويتيح مقعدك لأحد المنتظرين.',
            'إذا ألغيت قبل الدفع، فلن يُخصم منك أي مبلغ.',
            'نؤكد لك الإلغاء والاسترداد بالبريد الإلكتروني.',
          ],
        },
        {
          heading: 'إذا ألغينا الدورة أو غيّرناها',
          body: ['إذا ألغت الأكاديمية دورة، أو أجّلت بدءها أكثر من 14 يومًا ولم يناسبك الموعد الجديد، تحصل على استرداد كامل.'],
        },
        {
          heading: 'الاستشارات',
          body: [
            'تدفع مقابل الاستشارة أولًا، ثم تحجز موعدها بعد أن تؤكد الأكاديمية الدفع. وإذا لم نتمكن من تأكيد الدفع نخبرك بالسبب.',
            'ألغِ المكالمة المحجوزة قبل بدئها بـ 24 ساعة على الأقل وتحصل على استرداد كامل، أو يمكنك نقلها مرة واحدة إلى موعد متاح آخر مع نفس الخبير. المكالمات التي تُلغى بعد ذلك أو لا تحضرها لا تُسترد قيمتها.',
            'إذا ألغى الخبير أو الأكاديمية مكالمة مدفوعة، تحصل على استرداد كامل.',
          ],
        },
        {
          heading: 'كيف يُرد المبلغ',
          body: [
            `يُرد المبلغ بنفس طريقة الدفع: إلى نفس البطاقة في الدفع بالبطاقة، أو إلى نفس حساب InstaPay أو المحفظة الإلكترونية (مثل فودافون كاش). نرسل المبلغ خلال ${REFUND_PAYOUT_DAYS} يومًا من طلبك، وقد يستغرق ظهور المبلغ المسترد على البطاقة بضعة أيام عمل إضافية بحسب البنك. لطلب الاسترداد تواصل معنا عبر {contact}.`,
          ],
        },
      ],
    },
    fr: {
      title: 'Politique de remboursement et d’annulation',
      description: 'Remboursement intégral avant le début d’un cours et dans les 7 jours suivant son début, comment annuler et comment les remboursements sont versés.',
      updated: REFUND_UPDATED_FR,
      sections: [
        {
          heading: 'Notre engagement : un remboursement intégral',
          body: [
            `Vous pouvez obtenir le remboursement intégral de ce que vous avez payé pour un cours : à tout moment avant le début du cours, et dans les ${REFUND_DAYS} jours suivant sa première session (pour un cours en autonomie, dans les ${REFUND_DAYS} jours suivant votre inscription), tant qu’aucun certificat ne vous a été délivré pour ce cours. Sans justification et sans frais retenus.`,
          ],
        },
        {
          heading: 'Cours gratuits',
          body: ['Les cours gratuits n’impliquent aucun paiement, il n’y a donc rien à rembourser. Si vous ne pouvez plus y assister, retirez votre candidature pour que votre place revienne à une personne sur liste d’attente.'],
        },
        {
          heading: 'Avant le début d’un cours payant',
          body: ['Annulez à tout moment avant la première session et vous êtes intégralement remboursé.'],
        },
        {
          heading: 'Après le début d’un cours payant',
          body: [
            `Annulez dans les ${REFUND_DAYS} jours suivant la première session (cours en autonomie : dans les ${REFUND_DAYS} jours suivant l’inscription) et vous êtes intégralement remboursé, sauf si un certificat vous a déjà été délivré pour ce cours. Passé ce délai, les paiements ne sont pas remboursés.`,
          ],
        },
        {
          heading: 'Comment annuler',
          body: [
            'Écrivez-nous via {contact} en indiquant votre nom, le cours et l’e-mail de votre compte. Les candidatures aux cours payants ne peuvent pas être retirées depuis le tableau de bord ; l’équipe annule la vôtre et libère votre place pour une personne sur liste d’attente.',
            'Si vous annulez avant de payer, rien ne vous est facturé.',
            'Nous confirmons votre annulation et votre remboursement par e-mail.',
          ],
        },
        {
          heading: 'Si nous annulons ou modifions un cours',
          body: ['Si l’académie annule un cours, ou décale son début de plus de 14 jours et que la nouvelle date ne vous convient pas, vous êtes intégralement remboursé.'],
        },
        {
          heading: 'Consultations',
          body: [
            'Vous payez d’abord la consultation, puis vous réservez son horaire une fois que l’académie a confirmé votre paiement. Si nous ne pouvons pas confirmer un paiement, nous vous expliquons pourquoi.',
            'Annulez un appel réservé au moins 24 heures avant son début et vous êtes intégralement remboursé, ou vous pouvez le déplacer une fois vers un autre créneau libre du même expert. Les appels annulés plus tard ou manqués ne sont pas remboursés.',
            'Si l’expert ou l’académie annule un appel payé, vous êtes intégralement remboursé.',
          ],
        },
        {
          heading: 'Comment les remboursements sont versés',
          body: [
            `Les remboursements sont versés sur le moyen de paiement utilisé : sur la même carte pour les paiements par carte, ou sur le même compte InstaPay ou portefeuille mobile (comme Vodafone Cash). Nous envoyons le remboursement dans les ${REFUND_PAYOUT_DAYS} jours suivant votre demande ; les remboursements par carte peuvent prendre quelques jours ouvrés de plus selon votre banque. Pour demander un remboursement, contactez-nous via {contact}.`,
          ],
        },
      ],
    },
  },

  'delivery-policy': {
    en: {
      title: 'Delivery & Shipping Policy',
      description: 'How access to courses, recordings, certificates and consultations is delivered. Everything is digital; nothing is shipped.',
      updated: ABOUT_UPDATED_EN,
      sections: [
        {
          heading: 'Digital services only',
          body: [
            'Everything sold on MLOps MENA Academy is a digital service: courses (live online sessions and their recordings), certificates and consultations. Nothing is shipped to a physical address, and there are no shipping fees.',
          ],
        },
        {
          heading: 'How you receive access',
          body: [
            `Access is delivered online to your academy account. After you pay, the academy team verifies the payment, normally within ${DAYS_EN}, and enrols you in the course.`,
            'The course then appears in your dashboard. Live-session links (Google Meet) and recordings are available there to enrolled students, and course emails go to your account\'s email address.',
            'Free courses involve no payment: you get access as soon as you are enrolled or accepted.',
          ],
        },
        {
          heading: 'Consultations',
          body: [
            'Once your consultation payment is confirmed, you book the call\'s time in your account. The call happens online; its details are shown in your account and sent by email.',
          ],
        },
        {
          heading: 'Certificates',
          body: [
            'Certificates are digital PDF files. You download yours from your account, and each one has a public verification page. No printed copies are shipped.',
          ],
        },
        {
          heading: "If you don't receive access",
          body: [
            `If more than ${DAYS_EN} have passed since you paid and the course is not in your account, contact us through {contact} with the course name and your transaction reference. We will fix it or refund you under our Refund & Cancellation Policy.`,
          ],
        },
      ],
    },
    ar: {
      title: 'سياسة التسليم والشحن',
      description: 'كيف تصلك الدورات والتسجيلات والشهادات والاستشارات. كل خدماتنا رقمية، ولا يُشحن أي شيء.',
      updated: ABOUT_UPDATED_AR,
      sections: [
        {
          heading: 'خدمات رقمية فقط',
          body: [
            'كل ما يُباع على أكاديمية MLOps MENA خدمات رقمية: الدورات (جلسات مباشرة عبر الإنترنت وتسجيلاتها)، والشهادات، والاستشارات. لا يُشحن أي شيء إلى عنوان فعلي، ولا توجد رسوم شحن.',
          ],
        },
        {
          heading: 'كيف تحصل على الخدمة',
          body: [
            `تصلك الخدمة عبر الإنترنت في حسابك على الأكاديمية. بعد الدفع، يتحقق فريق الأكاديمية من الدفع، عادةً خلال ${DAYS_AR}، ثم يسجّلك في الدورة.`,
            'بعدها تظهر الدورة في لوحة التحكم الخاصة بك. وتتوفر هناك للطلاب المسجلين روابط الجلسات المباشرة (Google Meet) والتسجيلات، وتُرسل رسائل الدورة إلى البريد الإلكتروني لحسابك.',
            'الدورات المجانية لا تتطلب دفعًا: تحصل على الخدمة فور تسجيلك أو قبولك.',
          ],
        },
        {
          heading: 'الاستشارات',
          body: ['بعد تأكيد دفع الاستشارة، تحجز موعد المكالمة من حسابك. تتم المكالمة عبر الإنترنت، وتظهر تفاصيلها في حسابك وتُرسل إليك بالبريد الإلكتروني.'],
        },
        {
          heading: 'الشهادات',
          body: ['الشهادات ملفات PDF رقمية. تنزّل شهادتك من حسابك، ولكل شهادة صفحة تحقق عامة. لا تُشحن أي نسخ مطبوعة.'],
        },
        {
          heading: 'إذا لم تصلك الخدمة',
          body: [
            `إذا مرّ أكثر من ${DAYS_AR} على الدفع ولم تظهر الدورة في حسابك، تواصل معنا عبر {contact} مع اسم الدورة والرقم المرجعي للعملية. سنحل المشكلة أو نرد المبلغ وفق سياسة الاسترداد والإلغاء.`,
          ],
        },
      ],
    },
    fr: {
      title: 'Politique de livraison',
      description: 'Comment l’accès aux cours, enregistrements, certificats et consultations est fourni. Tout est numérique ; rien n’est expédié.',
      updated: ABOUT_UPDATED_FR,
      sections: [
        {
          heading: 'Uniquement des services numériques',
          body: [
            'Tout ce qui est vendu sur MLOps MENA Academy est un service numérique : des cours (sessions en ligne en direct et leurs enregistrements), des certificats et des consultations. Rien n’est expédié à une adresse physique, et il n’y a aucun frais de livraison.',
          ],
        },
        {
          heading: 'Comment vous recevez l’accès',
          body: [
            `L’accès est fourni en ligne, dans votre compte. Après votre paiement, l’équipe de l’académie le vérifie, normalement sous ${DAYS_FR}, et vous inscrit au cours.`,
            'Le cours apparaît alors dans votre tableau de bord. Les liens des sessions en direct (Google Meet) et les enregistrements y sont disponibles pour les étudiants inscrits, et les e-mails du cours sont envoyés à l’adresse de votre compte.',
            'Les cours gratuits n’impliquent aucun paiement : vous y avez accès dès que vous êtes inscrit ou accepté.',
          ],
        },
        {
          heading: 'Consultations',
          body: [
            'Une fois le paiement de votre consultation confirmé, vous réservez l’horaire de l’appel dans votre compte. L’appel a lieu en ligne ; ses détails sont affichés dans votre compte et envoyés par e-mail.',
          ],
        },
        {
          heading: 'Certificats',
          body: [
            'Les certificats sont des fichiers PDF numériques. Vous téléchargez le vôtre depuis votre compte, et chacun a une page de vérification publique. Aucune copie papier n’est expédiée.',
          ],
        },
        {
          heading: 'Si vous ne recevez pas l’accès',
          body: [
            `Si plus de ${DAYS_FR} se sont écoulés depuis votre paiement et que le cours n’apparaît pas dans votre compte, contactez-nous via {contact} en indiquant le nom du cours et la référence de votre transaction. Nous corrigerons le problème ou vous rembourserons selon notre Politique de remboursement et d’annulation.`,
          ],
        },
      ],
    },
  },

  'code-of-conduct': {
    en: {
      title: 'Code of Conduct',
      description: 'How we expect everyone to behave in academy sessions and community spaces.',
      updated: UPDATED_EN,
      sections: [
        {
          heading: 'Where it applies',
          body: [
            'In live sessions, course chats and study groups (including Telegram), feedback and submissions, and any other academy or community space. It applies to students, instructors, volunteers and guests alike.',
          ],
        },
        {
          heading: 'Be respectful',
          body: [
            'Treat instructors and fellow students with respect, in Arabic and in English. Disagree with ideas, not people. Harassment, discrimination, hate speech, sexual content, threats and personal attacks are not tolerated.',
          ],
        },
        {
          heading: 'Keep sessions useful',
          body: [
            'Stay on topic, keep your microphone muted unless you are speaking, and use the chat or Q&A for questions. No advertising, recruiting or self-promotion in sessions or study groups without the organisers\' permission.',
          ],
        },
        {
          heading: 'Do your own work',
          body: [
            'Learning from others is encouraged, but quizzes and the work you submit for a certificate must be your own. Copying someone else\'s work, or submitting AI-generated work as if you wrote it without saying so, can lead to losing the certificate.',
          ],
        },
        {
          heading: "Protect others' privacy",
          body: [
            "Do not record, screenshot or share other participants' personal information or messages without their consent. Do not share session links or paid-course content outside the course.",
          ],
        },
        {
          heading: 'Reporting and consequences',
          body: [
            `Report any concern through {contact}, or privately to an organiser in the study group. Reports are handled confidentially. Depending on what happened, we may give a warning, remove someone from a session or study group, or remove them from the course or the community.`,
          ],
        },
      ],
    },
    ar: {
      title: 'قواعد السلوك',
      description: 'السلوك المتوقع من الجميع في جلسات الأكاديمية ومساحات المجتمع.',
      updated: UPDATED_AR,
      sections: [
        {
          heading: 'أين تُطبَّق',
          body: [
            'في الجلسات المباشرة، ومحادثات الدورات ومجموعات الدراسة (بما فيها Telegram)، والتقييمات والتسليمات، وأي مساحة أخرى للأكاديمية أو المجتمع. وتنطبق على الطلاب والمحاضرين والمتطوعين والضيوف على حد سواء.',
          ],
        },
        {
          heading: 'كن محترمًا',
          body: [
            'تعامل مع المحاضرين وزملائك باحترام، بالعربية والإنجليزية. اختلف مع الأفكار لا مع الأشخاص. لا نتسامح مع التحرش أو التمييز أو خطاب الكراهية أو المحتوى الجنسي أو التهديد أو الإساءة الشخصية.',
          ],
        },
        {
          heading: 'حافظ على فائدة الجلسات',
          body: [
            'التزم بموضوع الجلسة، وأبقِ الميكروفون مغلقًا إلا عند الحديث، واستخدم المحادثة أو قسم الأسئلة لطرح أسئلتك. لا إعلانات أو توظيف أو ترويج شخصي في الجلسات أو مجموعات الدراسة دون إذن المنظمين.',
          ],
        },
        {
          heading: 'أنجز عملك بنفسك',
          body: [
            'نشجع التعلم من الآخرين، لكن الاختبارات والأعمال التي تسلّمها للحصول على الشهادة يجب أن تكون من عملك. نسخ عمل غيرك، أو تقديم عمل أنتجه الذكاء الاصطناعي على أنه من كتابتك دون الإفصاح عن ذلك، قد يؤدي إلى فقدان الشهادة.',
          ],
        },
        {
          heading: 'احمِ خصوصية الآخرين',
          body: [
            'لا تسجّل أو تلتقط صورًا أو تشارك معلومات شخصية أو رسائل لمشاركين آخرين دون موافقتهم. ولا تشارك روابط الجلسات أو محتوى الدورات المدفوعة خارج الدورة.',
          ],
        },
        {
          heading: 'الإبلاغ والعواقب',
          body: [
            `أبلغ عن أي مشكلة عبر {contact}، أو بشكل خاص لأحد المنظمين في مجموعة الدراسة. تُعالج البلاغات بسرية. وبحسب ما حدث، قد نوجّه تحذيرًا، أو نزيل الشخص من جلسة أو مجموعة دراسة، أو من الدورة أو المجتمع.`,
          ],
        },
      ],
    },
    fr: {
      title: 'Code de conduite',
      description: 'Le comportement que nous attendons de chacun dans les sessions de l’académie et les espaces de la communauté.',
      updated: UPDATED_FR,
      sections: [
        {
          heading: 'Où il s’applique',
          body: [
            'Dans les sessions en direct, les discussions de cours et les groupes d’étude (y compris Telegram), les avis et les rendus, et tout autre espace de l’académie ou de la communauté. Il s’applique aussi bien aux étudiants qu’aux formateurs, bénévoles et invités.',
          ],
        },
        {
          heading: 'Soyez respectueux',
          body: [
            'Traitez les formateurs et les autres étudiants avec respect, en arabe comme en anglais. Débattez des idées, pas des personnes. Le harcèlement, la discrimination, les discours haineux, les contenus à caractère sexuel, les menaces et les attaques personnelles ne sont pas tolérés.',
          ],
        },
        {
          heading: 'Gardez les sessions utiles',
          body: [
            'Restez dans le sujet, gardez votre micro coupé sauf quand vous parlez, et utilisez le chat ou les questions-réponses pour vos questions. Pas de publicité, de recrutement ni d’autopromotion dans les sessions ou les groupes d’étude sans l’autorisation des organisateurs.',
          ],
        },
        {
          heading: 'Faites votre propre travail',
          body: [
            'Apprendre des autres est encouragé, mais les quiz et les travaux rendus pour un certificat doivent être les vôtres. Copier le travail de quelqu’un d’autre, ou rendre un travail généré par IA comme si vous l’aviez écrit sans le signaler, peut entraîner la perte du certificat.',
          ],
        },
        {
          heading: 'Protégez la vie privée des autres',
          body: [
            'N’enregistrez pas, ne faites pas de capture et ne partagez pas les informations personnelles ou les messages des autres participants sans leur accord. Ne partagez pas les liens des sessions ni le contenu des cours payants en dehors du cours.',
          ],
        },
        {
          heading: 'Signalements et conséquences',
          body: [
            `Signalez tout problème via {contact}, ou en privé à un organisateur du groupe d’étude. Les signalements sont traités de façon confidentielle. Selon la situation, nous pouvons donner un avertissement, exclure une personne d’une session ou d’un groupe d’étude, ou l’exclure du cours ou de la communauté.`,
          ],
        },
      ],
    },
  },

  contact: {
    en: {
      title: 'Contact & support',
      description: 'How to reach the MLOps MENA Academy team.',
      updated: '',
      sections: [
        {
          heading: 'Business details',
          businessDetails: true,
          body: ['MLOps MENA Academy is run by MLOps MENA Community. You can reach us by email or phone:'],
        },
        {
          heading: 'Email',
          needsEmail: true,
          body: [`{contact}. We usually reply within 2 working days.`],
        },
        {
          heading: 'Applications and courses',
          body: [
            'Questions about a course or your application? Include the course name and the email address you registered with. Your application status is always visible on your dashboard.',
          ],
        },
        {
          heading: 'Payments',
          body: [
            'Questions about a payment? Include your course name and transaction reference number. Never send your password or full card details.',
          ],
        },
        {
          heading: 'Your data',
          body: [`To download or delete your data, use your profile page. For anything else about your personal data, write to us through {contact}.`],
        },
        {
          heading: 'Community',
          communityLinks: true,
          body: ['For general questions, ask in the MLOps MENA community channels. Enrolled students also get a course study group.'],
        },
      ],
    },
    ar: {
      title: 'التواصل والدعم',
      description: 'كيف تتواصل مع فريق أكاديمية MLOps MENA.',
      updated: '',
      sections: [
        {
          heading: 'بيانات التواصل',
          businessDetails: true,
          body: ['تدير أكاديمية MLOps MENA مجتمعُ MLOps MENA. يمكنك التواصل معنا بالبريد الإلكتروني أو الهاتف:'],
        },
        {
          heading: 'البريد الإلكتروني',
          needsEmail: true,
          body: [`{contact}. نرد عادةً خلال يومي عمل.`],
        },
        {
          heading: 'الطلبات والدورات',
          body: ['لديك سؤال عن دورة أو عن طلبك؟ اذكر اسم الدورة والبريد الإلكتروني الذي سجلت به. تظهر حالة طلبك دائمًا في لوحة التحكم الخاصة بك.'],
        },
        {
          heading: 'المدفوعات',
          body: ['لديك سؤال عن عملية دفع؟ اذكر اسم الدورة والرقم المرجعي للعملية. لا ترسل كلمة المرور أو بيانات البطاقة كاملة أبدًا.'],
        },
        {
          heading: 'بياناتك',
          body: [`لتنزيل بياناتك أو حذفها، استخدم صفحة ملفك الشخصي. ولأي أمر آخر يخص بياناتك الشخصية، راسلنا عبر {contact}.`],
        },
        {
          heading: 'المجتمع',
          communityLinks: true,
          body: ['للأسئلة العامة، اسأل في قنوات مجتمع MLOps MENA. ويحصل الطلاب المسجلون أيضًا على مجموعة دراسة خاصة بالدورة.'],
        },
      ],
    },
    fr: {
      title: 'Contact et assistance',
      description: 'Comment joindre l’équipe de MLOps MENA Academy.',
      updated: '',
      sections: [
        {
          heading: 'Coordonnées de l’entreprise',
          businessDetails: true,
          body: ['MLOps MENA Academy est gérée par MLOps MENA Community. Vous pouvez nous joindre par e-mail ou par téléphone :'],
        },
        {
          heading: 'E-mail',
          needsEmail: true,
          body: [`{contact}. Nous répondons généralement sous 2 jours ouvrés.`],
        },
        {
          heading: 'Candidatures et cours',
          body: [
            'Une question sur un cours ou votre candidature ? Indiquez le nom du cours et l’adresse e-mail utilisée lors de l’inscription. Le statut de votre candidature est toujours visible sur votre tableau de bord.',
          ],
        },
        {
          heading: 'Paiements',
          body: [
            'Une question sur un paiement ? Indiquez le nom du cours et la référence de la transaction. N’envoyez jamais votre mot de passe ni les données complètes de votre carte.',
          ],
        },
        {
          heading: 'Vos données',
          body: [`Pour télécharger ou supprimer vos données, utilisez votre page de profil. Pour toute autre question sur vos données personnelles, écrivez-nous via {contact}.`],
        },
        {
          heading: 'Communauté',
          communityLinks: true,
          body: ['Pour les questions générales, posez-les dans les canaux de la communauté MLOps MENA. Les étudiants inscrits ont aussi un groupe d’étude pour leur cours.'],
        },
      ],
    },
  },
};
