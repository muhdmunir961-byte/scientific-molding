import { requirePage } from '@/lib/admin/page-guard';

import QuizManager from './QuizManager';

export const dynamic = 'force-dynamic';

/** Quiz builder and publication. */
export default async function PortalQuizzesPage() {
  await requirePage();

  return (
    <>
      <h1 className="admin-title">Quizzes</h1>
      <p className="admin-lede">
        One knowledge check per module. Answers are stored here and never sent to the
        browser until the attempt has been marked.
      </p>

      <QuizManager />
    </>
  );
}
