'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { invalidateCourseStatus } from '@/components/course/ApplyCta';
import { NotifyForm } from '@/components/course/NotifyMe';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useI18n } from '@/i18n/client';

/**
 * The interest form on its own page (from the phone bar, and older sign-up links). Signed-in
 * students go back to the course page once they are on the list; visitors are asked to
 * confirm their email.
 */
export function NotifyIntent() {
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
