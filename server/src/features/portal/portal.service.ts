// The logic behind posting a shiur (FR-20).
//
// Checks that everything the form picked really exists and fits together,
// works out the dates, then saves. No SQL in this file.
//
// A maggid shiur, room, topic or language can be picked from the form's lists
// or typed in as new; new ones are added in the same save.
//
// Who may post (NFR-4):
//   - for a shul: someone on its team (FR-18), or a moderator at any approved
//     shul. A shul still waiting for a moderator can post already; its
//     shiurim show once it's approved.
//   - as a maggid shiur: someone on that maggid shiur's team, at any approved
//     shul (FR-19; the team chose not to need the shul's OK). The shiur is
//     saved with both, so it's one pin and shows on both pages. They can
//     pick one of the shul's rooms, but not add one to someone else's shul.
// A new shul comes through "Become a publisher" (FR-17), and a typed-in
// maggid shiur waits for a moderator.

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { NewShiurResult, PortalOptions } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { DEFAULT_DURATION_MINUTES, WEEKLY_WEEKS_AHEAD } from './portal.constants';
import { PortalQueries } from './portal.queries';
import type { NewShiurInput } from './portal.validation';

@Injectable()
export class PortalService {
  constructor(private readonly queries: PortalQueries) {}

  /**
   * The choices for the form's dropdowns: the shuls they can post at (each
   * with its rooms, and whether they can post for the shul itself), and the
   * maggidei shiur they can post as.
   */
  async options(user: SignedInUser): Promise<PortalOptions> {
    const myMaggideiShiur = await this.queries.findMyMaggideiShiur(user.id);
    const [shuls, { rooms, ...lists }] = await Promise.all([
      this.queries.findShulsFor(user.id, user.isModerator || myMaggideiShiur.length > 0),
      this.queries.findOptions(),
    ]);

    return {
      shuls: shuls.map(({ onTeam, ...shul }) => ({
        ...shul,
        asShul: canPostAsShul(user, { onTeam, approved: shul.approved }),
        rooms: rooms
          .filter((room) => room.publisherId === shul.id)
          .map(({ id, name }) => ({ id, name })),
      })),
      myMaggideiShiur,
      ...lists,
    };
  }

  /**
   * Saves a new shiur and its dates. At an approved shul it is on the map as
   * soon as this returns: the map reads the same tables.
   */
  async create(input: NewShiurInput, user: SignedInUser): Promise<NewShiurResult> {
    await this.check(input, user);

    const durationMinutes = input.durationMinutes ?? DEFAULT_DURATION_MINUTES;
    const starts =
      input.kind === 'WEEKLY'
        ? await this.queries.weeklyStarts(input.daysOfWeek, input.startTime, WEEKLY_WEEKS_AHEAD * 7)
        : [await this.queries.featuredStart(input.date, input.startTime)];

    // A featured date already gone, or (rarely) a weekly one with no time left.
    if (starts.length === 0 || starts[0].getTime() <= Date.now()) {
      throw invalid('DATE_PASSED', 'That date and time have already passed.');
    }

    const { shiurId, occurrenceIds } = await this.queries.create(
      {
        shul: input.shul,
        maggidShiur: input.maggidShiur,
        room: input.room,
        topic: input.topic,
        language: input.language,
        fields: {
          kind: input.kind,
          title: input.title,
          description: input.description ?? null,
          audienceId: input.audienceId ?? null,
          // Featured: no days or usual time, its one date is on its Occurrence (schema.prisma).
          daysOfWeek: input.kind === 'WEEKLY' ? input.daysOfWeek : [],
          startTime: input.kind === 'WEEKLY' ? input.startTime : null,
          durationMinutes,
        },
      },
      starts,
      durationMinutes,
    );

    return { shiurId, firstOccurrenceId: occurrenceIds[0], occurrenceCount: occurrenceIds.length };
  }

  /**
   * The user may post at the shul (for the shul, or as their maggid shiur),
   * and everything picked from a list exists, is approved, and fits
   * together. Typed-in names need no check; queries.create adds them.
   */
  private async check(input: NewShiurInput, user: SignedInUser): Promise<void> {
    const shulId = input.shul.id;
    const [[shul], mine] = await Promise.all([
      this.queries.findShulsFor(user.id, true, shulId),
      this.queries.findMyMaggideiShiur(user.id),
    ]);
    const asShul = shul !== undefined && canPostAsShul(user, shul);
    const asMaggid =
      shul?.approved === true &&
      input.maggidShiur !== undefined &&
      'id' in input.maggidShiur &&
      mine.some((rav) => rav.id === (input.maggidShiur as { id: string }).id);

    // Same "not found" for missing, unapproved and someone else's shul (NFR-4),
    // so nobody learns which shuls are waiting for a moderator.
    if (!asShul && !asMaggid) {
      throw new NotFoundException({ code: 'SHUL_NOT_FOUND', message: 'That shul was not found.' });
    }
    // Only the shul's own team adds rooms to it.
    if (!asShul && input.room && 'name' in input.room) {
      throw invalid(
        'INVALID_REQUEST',
        "room: only the shul's team can add a room. Pick one from the list, or leave it empty.",
      );
    }

    const picked = (pick?: { id: string } | { name: string }) =>
      pick && 'id' in pick ? pick.id : null;
    const ravId = picked(input.maggidShiur);
    const roomId = picked(input.room);
    const topicId = picked(input.topic);
    const languageId = picked(input.language);

    const [ravOk, roomOk, topicOk, languageOk, audienceOk] = await Promise.all([
      // Their own maggid shiur may still be waiting for a moderator: the
      // shiur shows, their name once approved.
      ravId ? mine.some((rav) => rav.id === ravId) || this.queries.maggidShiurExists(ravId) : true,
      roomId ? this.queries.roomBelongsTo(roomId, shulId) : true,
      topicId ? this.queries.topicExists(topicId) : true,
      languageId ? this.queries.languageExists(languageId) : true,
      input.audienceId ? this.queries.audienceExists(input.audienceId) : true,
    ]);

    if (!ravOk) throw invalid('INVALID_REQUEST', 'maggidShiur: that maggid shiur was not found.');
    if (!roomOk) throw invalid('INVALID_REQUEST', 'room: that room is not in this shul.');
    if (!topicOk || !languageOk || !audienceOk) {
      throw invalid('INVALID_REQUEST', 'A topic, language or audience was not found.');
    }
  }
}

/** Posting for the shul itself: on its team, or a moderator at an approved shul. */
function canPostAsShul(user: SignedInUser, shul: { onTeam: boolean; approved: boolean }): boolean {
  return shul.onTeam || (user.isModerator && shul.approved);
}

function invalid(code: string, message: string) {
  return new BadRequestException({ code, message });
}
