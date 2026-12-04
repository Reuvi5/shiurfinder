// The top of a shul or maggid shiur page: picture, name, a line under it, and
// the buttons (Follow, and Directions for a shul).

import type { ReactNode } from 'react';
import { FollowButton } from '../schedule/FollowButton';

export function PublisherHeader({
  id,
  name,
  subtitle,
  children,
}: {
  /** the shul's or maggid shiur's id, for Follow */
  id: string;
  name: string;
  /** e.g. the shul's address */
  subtitle?: string | null;
  /** extra buttons, shown before Follow */
  children?: ReactNode;
}) {
  return (
    <header className="flex items-start gap-4">
      <Initials name={name} />
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-semibold leading-tight">{name}</h1>
        {subtitle && <p className="mt-1 text-slate-600 dark:text-slate-400">{subtitle}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {children}
          {/* Sends a guest to sign in (FR-1, FR-12). */}
          <FollowButton publisherId={id} />
        </div>
      </div>
    </header>
  );
}

/**
 * Stands in for the logo or photo. Images live in S3, which isn't set up yet,
 * so for now this shows up to two initials ("Young Israel" -> "YI").
 */
function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');

  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xl font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      {letters || '?'}
    </div>
  );
}
