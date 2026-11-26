// The "My Schedule" link in the map's header (FR-5, FR-11), on the row below
// the title, beside "+ Post a shiur". Only for someone signed in: a guest has
// nothing saved.

import { Link } from '@tanstack/react-router';
import { useCurrentUser } from '../../core/auth';

export function MyScheduleLink() {
  const { user } = useCurrentUser();
  if (!user) return null;
  return (
    <Link
      to="/schedule"
      className="whitespace-nowrap rounded-md border border-slate-300 px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
    >
      My Schedule
    </Link>
  );
}
