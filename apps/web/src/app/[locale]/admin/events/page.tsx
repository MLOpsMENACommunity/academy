import { redirect } from 'next/navigation';

/** Community events are listed in Admin → Live sessions; this path only forwards there. */
export default async function AdminEventsRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/admin/sessions`);
}
