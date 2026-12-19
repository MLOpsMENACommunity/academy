'use client';

import { COURSE_TAB_PERMISSIONS, courseStatusLabels, hasAdminPermission, PUBLIC_COURSE_STATUSES, seesCourseStudents, type WaitlistDto } from '@academy/shared';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type KeyboardEvent } from 'react';
import { Announcements } from '@/components/admin/Announcements';
import { AutomationPanel } from '@/components/admin/AutomationPanel';
import { AttendancePanel } from '@/components/attendance/AttendancePanel';
import { AssessmentsEditor } from '@/components/admin/AssessmentsEditor';
import { CertificatesPanel } from '@/components/admin/CertificatesPanel';
import { CourseApplications } from '@/components/admin/CourseApplications';
import { CourseLeaderboard } from '@/components/admin/CourseLeaderboard';
import { Waitlist } from '@/components/admin/Waitlist';
import { DeleteCourse } from '@/components/admin/DeleteCourse';
import { DuplicateCourse } from '@/components/admin/DuplicateCourse';
import { EnrolByEmail } from '@/components/admin/EnrolByEmail';
import { enrolledTotal } from '@/components/admin/enrolled-total';
import { CourseForm } from '@/components/admin/CourseForm';
import { CouponsPanel } from '@/components/admin/CouponsPanel';
import { toForm, type AdminCourse } from '@/components/admin/admin-course';
import { CourseStaffPanel } from '@/components/admin/CourseStaffPanel';
import { CourseTelegram } from '@/components/admin/CourseTelegram';
import { EnrolledStudents, FeedbackPanel, QuestionsEditor, SessionsEditor } from '@/components/admin/CourseTabs';
import { useAuth } from '@/components/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { TestimonialsPanel } from '@/components/admin/TestimonialsPanel';
import { HostedVideosPanel } from '@/components/admin/HostedVideosPanel';
import { VideoQuestionsPanel } from '@/components/admin/VideoQuestionsPanel';
import { Badge } from '@/components/ui/Badge';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { LoadingLine } from '@/components/ui/LogoLoader';

const TABS = ['details', 'staff', 'questions', 'applications', 'sessions', 'attendance', 'assessments', 'leaderboard', 'enrolled', 'invites', 'coupons', 'certificates', 'announcements', 'waitlist', 'feedback', 'testimonials', 'automation'] as const;
type Tab = (typeof TABS)[number];

