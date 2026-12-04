// My Schedule's words, days and calendar file (FR-11, FR-12, FR-13). Tests run
// in UTC, so a day or time that comes out in UTC instead of New York fails here.

import { describe, expect, it } from 'vitest';
import type { ScheduleItem } from '@shiurfinder/shared';
import {
  calendarItems,
  groupByDay,
  noticeFor,
  reasonsFor,
  saveLabel,
  scheduleCalendarFile,
} from '../schedule.format';

const SITE = 'https://shiurfinder.test';

function item(fields: Partial<ScheduleItem> = {}): ScheduleItem {
  return {
    occurrenceId: 'occ-1',
    shiurId: 'shiur-1',
    kind: 'WEEKLY',
    title: 'Daf Yomi',
    startsAt: '2026-12-01T01:00:00.000Z', // Mon Nov 30, 8:00 PM in New York
    status: 'ON',
    minutesUntilStart: null,
    topic: null,
    language: null,
    flyerUrl: null,
    shul: { id: 'shul-1', name: 'Beth Aaron' },
    maggidShiur: { id: 'rav-1', name: 'Rabbi Cohen' },
    room: 'Main Beis Medrash',
    lat: 40.89,
    lng: -74.02,
    isNew: false,
    savedThisDate: false,
    savedEveryWeek: true,
    followedPublisher: null,
    lengthMinutes: 45,
    daysOfWeek: [1],
    shulAddress: '950 Queen Anne Rd, Teaneck, NJ',
    reason: null,
    ...fields,
  };
}

/** A date saved on its own ("This date"), not every week. */
function oneDate(fields: Partial<ScheduleItem> = {}): ScheduleItem {
  return item({ savedEveryWeek: false, savedThisDate: true, ...fields });
}

/** The lines of a calendar file, with folded lines put back together. */
function unfold(file: string): string[] {
  return file.replace(/\r\n /g, '').split('\r\n');
}

// ---------------------------------------------------------------- why it's here

describe('FR-11 why a date is on My Schedule', () => {
  it('says how it was saved', () => {
    expect(reasonsFor(item())).toEqual(['Saved every week']);
    expect(reasonsFor(item({ savedEveryWeek: false, savedThisDate: true }))).toEqual([
      'Saved for this date',
    ]);
  });

  it('names the shul or maggid shiur that put it there (FR-12)', () => {
    const followed = item({
      savedEveryWeek: false,
      followedPublisher: { id: 'shul-1', name: 'Beth Aaron' },
    });
    expect(reasonsFor(followed)).toEqual(['Following Beth Aaron']);
  });

  it('lists every reason when there is more than one', () => {
    const all = item({
      savedThisDate: true,
      followedPublisher: { id: 'rav-1', name: 'Rabbi Cohen' },
    });
    expect(reasonsFor(all)).toEqual([
      'Saved every week',
      'Saved for this date',
      'Following Rabbi Cohen',
    ]);
  });
});

describe('FR-11 changed and cancelled dates are highlighted', () => {
  it('marks a cancelled date red, with why', () => {
    expect(noticeFor(item({ status: 'CANCELLED', reason: 'Rabbi is away.' }))).toEqual({
      tone: 'red',
      text: 'This date is cancelled. Rabbi is away.',
    });
  });

  it('marks a changed date amber, with why', () => {
    expect(noticeFor(item({ status: 'CHANGED', reason: 'Moved to 9 PM.' }))).toEqual({
      tone: 'amber',
      text: 'This date was changed. Moved to 9 PM.',
    });
  });

  it('still marks it when the publisher gave no reason', () => {
    expect(noticeFor(item({ status: 'CANCELLED' }))?.text).toBe('This date is cancelled.');
    expect(noticeFor(item({ status: 'CHANGED' }))?.text).toBe('This date was changed.');
  });

  it('marks a reported date amber, as not confirmed', () => {
    expect(noticeFor(item({ status: 'REPORTED' }))).toEqual({
      tone: 'amber',
      text: 'Reported as not happening, not confirmed yet.',
    });
  });

  it('leaves a date that is on as planned alone', () => {
    expect(noticeFor(item({ status: 'ON' }))).toBeNull();
  });
});

describe('FR-11 the Save button', () => {
  it('says "Saved" when either kind of save is on', () => {
    expect(saveLabel({ thisDate: true, everyWeek: false })).toBe('Saved');
    expect(saveLabel({ thisDate: false, everyWeek: true })).toBe('Saved');
  });

  it('says "Save" when nothing is saved, or before the status has loaded', () => {
    expect(saveLabel({ thisDate: false, everyWeek: false })).toBe('Save');
    expect(saveLabel(undefined)).toBe('Save');
  });
});

// ---------------------------------------------------------------- days

