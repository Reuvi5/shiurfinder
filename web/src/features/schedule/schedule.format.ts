// Turns My Schedule's rows into what the page shows and downloads: why each
// one is there ("Saved every week", "Following Beth Aaron"), the days they
// fall on, and one calendar file with all of them (FR-11, FR-12, FR-13).
// No components here, see SchedulePage.tsx.
//
// The calendar file uses the same pieces as the shiur page's own "Apple /
// Outlook" button (shiur-page.format.ts), so one date added from either place
// is the same event, and adding it again updates it instead of doubling it.

import type { SaveStatus, ScheduleItem } from '@shiurfinder/shared';
import { foldLine, icsText, utcStamp } from '../shiur-page/shiur-page.format';

const TIME_ZONE = 'America/New_York';

/** Used for the calendar end time when the publisher gave no length, like the shiur page. */
const DEFAULT_LENGTH_MINUTES = 60;

// ---------------------------------------------------------------- why it's here

/** e.g. ["Saved every week", "Following Beth Aaron"]. Each row has at least one. */
export function reasonsFor(item: ScheduleItem): string[] {
  const reasons: string[] = [];
  if (item.savedEveryWeek) reasons.push('Saved every week');
  if (item.savedThisDate) reasons.push('Saved for this date');
  if (item.followedPublisher) reasons.push(`Following ${item.followedPublisher.name}`);
  return reasons;
}

/**
 * The note a date that isn't on as planned gets, so it stands out (SRS FR-11:
 * "changed or cancelled dates are highlighted"). The same words as the shiur
 * page (ShiurInfo.tsx). null for a date that's on as planned.
 */
export function noticeFor(item: ScheduleItem): { tone: 'red' | 'amber'; text: string } | null {
  const reason = item.reason ? ` ${item.reason}` : '';
  if (item.status === 'CANCELLED') return { tone: 'red', text: `This date is cancelled.${reason}` };
  if (item.status === 'CHANGED') return { tone: 'amber', text: `This date was changed.${reason}` };
  if (item.status === 'REPORTED') {
    return { tone: 'amber', text: 'Reported as not happening, not confirmed yet.' };
  }
  return null;
}

/** The Save button's words: "Saved" once either kind of save is on. */
export function saveLabel(status: SaveStatus | undefined): 'Save' | 'Saved' {
  return status?.thisDate || status?.everyWeek ? 'Saved' : 'Save';
}

// ---------------------------------------------------------------- days

export interface ScheduleDay {
  /** the New York date, e.g. "2026-11-25" */
  day: string;
  /** "Today", "Tomorrow" or e.g. "Wed, Nov 25" */
  label: string;
  items: ScheduleItem[];
}

/**
 * Splits the list into New York days, keeping the server's order (soonest
 * first). A New York day, wherever the user is: otherwise a 10pm shiur shows
 * up under the next day for someone in Israel.
 */
export function groupByDay(items: ScheduleItem[], now: number): ScheduleDay[] {
  const today = dayKey(new Date(now));
  const tomorrow = nextDay(today);
  const days: ScheduleDay[] = [];

  for (const item of items) {
    const date = new Date(item.startsAt);
    const day = dayKey(date);
    let group = days[days.length - 1];
    if (!group || group.day !== day) {
      const label = day === today ? 'Today' : day === tomorrow ? 'Tomorrow' : dayLabel(date);
      group = { day, label, items: [] };
      days.push(group);
    }
    group.items.push(item);
  }
  return days;
}

