import { requirePage } from '@/lib/admin/page-guard';
import { getPortalAnalytics } from '@/lib/portal/analytics';

import MembersManager from './MembersManager';
import PortalCharts from './PortalCharts';

export const dynamic = 'force-dynamic';

/** Portal members and approvals. */
export default async function PortalMembersPage() {
  await requirePage();
  const analytics = await getPortalAnalytics();

  return (
    <>
      <h1 className="admin-title">Portal members</h1>
      <p className="admin-lede">
        Approve Google sign-ups, set the access window, assign a role and issue a
        one-time code. A member can only enter the portal while their account is
        approved and today is inside the window.
      </p>

      <PortalCharts data={analytics} />

      <h2 className="admin-card-title" style={{ marginBottom: 10 }}>Members and approvals</h2>
      <MembersManager />
    </>
  );
}