describe('FR-11 My Schedule by day', () => {
  // Mon Nov 30, 2026, 9:00 AM in New York.
  const NOW = Date.parse('2026-11-30T14:00:00Z');

  it('puts a 10pm shiur on its New York day, not the next UTC day', () => {
    // 10 PM Mon in New York is 3 AM Tue in UTC.
    const [day] = groupByDay([item({ startsAt: '2026-12-01T03:00:00Z' })], NOW);
    expect(day.label).toBe('Today');
    expect(day.day).toBe('2026-11-30');
  });

  it('labels today and tomorrow, then the date', () => {
    const days = groupByDay(
      [
        item({ occurrenceId: 'a', startsAt: '2026-11-30T23:00:00Z' }),
        item({ occurrenceId: 'b', startsAt: '2026-12-01T23:00:00Z' }),
        item({ occurrenceId: 'c', startsAt: '2026-12-02T23:00:00Z' }),
      ],
      NOW,
    );
    expect(days.map((day) => day.label)).toEqual(['Today', 'Tomorrow', 'Wed, Dec 2']);
  });

  it('keeps dates of the same day together, in the order given', () => {
    const days = groupByDay(
      [
        item({ occurrenceId: 'morning', startsAt: '2026-12-02T12:00:00Z' }),
        item({ occurrenceId: 'evening', startsAt: '2026-12-03T01:00:00Z' }),
      ],
      NOW,
    );
    expect(days).toHaveLength(1);
    expect(days[0].items.map((row) => row.occurrenceId)).toEqual(['morning', 'evening']);
  });

  it('says "Tomorrow" on the day the clocks go back (a 25-hour day)', () => {
    // 12:30 AM Sun Nov 1, 2026 in New York. 24 hours later it's still Sunday.
    const justAfterMidnight = Date.parse('2026-11-01T04:30:00Z');
    const days = groupByDay(
      [
        item({ occurrenceId: 'sun', startsAt: '2026-11-02T00:00:00Z' }), // 7 PM Sun
        item({ occurrenceId: 'mon', startsAt: '2026-11-03T00:00:00Z' }), // 7 PM Mon
      ],
      justAfterMidnight,
    );
    expect(days.map((day) => day.label)).toEqual(['Today', 'Tomorrow']);
  });

  it('says "Tomorrow" on the day the clocks go forward (a 23-hour day)', () => {
    // 11:30 PM Sat Mar 7, 2026 in New York. 24 hours later it's already Monday.
    const lateSaturday = Date.parse('2026-03-08T04:30:00Z');
    const days = groupByDay(
      [item({ startsAt: '2026-03-08T23:00:00Z' })], // 7 PM Sun Mar 8
      lateSaturday,
    );
    expect(days[0].label).toBe('Tomorrow');
  });

  it('says "Tomorrow" across the end of a month and a year', () => {
    const lateDec31 = Date.parse('2027-01-01T03:00:00Z'); // 10 PM Dec 31 in New York
    const [day] = groupByDay([item({ startsAt: '2027-01-01T20:00:00Z' })], lateDec31);
    expect(day.label).toBe('Tomorrow');
  });

  it('is empty for an empty schedule', () => {
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

// ---------------------------------------------------------------- one calendar file

describe('FR-13 adding all of My Schedule to a calendar: single dates', () => {
  const NOW = new Date('2026-11-30T14:00:00Z');

  it('has one event per date, in a single calendar', () => {
    const lines = unfold(
      scheduleCalendarFile(
        [oneDate({ occurrenceId: 'a' }), oneDate({ occurrenceId: 'b' })],
        SITE,
        NOW,
      ),
    );
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.at(-1)).toBe('END:VCALENDAR');
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(2);
    expect(lines.filter((line) => line.startsWith('UID:'))).toEqual([
      'UID:a@shiurfinder',
      'UID:b@shiurfinder',
    ]);
  });

  it('leaves out cancelled dates', () => {
    const items = [
      oneDate({ occurrenceId: 'on' }),
      oneDate({ occurrenceId: 'off', status: 'CANCELLED' }),
      oneDate({ occurrenceId: 'changed', status: 'CHANGED' }),
    ];
    expect(calendarItems(items).map((row) => row.occurrenceId)).toEqual(['on', 'changed']);
    expect(scheduleCalendarFile(items, SITE, NOW)).not.toContain('UID:off@');
  });

  it('writes the time in UTC, so 8 PM New York is 01:00Z the next day', () => {
    const lines = unfold(scheduleCalendarFile([oneDate()], SITE, NOW));
    expect(lines).toContain('DTSTART:20261201T010000Z');
    expect(lines).toContain('DTEND:20261201T014500Z');
  });

  it('lasts an hour when the publisher gave no length', () => {
    const lines = unfold(scheduleCalendarFile([oneDate({ lengthMinutes: null })], SITE, NOW));
    expect(lines).toContain('DTEND:20261201T020000Z');
  });

  it("doesn't repeat a weekly shiur that's only there because it's followed", () => {
    const followed = item({
      savedEveryWeek: false,
      followedPublisher: { id: 'shul-1', name: 'Beth Aaron' },
    });
    const file = scheduleCalendarFile([followed], SITE, NOW);
    expect(file).not.toContain('RRULE');
    expect(file).not.toContain('VTIMEZONE');
    expect(unfold(file)).toContain('UID:occ-1@shiurfinder');
  });

  it('puts in the place, the maggid shiur, why it changed, and a link back', () => {
    const lines = unfold(scheduleCalendarFile([oneDate({ reason: 'Moved upstairs' })], SITE, NOW));
    expect(lines).toContain(
      'LOCATION:Beth Aaron\\, Main Beis Medrash\\, 950 Queen Anne Rd\\, Teaneck\\, NJ',
    );
    expect(lines).toContain(`DESCRIPTION:Rabbi Cohen\\n\\nMoved upstairs\\n\\n${SITE}/shiur/occ-1`);
    expect(lines).toContain(`URL:${SITE}/shiur/occ-1`);
  });

  it('leaves out what is missing, instead of writing "null"', () => {
    const bare = oneDate({ shul: null, maggidShiur: null, room: null, shulAddress: null });
    const file = scheduleCalendarFile([bare], SITE, NOW);
    expect(file).not.toContain('null');
    expect(unfold(file)).toContain('LOCATION:');
  });

  it('keeps every line at most 75 characters', () => {
    const long = oneDate({ title: 'A very long title '.repeat(10) });
    for (const line of scheduleCalendarFile([long], SITE, NOW).split('\r\n')) {
      expect(line.length).toBeLessThanOrEqual(75);
    }
  });

  it('is an empty calendar, not an error, with nothing to add', () => {
    expect(scheduleCalendarFile([], SITE, NOW)).toBe(
      'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ShiurFinder//EN\r\nEND:VCALENDAR',
    );
  });
});

describe('FR-13 adding all of My Schedule to a calendar: "every week" repeats weekly', () => {
  const NOW = new Date('2026-11-30T14:00:00Z');
  /** Mon 8 PM in New York, on Nov 30 and Dec 7. */
  const MON_NOV_30 = '2026-12-01T01:00:00Z';
  const MON_DEC_7 = '2026-12-08T01:00:00Z';
  const weeks = [
    item({ occurrenceId: 'nov30', startsAt: MON_NOV_30 }),
    item({ occurrenceId: 'dec7', startsAt: MON_DEC_7 }),
  ];

  it('is one event that repeats, not one per date', () => {
    const lines = unfold(scheduleCalendarFile(weeks, SITE, NOW));
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(lines).toContain('UID:shiur-1-weekly@shiurfinder');
    expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO');
    expect(lines).toContain('DURATION:PT45M');
  });

  it('is in New York time, so it repeats on Monday, not Tuesday (UTC)', () => {
    const lines = unfold(scheduleCalendarFile(weeks, SITE, NOW));
    expect(lines).toContain('DTSTART;TZID=America/New_York:20261130T200000');
    expect(lines).toContain('BEGIN:VTIMEZONE');
    expect(lines).toContain('TZID:America/New_York');
  });

  it('stays at 8 PM after the clocks change', () => {
    // Mon Mar 9, 2026 is the day after summer time starts: 8 PM is 00:00Z, not 01:00Z.
    const summer = item({ startsAt: '2026-03-10T00:00:00Z' });
    expect(unfold(scheduleCalendarFile([summer], SITE, NOW))).toContain(
      'DTSTART;TZID=America/New_York:20260309T200000',
    );
  });

  it('lists every day it repeats on, in week order', () => {
    const lines = unfold(scheduleCalendarFile([item({ daysOfWeek: [3, 1] })], SITE, NOW));
    expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE');
  });

  it('takes a cancelled week out of the series', () => {
    const lines = unfold(
      scheduleCalendarFile([weeks[0], { ...weeks[1], status: 'CANCELLED' }], SITE, NOW),
    );
    expect(lines).toContain('EXDATE;TZID=America/New_York:20261207T200000');
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1);
  });

  it('moves a changed week to its new time, and keeps the usual time for the rest', () => {
    // Nov 30 was moved to 9 PM, so the usual 8 PM comes from Dec 7.
    const moved = { ...weeks[0], status: 'CHANGED' as const, startsAt: '2026-12-01T02:00:00Z' };
    const lines = unfold(scheduleCalendarFile([moved, weeks[1]], SITE, NOW));
    expect(lines).toContain('DTSTART;TZID=America/New_York:20261130T200000');
    expect(lines).toContain('RECURRENCE-ID;TZID=America/New_York:20261130T200000');
    expect(lines).toContain('DTSTART:20261201T020000Z');
    expect(lines.filter((line) => line === 'UID:shiur-1-weekly@shiurfinder')).toHaveLength(2);
  });

  it('adds single dates of other shiurim beside the series', () => {
    const other = oneDate({ occurrenceId: 'other', shiurId: 'shiur-2', kind: 'FEATURED' });
    const lines = unfold(scheduleCalendarFile([...weeks, other], SITE, NOW));
    expect(lines.filter((line) => line.startsWith('UID:'))).toEqual([
      'UID:shiur-1-weekly@shiurfinder',
      'UID:other@shiurfinder',
    ]);
  });
});
