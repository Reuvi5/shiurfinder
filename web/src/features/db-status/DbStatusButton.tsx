// "Database: up" with a button to /status, for the account page. Lets the
// team check the database or start it any time, not only when the red bar
// shows. The check: useDbHealth.ts.

import { Link } from '@tanstack/react-router';
import { useDbHealth } from './useDbHealth';

const DOT = { up: 'bg-emerald-500', down: 'bg-red-500', checking: 'bg-slate-400' };
const WORDS = { up: 'Up', down: 'Down', checking: 'Checking…' };

export function DbStatusButton() {
  const state = useDbHealth() ?? 'checking';

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-2 text-sm">
        <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${DOT[state]}`} />
        Database: {WORDS[state]}
      </span>
      <Link
        to="/status"
        className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
      >
        Database status
      </Link>
    </div>
  );
}
