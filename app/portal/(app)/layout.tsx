import { redirect } from 'next/navigation';

import { currentAccess } from '@/lib/portal/guard';

import PortalHeader from './PortalHeader';

/**
 * The gate every member page sits behind.
 *
 * A signed-in member whose window has not opened, has closed, or whose account
 * is suspended is sent to `/portal/pending`, which explains the state and
 * offers a sign-out. They are never shown an empty shell that looks broken.
 */
export default async function MembersLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const access = await currentAccess();

  if (!access) redirect('/portal/login');
  if (access.state !== 'active') redirect('/portal/pending');

  const { user } = access;
  const displayName = user.name || user.email;

  return (
    <>
      <PortalHeader
        name={displayName}
        role={user.role}
        picture={user.picture}
      />
      <div className="portal-shell">
        <main className="portal-main">{children}</main>
      </div>
    </>
  );
}
