import { applicationStatusLabels, applicationStatusMessages, type ApplicationStatus, type Locale } from '@academy/shared';
import { Link } from '@react-email/components';
import type { ReactElement } from 'react';
import { CertificateEmail } from './CertificateEmail';
import { Layout } from './Layout';

/** Every email the academy sends, with the data each one needs. */
export type EmailTemplate =
  | { name: 'verifyEmail'; url: string }
  | { name: 'resetPassword'; url: string }
  | {
      name: 'applicationStatus';
      courseTitle: string;
      status: ApplicationStatus;
      /** Admin feedback (rejections) or the reason a payment was rejected. */
      reason?: string | null;
      /** The application page on the student's dashboard. */
      url: string;
      /** Learning page (enrolled) or public course page. */
      courseUrl?: string;
      /** Catalog, for rejections. */
      browseUrl?: string;
      /** First session or start date, already formatted in the student's time zone. */
      startsAt?: string | null;
      /** The course's recordings are public on YouTube (free courses). */
      recordingsPublic?: boolean;
      /** The course page has a "Before the course starts" section. */
      hasPreparation?: boolean;
      /** ENROLLED after the payment was verified (they were accepted earlier). */
      paymentVerified?: boolean;
    }
  | {
      name: 'sessionReminder';
      courseTitle: string;
      sessionTitle: string;
      startsAt: string;
      hoursBefore: 24 | 1;
      url: string;
      unsubscribeUrl: string;
      /** The 1-hour reminder carries the session's live (Meet) link, so students join straight from their inbox. */
      liveUrl?: string | null;
    }
  | { name: 'profileReview'; url: string }
  /** byTeam: an admin deleted it (the student didn't ask on the site). */
  | { name: 'accountDeleted'; byTeam?: boolean }
  /** "Add student": the team created an account for this address; the link chooses a password. */
  | { name: 'accountCreated'; url: string; days: number }
  /** Admin → Speakers: the team created a speaker account linked to this person's speaker profile. */
  | { name: 'speakerInvited'; url: string; days: number }
  /** Sent to the account's (old) address after a sensitive change. */
  | { name: 'securityNotice'; kind: 'emailChanged' | 'passwordChanged'; url: string }
  | { name: 'adminAlert'; message: string; url: string }
  /** Registration confirmation for a free live session. */
  /** Live sessions. calendarUrl/icsUrl point at the public page, never at the join link. */
  | { name: 'eventRegistered'; title: string; when: string; url: string; calendarUrl: string; icsUrl: string }
  | { name: 'eventRescheduled'; title: string; when: string; url: string; calendarUrl: string; icsUrl: string }
  | { name: 'eventCancelled'; title: string; when: string; url: string }
  | { name: 'eventReminder'; title: string; when: string; hoursBefore: 24 | 1; url: string }
  /** Speaker portal: the team's decision on a speaker application. */
  | { name: 'speakerReviewed'; decision: 'APPROVED' | 'REJECTED'; note: string | null; url: string }
  /** Speaker portal: to the speaker after booking a slot. Calendar links never hold a join link. `course`: a course booking. */
  | { name: 'speakerBookingConfirmed'; title: string; when: string; cancelUntil: string; url: string; calendarUrl: string; icsUrl: string; course?: boolean }
  /** Speaker portal: to the speaker when the team publishes their booked session. `url` is its public page. */
  | { name: 'speakerSessionPublished'; title: string; when: string; url: string; calendarUrl: string; icsUrl: string }
  /** Speaker portal: to every address in the sessionTeamEmails setting. */
  | {
      name: 'speakerBookingTeam';
      kind: 'booked' | 'cancelled';
      /** What the booking became: a draft session (sessions, podcasts) or a draft course. */
      draft?: 'session' | 'course';
      /** Cancelled: the course was already published (its status), so it was kept. */
      courseKept?: string | null;
      speakerName: string;
      speakerEmail: string;
      title: string;
      abstract: string;
      when: string;
      url: string;
    }
  /**
   * Sent by an admin to a course's students, or by a speaker to an assigned course's students
   * or to their live session's registrants (`session`). `from` is the speaker's name.
   */
  /** `profile`: the link opens the student's profile (e.g. to add a Telegram username), not the course. */
  | { name: 'announcement'; courseTitle: string; subject: string; body: string; url: string; from?: string | null; session?: boolean; profile?: boolean }
  /** Waiting list ("Notify me"): may go to people without an account, so every one has a leave link. */
  | { name: 'waitlistJoined'; courseTitle: string; courseUrl: string; leaveUrl: string }
  | { name: 'waitlistOpen'; courseTitle: string; subject: string; body: string; url: string; leaveUrl: string }
  /**
   * "The course is open" to an entry without an account (joined before the waiting list needed one).
   * `url`: sign-up with the address prefilled (sign-in when it has an unconfirmed account), back to the course.
   */
  | {
      name: 'waitlistOpenGuest';
      courseTitle: string;
      subject: string;
      body: string;
      url: string;
      hasAccount: boolean;
      courseUrl: string;
      leaveUrl: string;
    }
  /** Assessments: a lab or assignment was graded (the feedback stays on the site). */
  | { name: 'assessmentGraded'; courseTitle: string; title: string; score: number; maxScore: number; url: string }
  /** 24 hours before an assessment is due, to students who haven't submitted. */
  | { name: 'assessmentDue'; courseTitle: string; title: string; dueAt: string; url: string; unsubscribeUrl: string }
  /** A quiz, lab or assignment was published (sent once per assessment), to enrolled students who get course reminders. */
  | { name: 'assessmentPublished'; courseTitle: string; title: string; kind: 'QUIZ' | 'LAB' | 'ASSIGNMENT'; dueAt: string | null; url: string; unsubscribeUrl: string }
  /**
   * Course Q&A: a new answer to a question the student asked or follows (through the outbox, under the
   * course's reminders opt-out). `excerpt` is plain text, already cut short; the answer stays on the site.
   */
  | { name: 'qaAnswer'; courseTitle: string; questionTitle: string; excerpt: string; byTeam: boolean; url: string; unsubscribeUrl: string }
  /**
   * After every course session (30 minutes to 72 hours after it ends), one per student and session.
   * `courseUrl` is set at the last session: the same email then also asks for the course rating.
   * `unsubscribeUrl`: the tokened "stop feedback emails for this course" page (no login).
   */
  | {
      name: 'feedbackPrompt';
      courseTitle: string;
      sessionTitle: string;
      sessionOrder: number;
      url: string;
      courseUrl?: string | null;
      unsubscribeUrl: string;
    }
  /**
   * Self-paced study plan: the reminder on a study day, at the hour the student chose (their time
   * zone). `items` are today's lessons and quizzes, already in their language.
   * `unsubscribeUrl`: the tokened "stop reminder emails for this course" page (no login).
   */
  | { name: 'studyPlanReminder'; courseTitle: string; minutes: number; items: string[]; url: string; unsubscribeUrl: string }
  /** A course automation rule's message to a student (apps/api/src/automation/texts.ts), already in their language. */
  | {
      name: 'automationMessage';
      courseTitle: string;
      heading: string;
      paragraphs: string[];
      /** The course team's optional note. */
      note?: string | null;
      cta: { label: string; url: string };
      unsubscribeUrl: string;
      /** Which per-course switch the footer link turns off. */
      optOut: 'reminders' | 'feedback';
    }
  /** Points and badges: a badge was awarded (automatically or by the team). */
  | { name: 'badgeAwarded'; icon: string; badgeName: string; description: string; courseTitle: string | null; url: string }
  /** Enrol by email: an admin enrolled this account directly (no application, no payment). */
  | {
      name: 'courseAdded';
      courseTitle: string;
      courseUrl: string;
      /** First session, already formatted in the student's time zone. */
      startsAt?: string | null;
      hasPreparation?: boolean;
      /** Set when the profile isn't complete yet: a gentle nudge, never a requirement. */
      profileUrl?: string | null;
    }
  /** Enrol by email: an address without a (verified) account. It may belong to someone with no account, so the footer says why. */
  | {
      name: 'courseInvite';
      courseTitle: string;
      email: string;
      /** Sign-up (no account yet) or sign-in (an account that hasn't confirmed its email). */
      url: string;
      hasAccount: boolean;
      courseUrl: string;
    }
  /** Certificates: issued (or re-issued) by the course team. Links to the public page, the PDF and LinkedIn. */
  | {
      name: 'certificateIssued';
      attendance?: boolean;
      /** The name printed on the certificate. */
      holderName: string;
      courseTitle: string;
      serial: string;
      /** Already formatted in the student's language. */
      issuedOn: string;
      verifyUrl: string;
      downloadUrl: string;
      linkedInUrl: string;
      /** Self-paced courses: where the student can write a testimonial. */
      testimonialUrl?: string;
    }
  /** Community events: a Certificate of Attendance or Completion was issued (or re-issued). English only, like the certificate. */
  | {
      name: 'eventCertificateIssued';
      attendance: boolean;
      holderName: string;
      eventTitle: string;
      serial: string;
      issuedOn: string;
      verifyUrl: string;
      downloadUrl: string;
      linkedInUrl: string;
    }
  /** Community events: the team graded the final project, or asked for changes (in the student's language). */
  | {
      name: 'eventProjectGraded';
      eventTitle: string;
      status: 'GRADED' | 'CHANGES_REQUESTED';
      score: number | null;
      maxScore: number;
      /** GRADED with a pass score: whether it passed (the Certificate of Completion follows from the team). */
      passed: boolean | null;
      url: string;
    }
  /** Consultations: the student's payment proof was received, approved (book a time) or rejected (why). */
  | {
      name: 'consultationPayment';
      kind: 'received' | 'approved' | 'rejected';
      expertName: string;
      durationMin: number;
      priceEgp: number;
      reference: string;
      reason: string;
      url: string;
    }
  /** Consultations: to the expert, someone booked and paid for a call (payment under review). */
  | {
      name: 'consultationNewBooking';
      studentName: string;
      /** The session type's name, or empty for a plain call length. */
      session: string;
      durationMin: number;
      /** The time the student picked, in the expert's zone, or empty when they book after approval. */
      when: string;
      note: string;
      reference: string;
      url: string;
    }
  /** Consultations: paid and confirmed, with the meeting link (to the student and the expert). */
  | {
      name: 'consultationConfirmed';
      role: 'student' | 'expert';
      /** The student moved the call: the same email says "moved" and gives the new time. */
      moved?: boolean;
      otherName: string;
      when: string;
      durationMin: number;
      meetingUrl: string;
      calendarUrl: string;
      icsUrl: string;
      url: string;
      /** The student's note, for the expert. */
      note: string;
    }
  /** Consultations: cancelled by someone, or an unpaid reservation that lapsed. */
  | {
      name: 'consultationCancelled';
      role: 'student' | 'expert';
      otherName: string;
      when: string;
      by: 'student' | 'expert' | 'admin';
      wasPaid: boolean;
      reason: string;
      url: string;
    }
  /** Consultations: 24 hours and 1 hour before a confirmed call. */
  | { name: 'consultationReminder'; role: 'student' | 'expert'; otherName: string; when: string; hours: 24 | 1; meetingUrl: string; url: string }
  /** Consultations: the expert's Google Calendar connection stopped working (expired or revoked). */
  | { name: 'consultationGoogleExpired'; url: string };

type Built = { subject: string; element: ReactElement };

