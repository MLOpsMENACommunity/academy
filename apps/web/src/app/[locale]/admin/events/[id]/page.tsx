import { redirect } from 'next/navigation';

/** A community event is edited in Admin → Live sessions; this path only forwards there. */
export default async function AdminEventRedirect({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  redirect(`/${locale}/admin/sessions/${encodeURIComponent(id)}`);
}
