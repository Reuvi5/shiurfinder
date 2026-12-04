// The "My Schedule" link in the map's header (FR-5, FR-11), on the row below
// the title, beside "+ Post a shiur". Only for someone signed in: a guest has
// nothing saved. Same height (h-8) as the other header buttons, so they line up.

import { Link } from '@tanstack/react-router';
import { useCurrentUser } from '../../core/auth';

export function MyScheduleLink() {
  const { user } = useCurrentUser();
  if (!user) return null;
  return (
    <Link
      to="/schedule"
      className="h-8 shrink-0 whitespace-nowrap rounded-md border border-slate-300 px-2.5 text-sm leading-[30px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
    >
      My Schedule
    </Link>
  );
}
