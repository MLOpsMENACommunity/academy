'use client';

import { LogoLoader } from '@/components/ui/LogoLoader';
import { Container } from '@/components/ui/Container';
import { useI18n } from '@/i18n/client';
import { ProfileCover } from './ProfileParts';

/** While a profile page loads: the cover, a resting avatar and the logo loader. */
export function ProfileLoading() {
  const { t } = useI18n();
  return (
    <div>
      <section className="border-b border-line bg-card">
        <ProfileCover />
        <Container>
          <div className="relative -mt-16 flex flex-col gap-4 pb-8 sm:-mt-20 sm:flex-row sm:items-end sm:gap-7">
            <span
              aria-hidden
              className="size-30 shrink-0 rounded-full border-4 border-card bg-muted-bg sm:size-38"
            />
            <div className="flex flex-1 flex-col gap-3 sm:pb-2">
              <span aria-hidden className="h-8 w-56 max-w-full rounded-lg bg-muted-bg" />
              <span aria-hidden className="h-4 w-80 max-w-full rounded-lg bg-muted-bg" />
            </div>
          </div>
        </Container>
      </section>
      <Container className="py-12">
        <p role="status" className="flex items-center justify-center gap-3 text-muted">
          <LogoLoader className="w-12 shrink-0" />
          {t('profilePage.loading')}
        </p>
      </Container>
    </div>
  );
}
