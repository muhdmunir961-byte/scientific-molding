import { requirePage } from '@/lib/admin/page-guard';

import MembersManager from './MembersManager';

export const dynamic = 'force-dynamic';

/** Portal members and approvals. */
export default async function PortalMembersPage() {
  await requirePage();

  return (
    <>
      <h1 className="admin-title">Portal members</h1>
      <p className="admin-lede">
        Approve Google sign-ups, set the access window, assign a role and issue a
        one-time code. A member can only enter the portal while their account is
        approved and today is inside the window.
      </p>

      <MembersManager />
    </>
  );
}
