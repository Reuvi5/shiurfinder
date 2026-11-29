// A shul's or maggid shiur's name as a link to their page (FR-10).
//
// One look everywhere a name links: a link color with an underline that's
// always there, since phones have no hover to show that it can be clicked.
// Used by ShiurInfo (shiur-page) and ShulCard (map). Not inside ShiurRow: the
// whole row is already a button, and a link can't go inside one.

import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

const LINK_CLASS =
  'text-sky-700 underline decoration-sky-300 underline-offset-2 hover:decoration-sky-700 dark:text-sky-400 dark:decoration-sky-700 dark:hover:decoration-sky-400';

type Props = { id: string; children: ReactNode; className?: string };

/** Links to /shul/:id. */
export function ShulLink({ id, children, className = '' }: Props) {
  return (
    <Link to="/shul/$id" params={{ id }} className={`${LINK_CLASS} ${className}`}>
      {children}
    </Link>
  );
}

/** Links to /maggid/:id. */
export function MaggidLink({ id, children, className = '' }: Props) {
  return (
    <Link to="/maggid/$id" params={{ id }} className={`${LINK_CLASS} ${className}`}>
      {children}
    </Link>
  );
}
