import { requirePage } from '@/lib/admin/page-guard';

import JobsManager from './JobsManager';

export const dynamic = 'force-dynamic';

/** Portal job board management. */
export default async function PortalJobsPage() {
  await requirePage();

  return (
    <>
      <h1 className="admin-title">Portal jobs</h1>
      <p className="admin-lede">
        Roles shared with the member network. Only open listings are visible in the
        portal; closing one keeps its history.
      </p>

      <JobsManager />
    </>
  );
}
