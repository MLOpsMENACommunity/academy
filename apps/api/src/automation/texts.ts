/**
 * The words automation rules send, in English, Arabic and French (team alerts: English and Arabic). Student messages become an in-app
 * notification (title + first line) and an email (every line, the button, the team's note);
 * team alerts are in-app only. Never "today" or "tonight": an hourly job, quiet hours and
 * students' own time zones mean a message can arrive later or elsewhere.
 */

export interface Words {
  title: string;
  lines: string[];
  cta: string;
}
export interface StudentText {
  en: Words;
  ar: Words;
  fr: Words;
}
export interface AlertText {
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
}

export interface CourseNames {
  en: string;
  ar: string;
}

const both = (en: Words, ar: Words, fr: Words): StudentText => ({ en, ar, fr });
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
/** Arabic number words are left to the digits; the noun follows the common dual/plural forms. */
const arCount = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);

export const studentTexts = {
  missedInARow: (c: CourseNames, n: number) =>
    both(
      {
        title: `We missed you in ${c.en}`,
        lines: [
          `You weren't in the last ${n} sessions of ${c.en}. Everything is fine if life got busy: the recordings and materials are on the course page.`,
          'If something is in the way, reply to the course team; they are happy to help you catch up.',
        ],
        cta: 'Open the course',
      },
      {
        title: `افتقدناك في ${c.ar}`,
        lines: [
          `لم تحضر آخر ${arCount(n, 'جلسة', 'جلستين', 'جلسات', 'جلسة')} من ${c.ar}. لا بأس إن انشغلت: التسجيلات والمواد موجودة في صفحة الدورة.`,
          'إن كان هناك ما يعيقك، فتواصل مع فريق الدورة؛ يسعدهم مساعدتك على اللحاق.',
        ],
        cta: 'افتح الدورة',
      },
      {
        title: `Vous nous avez manqué dans ${c.en}`,
        lines: [
          `Vous n’étiez pas aux ${n} dernières sessions de ${c.en}. Pas de souci si vous avez été pris : les enregistrements et les supports sont sur la page du cours.`,
          'Si quelque chose vous en empêche, répondez à l’équipe du cours ; elle sera ravie de vous aider à rattraper.',
        ],
        cta: 'Ouvrir le cours',
      },
    ),
  inactive: (c: CourseNames, next: { en: string | null; ar: string | null; fr?: string | null }, due: number) =>
    both(
      {
        title: `Your next step in ${c.en}`,
        lines: [
          `It's been a while since we saw you in ${c.en}.`,
          ...(next.en ? [`The next session is ${next.en}.`] : []),
          ...(due ? [`You have ${due} ${plural(due, 'assessment', 'assessments')} waiting.`] : []),
        ],
        cta: 'Continue the course',
      },
      {
        title: `خطوتك التالية في ${c.ar}`,
        lines: [
          `مرّ وقت منذ آخر نشاط لك في ${c.ar}.`,
          ...(next.ar ? [`الجلسة القادمة ${next.ar}.`] : []),
          ...(due ? [`لديك ${arCount(due, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييمًا')} بانتظارك.`] : []),
        ],
        cta: 'تابع الدورة',
      },
      {
        title: `Votre prochaine étape dans ${c.en}`,
        lines: [
          `Cela fait un moment que nous ne vous avons pas vu dans ${c.en}.`,
          ...((next.fr ?? next.en) ? [`La prochaine session est ${next.fr ?? next.en}.`] : []),
          ...(due ? [`Vous avez ${due} ${plural(due, 'évaluation', 'évaluations')} en attente.`] : []),
        ],
        cta: 'Continuer le cours',
      },
    ),
  fullAttendance: (c: CourseNames, points: number) =>
    both(
      {
        title: `Perfect attendance so far: +${points} points`,
        lines: [`You've attended every session of ${c.en} so far. Here are ${points} bonus points. Keep going!`],
        cta: 'See the leaderboard',
      },
      {
        title: `حضور كامل حتى الآن: +${points} نقطة`,
        lines: [`حضرت كل جلسات ${c.ar} حتى الآن. إليك ${points} نقطة إضافية. استمر!`],
        cta: 'اعرض لوحة الصدارة',
      },
      {
        title: `Présence parfaite jusqu’ici : +${points} points`,
        lines: [`Vous avez assisté à toutes les sessions de ${c.en} jusqu’ici. Voici ${points} points bonus. Continuez !`],
        cta: 'Voir le classement',
      },
    ),
  oftenLate: (c: CourseNames) =>
    both(
      {
        title: `Catch the start of ${c.en}`,
        lines: [
          `You've joined part of several sessions of ${c.en}. The first minutes often set up the rest, so try to join on time.`,
          'Session reminders arrive a day and an hour before each session; the calendar feed keeps them in your calendar.',
        ],
        cta: 'See the sessions',
      },
      {
        title: `احضر بداية جلسات ${c.ar}`,
        lines: [
          `حضرت جزءًا من عدة جلسات في ${c.ar}. الدقائق الأولى تمهّد لما بعدها، فحاول الانضمام في الموعد.`,
          'تصلك تذكيرات قبل كل جلسة بيوم وبساعة، ويحفظها لك رابط التقويم في تقويمك.',
        ],
        cta: 'اعرض الجلسات',
      },
      {
        title: `Ne manquez pas le début de ${c.en}`,
        lines: [
          `Vous n’avez suivi qu’une partie de plusieurs sessions de ${c.en}. Les premières minutes posent souvent la suite, essayez donc d’arriver à l’heure.`,
          'Les rappels arrivent un jour et une heure avant chaque session ; le flux d’agenda les garde dans votre agenda.',
        ],
        cta: 'Voir les sessions',
      },
    ),
  dueSoon: (c: CourseNames, a: CourseNames, due: { en: string; ar: string; fr?: string }) =>
    both(
      { title: `Due ${due.en}: ${a.en}`, lines: [`"${a.en}" in ${c.en} is due ${due.en}, and you haven't started it yet.`], cta: 'Start it' },
      { title: `موعد التسليم ${due.ar}: ${a.ar}`, lines: [`موعد تسليم «${a.ar}» في ${c.ar} هو ${due.ar}، ولم تبدأه بعد.`], cta: 'ابدأه' },
      { title: `À rendre ${due.fr ?? due.en} : ${a.en}`, lines: [`« ${a.en} » dans ${c.en} est à rendre ${due.fr ?? due.en}, et vous ne l’avez pas encore commencé.`], cta: 'Commencer' },
    ),
  deadlineMissed: (c: CourseNames, a: CourseNames, allowLate: boolean) =>
    both(
      {
        title: `Missed deadline: ${a.en}`,
        lines: [
          `The deadline for "${a.en}" in ${c.en} has passed and we haven't received your work.`,
          allowLate ? 'You can still submit it; it will be marked late.' : "Late submissions aren't accepted for this one. If something got in the way, contact the course team.",
        ],
        cta: allowLate ? 'Submit now' : 'Open the course',
      },
      {
        title: `فاتك موعد التسليم: ${a.ar}`,
        lines: [
          `انتهى موعد تسليم «${a.ar}» في ${c.ar} ولم نستلم عملك.`,
          allowLate ? 'ما زال بإمكانك التسليم، وسيُسجَّل متأخرًا.' : 'لا يُقبل التسليم المتأخر لهذا التقييم. إن واجهتك ظروف، فتواصل مع فريق الدورة.',
        ],
        cta: allowLate ? 'سلّم الآن' : 'افتح الدورة',
      },
      {
        title: `Échéance manquée : ${a.en}`,
        lines: [
          `L’échéance de « ${a.en} » dans ${c.en} est passée et nous n’avons pas reçu votre travail.`,
          allowLate ? 'Vous pouvez encore le rendre ; il sera marqué en retard.' : 'Les rendus en retard ne sont pas acceptés pour celui-ci. Si quelque chose vous en a empêché, contactez l’équipe du cours.',
        ],
        cta: allowLate ? 'Rendre maintenant' : 'Ouvrir le cours',
      },
    ),
  quizFailed: (c: CourseNames, a: CourseNames, pass: number, left: number | null) =>
    both(
      {
        title: `Not passed yet: ${a.en}`,
        lines: [
          `Your score on "${a.en}" is below the ${pass}% pass mark.`,
          'Review the session materials and recording on the course page.',
          left === null ? 'You can try again as many times as you need.' : left > 0 ? `You have ${left} ${plural(left, 'attempt', 'attempts')} left.` : 'No attempts are left; the course team can help if you need it.',
        ],
        cta: 'Review and retry',
      },
      {
        title: `لم تنجح بعد: ${a.ar}`,
        lines: [
          `درجتك في «${a.ar}» أقل من درجة النجاح ${pass}٪.`,
          'راجع مواد الجلسة وتسجيلها في صفحة الدورة.',
          left === null ? 'يمكنك المحاولة مجددًا كلما احتجت.' : left > 0 ? `بقي لك ${arCount(left, 'محاولة واحدة', 'محاولتان', 'محاولات', 'محاولة')}.` : 'لم تبقَ محاولات؛ يمكن لفريق الدورة مساعدتك إن احتجت.',
        ],
        cta: 'راجع وأعد المحاولة',
      },
      {
        title: `Pas encore réussi : ${a.en}`,
        lines: [
          `Votre score à « ${a.en} » est sous la note de passage de ${pass} %.`,
          'Revoyez les supports et l’enregistrement de la session sur la page du cours.',
          left === null ? 'Vous pouvez réessayer autant de fois que nécessaire.' : left > 0 ? `Il vous reste ${left} ${plural(left, 'tentative', 'tentatives')}.` : 'Il ne vous reste plus de tentatives ; l’équipe du cours peut vous aider si besoin.',
        ],
        cta: 'Revoir et réessayer',
      },
    ),
  highScore: (c: CourseNames, a: CourseNames, percent: number, points: number) =>
    both(
      { title: `Great score: +${points} points`, lines: [`You scored ${percent}% on "${a.en}" in ${c.en}. Here are ${points} bonus points.`], cta: 'See your points' },
      { title: `درجة رائعة: +${points} نقطة`, lines: [`حصلت على ${percent}٪ في «${a.ar}» ضمن ${c.ar}. إليك ${points} نقطة إضافية.`], cta: 'اعرض نقاطك' },
      { title: `Excellent score : +${points} points`, lines: [`Vous avez obtenu ${percent} % à « ${a.en} » dans ${c.en}. Voici ${points} points bonus.`], cta: 'Voir vos points' },
    ),
  mandatoryPassed: (c: CourseNames, sessions: { ok: boolean; required: number | null; percent: number }) =>
    both(
      {
        title: `All required assessments passed in ${c.en}`,
        lines: [
          'Well done: you passed every assessment the certificate needs.',
          sessions.ok
            ? 'You also meet the attendance rule, so the certificate is yours once the team issues it.'
            : `For the certificate you also need to attend ${sessions.required}% of the sessions (you're at ${sessions.percent}%).`,
        ],
        cta: 'Open the course',
      },
      {
        title: `اجتزت كل التقييمات المطلوبة في ${c.ar}`,
        lines: [
          'أحسنت: اجتزت كل التقييمات التي تتطلبها الشهادة.',
          sessions.ok
            ? 'وتستوفي شرط الحضور أيضًا، فالشهادة لك بمجرد أن يصدرها الفريق.'
            : `وللحصول على الشهادة تحتاج أيضًا إلى حضور ${sessions.required}٪ من الجلسات (أنت الآن عند ${sessions.percent}٪).`,
        ],
        cta: 'افتح الدورة',
      },
      {
        title: `Toutes les évaluations obligatoires réussies dans ${c.en}`,
        lines: [
          'Bravo : vous avez réussi toutes les évaluations nécessaires au certificat.',
          sessions.ok
            ? 'Vous remplissez aussi la règle de présence, le certificat est donc à vous dès que l’équipe le délivre.'
            : `Pour le certificat, vous devez aussi assister à ${sessions.required} % des sessions (vous êtes à ${sessions.percent} %).`,
        ],
        cta: 'Ouvrir le cours',
      },
    ),
  certAlmost: (c: CourseNames, missing: { sessions?: { required: number; percent: number }; assessments?: number; total?: { required: number; percent: number } }) =>
    both(
      {
        title: `One step from your ${c.en} certificate`,
        lines: [
          'The course ends soon and you are close to the certificate.',
          missing.sessions
            ? `Attendance: you need ${missing.sessions.required}% of the sessions and you're at ${missing.sessions.percent}%. Attend the remaining sessions.`
            : missing.total
              ? `Total score: you need ${missing.total.required}% of the course's points and you're at ${missing.total.percent}%. Submit the remaining quizzes and assignments.`
              : `Assessments: ${missing.assessments} required ${plural(missing.assessments ?? 0, 'assessment is', 'assessments are')} not passed yet.`,
        ],
        cta: 'See what is left',
      },
      {
        title: `خطوة واحدة نحو شهادة ${c.ar}`,
        lines: [
          'تقترب الدورة من نهايتها وأنت قريب من الشهادة.',
          missing.sessions
            ? `الحضور: تحتاج إلى ${missing.sessions.required}٪ من الجلسات وأنت عند ${missing.sessions.percent}٪. احضر الجلسات المتبقية.`
            : missing.total
              ? `مجموع الدرجات: تحتاج إلى ${missing.total.required}٪ من درجات الدورة وأنت عند ${missing.total.percent}٪. سلّم الاختبارات والتكليفات المتبقية.`
              : `التقييمات: ${arCount(missing.assessments ?? 0, 'تقييم مطلوب واحد', 'تقييمان مطلوبان', 'تقييمات مطلوبة', 'تقييمًا مطلوبًا')} لم تجتزه بعد.`,
        ],
        cta: 'اعرض ما تبقى',
      },
      {
        title: `À une étape de votre certificat ${c.en}`,
        lines: [
          'Le cours se termine bientôt et vous êtes proche du certificat.',
          missing.sessions
            ? `Présence : il vous faut ${missing.sessions.required} % des sessions et vous êtes à ${missing.sessions.percent} %. Assistez aux sessions restantes.`
            : missing.total
              ? `Score total : il vous faut ${missing.total.required} % des points du cours et vous êtes à ${missing.total.percent} %. Rendez les quiz et devoirs restants.`
              : `Évaluations : ${missing.assessments} ${plural(missing.assessments ?? 0, 'évaluation obligatoire n’est', 'évaluations obligatoires ne sont')} pas encore réussie(s).`,
        ],
        cta: 'Voir ce qu’il reste',
      },
    ),
  feedbackNudge: (c: CourseNames, s: CourseNames & { order: number }) =>
    both(
      { title: `A quick rating for session ${s.order}?`, lines: [`How was "${s.en}" in ${c.en}? One to five stars takes 10 seconds and helps the team.`], cta: 'Rate the session' },
      { title: `تقييم سريع للجلسة ${s.order}؟`, lines: [`كيف كانت «${s.ar}» في ${c.ar}؟ اختيار من نجمة إلى خمس نجوم يستغرق 10 ثوانٍ ويساعد الفريق.`], cta: 'قيّم الجلسة' },
      { title: `Une note rapide pour la session ${s.order} ?`, lines: [`Comment était « ${s.en} » dans ${c.en} ? Une à cinq étoiles, cela prend 10 secondes et aide l’équipe.`], cta: 'Noter la session' },
    ),
  paymentReminder: (c: CourseNames, second: boolean) =>
    both(
      {
        title: `Your seat in ${c.en} is waiting for payment`,
        lines: [
          `You were accepted to ${c.en} and your payment is still due.`,
          second ? 'If something is in the way, contact us; we can help.' : 'Pay by the methods on your application page to confirm your seat.',
        ],
        cta: 'Complete payment',
      },
      {
        title: `مقعدك في ${c.ar} بانتظار الدفع`,
        lines: [
          `قُبلت في ${c.ar} وما زال الدفع مستحقًا.`,
          second ? 'إن كان هناك ما يعيقك فتواصل معنا؛ يمكننا المساعدة.' : 'ادفع بإحدى الطرق الموضحة في صفحة طلبك لتأكيد مقعدك.',
        ],
        cta: 'أكمل الدفع',
      },
      {
        title: `Votre place dans ${c.en} attend le paiement`,
        lines: [
          `Vous avez été accepté à ${c.en} et votre paiement est toujours dû.`,
          second ? 'Si quelque chose vous en empêche, contactez-nous ; nous pouvons aider.' : 'Payez avec les moyens indiqués sur la page de votre candidature pour confirmer votre place.',
        ],
        cta: 'Finaliser le paiement',
      },
    ),
  welcome: (c: CourseNames, start: { en: string | null; ar: string | null; fr?: string | null }, o: { telegram: boolean; google: string | null; drive: boolean }) =>
    both(
      {
        title: `${c.en} starts soon`,
        lines: [
          start.en ? `The first session is ${start.en}.` : `${c.en} starts soon.`,
          'On the course page: the sessions, live links (shown before each session) and any preparation.',
          'Add the sessions to your calendar from your dashboard so you never miss one.',
          ...(o.telegram ? ['Add your Telegram username to your profile so the team can add you to the course group.'] : []),
          ...(o.drive ? [o.google ? `Recordings will be shared with your Google account ${o.google}: check it's right.` : 'Add your Google account email to your profile: recordings are shared with it.'] : []),
        ],
        cta: 'Open the course',
      },
      {
        title: `${c.ar} تبدأ قريبًا`,
        lines: [
          start.ar ? `الجلسة الأولى ${start.ar}.` : `${c.ar} تبدأ قريبًا.`,
          'في صفحة الدورة: الجلسات، وروابط البث (تظهر قبل كل جلسة)، وأي تحضير مطلوب.',
          'أضف الجلسات إلى تقويمك من لوحة التحكم حتى لا تفوتك جلسة.',
          ...(o.telegram ? ['أضف اسم مستخدم Telegram إلى ملفك الشخصي ليضيفك الفريق إلى مجموعة الدورة.'] : []),
          ...(o.drive ? [o.google ? `ستُشارك التسجيلات مع حساب Google الخاص بك ${o.google}: تأكد من صحته.` : 'أضف بريد حساب Google إلى ملفك الشخصي: تُشارك التسجيلات معه.'] : []),
        ],
        cta: 'افتح الدورة',
      },
      {
        title: `${c.en} commence bientôt`,
        lines: [
          (start.fr ?? start.en) ? `La première session est ${start.fr ?? start.en}.` : `${c.en} commence bientôt.`,
          'Sur la page du cours : les sessions, les liens en direct (affichés avant chaque session) et la préparation éventuelle.',
          'Ajoutez les sessions à votre agenda depuis votre tableau de bord pour n’en manquer aucune.',
          ...(o.telegram ? ['Ajoutez votre nom d’utilisateur Telegram à votre profil pour que l’équipe vous ajoute au groupe du cours.'] : []),
          ...(o.drive ? [o.google ? `Les enregistrements seront partagés avec votre compte Google ${o.google} : vérifiez qu’il est correct.` : 'Ajoutez l’e-mail de votre compte Google à votre profil : les enregistrements sont partagés avec lui.'] : []),
        ],
        cta: 'Ouvrir le cours',
      },
    ),
  midcourse: (c: CourseNames) =>
    both(
      {
        title: `Halfway through ${c.en}`,
        lines: [`You're halfway through ${c.en}. How is it going? Rate the sessions so far: the team reads every rating and adjusts the rest of the course.`],
        cta: 'Rate the sessions',
      },
      {
        title: `منتصف ${c.ar}`,
        lines: [`وصلت إلى منتصف ${c.ar}. كيف تسير الأمور؟ قيّم الجلسات حتى الآن: يقرأ الفريق كل تقييم ويعدّل بقية الدورة.`],
        cta: 'قيّم الجلسات',
      },
      {
        title: `À mi-parcours de ${c.en}`,
        lines: [`Vous êtes à mi-parcours de ${c.en}. Comment ça se passe ? Notez les sessions jusqu’ici : l’équipe lit chaque note et ajuste la suite du cours.`],
        cta: 'Noter les sessions',
      },
    ),
  wrapUp: (c: CourseNames) =>
    both(
      {
        title: `Thank you for joining ${c.en}`,
        lines: [`${c.en} has finished. Thank you for learning with us.`, 'Rate the course in a few seconds, and see what to learn next.'],
        cta: 'Rate the course',
      },
      { title: `شكرًا لانضمامك إلى ${c.ar}`, lines: [`انتهت ${c.ar}. شكرًا لتعلّمك معنا.`, 'قيّم الدورة في ثوانٍ، واكتشف ما تتعلمه بعدها.'], cta: 'قيّم الدورة' },
      { title: `Merci d’avoir suivi ${c.en}`, lines: [`${c.en} est terminé. Merci d’avoir appris avec nous.`, 'Notez le cours en quelques secondes, et découvrez quoi apprendre ensuite.'], cta: 'Noter le cours' },
    ),
  communityLinks: (c: CourseNames, links: { telegram: string; discord: string }) =>
    both(
      {
        title: `Join the ${c.en} community`,
        lines: [
          'Meet your classmates and the course team:',
          ...(links.telegram ? [`Telegram: ${links.telegram}`] : []),
          ...(links.discord ? [`Discord: ${links.discord}`] : []),
        ],
        cta: links.telegram ? 'Join on Telegram' : 'Join on Discord',
      },
      {
        title: `انضم إلى مجتمع ${c.ar}`,
        lines: ['تعرّف على زملائك وفريق الدورة:', ...(links.telegram ? [`Telegram: ${links.telegram}`] : []), ...(links.discord ? [`Discord: ${links.discord}`] : [])],
        cta: links.telegram ? 'انضم عبر Telegram' : 'انضم عبر Discord',
      },
      {
        title: `Rejoignez la communauté de ${c.en}`,
        lines: ['Rencontrez vos camarades et l’équipe du cours :', ...(links.telegram ? [`Telegram : ${links.telegram}`] : []), ...(links.discord ? [`Discord : ${links.discord}`] : [])],
        cta: links.telegram ? 'Rejoindre sur Telegram' : 'Rejoindre sur Discord',
      },
    ),
  telegramMissing: (c: CourseNames) =>
    both(
      {
        title: 'Add your Telegram username',
        lines: [`The ${c.en} team uses Telegram for the course group. Add your username to your profile so they can add you.`],
        cta: 'Add it to my profile',
      },
      { title: 'أضف اسم مستخدم Telegram', lines: [`يستخدم فريق ${c.ar} تطبيق Telegram لمجموعة الدورة. أضف اسم المستخدم إلى ملفك الشخصي ليضيفوك.`], cta: 'أضفه إلى ملفي' },
      { title: 'Ajoutez votre nom d’utilisateur Telegram', lines: [`L’équipe de ${c.en} utilise Telegram pour le groupe du cours. Ajoutez votre nom d’utilisateur à votre profil pour qu’elle puisse vous ajouter.`], cta: 'L’ajouter à mon profil' },
    ),
  studyPlanBehind: (c: CourseNames, behind: number) =>
    both(
      {
        title: `Your study plan for ${c.en}: ${behind} ${plural(behind, 'step', 'steps')} behind`,
        lines: [
          `Your study plan for ${c.en} expected ${behind} more ${plural(behind, 'lesson or quiz', 'lessons and quizzes')} done by now.`,
          'No problem: open the course and pick up the next one, or change your study days or minutes per day to a pace that fits your week.',
        ],
        cta: 'Open my study plan',
      },
      {
        title: `خطة دراستك في ${c.ar}: متأخر ${arCount(behind, 'خطوة واحدة', 'خطوتين', 'خطوات', 'خطوة')}`,
        lines: [
          `كانت خطة دراستك في ${c.ar} تتوقع أن تنهي ${arCount(behind, 'درسًا أو اختبارًا آخر', 'درسين أو اختبارين آخرين', 'دروس واختبارات أخرى', 'درسًا واختبارًا آخر')} حتى الآن.`,
          'لا بأس: افتح الدورة وابدأ الدرس التالي، أو غيّر أيام الدراسة أو الدقائق اليومية إلى وتيرة تناسب أسبوعك.',
        ],
        cta: 'افتح خطة دراستي',
      },
      {
        title: `Votre plan d’étude pour ${c.en} : ${behind} ${plural(behind, 'étape', 'étapes')} de retard`,
        lines: [
          `Votre plan d’étude pour ${c.en} prévoyait ${behind} ${plural(behind, 'leçon ou quiz', 'leçons et quiz')} de plus terminés à ce stade.`,
          'Pas de problème : ouvrez le cours et reprenez le suivant, ou changez vos jours d’étude ou vos minutes par jour pour un rythme adapté à votre semaine.',
        ],
        cta: 'Ouvrir mon plan d’étude',
      },
    ),
  weeklySummary: (c: CourseNames, week: number, rank: number, of: number) =>
    both(
      {
        title: `Your week in ${c.en}: +${week} points`,
        lines: [`Last week you earned ${week} ${plural(week, 'point', 'points')} in ${c.en}. You're #${rank} of ${of} on the course leaderboard.`],
        cta: 'See the leaderboard',
      },
      {
        title: `أسبوعك في ${c.ar}: +${week} نقطة`,
        lines: [`حصلت الأسبوع الماضي على ${week} نقطة في ${c.ar}. ترتيبك ${rank} من ${of} في لوحة صدارة الدورة.`],
        cta: 'اعرض لوحة الصدارة',
      },
      {
        title: `Votre semaine dans ${c.en} : +${week} points`,
        lines: [`La semaine dernière, vous avez gagné ${week} ${plural(week, 'point', 'points')} dans ${c.en}. Vous êtes n° ${rank} sur ${of} au classement du cours.`],
        cta: 'Voir le classement',
      },
    ),
};

