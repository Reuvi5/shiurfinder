// /schedule: My Schedule (FR-11). The next 14 days of shiurim the user saved,
// and of the shuls and maggidei shiur they follow (FR-12), by New York day.
// Each row says why it's there, cancelled dates stand out, and "Add all"
// puts them in Google Calendar or Apple / Outlook in one file (FR-13).
//
// A guest is sent to sign in, and comes back here after. Refreshes every
// minute (schedule.api.ts), so a cancellation shows without a reload.

import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import type { ScheduleItem } from '@shiurfinder/shared';
import { ShiurRow } from '../../components/ShiurRow';
import { messageFor } from '../../core/api';
import { useCurrentUser } from '../../core/auth';
import { useMySchedule } from './schedule.api';
import {
  calendarItems,
  groupByDay,
  noticeFor,
  reasonsFor,
  scheduleCalendarFile,
} from './schedule.format';

export function SchedulePage() {
  const { user, isChecking } = useCurrentUser();
  const navigate = useNavigate();
  const schedule = useMySchedule(user?.id ?? null);

  // A guest: sign in first, then come back here.
  useEffect(() => {
    if (!isChecking && !user) {
      void navigate({ to: '/sign-in', search: { redirect: '/schedule' }, replace: true });
    }
  }, [isChecking, user, navigate]);

  const items = schedule.data?.items ?? [];
  const toCalendar = calendarItems(items);
  /** True once "Add all to Google Calendar" was pressed: shows what to do in Google's tab. */
  const [sentToGoogle, setSentToGoogle] = useState(false);

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <div>
        <Link to="/" className="text-sm font-medium text-sky-700 underline dark:text-sky-400">
          ← Back to the map
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">My Schedule</h1>
            <p className="text-sm text-slate-500">
              The next {schedule.data?.days ?? 14} days: shiurim you saved, and shiurim from shuls
              and maggidei shiur you follow.
            </p>
          </div>
          {toCalendar.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  sendToGoogle(items);
                  setSentToGoogle(true);
                }}
                title="Downloads one calendar file and opens Google Calendar's Import page. Shiurim saved every week repeat weekly; cancelled dates are left out."
                className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
              >
                Add all to Google Calendar
              </button>
              <button
                type="button"
                onClick={() => downloadSchedule(items)}
                title="One calendar file for Apple Calendar or Outlook. Shiurim saved every week repeat weekly; cancelled dates are left out."
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                Add all to Apple / Outlook
              </button>
            </div>
          )}
        </div>
        {sentToGoogle && (
          <p className="mt-3 rounded-lg bg-sky-50 p-3 text-sm text-sky-800 dark:bg-sky-950 dark:text-sky-200">
            Google Calendar opened in a new tab. Under <strong>Import</strong>, choose{' '}
            <strong>My Schedule.ics</strong> from your Downloads, pick a calendar, and press Import.
          </p>
        )}
      </div>

      {(isChecking || schedule.isLoading) && <p className="text-slate-500">Loading…</p>}
      {schedule.error && !schedule.data && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {messageFor(schedule.error)}
        </p>
      )}

      {schedule.data && items.length === 0 && <Empty />}

      {groupByDay(items, Date.now()).map(({ day, label, items: rows }) => (
        <section key={day}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </h2>
          <div className="space-y-2">
            {rows.map((item) => (
              <Row key={item.occurrenceId} item={item} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}

/** How a highlighted row looks: red for cancelled, amber for changed or reported. */
const HIGHLIGHT = {
  red: {
    row: 'bg-red-50 ring-2 ring-red-300 dark:bg-red-950/40 dark:ring-red-800',
    text: 'text-red-700 dark:text-red-300',
  },
  amber: {
    row: 'bg-amber-50 ring-2 ring-amber-300 dark:bg-amber-950/40 dark:ring-amber-800',
    text: 'text-amber-900 dark:text-amber-200',
  },
} as const;

/**
 * A list row plus why it's there. A changed or cancelled date gets an
 * outline and a note saying so (SRS FR-11), so it isn't missed.
 */
function Row({ item }: { item: ScheduleItem }) {
  const notice = noticeFor(item);
  return (
    <div className={`rounded-lg ${notice ? HIGHLIGHT[notice.tone].row : ''}`}>
      <ShiurRow item={item} />
      <p className="flex flex-wrap gap-1.5 px-3 py-1.5 text-xs">
        {notice && (
          <span className={`w-full font-medium ${HIGHLIGHT[notice.tone].text}`}>{notice.text}</span>
        )}
        {reasonsFor(item).map((reason) => (
          <span
            key={reason}
            className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          >
            {reason}
          </span>
        ))}
      </p>
    </div>
  );
}

function Empty() {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Nothing here yet. Save a shiur, or follow a shul or maggid shiur, and it shows up here.
      </p>
      <Link
        to="/"
        className="mt-2 inline-block text-sm font-medium text-sky-700 underline dark:text-sky-400"
      >
        Find shiurim on the map
      </Link>
    </div>
  );
}

/**
 * Saves My Schedule as one .ics file (FR-13). Made in the browser, so no
 * server call, like the shiur page's own calendar button.
 */
function downloadSchedule(items: ScheduleItem[]) {
  const text = scheduleCalendarFile(items, window.location.origin, new Date());
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'My Schedule.ics';
  link.click();
  URL.revokeObjectURL(url);
}

/** Google Calendar's "Import & export" settings page, where a .ics file is added. */
const GOOGLE_IMPORT_URL = 'https://calendar.google.com/calendar/r/settings/export';

/**
 * Google has no link that adds many events at once, so this downloads the
 * same file and opens Google's Import page for the user to choose it. Opened
 * right in the click, or the browser blocks the new tab as a popup.
 */
function sendToGoogle(items: ScheduleItem[]) {
  downloadSchedule(items);
  window.open(GOOGLE_IMPORT_URL, '_blank', 'noopener');
}
