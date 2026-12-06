import { requirePage } from '@/lib/admin/page-guard';

import ClientsManager from './ClientsManager';

export const dynamic = 'force-dynamic';

/**
 * Client wall route — the server-guarded shell.
 *
 * The manager is a client component (editable rows, save state) and cannot read
 * `cookies()`, so the session check happens here before the shell is sent.
 */
export default async function ClientsPage() {
  await requirePage();
  return (
    <>
      <h1 className="admin-title">Clients</h1>
      <p className="admin-lede">
        The companies named on the site&apos;s track-record section. The section does
        not appear at all while this list is empty.
      </p>
      <ClientsManager />
    </>
  );
}