/** "Add to Google Calendar · Download the calendar file (.ics)". */
function calendarLinks(t: { calendarUrl: string; icsUrl: string }, locale: Locale): ReactElement {
  const ar = locale === 'ar';
  const fr = locale === 'fr';
  return (
    <>
      <Link href={t.calendarUrl} style={{ textDecoration: 'underline' }}>
        {ar ? 'أضف إلى تقويم Google' : fr ? 'Ajouter à Google Agenda' : 'Add to Google Calendar'}
      </Link>
      {' · '}
      <Link href={t.icsUrl} style={{ textDecoration: 'underline' }}>
        {ar ? 'نزّل ملف التقويم (ics)' : fr ? 'Télécharger le fichier d’agenda (.ics)' : 'Download the calendar file (.ics)'}
      </Link>
    </>
  );
}

const footer: Record<Locale, string> = {
  en: 'MLOps MENA Academy · academy.mlopsmena.com. You are receiving this because you have an account with us.',
  ar: 'أكاديمية MLOps MENA · academy.mlopsmena.com. وصلتك هذه الرسالة لأن لديك حسابًا لدينا.',
  fr: 'MLOps MENA Academy · academy.mlopsmena.com. Vous recevez ce message parce que vous avez un compte chez nous.',
};

/** Waiting-list emails: why you got this, and how to stop. */
function waitlistFooter(courseTitle: string, leaveUrl: string, locale: Locale): string {
  const ar = locale === 'ar';
  const fr = locale === 'fr';
  return ar
    ? `أكاديمية MLOps MENA · وصلتك هذه الرسالة لأنك انضممت إلى قائمة الانتظار لدورة ${courseTitle}. لمغادرة القائمة: ${leaveUrl}`
    : fr ? `MLOps MENA Academy · Vous recevez ce message parce que vous avez rejoint la liste d’attente de ${courseTitle}. Pour quitter la liste : ${leaveUrl}` : `MLOps MENA Academy · You're receiving this because you joined the waiting list for ${courseTitle}. To leave the list: ${leaveUrl}`;
}

type StatusTemplate = Extract<EmailTemplate, { name: 'applicationStatus' }>;

/** One email per application status: clear, warm, and with the next step as the button. */
function applicationEmail(t: StatusTemplate, locale: Locale, base: { locale: Locale; footer: string }): Built {
  const ar = locale === 'ar';
  const fr = locale === 'fr';
  const c = t.courseTitle;
  const team = ar ? 'فريق أكاديمية MLOps MENA' : fr ? 'L’équipe de MLOps MENA Academy' : 'The MLOps MENA Academy team';
  const dashboard = { label: ar ? 'عرض طلبك' : fr ? 'Voir votre candidature' : 'View your application', url: t.url };
  const mk = (subject: string, props: Omit<Parameters<typeof Layout>[0], 'locale' | 'footer' | 'preview'>): Built => ({
    subject,
    element: <Layout {...base} preview={subject} {...props} />,
  });

  switch (t.status) {
    case 'ENROLLED': {
      const items = ar
        ? [
            'افتح صفحة الدورة لترى الجدول وأضف كل الجلسات إلى تقويمك. يظهر رابط الجلسة المباشرة هناك قبل بدايتها بوقت قصير.',
            ...(t.hasPreparation ? ['اقرأ قسم «قبل بدء الدورة» في صفحة الدورة وأنجز ما يطلبه من تحضير.'] : []),
            'تابع بريدك: سنرسل لك تذكيرًا قبل كل جلسة بـ 24 ساعة وبساعة واحدة، إضافة إلى إعلانات فريق الدورة.',
          ]
        : fr ? [
            'Ouvrez la page de votre cours pour voir le calendrier et ajouter chaque session à votre agenda. Le lien en direct y apparaît peu avant chaque session.',
            ...(t.hasPreparation ? ['Lisez « Avant le début du cours » sur la page du cours et faites la préparation demandée.'] : []),
            'Surveillez votre boîte mail : nous envoyons des rappels 24 heures et 1 heure avant chaque session, ainsi que les annonces de l’équipe du cours.',
          ] : [
            'Open your course page to see the schedule and add every session to your calendar. The live link appears there shortly before each session.',
            ...(t.hasPreparation ? ['Read "Before the course starts" on the course page and do the setup it asks for.'] : []),
            'Watch your inbox: we send reminders 24 hours and 1 hour before each session, plus announcements from the course team.',
          ];
      const paid = Boolean(t.paymentVerified);
      return mk(paid ? (ar ? `🎉 تم تأكيد مقعدك في ${c}` : fr ? `🎉 Votre place est confirmée : ${c}` : `🎉 Your seat is confirmed: ${c}`) : ar ? `🎉 تم قبولك في ${c}` : fr ? `🎉 Vous êtes accepté : ${c}` : `🎉 You're accepted: ${c}`, {
        banner: { text: ar ? 'مبروك، تم قبولك!' : fr ? 'Félicitations, vous êtes admis !' : "Congratulations, you're in!", tone: 'success' },
        heading: c,
        paragraphs: [
          paid
            ? ar
              ? `تحققنا من دفعتك، وأصبحت الآن مسجلًا في ${c}.`
              : fr ? `Nous avons vérifié votre paiement, et vous êtes maintenant inscrit à ${c}.` : `We've verified your payment, and you're now enrolled in ${c}.`
            : ar
              ? `يسعدنا أن نخبرك بقبول طلبك في ${c}، وأصبحت الآن مسجلًا في الدورة.`
              : fr ? `Nous sommes ravis de vous annoncer que votre candidature à ${c} a été acceptée, et vous êtes maintenant inscrit.` : `We're delighted to tell you that your application to ${c} was accepted, and you're now enrolled.`,
          ...(t.startsAt ? [ar ? `تبدأ الدورة ${t.startsAt}.` : fr ? `Le cours commence ${t.startsAt}.` : `The course starts ${t.startsAt}.`] : []),
        ],
        list: { title: ar ? 'قبل الجلسة الأولى:' : fr ? 'Avant la première session :' : 'Before the first session:', items },
        cta: { label: ar ? 'افتح صفحة الدورة' : fr ? 'Ouvrir la page de votre cours' : 'Open your course page', url: t.courseUrl ?? t.url },
        note: ar ? `نراك قريبًا! ${team}` : fr ? `À bientôt ! ${team}` : `See you there! ${team}`,
      });
    }
    case 'AWAITING_PAYMENT':
      return mk(ar ? `تم قبولك في ${c}: أكّد مقعدك` : fr ? `Vous êtes accepté : ${c}. Confirmez votre place` : `You're accepted: ${c}. Confirm your seat`, {
        banner: { text: ar ? 'مبروك، تم قبولك!' : fr ? 'Félicitations, vous êtes accepté !' : "Congratulations, you're accepted!", tone: 'success' },
        heading: c,
        paragraphs: [
          ar
            ? `قُبل طلبك في ${c}. لتأكيد مقعدك، أكمل الدفع عبر InstaPay أو فودافون كاش وارفع إثبات الدفع من صفحة طلبك.`
            : fr ? `Votre candidature à ${c} a été acceptée. Pour confirmer votre place, payez par InstaPay ou Vodafone Cash et envoyez votre preuve de paiement depuis la page de votre candidature.` : `Your application to ${c} was accepted. To confirm your seat, pay by InstaPay or Vodafone Cash and upload your proof of payment from your application page.`,
          ar ? 'يُحجز المقعد بعد تحقق الفريق من الدفع، عادةً خلال يومي عمل.' : fr ? 'Votre place est confirmée dès que l’équipe a vérifié le paiement, en général sous 2 jours ouvrés.' : 'Your seat is confirmed once the team verifies the payment, usually within 2 working days.',
        ],
        cta: { label: ar ? 'ادفع وأكّد مقعدك' : fr ? 'Payer et confirmer ma place' : 'Pay and confirm your seat', url: t.url },
      });
    case 'SHORTLISTED':
      return mk(ar ? `أنت ضمن القائمة المختصرة: ${c}` : fr ? `Vous êtes présélectionné : ${c}` : `You're shortlisted: ${c}`, {
        banner: { text: ar ? 'أخبار سارة: أنت ضمن القائمة المختصرة' : fr ? 'Bonne nouvelle : vous êtes présélectionné' : "Good news: you're on the shortlist", tone: 'info' },
        heading: c,
        paragraphs: [
          ar
            ? `لفت طلبك في ${c} انتباه الفريق، وأصبحت ضمن القائمة المختصرة. يعمل فريق الدورة على اختيار الدفعة النهائية، وسنراسلك بالقرار النهائي قريبًا.`
            : fr ? `Votre candidature à ${c} s’est démarquée, et vous êtes présélectionné. L’équipe du cours finalise la promotion et vous enverra bientôt la décision finale par e-mail.` : `Your application to ${c} stood out, and you're on the shortlist. The course team is finalising the cohort and will email you the final decision soon.`,
          ar ? 'لا تحتاج إلى فعل أي شيء الآن.' : fr ? 'Vous n’avez rien à faire pour l’instant.' : 'There is nothing you need to do for now.',
        ],
        cta: dashboard,
      });
    case 'WAITLISTED':
      return mk(ar ? `أنت على قائمة الانتظار: ${c}` : fr ? `Vous êtes sur la liste d’attente : ${c}` : `You're on the waitlist: ${c}`, {
        banner: { text: ar ? 'أنت على قائمة الانتظار' : fr ? 'Vous êtes sur la liste d’attente' : "You're on the waitlist", tone: 'neutral' },
        heading: c,
        paragraphs: [
          ar
            ? `شكرًا لتقديمك على ${c}. لا يتوفر لك مقعد حاليًا، لذا أضفناك إلى قائمة الانتظار، وسنراسلك فورًا إذا توفر مقعد.`
            : fr ? `Merci d’avoir postulé à ${c}. Il n’y a pas de place pour vous pour le moment, vous êtes donc sur la liste d’attente. Nous vous écrirons dès qu’une place se libère.` : `Thank you for applying to ${c}. There's no seat for you right now, so you're on the waitlist. We'll email you right away if a seat opens up.`,
        ],
        cta: dashboard,
      });
    case 'REJECTED':
      return mk(ar ? `بخصوص طلبك في ${c}` : fr ? `À propos de votre candidature à ${c}` : `About your application to ${c}`, {
        heading: ar ? 'شكرًا لتقديمك' : fr ? 'Merci d’avoir postulé' : 'Thank you for applying',
        paragraphs: [
          ar
            ? `شكرًا لاهتمامك بدورة ${c} وللوقت الذي خصصته لطلبك.`
            : fr ? `Merci de votre intérêt pour ${c}, et du temps consacré à votre candidature.` : `Thank you for your interest in ${c}, and for the time you put into your application.`,
          ar
            ? 'نأسف لإبلاغك بأننا لا نستطيع منحك مقعدًا في هذه الدفعة. عدد المقاعد محدود، وكان القرار صعبًا.'
            : fr ? 'Nous sommes désolés de vous annoncer que nous ne pouvons pas vous offrir de place dans cette promotion. Les places sont limitées, et la décision n’a pas été facile.' : "We're sorry to tell you that we can't offer you a place in this cohort. Seats are limited, and it wasn't an easy decision.",
        ],
        callout: t.reason ? { title: ar ? 'ملاحظات من فريق الدورة' : fr ? 'Retour de l’équipe du cours' : 'Feedback from the course team', body: t.reason } : undefined,
        after: [
          ...(t.recordingsPublic
            ? [
                ar
                  ? 'ما زال بإمكانك التعلم معنا: تُنشر تسجيلات جلسات هذه الدورة على YouTube.'
                  : fr ? 'Vous pouvez quand même suivre : les enregistrements de ce cours sont publiés sur YouTube.' : 'You can still learn along: the recordings of this course are published on YouTube.',
              ]
            : []),
          ar ? 'يسعدنا أن تتقدم إلى دفعة قادمة أو دورة أخرى.' : fr ? 'Nous serions ravis de vous voir postuler à une prochaine promotion ou à un autre cours.' : "We'd love to see you apply to a future cohort or another course.",
        ],
        cta: { label: ar ? 'تصفح الدورات' : fr ? 'Parcourir les cours' : 'Browse courses', url: t.browseUrl ?? t.url },
        note: team,
      });
    case 'SUBMITTED':
      return mk(ar ? `استلمنا طلبك: ${c}` : fr ? `Nous avons reçu votre candidature : ${c}` : `We received your application: ${c}`, {
        heading: c,
        paragraphs: [
          ar
            ? `شكرًا لتقديمك على ${c}. استلمنا طلبك، وسيراجعه فريق الدورة ونراسلك فور اتخاذ القرار.`
            : fr ? `Merci d’avoir postulé à ${c}. Nous avons reçu votre candidature ; l’équipe du cours va l’examiner et vous écrira dès qu’une décision sera prise.` : `Thank you for applying to ${c}. We've received your application; the course team will review it and email you as soon as there's a decision.`,
        ],
        cta: dashboard,
      });
    default: {
      // Payment steps: short, with the payment reason when there is one.
      const paragraphs = [applicationStatusMessages[t.status][locale]];
      if (t.reason) paragraphs.push(ar ? `السبب: ${t.reason}` : fr ? `Motif : ${t.reason}` : `Reason: ${t.reason}`);
      return mk(`${c}: ${applicationStatusLabels[t.status][locale]}`, { heading: c, paragraphs, cta: dashboard });
    }
  }
}

