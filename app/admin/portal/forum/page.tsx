import { requirePage } from '@/lib/admin/page-guard';

import ForumManager from './ForumManager';

export const dynamic = 'force-dynamic';

/** Forum moderation. */
export default async function PortalForumPage() {
  await requirePage();

  return (
    <>
      <h1 className="admin-title">Forum moderation</h1>
      <p className="admin-lede">
        Pin the threads worth keeping at the top, lock the ones that are finished,
        and remove anything off-topic.
      </p>

      <ForumManager />
    </>
  );
}
