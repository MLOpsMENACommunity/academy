import type { ApplicationStatus } from './enums';
import type { Localized } from './labels';

/** What each status means for the student; used in emails and in-app notifications. */
export const applicationStatusMessages: Record<ApplicationStatus, Localized> = {
  SUBMITTED: {
    en: "We've received your application. We'll email you as soon as it has been reviewed.",
    ar: 'استلمنا طلبك. سنراسلك فور الانتهاء من مراجعته.', fr: 'Nous avons bien reçu votre candidature. Nous vous écrirons dès qu\'elle aura été examinée.',
  },
  SHORTLISTED: {
    en: "Good news: you've been shortlisted. We'll confirm your place shortly.",
    ar: 'أخبار سارة: أنت ضمن القائمة المختصرة. سنؤكد مقعدك قريبًا.', fr: 'Bonne nouvelle : vous êtes présélectionné(e). Nous confirmerons votre place très bientôt.',
  },
  AWAITING_PAYMENT: {
    en: "You've been accepted. To confirm your seat, complete the payment and upload your proof of payment from your dashboard.",
    ar: 'تم قبولك. لتأكيد مقعدك، أكمل الدفع وارفع إثبات الدفع من لوحة التحكم.', fr: 'Vous êtes accepté(e). Pour confirmer votre place, effectuez le paiement et téléversez votre preuve de paiement depuis votre tableau de bord.',
  },
  PAYMENT_SUBMITTED: {
    en: "We've received your payment proof. An admin will verify it, usually within 2 working days.",
    ar: 'استلمنا إثبات الدفع. سيتحقق منه أحد المسؤولين عادةً خلال يومي عمل.', fr: 'Nous avons bien reçu votre preuve de paiement. Un administrateur la vérifiera, généralement sous 2 jours ouvrés.',
  },
  PAYMENT_REJECTED: {
    en: "We couldn't verify your payment, so it wasn't accepted. You can submit a new proof of payment from your dashboard.",
    ar: 'لم نتمكن من التحقق من عملية الدفع، لذا لم يتم قبولها. يمكنك إرسال إثبات دفع جديد من لوحة التحكم.', fr: 'Nous n\'avons pas pu vérifier votre paiement, il n\'a donc pas été accepté. Vous pouvez envoyer une nouvelle preuve de paiement depuis votre tableau de bord.',
  },
  ENROLLED: {
    en: "You're enrolled. Session links, the schedule and calendar invites are on your course page.",
    ar: 'تم تسجيلك. روابط الجلسات والجدول ودعوات التقويم موجودة في صفحة الدورة.', fr: 'Vous êtes inscrit(e). Les liens des sessions, le planning et les invitations d\'agenda se trouvent sur la page du cours.',
  },
  REJECTED: {
    en: "Thank you for applying. Unfortunately we can't offer you a place in this cohort. We hope to see you in a future course.",
    ar: 'شكرًا لتقديمك. للأسف لا يمكننا منحك مقعدًا في هذه المجموعة، ونأمل أن نراك في دورة قادمة.', fr: 'Merci pour votre candidature. Malheureusement, nous ne pouvons pas vous proposer de place dans cette promotion. Nous espérons vous retrouver lors d\'un prochain cours.',
  },
  WAITLISTED: {
    en: "The course is currently full, so you've been placed on the waitlist. We'll email you if a seat opens up.",
    ar: 'الدورة مكتملة حاليًا، لذا تمت إضافتك إلى قائمة الانتظار. سنراسلك إذا توفر مقعد.', fr: 'Le cours est actuellement complet, vous avez donc été placé(e) sur liste d\'attente. Nous vous écrirons si une place se libère.',
  },
  WITHDRAWN: {
    en: 'You withdrew this application, so your seat can go to someone else. You can apply again while applications are open.',
    ar: 'سحبت هذا الطلب، ليذهب مقعدك إلى شخص آخر. يمكنك التقديم مرة أخرى ما دام التقديم مفتوحًا.', fr: 'Vous avez retiré cette candidature : votre place peut revenir à quelqu\'un d\'autre. Vous pouvez postuler à nouveau tant que les candidatures sont ouvertes.',
  },
};