export function buildEmail(t: EmailTemplate, locale: Locale): Built {
  const ar = locale === 'ar';
  const fr = locale === 'fr';
  const base = { locale, footer: footer[locale] };

  switch (t.name) {
    case 'verifyEmail': {
      const subject = ar ? 'أكّد بريدك الإلكتروني' : fr ? 'Confirmez votre adresse e-mail' : 'Confirm your email address';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              ar
                ? 'مرحبًا بك في أكاديمية MLOps MENA. أكّد بريدك الإلكتروني لتتمكن من التقديم على الدورات.'
                : fr ? 'Bienvenue à MLOps MENA Academy. Confirmez votre adresse e-mail pour pouvoir postuler aux cours.' : 'Welcome to MLOps MENA Academy. Confirm your email address so you can apply to courses.',
            ]}
            cta={{ label: ar ? 'تأكيد البريد الإلكتروني' : fr ? 'Confirmer l’e-mail' : 'Confirm email', url: t.url }}
            note={
              ar
                ? 'ينتهي هذا الرابط خلال 24 ساعة. إذا لم تنشئ حسابًا، تجاهل هذه الرسالة.'
                : fr ? 'Ce lien expire dans 24 heures. Si vous n’avez pas créé de compte, ignorez cet e-mail.' : "This link expires in 24 hours. If you didn't create an account, ignore this email."
            }
          />
        ),
      };
    }
    case 'resetPassword': {
      const subject = ar ? 'إعادة تعيين كلمة المرور' : fr ? 'Réinitialisez votre mot de passe' : 'Reset your password';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              ar
                ? 'تلقينا طلبًا لإعادة تعيين كلمة المرور لحسابك.'
                : fr ? 'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte.' : 'We received a request to reset the password for your account.',
            ]}
            cta={{ label: ar ? 'تعيين كلمة مرور جديدة' : fr ? 'Choisir un nouveau mot de passe' : 'Choose a new password', url: t.url }}
            note={
              ar
                ? 'ينتهي هذا الرابط خلال ساعة واحدة. إذا لم تطلب ذلك، تجاهل هذه الرسالة وستبقى كلمة المرور كما هي.'
                : fr ? 'Ce lien expire dans 1 heure. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail ; votre mot de passe ne changera pas.' : "This link expires in 1 hour. If you didn't ask for this, ignore this email; your password won't change."
            }
          />
        ),
      };
    }
    case 'applicationStatus':
      return applicationEmail(t, locale, base);
    case 'sessionReminder': {
      const when = ar
        ? t.hoursBefore === 24
          ? 'غدًا'
          : 'خلال ساعة'
        : fr ? t.hoursBefore === 24 ? 'demain' : 'dans 1 heure' : t.hoursBefore === 24
          ? 'tomorrow'
          : 'in 1 hour';
      const subject = ar
        ? `تذكير: ${t.sessionTitle} ${when}`
        : fr ? `Rappel : ${t.sessionTitle} commence ${when}` : `Reminder: ${t.sessionTitle} starts ${when}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={t.sessionTitle}
            paragraphs={
              t.liveUrl
                ? [t.courseTitle, t.startsAt, ar ? `رابط الجلسة: ${t.liveUrl}` : fr ? `Lien de la session : ${t.liveUrl}` : `Session link: ${t.liveUrl}`]
                : [t.courseTitle, t.startsAt]
            }
            cta={
              t.liveUrl
                ? { label: ar ? 'انضم إلى الجلسة' : fr ? 'Rejoindre la session' : 'Join the session', url: t.liveUrl }
                : { label: ar ? 'افتح صفحة الدورة' : fr ? 'Ouvrir la page du cours' : 'Open course page', url: t.url }
            }
            note={
              t.liveUrl
                ? ar
                  ? `هذا الرابط خاص بطلاب الدورة، فلا تشاركه من فضلك. يظهر أيضًا في صفحة الدورة: ${t.url}. لإيقاف التذكيرات لهذه الدورة: ${t.unsubscribeUrl}`
                  : fr ? `Ce lien est réservé aux étudiants inscrits, merci de ne pas le partager. Il est aussi sur la page du cours : ${t.url}. Pour ne plus recevoir de rappels pour ce cours : ${t.unsubscribeUrl}` : `This link is for enrolled students only, please don't share it. It's also on the course page: ${t.url}. To stop reminders for this course: ${t.unsubscribeUrl}`
                : ar
                  ? `يظهر رابط الجلسة المباشرة في صفحة الدورة قبل بدايتها. لإيقاف التذكيرات لهذه الدورة: ${t.unsubscribeUrl}`
                  : fr ? `Le lien en direct apparaît sur la page du cours peu avant le début de la session. Pour ne plus recevoir de rappels pour ce cours : ${t.unsubscribeUrl}` : `The live link appears on the course page shortly before the session starts. To stop reminders for this course: ${t.unsubscribeUrl}`
            }
          />
        ),
      };
    }
    case 'eventRegistered': {
      const subject = ar ? `تم تسجيلك: ${t.title}` : fr ? `Vous êtes inscrit : ${t.title}` : `You're registered: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? 'تم تسجيلك!' : fr ? 'Vous êtes inscrit !' : "You're registered!", tone: 'success' }}
            heading={t.title}
            paragraphs={[
              ar ? `الجلسة المباشرة يوم ${t.when}.` : fr ? `La session en direct a lieu le ${t.when}.` : `The live session is on ${t.when}.`,
              ar
                ? 'سنرسل إليك تذكيرًا قبلها بـ 24 ساعة وبساعة واحدة. يظهر رابط الانضمام في صفحة الجلسة قبل بدايتها بوقت قصير.'
                : fr ? 'Nous vous le rappellerons 24 heures et 1 heure avant. Le lien pour rejoindre apparaît sur la page de la session peu avant le début.' : "We'll remind you 24 hours and 1 hour before. The join link appears on the session page shortly before it starts.",
              calendarLinks(t, locale),
            ]}
            cta={{ label: ar ? 'افتح صفحة الجلسة' : fr ? 'Ouvrir la page de la session' : 'Open the session page', url: t.url }}
          />
        ),
      };
    }
    case 'eventRescheduled': {
      const subject = ar ? `موعد جديد: ${t.title}` : fr ? `Nouvel horaire : ${t.title}` : `New time: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? 'تغيّر موعد الجلسة' : fr ? 'La session a été déplacée' : 'The session has moved', tone: 'info' }}
            heading={t.title}
            paragraphs={[
              ar ? `الموعد الجديد: ${t.when}.` : fr ? `Le nouvel horaire est le ${t.when}.` : `The new time is ${t.when}.`,
              ar
                ? 'ما زلت مسجّلًا، ولا تحتاج إلى فعل أي شيء. إذا أضفت الجلسة إلى تقويمك، فاحذف الموعد القديم وأضف الجديد:'
                : fr ? 'Vous êtes toujours inscrit et n’avez rien à faire. Si vous aviez ajouté la session à votre agenda, supprimez l’ancienne entrée et ajoutez la nouvelle :' : "You're still registered and don't need to do anything. If you added the session to your calendar, remove the old entry and add the new one:",
              calendarLinks(t, locale),
              ar
                ? 'سنرسل إليك تذكيرًا قبل الموعد الجديد بـ 24 ساعة وبساعة واحدة.'
                : fr ? 'Nous vous le rappellerons 24 heures et 1 heure avant le nouvel horaire.' : "We'll remind you 24 hours and 1 hour before the new time.",
            ]}
            cta={{ label: ar ? 'افتح صفحة الجلسة' : fr ? 'Ouvrir la page de la session' : 'Open the session page', url: t.url }}
          />
        ),
      };
    }
    case 'eventCancelled': {
      const subject = ar ? `أُلغيت الجلسة: ${t.title}` : fr ? `Annulée : ${t.title}` : `Cancelled: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? 'أُلغيت الجلسة' : fr ? 'Cette session est annulée' : 'This session is cancelled', tone: 'neutral' }}
            heading={t.title}
            paragraphs={[
              ar ? `نأسف لإبلاغك بإلغاء الجلسة التي كانت مقررة يوم ${t.when}.` : fr ? `Nous sommes désolés : la session prévue le ${t.when} est annulée.` : `We're sorry: the session planned for ${t.when} is cancelled.`,
              ar
                ? 'إذا أضفتها إلى تقويمك، يمكنك حذفها. نتمنى أن نراك في جلسة قادمة.'
                : fr ? 'Si vous l’aviez ajoutée à votre agenda, vous pouvez la supprimer. Nous espérons vous voir bientôt à une autre session.' : 'If you added it to your calendar, you can remove it. We hope to see you at another session soon.',
            ]}
            cta={{ label: ar ? 'تصفّح الجلسات القادمة' : fr ? 'Voir les sessions à venir' : 'See upcoming sessions', url: t.url }}
          />
        ),
      };
    }
    case 'eventReminder': {
      const when = ar ? (t.hoursBefore === 24 ? 'غدًا' : 'خلال ساعة') : fr ? t.hoursBefore === 24 ? 'demain' : 'dans 1 heure' : t.hoursBefore === 24 ? 'tomorrow' : 'in 1 hour';
      const subject = ar ? `تذكير: ${t.title} ${when}` : fr ? `Rappel : ${t.title} commence ${when}` : `Reminder: ${t.title} starts ${when}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={t.title}
            paragraphs={[t.when]}
            cta={{ label: ar ? 'افتح صفحة الجلسة' : fr ? 'Ouvrir la page de la session' : 'Open the session page', url: t.url }}
            note={ar ? 'يظهر رابط الانضمام في صفحة الجلسة قبل بدايتها بوقت قصير.' : fr ? 'Le lien pour rejoindre apparaît sur la page de la session peu avant le début.' : 'The join link appears on the session page shortly before it starts.'}
          />
        ),
      };
    }
    case 'speakerReviewed': {
      const approved = t.decision === 'APPROVED';
      const subject = approved
        ? ar
          ? 'تمت الموافقة على طلبك للتحدث'
          : fr ? 'Vous êtes approuvé pour intervenir à MLOps MENA' : "You're approved to speak at MLOps MENA"
        : ar
          ? 'بخصوص طلبك للتحدث'
          : fr ? 'À propos de votre candidature d’intervenant' : 'About your speaker application';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={approved ? { text: ar ? 'أهلًا بك متحدثًا!' : fr ? 'Bienvenue à bord !' : 'Welcome aboard!', tone: 'success' } : undefined}
            heading={subject}
            paragraphs={[
              approved
                ? ar
                  ? 'راجع فريق الجلسات طلبك ووافق عليه. يمكنك الآن اختيار موعد متاح وحجزه من صفحة المتحدث.'
                  : fr ? 'L’équipe des sessions a examiné et approuvé votre candidature. Vous pouvez maintenant choisir un créneau ouvert et le réserver depuis votre page d’intervenant.' : 'The sessions team reviewed your application and approved it. You can now pick an open slot and book it from your speaker page.'
                : ar
                  ? 'شكرًا لاهتمامك بالتحدث في مجتمع MLOps MENA. لم نتمكن من قبول طلبك هذه المرة.'
                  : fr ? 'Merci de vous être proposé pour intervenir à MLOps MENA. Nous ne pouvons pas accepter votre candidature cette fois-ci.' : "Thank you for offering to speak at MLOps MENA. We can't accept your application this time.",
              ...(!approved
                ? [ar ? 'يمكنك تعديل طلبك وإرساله مرة أخرى من صفحة المتحدث.' : fr ? 'Vous pouvez modifier votre candidature et la renvoyer depuis votre page d’intervenant.' : 'You can update your application and send it again from your speaker page.']
                : []),
            ]}
            callout={t.note ? { title: ar ? 'ملاحظة من الفريق' : fr ? 'Un mot de l’équipe' : 'A note from the team', body: t.note } : undefined}
            cta={{ label: ar ? 'افتح صفحة المتحدث' : fr ? 'Ouvrir votre page d’intervenant' : 'Open your speaker page', url: t.url }}
          />
        ),
      };
    }
    case 'speakerBookingConfirmed': {
      const subject = t.course
        ? ar
          ? `تم حجز دورتك: ${t.title}`
          : fr ? `Votre cours est réservé : ${t.title}` : `Your course is booked: ${t.title}`
        : ar
          ? `تم حجز موعدك: ${t.title}`
          : fr ? `Votre session est réservée : ${t.title}` : `Your session is booked: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? 'تم الحجز!' : fr ? 'C’est réservé !' : "You're booked!", tone: 'success' }}
            heading={t.title}
            paragraphs={[
              t.course ? (ar ? `تبدأ دورتك يوم ${t.when}.` : fr ? `Votre cours commence le ${t.when}.` : `Your course starts on ${t.when}.`) : ar ? `موعد جلستك: ${t.when}.` : fr ? `Votre session a lieu le ${t.when}.` : `Your session is on ${t.when}.`,
              t.course
                ? ar
                  ? 'مسودة دورتك الآن لدى الفريق: سيكملون صفحة الدورة معك وينشرونها. يمكنك إلغاء الحجز من صفحة المتحدث حتى ' + t.cancelUntil + '.'
                  : fr ? `Votre brouillon de cours est maintenant entre les mains de l’équipe : elle finalisera la page du cours avec vous et la publiera. Vous pouvez annuler depuis votre page d’intervenant jusqu’au ${t.cancelUntil}.` : `Your course draft is now with the team: they'll finish the course page with you and publish it. You can cancel from your speaker page until ${t.cancelUntil}.`
                : ar
                  ? 'سيتواصل معك فريق الجلسات لتجهيز الجلسة ونشرها. يمكنك إلغاء الحجز من صفحة المتحدث حتى ' + t.cancelUntil + '.'
                  : fr ? `L’équipe des sessions vous contactera pour la préparer et la publier. Vous pouvez annuler depuis votre page d’intervenant jusqu’au ${t.cancelUntil}.` : `The sessions team will be in touch to prepare and publish it. You can cancel from your speaker page until ${t.cancelUntil}.`,
              calendarLinks(t, locale),
            ]}
            cta={{ label: ar ? 'افتح صفحة المتحدث' : fr ? 'Ouvrir votre page d’intervenant' : 'Open your speaker page', url: t.url }}
          />
        ),
      };
    }
    case 'speakerSessionPublished': {
      const subject = ar ? `جلستك منشورة الآن: ${t.title}` : fr ? `Votre session est en ligne sur le site : ${t.title}` : `Your session is live on the site: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? 'جلستك منشورة!' : fr ? 'Votre session est publiée !' : 'Your session is published!', tone: 'success' }}
            heading={t.title}
            paragraphs={[
              ar
                ? `نشر الفريق جلستك، وأصبحت في صفحة الجلسات العامة. موعدها: ${t.when}.`
                : fr ? `L’équipe a publié votre session : elle est maintenant sur la page publique des sessions. Elle a lieu le ${t.when}.` : `The team published your session: it's now on the public sessions page. It's on ${t.when}.`,
              ar
                ? 'شارك الرابط مع شبكتك ليسجّل الناس. يحصل المسجّلون على رابط الانضمام قبل البداية بوقت قصير.'
                : fr ? 'Partagez le lien avec votre réseau pour que les gens s’inscrivent. Les inscrits reçoivent le lien pour rejoindre peu avant le début.' : 'Share the link with your network so people can register. Registered people get the join link shortly before it starts.',
              calendarLinks(t, locale),
            ]}
            cta={{ label: ar ? 'افتح صفحة الجلسة' : fr ? 'Ouvrir la page de la session' : 'Open the session page', url: t.url }}
          />
        ),
      };
    }
    case 'speakerBookingTeam': {
      const booked = t.kind === 'booked';
      const course = t.draft === 'course';
      const subject = booked ? `New speaker booking: ${t.title}` : `Speaker cancelled: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              `${t.speakerName} (${t.speakerEmail})`,
              t.when,
              booked
                ? course
                  ? 'A draft course was created from the booking, with the speaker as its instructor. Add the Arabic texts and check the details, then publish it (Status: Open or Coming soon).'
                  : 'A draft session was created. Add the Meet link, the Arabic title and a cover, then press Publish.'
                : t.courseKept
                  ? `The slot is open again. The course was kept as it is (status: ${t.courseKept}) because it is already published or has students: decide what happens to it in Courses.`
                  : course
                    ? 'The slot is open again and the draft course was deleted.'
                    : 'The slot is open again and the draft session was cancelled.',
            ]}
            callout={booked ? { title: 'Abstract', body: t.abstract } : undefined}
            cta={{ label: booked ? (course ? 'Open the draft course' : 'Open the draft session') : t.courseKept ? 'Open the course' : 'Open availability', url: t.url }}
          />
        ),
      };
    }
    case 'announcement': {
      const subject = `${t.courseTitle}: ${t.subject}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={t.subject}
            heading={t.subject}
            banner={t.from ? { text: ar ? `من ${t.from}` : fr ? `De ${t.from}` : `From ${t.from}`, tone: 'neutral' } : undefined}
            paragraphs={t.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)}
            cta={
              t.profile
                ? { label: ar ? 'افتح ملفك الشخصي' : fr ? 'Ouvrir votre profil' : 'Open your profile', url: t.url }
                : t.session
                  ? { label: ar ? 'افتح صفحة الجلسة' : fr ? 'Ouvrir la page de la session' : 'Open session page', url: t.url }
                  : { label: ar ? 'افتح صفحة الدورة' : fr ? 'Ouvrir la page du cours' : 'Open course page', url: t.url }
            }
            note={
              t.session
                ? ar
                  ? `أُرسلت هذه الرسالة إلى المسجلين في ${t.courseTitle}.`
                  : fr ? `Envoyé aux personnes inscrites à ${t.courseTitle}.` : `Sent to people registered for ${t.courseTitle}.`
                : ar
                  ? `أُرسلت هذه الرسالة إلى طلاب ${t.courseTitle}.`
                  : fr ? `Envoyé aux étudiants de ${t.courseTitle}.` : `Sent to students of ${t.courseTitle}.`
            }
          />
        ),
      };
    }
    case 'waitlistJoined': {
      const subject = ar ? `أنت في قائمة الانتظار: ${t.courseTitle}` : fr ? `Vous êtes sur la liste d’attente : ${t.courseTitle}` : `You're on the waiting list: ${t.courseTitle}`;
      return {
        subject,
        element: (
          <Layout
            locale={locale}
            footer={waitlistFooter(t.courseTitle, t.leaveUrl, locale)}
            preview={subject}
            heading={ar ? 'أنت في قائمة الانتظار' : fr ? 'Vous êtes sur la liste d’attente' : "You're on the waiting list"}
            paragraphs={[
              ar
                ? `سنراسلك مرة واحدة عند فتح باب التسجيل في ${t.courseTitle}. لن نستخدم بريدك لأي شيء آخر.`
                : fr ? `Nous vous écrirons une fois, quand ${t.courseTitle} ouvrira ses candidatures. Nous n’utiliserons votre e-mail pour rien d’autre.` : `We'll email you once when ${t.courseTitle} opens for applications. We won't use your email for anything else.`,
            ]}
            cta={{ label: ar ? 'صفحة الدورة' : fr ? 'Voir le cours' : 'View the course', url: t.courseUrl }}
            note={ar ? `غيّرت رأيك؟ غادر القائمة: ${t.leaveUrl}` : fr ? `Vous avez changé d’avis ? Quittez la liste : ${t.leaveUrl}` : `Changed your mind? Leave the list: ${t.leaveUrl}`}
          />
        ),
      };
    }
    case 'waitlistOpen': {
      const subject = `${t.courseTitle}: ${t.subject}`;
      return {
        subject,
        element: (
          <Layout
            locale={locale}
            footer={waitlistFooter(t.courseTitle, t.leaveUrl, locale)}
            preview={t.subject}
            heading={t.subject}
            paragraphs={t.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)}
            cta={{ label: ar ? 'افتح صفحة الدورة' : fr ? 'Ouvrir la page du cours' : 'Open course page', url: t.url }}
          />
        ),
      };
    }
    case 'waitlistOpenGuest': {
      const subject = ar
        ? `${t.courseTitle} مفتوحة الآن: أنشئ حسابك في الأكاديمية للتقديم`
        : fr ? `${t.courseTitle} est ouvert : créez votre compte à l’académie pour postuler` : `${t.courseTitle} is open: create your academy account to apply`;
      return {
        subject,
        element: (
          <Layout
            locale={locale}
            footer={waitlistFooter(t.courseTitle, t.leaveUrl, locale)}
            preview={subject}
            banner={{ text: ar ? 'هذه الدورة مفتوحة الآن' : fr ? 'Ce cours est ouvert' : 'This course is open', tone: 'success' }}
            heading={t.subject}
            paragraphs={t.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)}
            callout={{
              title: t.hasAccount
                ? ar
                  ? 'سجّل الدخول وأكّد بريدك للتقديم'
                  : fr ? 'Connectez-vous et confirmez votre e-mail pour postuler' : 'Sign in and confirm your email to apply'
                : ar
                  ? 'أنشئ حسابك في الأكاديمية للتقديم'
                  : fr ? 'Créez votre compte à l’académie pour postuler' : 'Create your academy account to apply',
              body: t.hasAccount
                ? ar
                  ? 'لديك حساب بهذا العنوان، لكن لم يُؤكَّد بريده بعد. سجّل الدخول وأكّد بريدك الإلكتروني، ثم قدّم من صفحة الدورة.'
                  : fr ? 'Vous avez un compte avec cette adresse, mais son e-mail n’est pas encore confirmé. Connectez-vous, confirmez votre e-mail, puis postulez depuis la page du cours.' : "You have an account with this address, but its email isn't confirmed yet. Sign in, confirm your email, then apply from the course page."
                : ar
                  ? 'التقديم على الدورات يحتاج إلى حساب مجاني في الأكاديمية. أنشئه بهذا العنوان نفسه وأكّد بريدك الإلكتروني، وسنعيدك إلى صفحة الدورة.'
                  : fr ? 'Postuler nécessite un compte gratuit à l’académie. Créez-le avec cette même adresse e-mail et confirmez-la, et nous vous ramènerons à la page du cours.' : "Applying needs a free academy account. Create it with this same email address and confirm it, and we'll bring you back to the course page.",
            }}
            cta={{ label: t.hasAccount ? (ar ? 'سجّل الدخول' : fr ? 'Se connecter' : 'Sign in') : ar ? 'أنشئ حسابك' : fr ? 'Créer votre compte' : 'Create your account', url: t.url }}
            note={ar ? `عن الدورة: ${t.courseUrl}` : fr ? `À propos du cours : ${t.courseUrl}` : `About the course: ${t.courseUrl}`}
          />
        ),
      };
    }
    case 'profileReview': {
      const subject = ar ? 'هل ملفك الشخصي محدّث؟' : fr ? 'Votre profil est-il toujours à jour ?' : 'Is your profile still up to date?';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              ar
                ? 'مرّت ستة أشهر منذ آخر تحديث لملفك الشخصي. يساعدنا الملف المحدّث على اقتراح الدورات المناسبة لك وتخطيط الدورات القادمة.'
                : fr ? 'Cela fait six mois que vous n’avez pas mis à jour votre profil. Un profil à jour nous aide à vous proposer les bons cours et à préparer les prochains.' : "It's been six months since you last updated your profile. An up-to-date profile helps us suggest the right courses and plan future ones.",
            ]}
            cta={{ label: ar ? 'راجع ملفك الشخصي' : fr ? 'Vérifier mon profil' : 'Review my profile', url: t.url }}
          />
        ),
      };
    }
    case 'accountDeleted': {
      const subject = ar ? 'تم حذف حسابك' : fr ? 'Votre compte a été supprimé' : 'Your account has been deleted';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              t.byTeam
                ? ar
                  ? 'حذف فريق الأكاديمية حسابك. ستُجهَّل بياناتك الشخصية خلال 30 يومًا. نحتفظ بسجلات الدفع بشكل مجهول الهوية لأغراض محاسبية. إذا لم تطلب ذلك، فراسلنا بالرد على هذه الرسالة.'
                  : fr ? 'L’équipe de l’académie a supprimé votre compte. Vos données personnelles seront anonymisées sous 30 jours. Les données de paiement sont conservées sous forme anonymisée pour la comptabilité. Si vous ne l’avez pas demandé, répondez à cet e-mail.' : 'The academy team deleted your account. Your personal data will be anonymised within 30 days. Payment records are kept in anonymised form for accounting. If you did not ask for this, reply to this email.'
                : ar
                  ? 'حذفنا حسابك كما طلبت. ستُجهَّل بياناتك الشخصية خلال 30 يومًا. نحتفظ بسجلات الدفع بشكل مجهول الهوية لأغراض محاسبية.'
                  : fr ? 'Nous avons supprimé votre compte comme demandé. Vos données personnelles seront anonymisées sous 30 jours. Les données de paiement sont conservées sous forme anonymisée pour la comptabilité.' : "We've deleted your account as requested. Your personal data will be anonymised within 30 days. Payment records are kept in anonymised form for accounting.",
            ]}
          />
        ),
      };
    }
    case 'accountCreated': {
      const subject = ar ? 'أنشأنا لك حسابًا في أكاديمية MLOps MENA' : fr ? 'Votre compte MLOps MENA Academy est prêt' : 'Your MLOps MENA Academy account is ready';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              ar
                ? 'أنشأ فريق أكاديمية MLOps MENA حسابًا لك بعنوان بريدك هذا. اختر كلمة المرور الخاصة بك للدخول، ثم أكمل ملفك الشخصي. لا أحد غيرك يعرف كلمة المرور أو يضعها.'
                : fr ? 'L’équipe de MLOps MENA Academy a créé un compte pour vous avec cette adresse e-mail. Choisissez votre propre mot de passe pour vous connecter, puis complétez votre profil. Personne d’autre ne définit ni ne connaît votre mot de passe.' : 'The MLOps MENA Academy team created an account for you with this email address. Choose your own password to sign in, then complete your profile. Nobody else sets or knows your password.',
              ar ? 'يمكنك أيضًا الدخول بحساب Google بالعنوان نفسه.' : fr ? 'Vous pouvez aussi vous connecter avec Google en utilisant cette même adresse.' : 'You can also sign in with Google using this same address.',
            ]}
            cta={{ label: ar ? 'اختر كلمة المرور' : fr ? 'Choisir votre mot de passe' : 'Choose your password', url: t.url }}
            note={
              ar
                ? `ينتهي هذا الرابط خلال ${t.days} أيام؛ بعدها استخدم "نسيت كلمة المرور". إذا لم تكن تتوقع هذه الرسالة، تجاهلها أو احذف الحساب من ملفك الشخصي.`
                : fr ? `Ce lien expire dans ${t.days} jours ; ensuite, utilisez « Mot de passe oublié ». Si vous ne vous y attendiez pas, ignorez-le, ou supprimez le compte depuis votre profil.` : `This link expires in ${t.days} days; after that, use "Forgot password". If you didn't expect this, ignore it, or delete the account from your profile.`
            }
          />
        ),
      };
    }
    case 'speakerInvited': {
      const subject = ar ? 'دعوة للتدريس في أكاديمية MLOps MENA' : fr ? 'Vous êtes invité à enseigner sur MLOps MENA Academy' : "You're invited to teach on MLOps MENA Academy";
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              ar
                ? 'أنشأ فريق أكاديمية MLOps MENA حساب متحدث لك بعنوان بريدك هذا، وربطه بصفحتك كمتحدث. اختر كلمة المرور الخاصة بك للدخول. لا أحد غيرك يعرف كلمة المرور أو يضعها.'
                : fr ? 'L’équipe de MLOps MENA Academy a créé un compte d’intervenant pour vous avec cette adresse e-mail et l’a relié à votre page d’intervenant. Choisissez votre propre mot de passe pour vous connecter. Personne d’autre ne définit ni ne connaît votre mot de passe.' : 'The MLOps MENA Academy team created a speaker account for you with this email address and linked it to your speaker page. Choose your own password to sign in. Nobody else sets or knows your password.',
              ar
                ? 'بعد الدخول، تجد دوراتك في قسم "التدريس": الاختبارات والتكليفات وتسليمات الطلاب وكل ما يتيحه لك دورك في الدورة.'
                : fr ? 'Une fois connecté, vos cours sont sous Enseignement : évaluations, devoirs, rendus des étudiants et tout ce que votre rôle dans le cours ouvre.' : 'Once signed in, your courses are under Teaching: assessments, assignments, student submissions and whatever else your role in the course opens.',
              ar ? 'يمكنك أيضًا الدخول بحساب Google بالعنوان نفسه.' : fr ? 'Vous pouvez aussi vous connecter avec Google en utilisant cette même adresse.' : 'You can also sign in with Google using this same address.',
            ]}
            cta={{ label: ar ? 'اختر كلمة المرور' : fr ? 'Choisir votre mot de passe' : 'Choose your password', url: t.url }}
            note={
              ar
                ? `ينتهي هذا الرابط خلال ${t.days} أيام؛ بعدها استخدم "نسيت كلمة المرور". إذا لم تكن تتوقع هذه الرسالة، تجاهلها.`
                : fr ? `Ce lien expire dans ${t.days} jours ; ensuite, utilisez « Mot de passe oublié ». Si vous ne vous y attendiez pas, ignorez-le.` : `This link expires in ${t.days} days; after that, use "Forgot password". If you didn't expect this, ignore it.`
            }
          />
        ),
      };
    }
    case 'securityNotice': {
      const copy = {
        emailChanged: {
          en: ['Your login email was changed', 'The login email for your MLOps MENA Academy account was just changed to a new address. You have been signed out everywhere.'],
          ar: ['تم تغيير بريد تسجيل الدخول', 'تم تغيير بريد تسجيل الدخول لحسابك في أكاديمية MLOps MENA إلى عنوان جديد. تم تسجيل خروجك من جميع الأجهزة.'],
          fr: ['Votre e-mail de connexion a été modifié', 'L’e-mail de connexion de votre compte MLOps MENA Academy vient d’être remplacé par une nouvelle adresse. Vous avez été déconnecté partout.'],
        },
        passwordChanged: {
          en: ['Your password was changed', 'The password for your MLOps MENA Academy account was just changed or set. You have been signed out everywhere.'],
          ar: ['تم تغيير كلمة المرور', 'تم تغيير أو تعيين كلمة المرور لحسابك في أكاديمية MLOps MENA. تم تسجيل خروجك من جميع الأجهزة.'],
          fr: ['Votre mot de passe a été modifié', 'Le mot de passe de votre compte MLOps MENA Academy vient d’être modifié ou défini. Vous avez été déconnecté partout.'],
        },
      }[t.kind][locale];
      const [subject, body] = copy as [string, string];
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[body]}
            cta={{ label: ar ? 'لم أقم بذلك' : fr ? 'Ce n’était pas moi' : "This wasn't me", url: t.url }}
            note={
              ar
                ? t.kind === 'passwordChanged'
                  ? 'إذا قمت بهذا التغيير فلا داعي لأي إجراء. إذا لم تقم به، أعد تعيين كلمة المرور فورًا من الزر أعلاه.'
                  : 'إذا قمت بهذا التغيير فلا داعي لأي إجراء. إذا لم تقم به، تواصل معنا فورًا.'
                : fr ? t.kind === 'passwordChanged'
                  ? 'Si vous avez fait ce changement, vous n’avez rien à faire. Sinon, réinitialisez votre mot de passe immédiatement avec le bouton ci-dessus.'
                  : 'Si vous avez fait ce changement, vous n’avez rien à faire. Sinon, contactez-nous immédiatement.' : t.kind === 'passwordChanged'
                  ? "If you made this change, you don't need to do anything. If you didn't, reset your password right away with the button above."
                  : "If you made this change, you don't need to do anything. If you didn't, contact us right away."
            }
          />
        ),
      };
    }
    case 'assessmentGraded': {
      const subject = ar ? `تم تقييم ${t.title}` : fr ? `Noté : ${t.title}` : `Graded: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? `درجتك: ${t.score} من ${t.maxScore}` : fr ? `Votre score : ${t.score}/${t.maxScore}` : `Your score: ${t.score}/${t.maxScore}`, tone: 'info' }}
            heading={t.title}
            paragraphs={[
              ar
                ? `قيّم فريق ${t.courseTitle} عملك. افتح الصفحة لقراءة الملاحظات.`
                : fr ? `L’équipe de ${t.courseTitle} a noté votre travail. Ouvrez-le pour lire son retour.` : `The ${t.courseTitle} team has graded your work. Open it to read their feedback.`,
            ]}
            cta={{ label: ar ? 'اقرأ الملاحظات' : fr ? 'Lire le retour' : 'Read the feedback', url: t.url }}
          />
        ),
      };
    }
    case 'courseAdded': {
      const c = t.courseTitle;
      const subject = ar ? `تمت إضافتك إلى ${c}` : fr ? `Vous avez été ajouté à ${c}` : `You've been added to ${c}`;
      const items = ar
        ? [
            'افتح صفحة الدورة لترى الجدول وأضف كل الجلسات إلى تقويمك. يظهر رابط الجلسة المباشرة هناك قبل بدايتها بوقت قصير.',
            ...(t.hasPreparation ? ['اقرأ قسم «قبل بدء الدورة» في صفحة الدورة وأنجز ما يطلبه من تحضير.'] : []),
            'تابع بريدك: سنرسل لك تذكيرًا قبل كل جلسة بـ 24 ساعة وبساعة واحدة، إضافة إلى إعلانات فريق الدورة.',
          ]
        : fr ? [
            'Ouvrez la page de votre cours pour voir le calendrier et ajouter chaque session à votre agenda. Le lien en direct y apparaît peu avant chaque session.',
            ...(t.hasPreparation ? ['Lisez « Avant le début du cours » sur la page du cours et faites la préparation demandée.'] : []),
            'Surveillez votre boîte mail : nous envoyons des rappels 24 heures et 1 heure avant chaque session, ainsi que les annonces de l’équipe du cours.',
          ] : [
            'Open your course page to see the schedule and add every session to your calendar. The live link appears there shortly before each session.',
            ...(t.hasPreparation ? ['Read "Before the course starts" on the course page and do the setup it asks for.'] : []),
            'Watch your inbox: we send reminders 24 hours and 1 hour before each session, plus announcements from the course team.',
          ];
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            banner={{ text: ar ? 'أنت مسجّل في الدورة!' : fr ? 'Vous êtes inscrit !' : "You're enrolled!", tone: 'success' }}
            heading={c}
            paragraphs={[
              ar
                ? `أضافك فريق أكاديمية MLOps MENA إلى ${c}. لا تحتاج إلى التقديم أو الدفع: أنت مسجّل الآن.`
                : fr ? `L’équipe de MLOps MENA Academy vous a ajouté à ${c}. Pas de candidature ni de paiement à faire : vous êtes inscrit.` : `The MLOps MENA Academy team has added you to ${c}. There's no application or payment to do: you're enrolled.`,
              ...(t.startsAt ? [ar ? `تبدأ الدورة ${t.startsAt}.` : fr ? `Le cours commence ${t.startsAt}.` : `The course starts ${t.startsAt}.`] : []),
            ]}
            list={{ title: ar ? 'قبل الجلسة الأولى:' : fr ? 'Avant la première session :' : 'Before the first session:', items }}
            after={
              t.profileUrl
                ? [
                    ar
                      ? `ساعدنا على التعرف إليك: أكمل ملفك الشخصي في دقيقتين (اختياري، ولا يمنعك من حضور الدورة): ${t.profileUrl}`
                      : fr ? `Aidez l’équipe du cours à vous connaître : complétez votre profil en deux minutes (facultatif, et cela ne bloque jamais le cours) : ${t.profileUrl}` : `Help the course team get to know you: complete your profile in two minutes (optional, and it never blocks the course): ${t.profileUrl}`,
                  ]
                : []
            }
            cta={{ label: ar ? 'افتح صفحة الدورة' : fr ? 'Ouvrir la page de votre cours' : 'Open your course page', url: t.courseUrl }}
          />
        ),
      };
    }
    case 'courseInvite': {
      const c = t.courseTitle;
      const subject = ar ? `تمت إضافتك إلى ${c}` : fr ? `Vous avez été ajouté à ${c}` : `You've been added to ${c}`;
      return {
        subject,
        element: (
          <Layout
            locale={locale}
            footer={
              ar
                ? `أكاديمية MLOps MENA · وصلتك هذه الرسالة لأن فريق الأكاديمية أضاف هذا العنوان إلى ${c}. إن لم تكن مهتمًا، تجاهلها: نحذف الدعوات غير المستخدمة بعد 180 يومًا.`
                : fr ? `MLOps MENA Academy · Vous recevez ce message parce que l’équipe de l’académie a ajouté cette adresse à ${c}. Pas intéressé ? Ignorez-le : les invitations non utilisées sont supprimées après 180 jours.` : `MLOps MENA Academy · You're receiving this because the academy team added this address to ${c}. Not interested? Ignore it: unused invitations are deleted after 180 days.`
            }
            preview={subject}
            banner={{ text: ar ? 'لديك مقعد محجوز' : fr ? 'Une place vous attend' : 'A seat is waiting for you', tone: 'success' }}
            heading={c}
            paragraphs={[
              ar
                ? `أضافك فريق أكاديمية MLOps MENA إلى ${c}. لا تحتاج إلى التقديم أو الدفع.`
                : fr ? `L’équipe de MLOps MENA Academy vous a ajouté à ${c}. Pas de candidature ni de paiement à faire.` : `The MLOps MENA Academy team has added you to ${c}. There's no application or payment to do.`,
              t.hasAccount
                ? ar
                  ? 'لديك حساب بهذا العنوان، لكن لم يُؤكَّد بريده بعد. سجّل الدخول وأكّد بريدك الإلكتروني، وسنسجّلك في الدورة فورًا.'
                  : fr ? 'Vous avez un compte avec cette adresse, mais son e-mail n’est pas encore confirmé. Connectez-vous et confirmez votre e-mail, et vous serez inscrit immédiatement.' : "You have an account with this address, but its email isn't confirmed yet. Sign in and confirm your email, and you'll be enrolled right away."
                : ar
                  ? 'أنشئ حسابك المجاني وأكّد بريدك الإلكتروني (أو سجّل الدخول باستخدام Google)، وسنسجّلك في الدورة تلقائيًا.'
                  : fr ? 'Créez votre compte gratuit et confirmez votre e-mail (ou connectez-vous avec Google), et vous serez inscrit automatiquement.' : "Create your free account and confirm your email (or sign in with Google), and you'll be enrolled automatically.",
            ]}
            callout={{
              title: ar ? 'استخدم هذا العنوان نفسه' : fr ? 'Utilisez cette même adresse e-mail' : 'Use this same email address',
              body: ar
                ? `المقعد مرتبط بالعنوان ${t.email}. إذا سجّلت بعنوان آخر فلن نتمكن من ربطه بالدورة.`
                : fr ? `Votre place est liée à ${t.email}. Si vous vous inscrivez avec une autre adresse, nous ne pourrons pas la relier au cours.` : `Your seat is tied to ${t.email}. If you sign up with a different address, we can't match it to the course.`,
            }}
            cta={{ label: t.hasAccount ? (ar ? 'سجّل الدخول' : fr ? 'Se connecter' : 'Sign in') : ar ? 'أنشئ حسابك' : fr ? 'Créer votre compte' : 'Create your account', url: t.url }}
            note={ar ? `عن الدورة: ${t.courseUrl}` : fr ? `À propos du cours : ${t.courseUrl}` : `About the course: ${t.courseUrl}`}
          />
        ),
      };
    }
    case 'certificateIssued': {
      const subject = t.attendance
        ? ar
          ? `أتممت ${t.courseTitle}: شهادتك جاهزة`
          : fr ? `Vous avez terminé ${t.courseTitle} : votre certificat est prêt` : `You've completed ${t.courseTitle}: your certificate is ready`
        : ar
          ? `شهادتك في ${t.courseTitle} جاهزة`
          : fr ? `Votre certificat pour ${t.courseTitle} est prêt` : `Your certificate for ${t.courseTitle} is ready`;
      return {
        subject,
        element: (
          <CertificateEmail
            {...base}
            preview={subject}
            attendance={Boolean(t.attendance)}
            holderName={t.holderName}
            courseTitle={t.courseTitle}
            serial={t.serial}
            issuedOn={t.issuedOn}
            verifyUrl={t.verifyUrl}
            downloadUrl={t.downloadUrl}
            linkedInUrl={t.linkedInUrl}
            testimonialUrl={t.testimonialUrl}
          />
        ),
      };
    }
    case 'eventCertificateIssued': {
      const subject = t.attendance ? `Your Certificate of Attendance for ${t.eventTitle}` : `Your Certificate of Completion for ${t.eventTitle}`;
      return {
        subject,
        element: (
          <CertificateEmail
            {...base}
            preview={subject}
            attendance={t.attendance}
            holderName={t.holderName}
            courseTitle={t.eventTitle}
            serial={t.serial}
            issuedOn={t.issuedOn}
            verifyUrl={t.verifyUrl}
            downloadUrl={t.downloadUrl}
            linkedInUrl={t.linkedInUrl}
            heading={t.attendance ? `Thank you for joining ${t.eventTitle}` : `You've completed the ${t.eventTitle} final project`}
            intro={
              t.attendance
                ? `Congratulations, ${t.holderName}! Here is your Certificate of Attendance for ${t.eventTitle}.`
                : `Congratulations, ${t.holderName}! Your final project passed, and here is your Certificate of Completion for ${t.eventTitle}.`
            }
          />
        ),
      };
    }
    case 'eventProjectGraded': {
      const graded = t.status === 'GRADED';
      const subject = graded ? (ar ? `تم تقييم مشروعك في ${t.eventTitle}` : fr ? `Votre projet ${t.eventTitle} est noté` : `Your ${t.eventTitle} project is graded`) : ar ? `مطلوب تعديلات على مشروعك في ${t.eventTitle}` : fr ? `Modifications demandées sur votre projet ${t.eventTitle}` : `Changes requested on your ${t.eventTitle} project`;
      const lines = graded
        ? [
            ar ? `قيّم الفريق مشروعك النهائي في ${t.eventTitle}. افتح صفحة الفعالية لقراءة الملاحظات والدرجة لكل معيار.` : fr ? `L’équipe a noté votre projet final de ${t.eventTitle}. Ouvrez la page de l’événement pour lire le retour et les points de chaque critère.` : `The team has graded your ${t.eventTitle} final project. Open the event page to read the feedback and the points for each criterion.`,
            ...(t.passed === true ? [ar ? 'نجح مشروعك، وسيرسل الفريق شهادة الإتمام قريبًا.' : fr ? 'Votre projet est validé : l’équipe vous enverra bientôt votre certificat de réussite.' : 'Your project passed: the team will send your Certificate of Completion soon.'] : []),
          ]
        : [
            ar ? `راجع الفريق مشروعك في ${t.eventTitle} وطلب بعض التعديلات. اقرأ الملاحظات في صفحة الفعالية، ثم حدّث روابطك وأرسلها مرة أخرى.` : fr ? `L’équipe a examiné votre projet ${t.eventTitle} et demande quelques modifications. Lisez le retour sur la page de l’événement, puis mettez à jour vos liens et renvoyez-les.` : `The team reviewed your ${t.eventTitle} project and asked for some changes. Read the feedback on the event page, then update your links and send them again.`,
          ];
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            {...(graded && t.score !== null ? { banner: { text: ar ? `درجتك: ${t.score} من ${t.maxScore}` : fr ? `Votre score : ${t.score}/${t.maxScore}` : `Your score: ${t.score}/${t.maxScore}`, tone: 'info' as const } } : {})}
            heading={t.eventTitle}
            paragraphs={lines}
            cta={{ label: ar ? 'اقرأ الملاحظات' : fr ? 'Lire le retour' : 'Read the feedback', url: t.url }}
          />
        ),
      };
    }
    case 'consultationPayment': {
      const what = ar ? `مكالمة ${t.durationMin} دقيقة مع ${t.expertName}` : fr ? `un appel de ${t.durationMin} minutes avec ${t.expertName}` : `a ${t.durationMin}-minute call with ${t.expertName}`;
      const copy = {
        received: {
          subject: ar ? `استلمنا دفعك: ${t.reference}` : fr ? `Nous avons reçu votre paiement : ${t.reference}` : `We received your payment: ${t.reference}`,
          heading: ar ? 'استلمنا إثبات الدفع' : fr ? 'Nous avons reçu votre preuve de paiement' : 'We received your payment proof',
          lines: [
            ar ? `دفعت ${t.priceEgp} جنيه مقابل ${what}. رقم الحجز: ${t.reference}.` : fr ? `Vous avez payé ${t.priceEgp} EGP pour ${what}. Référence de réservation : ${t.reference}.` : `You paid EGP ${t.priceEgp} for ${what}. Booking reference: ${t.reference}.`,
            ar ? 'سيراجع فريق الأكاديمية الدفع قريبًا، ثم نرسل إليك لتحجز موعد المكالمة.' : fr ? 'L’équipe de l’académie vérifiera bientôt le paiement. Ensuite, nous vous dirons de réserver votre horaire.' : "The academy team will check the payment soon. Then we'll tell you to book your time.",
          ],
          cta: ar ? 'افتح الحجز' : fr ? 'Ouvrir votre réservation' : 'Open your booking',
        },
        approved: {
          subject: ar ? `تأكد الدفع: احجز موعدك مع ${t.expertName}` : fr ? `Paiement confirmé : réservez votre appel avec ${t.expertName}` : `Payment confirmed: book your call with ${t.expertName}`,
          heading: ar ? 'تأكد الدفع، احجز موعدك الآن' : fr ? 'Paiement confirmé : réservez votre horaire' : 'Payment confirmed: book your time',
          lines: [
            ar ? `تأكد دفعك مقابل ${what} (${t.reference}).` : fr ? `Votre paiement pour ${what} (${t.reference}) est confirmé.` : `Your payment for ${what} (${t.reference}) is confirmed.`,
            ar ? 'اختر أحد المواعيد المتاحة من صفحة الحجز، وسيصلك رابط المكالمة فورًا.' : fr ? 'Choisissez l’un des horaires ouverts sur votre page de réservation, et vous recevrez le lien de la réunion immédiatement.' : "Pick one of the open times on your booking page, and you'll get the meeting link right away.",
          ],
          cta: ar ? 'احجز موعدك' : fr ? 'Réserver votre horaire' : 'Book your time',
        },
        rejected: {
          subject: ar ? `لم يتأكد الدفع: ${t.reference}` : fr ? `Paiement non confirmé : ${t.reference}` : `Payment not confirmed: ${t.reference}`,
          heading: ar ? 'لم نتمكن من تأكيد الدفع' : fr ? 'Nous n’avons pas pu confirmer votre paiement' : "We couldn't confirm your payment",
          lines: [
            ar ? `لم يتأكد دفعك مقابل ${what} (${t.reference}).` : fr ? `Votre paiement pour ${what} (${t.reference}) n’a pas été confirmé.` : `Your payment for ${what} (${t.reference}) wasn't confirmed.`,
            ...(t.reason ? [ar ? `السبب: ${t.reason}` : fr ? `Motif : ${t.reason}` : `Reason: ${t.reason}`] : []),
            ar ? 'إذا كنت قد دفعت بالفعل، راسلنا على واتساب مع رقم الحجز.' : fr ? 'Si vous avez bien payé, écrivez-nous sur WhatsApp avec votre référence de réservation.' : 'If you did pay, message us on WhatsApp with your booking reference.',
          ],
          cta: ar ? 'افتح الحجز' : fr ? 'Ouvrir votre réservation' : 'Open your booking',
        },
      }[t.kind];
      return {
        subject: copy.subject,
        element: <Layout {...base} preview={copy.subject} heading={copy.heading} paragraphs={copy.lines} cta={{ label: copy.cta, url: t.url }} />,
      };
    }
    case 'consultationNewBooking': {
      const subject = ar ? `حجز جديد: ${t.studentName} حجز مكالمة معك` : fr ? `Nouvelle réservation : ${t.studentName} a réservé un appel avec vous` : `New booking: ${t.studentName} booked a call with you`;
      const what = t.session
        ? ar ? `${t.session} (${t.durationMin} دقيقة)` : `${t.session} (${t.durationMin} min)`
        : ar ? `مكالمة ${t.durationMin} دقيقة` : fr ? `un appel de ${t.durationMin} minutes` : `a ${t.durationMin}-minute call`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={ar ? 'لديك حجز جديد' : fr ? 'Vous avez une nouvelle réservation' : 'You have a new booking'}
            paragraphs={[
              ar ? `حجز ${t.studentName} ${what} معك ودفع ثمنها. رقم الحجز: ${t.reference}.` : fr ? `${t.studentName} a réservé ${what} avec vous et a payé. Référence : ${t.reference}.` : `${t.studentName} booked ${what} with you and paid for it. Reference: ${t.reference}.`,
              t.when
                ? ar ? `الموعد الذي اختاره: ${t.when}.` : fr ? `L’horaire choisi : ${t.when}.` : `The time they picked: ${t.when}.`
                : ar ? 'سيختار الموعد من أوقاتك المتاحة بعد تأكيد الدفع.' : fr ? 'La personne choisira un horaire parmi vos disponibilités une fois le paiement confirmé.' : "They'll pick a time from your open times once the payment is confirmed.",
              ...(t.note ? [ar ? `ما يريد مناقشته: ${t.note}` : fr ? `Ce dont la personne souhaite parler : ${t.note}` : `What they'd like to talk about: ${t.note}`] : []),
              ar ? 'يراجع فريق الأكاديمية الدفع الآن، ثم يصلك بريد التأكيد مع رابط المكالمة.' : fr ? 'L’équipe de l’académie vérifie le paiement. Ensuite, vous recevrez la confirmation avec le lien de la réunion.' : "The academy team is checking the payment now. Then you'll get the confirmation with the meeting link.",
            ]}
            cta={{ label: ar ? 'افتح صفحة الخبير' : fr ? 'Ouvrir votre espace expert' : 'Open your expert page', url: t.url }}
          />
        ),
      };
    }
    case 'consultationConfirmed': {
      const subject = t.moved
        ? ar
          ? `موعد جديد للمكالمة مع ${t.otherName}`
          : fr ? `Nouvel horaire : votre appel avec ${t.otherName}` : `New time: your call with ${t.otherName}`
        : ar
          ? `تأكدت المكالمة مع ${t.otherName}`
          : fr ? `Confirmé : votre appel avec ${t.otherName}` : `Confirmed: your call with ${t.otherName}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={t.moved ? (ar ? 'تغيّر موعد المكالمة' : fr ? 'Votre appel a un nouvel horaire' : 'Your call has a new time') : ar ? 'تأكد الموعد' : fr ? 'Votre appel est confirmé' : 'Your call is confirmed'}
            paragraphs={[
              ar ? `مكالمة ${t.durationMin} دقيقة مع ${t.otherName}، ${t.when}.` : fr ? `Un appel de ${t.durationMin} minutes avec ${t.otherName}, ${t.when}.` : `A ${t.durationMin}-minute call with ${t.otherName}, ${t.when}.`,
              ar ? `رابط المكالمة: ${t.meetingUrl}` : fr ? `Lien de la réunion : ${t.meetingUrl}` : `Meeting link: ${t.meetingUrl}`,
              ...(t.role === 'expert' && t.note ? [ar ? `ما يريد الطالب مناقشته: ${t.note}` : fr ? `Ce dont la personne souhaite parler : ${t.note}` : `What they'd like to talk about: ${t.note}`] : []),
              calendarLinks(t, locale),
            ]}
            cta={{ label: ar ? 'افتح الحجز' : fr ? 'Ouvrir la réservation' : 'Open the booking', url: t.url }}
          />
        ),
      };
    }
    case 'consultationCancelled': {
      const subject = ar ? `أُلغيت المكالمة مع ${t.otherName}` : fr ? `Annulé : votre appel avec ${t.otherName}` : `Cancelled: your call with ${t.otherName}`;
      const who =
        t.by === t.role
          ? ar
            ? 'ألغيتها أنت'
            : fr ? 'Vous l’avez annulé' : 'You cancelled it'
          : ar
            ? { student: 'ألغاها الطالب', expert: 'ألغاها الخبير', admin: 'ألغاها فريق الأكاديمية' }[t.by]
            : fr ? { student: 'L’étudiant l’a annulé', expert: 'L’expert l’a annulé', admin: 'L’équipe de l’académie l’a annulé' }[t.by] : { student: 'The student cancelled it', expert: 'The expert cancelled it', admin: 'The academy team cancelled it' }[t.by];
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              t.when ? (ar ? `الموعد: ${t.when}. ${who}.` : fr ? `L’appel : ${t.when}. ${who}.` : `The call: ${t.when}. ${who}.`) : `${who}.`,
              ...(t.reason ? [ar ? `السبب: ${t.reason}` : fr ? `Motif : ${t.reason}` : `Reason: ${t.reason}`] : []),
              ...(t.role === 'student' && t.wasPaid
                ? [ar ? 'سنتواصل معك على واتساب لرد المبلغ.' : fr ? 'Nous vous contacterons sur WhatsApp au sujet de votre remboursement.' : "We'll contact you on WhatsApp about your refund."]
                : []),
            ]}
            cta={{ label: ar ? 'افتح الحجز' : fr ? 'Ouvrir la réservation' : 'Open the booking', url: t.url }}
          />
        ),
      };
    }
    case 'consultationGoogleExpired': {
      const subject = ar ? 'أعد ربط تقويم Google' : fr ? 'Reconnectez votre Google Agenda' : 'Reconnect your Google Calendar';
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[
              ar
                ? 'توقف ربط تقويم Google الخاص بك بالأكاديمية (تنتهي صلاحية الربط دوريًا). حتى تعيد ربطه لن نرى أوقات انشغالك، وستستخدم المكالمات الجديدة رابطك الثابت إن وُجد.'
                : fr ? 'Votre Google Agenda ne fonctionne plus avec l’académie (la connexion expire de temps en temps). Tant que vous ne le reconnectez pas, nous ne voyons pas quand vous êtes occupé, et les nouveaux appels utilisent votre lien fixe si vous en avez un.' : "Your Google Calendar stopped working with the academy (the connection expires from time to time). Until you reconnect it, we can't see when you're busy, and new calls use your fixed link if you have one.",
            ]}
            cta={{ label: ar ? 'أعد الربط' : fr ? 'Reconnecter' : 'Reconnect', url: t.url }}
          />
        ),
      };
    }
    case 'consultationReminder': {
      const soon = t.hours === 1;
      const subject = ar
        ? `${soon ? 'بعد ساعة' : 'غدًا'}: مكالمتك مع ${t.otherName}`
        : fr ? `${soon ? 'Dans 1 heure' : 'Demain'} : votre appel avec ${t.otherName}` : `${soon ? 'In 1 hour' : 'Tomorrow'}: your call with ${t.otherName}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={subject}
            paragraphs={[ar ? `الموعد: ${t.when}.` : fr ? `Il commence ${t.when}.` : `It starts ${t.when}.`, ar ? `رابط المكالمة: ${t.meetingUrl}` : fr ? `Lien de la réunion : ${t.meetingUrl}` : `Meeting link: ${t.meetingUrl}`]}
            cta={{ label: ar ? 'افتح الحجز' : fr ? 'Ouvrir la réservation' : 'Open the booking', url: t.url }}
          />
        ),
      };
    }
    case 'assessmentDue': {
      const subject = ar ? `موعد التسليم غدًا: ${t.title}` : fr ? `Échéance dans 24 heures : ${t.title}` : `Due in 24 hours: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={t.title}
            paragraphs={[
              ar ? `موعد تسليم «${t.title}» في ${t.courseTitle} هو ${t.dueAt}.` : fr ? `« ${t.title} » dans ${t.courseTitle} est à rendre ${t.dueAt}.` : `"${t.title}" in ${t.courseTitle} is due ${t.dueAt}.`,
              ar ? 'لم تسلّمه بعد. سلّمه قبل الموعد ليُحتسب في وقته.' : fr ? 'Vous ne l’avez pas encore rendu. Rendez-le avant pour qu’il compte comme dans les temps.' : "You haven't submitted it yet. Hand it in before then so it counts as on time.",
            ]}
            cta={{ label: ar ? 'افتح التقييم' : fr ? 'Ouvrir l’évaluation' : 'Open the assessment', url: t.url }}
            note={ar ? `لإيقاف تذكيرات هذه الدورة: ${t.unsubscribeUrl}` : fr ? `Pour ne plus recevoir de rappels pour ce cours : ${t.unsubscribeUrl}` : `To stop reminders for this course: ${t.unsubscribeUrl}`}
          />
        ),
      };
    }
    case 'assessmentPublished': {
      const what = ar ? { QUIZ: 'اختبار', LAB: 'تمرين عملي', ASSIGNMENT: 'واجب' }[t.kind] : fr ? { QUIZ: 'nouveau quiz', LAB: 'nouveau lab', ASSIGNMENT: 'nouveau devoir' }[t.kind] : { QUIZ: 'quiz', LAB: 'lab', ASSIGNMENT: 'assignment' }[t.kind];
      const subject = ar ? `${what} جديد: ${t.title}` : fr ? `${what.charAt(0).toUpperCase()}${what.slice(1)} : ${t.title}` : `New ${what}: ${t.title}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={t.title}
            paragraphs={[
              ar ? `نُشر ${what} جديد في ${t.courseTitle}: «${t.title}».` : fr ? `Un ${what} est en ligne dans ${t.courseTitle} : « ${t.title} ».` : `A new ${what} is up in ${t.courseTitle}: "${t.title}".`,
              t.dueAt ? (ar ? `موعد التسليم: ${t.dueAt}.` : fr ? `À rendre ${t.dueAt}.` : `It's due ${t.dueAt}.`) : ar ? 'ليس له موعد تسليم.' : fr ? 'Il n’a pas d’échéance.' : 'It has no due date.',
            ]}
            cta={{ label: ar ? 'افتح التقييم' : fr ? 'Ouvrir l’évaluation' : 'Open the assessment', url: t.url }}
            note={ar ? `لإيقاف تذكيرات هذه الدورة: ${t.unsubscribeUrl}` : fr ? `Pour ne plus recevoir de rappels pour ce cours : ${t.unsubscribeUrl}` : `To stop reminders for this course: ${t.unsubscribeUrl}`}
          />
        ),
      };
    }
    case 'qaAnswer': {
      const subject = ar ? `إجابة جديدة: ${t.questionTitle}` : fr ? `Nouvelle réponse : ${t.questionTitle}` : `New answer: ${t.questionTitle}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={ar ? 'إجابة جديدة على سؤال تتابعه' : fr ? 'Une nouvelle réponse à une question que vous suivez' : 'A new answer to a question you follow'}
            paragraphs={[
              ar ? `في ${t.courseTitle}، على السؤال «${t.questionTitle}»:` : fr ? `Dans ${t.courseTitle}, sur « ${t.questionTitle} » :` : `In ${t.courseTitle}, on "${t.questionTitle}":`,
              t.excerpt,
              t.byTeam ? (ar ? 'الإجابة من فريق الدورة.' : fr ? 'La réponse vient de l’équipe du cours.' : 'The answer is from the course team.') : ar ? 'الإجابة من زميل في الدورة.' : fr ? 'La réponse vient d’un camarade.' : 'The answer is from a classmate.',
            ]}
            cta={{ label: ar ? 'شاهد الإجابة' : fr ? 'Voir la réponse' : 'See the answer', url: t.url }}
            noteLink={{ label: ar ? 'أوقف رسائل التذكير لهذه الدورة' : fr ? 'Ne plus recevoir les rappels pour ce cours' : 'Stop reminder emails for this course', url: t.unsubscribeUrl }}
          />
        ),
      };
    }
    case 'feedbackPrompt': {
      // No "today" or "tonight": sessions run in the Cairo evening and this can arrive the next
      // morning, in another time zone, or two days later after a late deploy.
      const last = Boolean(t.courseUrl);
      const subject = last
        ? ar
          ? `كيف كانت «${t.sessionTitle}» ودورة ${t.courseTitle}؟`
          : fr ? `Comment était « ${t.sessionTitle} », et ${t.courseTitle} dans son ensemble ?` : `How was "${t.sessionTitle}", and ${t.courseTitle} as a whole?`
        : ar
          ? `كيف كانت «${t.sessionTitle}»؟ قيّمها في 10 ثوانٍ`
          : fr ? `Comment était « ${t.sessionTitle} » ? Notez-la en 10 secondes` : `How was "${t.sessionTitle}"? Rate it in 10 seconds`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={ar ? `كيف كانت الجلسة ${t.sessionOrder}؟` : fr ? `Comment était la session ${t.sessionOrder} ?` : `How was session ${t.sessionOrder}?`}
            paragraphs={[
              ar
                ? `انتهت الجلسة ${t.sessionOrder} من ${t.courseTitle}: «${t.sessionTitle}».`
                : fr ? `La session ${t.sessionOrder} de ${t.courseTitle}, « ${t.sessionTitle} », est terminée.` : `Session ${t.sessionOrder} of ${t.courseTitle}, "${t.sessionTitle}", has ended.`,
              last
                ? ar
                  ? 'كانت هذه الجلسة الأخيرة. قيّمها، ثم قيّم الدورة كاملة: نجمة واحدة إلى خمس نجوم، وتعليق إن أردت.'
                  : fr ? 'C’était la dernière session. Notez-la, puis notez le cours entier : d’une à cinq étoiles, et un commentaire si vous le souhaitez.' : 'That was the last session. Rate it, then rate the whole course: one to five stars, and a comment if you like.'
                : ar
                  ? 'اختر من نجمة واحدة إلى خمس نجوم، وأضف تعليقًا إن أردت. يقرأ فريق الدورة كل تقييم ويحسّن الجلسات القادمة بناءً عليه.'
                  : fr ? 'Choisissez d’une à cinq étoiles et ajoutez un commentaire si vous le souhaitez. L’équipe du cours lit chaque note et s’en sert pour améliorer les prochaines sessions.' : 'Pick one to five stars and add a comment if you like. The course team reads every rating and uses it to improve the next sessions.',
            ]}
            cta={{ label: ar ? 'قيّم الجلسة' : fr ? 'Noter la session' : 'Rate the session', url: t.url }}
            secondaryCta={t.courseUrl ? { label: ar ? 'قيّم الدورة' : fr ? 'Noter le cours' : 'Rate the course', url: t.courseUrl } : undefined}
            noteLink={{ label: ar ? 'أوقف رسائل التقييم لهذه الدورة' : fr ? 'Ne plus recevoir les demandes d’avis pour ce cours' : 'Stop feedback emails for this course', url: t.unsubscribeUrl }}
          />
        ),
      };
    }
    case 'studyPlanReminder': {
      // Sent within a few hours of the student's own reminder time on the study day, so "today" holds.
      const subject = ar ? `يوم دراسة: ${t.courseTitle}` : fr ? `Jour d’étude : ${t.courseTitle}` : `Study day: ${t.courseTitle}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={ar ? `خطة اليوم: ${t.items[0] ?? ''}` : fr ? `Programme du jour : ${t.items[0] ?? ''}` : `Today's plan: ${t.items[0] ?? ''}`}
            heading={ar ? 'اليوم يوم دراسة' : fr ? 'Aujourd’hui est un jour d’étude' : 'Today is a study day'}
            paragraphs={[
              ar
                ? `حسب خطة الدراسة التي وضعتها لـ ${t.courseTitle}، هذا ما عليك اليوم (نحو ${t.minutes} دقيقة).`
                : fr ? `Votre plan d’étude pour ${t.courseTitle} prévoit ceci aujourd’hui (environ ${t.minutes} minutes).` : `Your study plan for ${t.courseTitle} has this for today (about ${t.minutes} minutes).`,
            ]}
            list={{ title: ar ? 'خطة اليوم' : fr ? 'Programme du jour' : "Today's plan", items: t.items }}
            after={[ar ? 'يمكنك تعديل أيام الدراسة أو وقت التذكير أو إيقافه من صفحة الدورة.' : fr ? 'Vous pouvez changer vos jours d’étude ou l’heure du rappel, ou désactiver le rappel, sur la page du cours.' : 'You can change your study days or reminder time, or turn the reminder off, on the course page.']}
            cta={{ label: ar ? 'ابدأ الدراسة' : fr ? 'Commencer à étudier' : 'Start studying', url: t.url }}
            noteLink={{ label: ar ? 'أوقف رسائل التذكير لهذه الدورة' : fr ? 'Ne plus recevoir les rappels pour ce cours' : 'Stop reminder emails for this course', url: t.unsubscribeUrl }}
          />
        ),
      };
    }
    case 'automationMessage': {
      const subject = `${t.heading} · ${t.courseTitle}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={t.paragraphs[0] ?? t.heading}
            heading={t.heading}
            paragraphs={t.paragraphs}
            callout={t.note ? { title: ar ? 'من فريق الدورة' : fr ? 'De la part de l’équipe du cours' : 'From the course team', body: t.note } : undefined}
            cta={t.cta}
            noteLink={{
              label:
                t.optOut === 'feedback'
                  ? ar
                    ? 'أوقف رسائل التقييم لهذه الدورة'
                    : fr ? 'Ne plus recevoir les demandes d’avis pour ce cours' : 'Stop feedback emails for this course'
                  : ar
                    ? 'أوقف رسائل التذكير لهذه الدورة'
                    : fr ? 'Ne plus recevoir les rappels pour ce cours' : 'Stop reminder emails for this course',
              url: t.unsubscribeUrl,
            }}
          />
        ),
      };
    }
    case 'badgeAwarded': {
      const subject = ar ? `شارة جديدة: ${t.badgeName}` : fr ? `Vous avez gagné un badge : ${t.badgeName}` : `You earned a badge: ${t.badgeName}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={`${t.icon} ${t.badgeName}`}
            paragraphs={[
              t.description,
              t.courseTitle
                ? ar
                  ? `في ${t.courseTitle}. أحسنت!`
                  : fr ? `Dans ${t.courseTitle}. Bravo !` : `In ${t.courseTitle}. Well done!`
                : ar
                  ? 'أحسنت!'
                  : fr ? 'Bravo !' : 'Well done!',
            ].filter(Boolean)}
            cta={{ label: ar ? 'شاهد نقاطك وشاراتك' : fr ? 'Voir vos points et badges' : 'See your points and badges', url: t.url }}
          />
        ),
      };
    }
    case 'adminAlert': {
      const subject = `[Admin] ${t.message}`;
      return {
        subject,
        element: (
          <Layout
            {...base}
            preview={subject}
            heading={ar ? 'تنبيه للإدارة' : fr ? 'Alerte administrateur' : 'Admin alert'}
            paragraphs={[t.message]}
            cta={{ label: ar ? 'فتح' : fr ? 'Ouvrir' : 'Open', url: t.url }}
          />
        ),
      };
    }
  }
}
