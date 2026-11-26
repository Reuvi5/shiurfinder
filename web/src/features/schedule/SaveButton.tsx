// The Save button on a shiur (FR-11), in the shiur popup and on its page.
//
// A guest is sent to sign in and comes back to the same page (FR-1).
// A featured (one-time) shiur saves its date with one click. A weekly shiur
// opens a row with "This date" and "Every week", which can each be on or off.
// Put it in a flex-wrap row: that choice row takes the row's full width,
// below the other buttons, because a dropdown would be cut off inside a map popup.

import { useState } from 'react';
import type { SaveScope, ShiurKind } from '@shiurfinder/shared';
import { messageFor } from '../../core/api';
import { useCurrentUser } from '../../core/auth';
import { useChangeSave, useSaveStatus } from './schedule.api';
import { saveLabel } from './schedule.format';
import { SignInLink } from './SignInLink';

const BUTTON =
  'rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-50 dark:disabled:opacity-50';
const OFF =
  'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900';
const ON =
  'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200';

export function SaveButton({ occurrenceId, kind }: { occurrenceId: string; kind: ShiurKind }) {
  const { user, isChecking } = useCurrentUser();
  const userId = user?.id ?? null;
  const status = useSaveStatus(userId, occurrenceId);
  const change = useChangeSave(userId, occurrenceId);
  const [choosing, setChoosing] = useState(false);

  if (isChecking) {
    // Saves nothing until we know who this is, so it can't flash "Sign in".
    return (
      <button type="button" disabled className={`${BUTTON} ${OFF}`}>
        Save
      </button>
    );
  }
  if (!user) {
    return (
      <SignInLink className={`${BUTTON} ${OFF}`} title="Sign in to save this shiur">
        Save
      </SignInLink>
    );
  }

  const label = saveLabel(status.data);
  const busy = status.isLoading || change.isPending;
  const set = (scope: SaveScope, saved: boolean) => change.mutate({ scope, saved });
  const error = change.error ? (
    <p role="alert" className="basis-full text-sm text-red-600 dark:text-red-400">
      {messageFor(change.error)}
    </p>
  ) : null;

  if (kind === 'FEATURED') {
    const saved = status.data?.thisDate === true;
    return (
      <>
        <button
          type="button"
          disabled={busy}
          aria-pressed={saved}
          onClick={() => set('ONE_DATE', !saved)}
          className={`${BUTTON} ${saved ? ON : OFF}`}
        >
          {saved ? '✓ Saved' : 'Save'}
        </button>
        {error}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={status.isLoading}
        aria-expanded={choosing}
        onClick={() => setChoosing(!choosing)}
        className={`${BUTTON} ${label === 'Saved' ? ON : OFF}`}
      >
        {label === 'Saved' ? '✓ Saved' : 'Save'} {choosing ? '▴' : '▾'}
      </button>
      {choosing && (
        <div
          role="group"
          aria-label="Save to My Schedule"
          className="flex basis-full flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm dark:bg-slate-900"
        >
          <span className="text-slate-600 dark:text-slate-400">Save to My Schedule:</span>
          <Choice
            on={status.data?.thisDate === true}
            disabled={busy}
            onChange={(on) => set('ONE_DATE', on)}
          >
            This date
          </Choice>
          <Choice
            on={status.data?.everyWeek === true}
            disabled={busy}
            onChange={(on) => set('EVERY_WEEK', on)}
          >
            Every week
          </Choice>
        </div>
      )}
      {error}
    </>
  );
}

/** One of the weekly choices: a button that stays pressed while it's on. */
function Choice({
  on,
  disabled,
  onChange,
  children,
}: {
  on: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`${BUTTON} py-1 ${on ? ON : OFF}`}
    >
      {on ? '✓ ' : ''}
      {children}
    </button>
  );
}