/** Team alerts: one per rule per run, counting what it found. */
export const alertTexts = {
  missedInARow: (c: CourseNames, count: number, n: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'student', 'students')} missed ${n} sessions in a row`,
    titleAr: `${c.ar}: ${arCount(count, 'طالب', 'طالبان', 'طلاب', 'طالبًا')} غابوا عن ${n} جلسات متتالية`,
    bodyEn: 'They got a friendly check-in message. The Automation tab lists them under "Needs attention".',
    bodyAr: 'وصلتهم رسالة اطمئنان ودية. تجدهم في تبويب الأتمتة تحت «يحتاجون إلى متابعة».',
  }),
  atRisk: (c: CourseNames, count: number, n: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'student', 'students')} at risk`,
    titleAr: `${c.ar}: ${arCount(count, 'طالب', 'طالبان', 'طلاب', 'طالبًا')} معرّضون للتعثر`,
    bodyEn: `They attended none of the first ${n} sessions. See them in the Automation tab, "Needs attention".`,
    bodyAr: `لم يحضروا أيًّا من أول ${n} جلسات. تجدهم في تبويب الأتمتة تحت «يحتاجون إلى متابعة».`,
  }),
  deadlineMissed: (c: CourseNames, count: number): AlertText => ({
    titleEn: `${c.en}: ${count} missed ${plural(count, 'deadline', 'deadlines')}`,
    titleAr: `${c.ar}: ${arCount(count, 'موعد تسليم فائت', 'موعدا تسليم فائتان', 'مواعيد تسليم فائتة', 'موعد تسليم فائتًا')}`,
    bodyEn: 'Students missed an assessment deadline; each was told how to proceed.',
    bodyAr: 'فات بعض الطلاب موعد تسليم أحد التقييمات، وأُبلغ كلٌّ منهم بما عليه فعله.',
  }),
  ungraded: (c: CourseNames, count: number, days: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'submission', 'submissions')} waiting to be graded`,
    titleAr: `${c.ar}: ${arCount(count, 'تسليم', 'تسليمان', 'تسليمات', 'تسليمًا')} بانتظار التصحيح`,
    bodyEn: `Submitted ${days}+ days ago and not graded yet.`,
    bodyAr: `سُلّمت منذ ${days} أيام أو أكثر ولم تُصحَّح بعد.`,
  }),
  certEligible: (c: CourseNames, count: number, issued: boolean): AlertText => ({
    titleEn: issued ? `${c.en}: ${count} ${plural(count, 'certificate', 'certificates')} issued` : `${c.en}: ${count} ${plural(count, 'student is', 'students are')} eligible for a certificate`,
    titleAr: issued ? `${c.ar}: أُصدرت ${arCount(count, 'شهادة', 'شهادتان', 'شهادات', 'شهادة')}` : `${c.ar}: ${arCount(count, 'طالب مؤهل', 'طالبان مؤهلان', 'طلاب مؤهلون', 'طالبًا مؤهلًا')} للشهادة`,
    bodyEn: issued ? 'The automation rule issued them; each student was emailed.' : 'Review them in the Certificates tab and issue.',
    bodyAr: issued ? 'أصدرتها قاعدة الأتمتة، وأُبلغ كل طالب بالبريد.' : 'راجعهم في تبويب الشهادات وأصدر الشهادات.',
  }),
  certFailed: (c: CourseNames, count: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'certificate', 'certificates')} could not be issued`,
    titleAr: `${c.ar}: تعذّر إصدار ${arCount(count, 'شهادة', 'شهادتين', 'شهادات', 'شهادة')}`,
    bodyEn: 'Usually a missing name on the profile. Check them in the Certificates tab.',
    bodyAr: 'غالبًا بسبب غياب الاسم في الملف الشخصي. راجعهم في تبويب الشهادات.',
  }),
  lowRating: (c: CourseNames, count: number, max: number): AlertText => ({
    titleEn: `${c.en}: ${count} low ${plural(count, 'rating', 'ratings')}`,
    titleAr: `${c.ar}: ${arCount(count, 'تقييم منخفض', 'تقييمان منخفضان', 'تقييمات منخفضة', 'تقييمًا منخفضًا')}`,
    bodyEn: `Rated ${max} ${plural(max, 'star', 'stars')} or fewer. Read the comments in the feedback.`,
    bodyAr: `بتقييم ${max} نجوم أو أقل. اقرأ التعليقات في التقييمات.`,
  }),
  averageDrop: (c: CourseNames, average: number, threshold: number): AlertText => ({
    titleEn: `${c.en}: average rating ${average.toFixed(1)}`,
    titleAr: `${c.ar}: متوسط التقييم ${average.toFixed(1)}`,
    bodyEn: `The sessions' average rating is below ${threshold}. Read the comments in the feedback.`,
    bodyAr: `متوسط تقييم الجلسات أقل من ${threshold}. اقرأ التعليقات في التقييمات.`,
  }),
  paymentDue: (c: CourseNames, count: number, days: number): AlertText => ({
    titleEn: `${c.en}: ${count} accepted ${plural(count, 'student has', 'students have')} not paid`,
    titleAr: `${c.ar}: ${arCount(count, 'طالب مقبول لم يدفع', 'طالبان مقبولان لم يدفعا', 'طلاب مقبولين لم يدفعوا', 'طالبًا مقبولًا لم يدفعوا')}`,
    bodyEn: `Accepted ${days}+ days ago and reminded twice. Their seats are kept: contact them if needed.`,
    bodyAr: `قُبلوا منذ ${days} أيام أو أكثر وذُكّروا مرتين. مقاعدهم محفوظة: تواصل معهم إن لزم.`,
  }),
  seatOpen: (c: CourseNames, free: number, waiting: number): AlertText => ({
    titleEn: `${c.en}: ${free} ${plural(free, 'seat', 'seats')} free, ${waiting} waiting`,
    titleAr: `${c.ar}: ${arCount(free, 'مقعد شاغر', 'مقعدان شاغران', 'مقاعد شاغرة', 'مقعدًا شاغرًا')}، و${waiting} في الانتظار`,
    bodyEn: 'Seats are free while people are on the waiting list. Review the waitlisted applications or notify the waiting list.',
    bodyAr: 'توجد مقاعد شاغرة وأشخاص في قائمة الانتظار. راجع الطلبات المنتظرة أو أبلغ قائمة الانتظار.',
  }),
  applicationIdle: (c: CourseNames, count: number, days: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'application', 'applications')} waiting for review`,
    titleAr: `${c.ar}: ${arCount(count, 'طلب', 'طلبان', 'طلبات', 'طلبًا')} بانتظار المراجعة`,
    bodyEn: `Submitted ${days}+ days ago and not reviewed yet.`,
    bodyAr: `قُدّمت منذ ${days} أيام أو أكثر ولم تُراجع بعد.`,
  }),
  capacity: (c: CourseNames, percent: number, full: boolean): AlertText => ({
    titleEn: full ? `${c.en} is full` : `${c.en} is ${percent}% full`,
    titleAr: full ? `اكتملت مقاعد ${c.ar}` : `امتلأ ${percent}٪ من مقاعد ${c.ar}`,
    bodyEn: full ? 'New applicants now join the waiting list.' : 'Consider more seats or another cohort.',
    bodyAr: full ? 'ينضم المتقدمون الجدد الآن إلى قائمة الانتظار.' : 'فكّر في زيادة المقاعد أو فتح دفعة أخرى.',
  }),
  proofWaiting: (c: CourseNames, count: number, hours: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'payment', 'payments')} waiting for review`,
    titleAr: `${c.ar}: ${arCount(count, 'دفعة', 'دفعتان', 'دفعات', 'دفعة')} بانتظار المراجعة`,
    bodyEn: `Proof uploaded ${hours}+ hours ago.`,
    bodyAr: `رُفع الإثبات منذ ${hours} ساعة أو أكثر.`,
  }),
  noLiveLink: (c: CourseNames, count: number): AlertText => ({
    titleEn: `${c.en}: a session starts soon without a live link`,
    titleAr: `${c.ar}: جلسة تبدأ قريبًا بلا رابط بث`,
    bodyEn: `${count} upcoming ${plural(count, 'session has', 'sessions have')} no Meet/live link yet.`,
    bodyAr: `${arCount(count, 'جلسة قادمة', 'جلستان قادمتان', 'جلسات قادمة', 'جلسة قادمة')} بلا رابط بث حتى الآن.`,
  }),
  noMaterials: (c: CourseNames, count: number): AlertText => ({
    titleEn: `${c.en}: materials missing for an upcoming session`,
    titleAr: `${c.ar}: مواد جلسة قادمة غير مرفوعة`,
    bodyEn: `${count} upcoming ${plural(count, 'session has', 'sessions have')} no materials yet.`,
    bodyAr: `${arCount(count, 'جلسة قادمة', 'جلستان قادمتان', 'جلسات قادمة', 'جلسة قادمة')} بلا مواد حتى الآن.`,
  }),
  noRecording: (c: CourseNames, count: number): AlertText => ({
    titleEn: `${c.en}: recording missing`,
    titleAr: `${c.ar}: تسجيل غير مرفوع`,
    bodyEn: `${count} past ${plural(count, 'session has', 'sessions have')} no recording link yet.`,
    bodyAr: `${arCount(count, 'جلسة سابقة', 'جلستان سابقتان', 'جلسات سابقة', 'جلسة سابقة')} بلا رابط تسجيل حتى الآن.`,
  }),
  questionUnanswered: (c: CourseNames, count: number, hours: number): AlertText => ({
    titleEn: `${c.en}: ${count} ${plural(count, 'question', 'questions')} waiting for an answer`,
    titleAr: `${c.ar}: ${arCount(count, 'سؤال', 'سؤالان', 'أسئلة', 'سؤالًا')} بانتظار إجابة`,
    bodyEn: `Asked ${hours}+ hours ago in the course Q&A and not answered yet.`,
    bodyAr: `طُرحت في أسئلة الدورة منذ ${hours} ساعة أو أكثر ولم يُجب عنها بعد.`,
  }),
};