/** The New York date as "2026-11-25" (en-CA writes dates that way). */
function dayKey(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

/**
 * The calendar day after "2026-11-25". Not "now + 24 hours": the day the
 * clocks change is 23 or 25 hours long, so that can land on the same day or
 * skip one, and "Tomorrow" goes missing.
 */
function nextDay(day: string): string {
  // Noon UTC, so adding a day never crosses into a different date by accident.
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** e.g. "Wed, Nov 25" */
function dayLabel(date: Date): string {
  return date.toLocaleDateString('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

// ---------------------------------------------------------------- one calendar file (FR-13)

/** The dates "Add all" can put in the calendar: everything except cancelled ones. */
export function calendarItems(items: ScheduleItem[]): ScheduleItem[] {
  return items.filter((item) => item.status !== 'CANCELLED');
}

/**
 * One calendar file (.ics) with all of My Schedule, for Apple Calendar,
 * Outlook or Google (FR-13). `siteOrigin` is e.g. "https://shiurfinder.com",
 * for the link back to each shiur.
 *
 * - A shiur saved "every week" is one event that repeats weekly (SRS FR-13),
 *   so it stays in the calendar past these 14 days. Its cancelled dates are
 *   taken out, and a changed date is moved to its new time.
 * - Anything else (one saved date, or a date from someone they follow) is
 *   one event, with the same id the shiur page's button gives it, so adding
 *   it twice updates it instead of doubling it. Cancelled ones are left out.
 */
export function scheduleCalendarFile(items: ScheduleItem[], siteOrigin: string, now: Date): string {
  const series = weeklySeries(items);
  const inSeries = new Set(series.flatMap((dates) => dates.map((item) => item.occurrenceId)));

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ShiurFinder//EN'];
  if (series.length > 0) lines.push(...NEW_YORK_TIME_ZONE);
  for (const dates of series) lines.push(...seriesLines(dates, siteOrigin, now));
  for (const item of calendarItems(items)) {
    if (!inSeries.has(item.occurrenceId)) lines.push(...eventLines(item, siteOrigin, now));
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n');
}

/** The dates of each shiur saved "every week", grouped by shiur, soonest first. */
function weeklySeries(items: ScheduleItem[]): ScheduleItem[][] {
  const byShiur = new Map<string, ScheduleItem[]>();
  for (const item of items) {
    if (!item.savedEveryWeek || item.kind !== 'WEEKLY' || item.daysOfWeek.length === 0) continue;
    byShiur.set(item.shiurId, [...(byShiur.get(item.shiurId) ?? []), item]);
  }
  return [...byShiur.values()];
}

/** One date, as its own event. */
function eventLines(item: ScheduleItem, siteOrigin: string, now: Date): string[] {
  const start = new Date(item.startsAt);
  return [
    'BEGIN:VEVENT',
    `UID:${item.occurrenceId}@shiurfinder`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(endOf(item))}`,
    ...aboutLines(item, siteOrigin),
    'END:VEVENT',
  ];
}

/**
 * A weekly shiur as one repeating event, plus a change for each date that's
 * different. Written in New York time with the time zone named, not UTC:
 * in UTC, an 8pm Monday shiur would repeat on Tuesdays (it's 1am Tuesday in
 * UTC), and would move an hour when the clocks change.
 */
function seriesLines(dates: ScheduleItem[], siteOrigin: string, now: Date): string[] {
  // The usual time: from a date that wasn't changed, if there is one.
  const usual =
    dates.find((item) => item.status !== 'CHANGED' && item.status !== 'CANCELLED') ?? dates[0];
  const time = nyStamp(new Date(usual.startsAt)).slice(9); // "200000" from "20261130T200000"
  /** That date at the usual time: how the calendar names one week of the series. */
  const usualStart = (item: ScheduleItem) =>
    `${nyStamp(new Date(item.startsAt)).slice(0, 9)}${time}`;

  const uid = `UID:${usual.shiurId}-weekly@shiurfinder`;
  const lines = [
    'BEGIN:VEVENT',
    uid,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;TZID=${TIME_ZONE}:${usualStart(dates[0])}`,
    `DURATION:PT${usual.lengthMinutes ?? DEFAULT_LENGTH_MINUTES}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${[...usual.daysOfWeek]
      .sort()
      .map((day) => ICS_DAYS[day])
      .join(',')}`,
  ];
  for (const item of dates) {
    if (item.status === 'CANCELLED') lines.push(`EXDATE;TZID=${TIME_ZONE}:${usualStart(item)}`);
  }
  lines.push(...aboutLines(usual, siteOrigin), 'END:VEVENT');

  // A changed date: the same event, moved to its new time for that week only.
  for (const item of dates) {
    if (item.status !== 'CHANGED') continue;
    lines.push(
      'BEGIN:VEVENT',
      uid,
      `RECURRENCE-ID;TZID=${TIME_ZONE}:${usualStart(item)}`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${utcStamp(new Date(item.startsAt))}`,
      `DTEND:${utcStamp(endOf(item))}`,
      ...aboutLines(item, siteOrigin),
      'END:VEVENT',
    );
  }
  return lines;
}

/** Title, description, place and link: the same for one date or a series. */
function aboutLines(item: ScheduleItem, siteOrigin: string): string[] {
  const page = `${siteOrigin}/shiur/${item.occurrenceId}`;
  const about = [item.maggidShiur?.name, item.reason, page].filter(Boolean).join('\n\n');
  const location = [item.shul?.name, item.room, item.shulAddress].filter(Boolean).join(', ');
  return [
    `SUMMARY:${icsText(item.title)}`,
    `DESCRIPTION:${icsText(about)}`,
    `LOCATION:${icsText(location)}`,
    `URL:${page}`,
  ];
}

function endOf(item: ScheduleItem): Date {
  const length = item.lengthMinutes ?? DEFAULT_LENGTH_MINUTES;
  return new Date(new Date(item.startsAt).getTime() + length * 60_000);
}

/** The calendar format's day names, 0 = Sunday like daysOfWeek. */
const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** A moment as New York wall-clock time, e.g. "20261130T200000" (8pm Nov 30). */
function nyStamp(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}${parts.month}${parts.day}T${parts.hour}${parts.minute}${parts.second}`;
}

/**
 * New York's clock rules, which a calendar needs to read "TZID=America/New_York"
 * (RFC 5545). Since 2007: summer time from the 2nd Sunday of March to the 1st
 * Sunday of November, at 2am.
 */
const NEW_YORK_TIME_ZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TIME_ZONE}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:-0500',
  'TZOFFSETTO:-0400',
  'TZNAME:EDT',
  'DTSTART:20070311T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:-0400',
  'TZOFFSETTO:-0500',
  'TZNAME:EST',
  'DTSTART:20071104T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];
