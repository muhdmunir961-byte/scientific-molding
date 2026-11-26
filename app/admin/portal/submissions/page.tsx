import { requirePage } from '@/lib/admin/page-guard';

import SubmissionsManager from './SubmissionsManager';

export const dynamic = 'force-dynamic';

/** Job sheet and practical work review. */
export default async function PortalSubmissionsPage() {
  await requirePage();

  return (
    <>
      <h1 className="admin-title">Submissions</h1>
      <p className="admin-lede">
        Practical work sent from the module pages. Open the file, record a decision
        and write feedback the member will see on their profile.
      </p>

      <SubmissionsManager />
    </>
  );
}
