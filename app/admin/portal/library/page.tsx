import { requirePage } from '@/lib/admin/page-guard';

import LibraryManager from './LibraryManager';

export const dynamic = 'force-dynamic';

/** Portal library management. */
export default async function PortalLibraryPage() {
  await requirePage();

  return (
    <>
      <h1 className="admin-title">Portal library</h1>
      <p className="admin-lede">
        Training material, scope documents, SOPs, job sheets and formats. Published
        files appear in every member&apos;s library; unpublished ones stay visible only
        here.
      </p>

      <LibraryManager />
    </>
  );
}
