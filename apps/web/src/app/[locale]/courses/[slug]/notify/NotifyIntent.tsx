'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { invalidateCourseStatus } from '@/components/course/ApplyCta';
import { NotifyForm } from '@/components/course/NotifyMe';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useI18n } from '@/i18n/client';

export function NotifyIntent() {
  return <RequireAuth>{() => <Inner />}</RequireAuth>;
}

/** Asks for the WhatsApp number, joins the waiting list, then goes back to the course page. */
function Inner() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const { slug } = useParams<{ slug: string }>();
  const course = `/${locale}/courses/${slug}`;

  return (
    <Container className="max-w-xl py-10 sm:py-14">
      <NotifyForm
        slug={slug}
        onJoined={() => {
          invalidateCourseStatus(slug);
          router.replace(course);
        }}
      />
      <Link href={course} className={buttonClass('secondary', 'md', 'mt-6')}>
        {t('waitlist.backToCourse')}
      </Link>
    </Container>
  );
}
