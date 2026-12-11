// The "Shuls and maggidei shiur" section of /account (FR-17, FR-18): the
// publishers I'm on the team of, whether each is approved yet, and links to
// post, see the team, or ask to add another. Moderators also get a link to
// the moderator page (FR-23).
//
// It lives here, not in account/, so the account page only has to add one line.

import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { messageFor } from '../../core/api';
import { useCurrentUser } from '../../core/auth';
import { ErrorBox, LINK } from '../account/AuthShell';
import { useMyPublishers } from './team.api';

export function MyPublishersSection() {
  const { user } = useCurrentUser();
  const mine = useMyPublishers(user?.id);

  return (
    <Section>
      {user?.isModerator && (
        <p className="text-sm">
          <Link to="/moderator" className={LINK}>
            Moderator page
          </Link>{' '}
          <span className="text-slate-500">: approve new shuls and maggidei shiur.</span>
        </p>
      )}
      <ErrorBox message={mine.error ? messageFor(mine.error) : null} />
      {mine.data && mine.data.length > 0 && (
        <ul className="space-y-2">
          {mine.data.map((publisher) => (
            <li
              key={publisher.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800"
            >
              <div>
                <p className="font-medium">{publisher.name}</p>
                <p className="text-xs text-slate-500">
                  {publisher.role === 'ADMIN' ? 'Admin' : 'Delegate'} ·{' '}
                  {publisher.approved ? (
                    'Approved'
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400">
                      Waiting for a moderator
                    </span>
                  )}
                </p>
              </div>
              <div className="flex gap-3">
                <Link to="/portal" className={LINK}>
                  Post a shiur
                </Link>
                <Link
                  to="/team/$publisherId"
                  params={{ publisherId: publisher.id }}
                  className={LINK}
                >
                  Team
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm">
        <Link to="/become-publisher" className={LINK}>
          Add a shul, or yourself as a maggid shiur
        </Link>
      </p>
    </Section>
  );
}

/** Same look as the account page's other sections. */
function Section({ children }: { children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
      <div>
        <h2 className="font-semibold">Shuls and maggidei shiur</h2>
        <p className="text-sm text-slate-500">The ones you post shiurim for.</p>
      </div>
      {children}
    </section>
  );
}