function CourseEditor() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { user } = useAuth();
  // Only the tabs this admin's presets cover (the API checks the same on every request).
  const tabs = TABS.filter((k) => hasAdminPermission(user, COURSE_TAB_PERMISSIONS[k]));
  const academic = hasAdminPermission(user, ['ACADEMIC']);
  // A course builder creates and edits courses (details, sessions, quizzes) and sees no students.
  const builder = hasAdminPermission(user, ['ACADEMIC', 'COURSE_BUILDER']);
  const admissions = hasAdminPermission(user, ['ADMISSIONS']);
  const asked = search.get('tab') ?? '';
  const tab: Tab = (tabs as readonly string[]).includes(asked) ? (asked as Tab) : (tabs[0] ?? 'details');
  const [course, setCourse] = useState<AdminCourse | null>(null);
  const [error, setError] = useState<'notFound' | 'generic' | null>(null);
  const [version, setVersion] = useState(0);
  const [waiting, setWaiting] = useState<{ count: number; waiting: number } | null>(null);
  const [applications, setApplications] = useState<number | null>(null);

  useEffect(() => {
    api<AdminCourse>(`/admin/courses/${id}`)
      .then(setCourse)
      .catch((err) => setError(err instanceof ApiError && err.status === 404 ? 'notFound' : 'generic'));
  }, [id, version]);

  // For the tab count and the "tell the waiting list" prompt once the course opens.
  useEffect(() => {
    if (!admissions) return;
    api<WaitlistDto>(`/admin/courses/${id}/waitlist`)
      .then((w) => setWaiting({ count: w.count, waiting: w.waiting }))
      .catch(() => setWaiting(null));
  }, [id, version, tab, admissions]);

  // For the Applications tab count: every application to this course, whatever its status.
  useEffect(() => {
    if (!admissions) return;
    api<{ total: number }>(`/admin/applications?courseId=${encodeURIComponent(id)}&pageSize=10`)
      .then((r) => setApplications(r.total))
      .catch(() => setApplications(null));
  }, [id, version, admissions]);

  const refresh = () => setVersion((v) => v + 1);
  const go = (next: Tab) => router.replace(`/${locale}/admin/courses/${id}${next === tabs[0] ? '' : `?tab=${next}`}`, { scroll: false });
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.indexOf(tab);
    const d = (e.key === 'ArrowRight') !== (locale === 'ar') ? 1 : -1;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tabs[(i + d + tabs.length) % tabs.length]!;
    go(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  if (error) return <Alert tone="danger">{t(error === 'notFound' ? 'errors.notFound' : 'errors.generic')}</Alert>;
  if (!course) return <LoadingLine>{t('admin.common.loading')}</LoadingLine>;

  return (
    <div>
      <Link href={`/${locale}/admin/courses`} className="text-sm text-muted hover:underline">
        <span aria-hidden className="inline-block rtl:rotate-180">←</span> {t('admin.courses.title')}
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">{(locale === 'ar' && course.titleAr) || course.titleEn}</h1>
        <Badge tone={course.status === 'OPEN' ? 'success' : course.status === 'DRAFT' ? 'warning' : course.status === 'COMING_SOON' ? 'info' : 'neutral'}>{courseStatusLabels[course.status][locale]}</Badge>
        {course.source === 'import' && <Badge tone="info">{t('admin.common.imported')}</Badge>}
        {course.source === 'speaker-booking' && <Badge tone="info">{t('admin.courses.fromBooking.badge')}</Badge>}
        {(PUBLIC_COURSE_STATUSES as readonly string[]).includes(course.status) && (
          <a href={`/${locale}/courses/${course.slug}`} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">
            {t('admin.courses.viewPublic')} ↗
          </a>
        )}
        {builder && (
        <div className="ms-auto flex items-start gap-2">
          <DuplicateCourse courseId={course.id} slug={course.slug} titleEn={course.titleEn} />
          {academic && (
          <DeleteCourse
            courseId={course.id}
            title={course.titleEn}
            titleAr={course.titleAr}
            slug={course.slug}
            // Back to the list either way: the open Details form still holds the old status.
            onDone={() => router.push(`/${locale}/admin/courses`)}
          />
          )}
        </div>
        )}
      </div>
      {/* Always the number for admins, even when the course hides it publicly. */}
      {tabs.includes('enrolled') && (
        <p className="mt-1 text-sm font-semibold text-muted tabular-nums" data-testid="enrolled-total">
          {enrolledTotal(course, locale)}
        </p>
      )}

      {course.source === 'import' && <p className="mt-2 max-w-2xl text-sm text-muted">{t('admin.courses.importedHint')}</p>}
      {course.source === 'speaker-booking' && course.status === 'DRAFT' && (
        <Alert tone="warning" className="mt-4" title={t('admin.courses.fromBooking.title')}>
          {t('admin.courses.fromBooking.body')}
        </Alert>
      )}

      {/* Opening a course never emails anyone by itself: the admin decides when to tell the list. */}
      {course.status === 'OPEN' && waiting && waiting.waiting > 0 && tab !== 'waitlist' && (
        <Alert tone="info" className="mt-4">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {t('admin.courses.wl.openPrompt', { count: waiting.waiting })}
            <button type="button" onClick={() => go('waitlist')} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 sm:min-h-0">
              {t('admin.courses.wl.openPromptAction')}
            </button>
          </span>
        </Alert>
      )}

      <div role="tablist" aria-label={t('admin.courses.title')} className="mt-5 flex gap-1 overflow-x-auto border-b border-line sm:flex-wrap sm:overflow-visible" onKeyDown={onKey}>
        {tabs.map((k) => (
          <button
            key={k}
            id={`tab-${k}`}
            role="tab"
            type="button"
            aria-selected={tab === k}
            aria-controls={tab === k ? `panel-${k}` : undefined}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => go(k)}
            className={`min-h-10 border-b-2 px-3 text-sm font-semibold whitespace-nowrap ${tab === k ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-fg'}`}
          >
            {k === 'staff' ? t('admin.staff.tab') : k === 'attendance' ? t('attendance.tab') : k === 'assessments' ? t('admin.assessments.tab') : k === 'leaderboard' ? t('admin.points.boardTab') : k === 'certificates' ? t('admin.certificates.tab') : k === 'coupons' ? t('admin.coupons.tab') : t(`admin.courses.${k}`)}
            {k === 'sessions' && ` (${course.sessions.length})`}
            {k === 'questions' && ` (${course.questions.length})`}
            {k === 'enrolled' && ` (${course.enrolledCount})`}
            {k === 'waitlist' && waiting && ` (${waiting.count})`}
            {k === 'applications' && applications !== null && ` (${applications})`}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="mt-5">
        {tab === 'details' && (
          <>
            <CourseForm initial={toForm(course)} courseId={course.id} onSaved={refresh} hideAudience={!seesCourseStudents(user)} />
            {academic && <CourseTelegram courseId={course.id} />}
          </>
        )}
        {tab === 'staff' && <CourseStaffPanel courseId={course.id} />}
        {tab === 'questions' && <QuestionsEditor courseId={course.id} initial={course.questions} onChange={refresh} />}
        {tab === 'applications' && <CourseApplications courseId={course.id} slug={course.slug} paid={course.type === 'PAID'} onChange={refresh} />}
        {tab === 'sessions' && <SessionsEditor courseId={course.id} initial={course.sessions} modules={course.selfPaced ? course.outline : []} selfPaced={course.selfPaced} onChange={refresh} />}
        {tab === 'sessions' && course.selfPaced && course.type === 'PAID' && <HostedVideosPanel courseId={course.id} revision={course.sessions.map((s) => `${s.id}:${s.order}`).join(',')} />}
        {tab === 'sessions' && course.selfPaced && (
          <VideoQuestionsPanel
            courseId={course.id}
            lessonTitles={new Map(course.sessions.map((x) => [x.order, (locale === 'ar' && x.titleAr) || x.titleEn]))}
          />
        )}
        {tab === 'attendance' && (
          <AttendancePanel
            base={`/admin/courses/${course.id}`}
            canEditSettings={academic}
            sessionId={search.get('session')}
            onSession={(sid) => router.replace(`/${locale}/admin/courses/${id}?tab=attendance${sid ? `&session=${encodeURIComponent(sid)}` : ''}`, { scroll: false })}
          />
        )}
        {tab === 'assessments' && (
          <AssessmentsEditor
            courseId={course.id}
            sessions={course.sessions}
            certRequireAssessments={course.certRequireAssessments}
            certificatesHref={tabs.includes('certificates') ? `/${locale}/admin/courses/${id}?tab=certificates` : undefined}
            canGrade={academic}
          />
        )}
        {tab === 'leaderboard' && <CourseLeaderboard courseId={course.id} />}
        {tab === 'enrolled' && <EnrolledStudents courseId={course.id} selfPaced={course.selfPaced} usesDrive={course.recordingsPlatform === 'GOOGLE_DRIVE' || Boolean(course.driveFolderUrl)} initialPendingOnly={search.get('driveAccess') === 'pending'} />}
        {tab === 'invites' && <EnrolByEmail courseId={course.id} paid={course.type === 'PAID'} onChange={refresh} />}
        {tab === 'coupons' && <CouponsPanel courseId={course.id} paid={course.type === 'PAID'} price={course.price} currency={course.currency} />}
        {tab === 'certificates' && <CertificatesPanel courseId={course.id} onRuleSaved={refresh} />}
        {tab === 'announcements' && <Announcements courseId={course.id} />}
        {tab === 'waitlist' && <Waitlist courseId={course.id} status={course.status} titleEn={course.titleEn} titleAr={course.titleAr} />}
        {tab === 'feedback' && <FeedbackPanel courseId={course.id} />}
        {tab === 'testimonials' && <TestimonialsPanel courseId={course.id} />}
        {tab === 'automation' && <AutomationPanel courseId={course.id} />}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <CourseEditor />
    </Suspense>
  );
}
