// Saves, follows and My Schedule's calls to the server (FR-11, FR-12), and the
// hooks the buttons and the page use. Every call needs an account; the server
// answers 401 NOT_SIGNED_IN for a guest, so the hooks don't ask until there's a user.
//
// Each query key starts with the user's id, so after signing out and in as
// someone else, nothing from the last person shows (NFR-5).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FollowingResult,
  FollowStatus,
  MyScheduleResult,
  SaveScope,
  SaveStatus,
} from '@shiurfinder/shared';
import { del, get, put } from '../../core/api';

/** My Schedule re-checks every minute, so a cancellation shows without a reload (design doc). */
const REFRESH_MS = 60_000;

// ------------- calls

export function fetchSaveStatus(occurrenceId: string): Promise<SaveStatus> {
  return get(`/saves/${encodeURIComponent(occurrenceId)}`);
}

/** Saves this date, or every week. Saving twice is fine. Returns how it's saved now. */
export function saveShiur(occurrenceId: string, scope: SaveScope): Promise<SaveStatus> {
  return put(`/saves/${encodeURIComponent(occurrenceId)}`, { scope });
}

/** Removes one kind of save. Returns how it's saved after. */
export function unsaveShiur(occurrenceId: string, scope: SaveScope): Promise<SaveStatus> {
  return del(`/saves/${encodeURIComponent(occurrenceId)}?scope=${scope}`);
}

export function fetchFollowStatus(publisherId: string): Promise<FollowStatus> {
  return get(`/follows/${encodeURIComponent(publisherId)}`);
}

export function followPublisher(publisherId: string): Promise<FollowStatus> {
  return put(`/follows/${encodeURIComponent(publisherId)}`);
}

export function unfollowPublisher(publisherId: string): Promise<FollowStatus> {
  return del(`/follows/${encodeURIComponent(publisherId)}`);
}

/** Everyone the user follows, A to Z (the account page's list). */
export function fetchFollowing(): Promise<FollowingResult> {
  return get('/follows');
}

export function fetchMySchedule(): Promise<MyScheduleResult> {
  return get('/schedule');
}

// ------------- hooks

const keys = {
  saves: (userId: string) => [userId, 'save-status'],
  save: (userId: string, occurrenceId: string) => [userId, 'save-status', occurrenceId],
  follow: (userId: string, publisherId: string) => [userId, 'follow-status', publisherId],
  following: (userId: string) => [userId, 'following'],
  schedule: (userId: string) => [userId, 'my-schedule'],
};

/** How this date is saved. Pass null for a guest, so nothing is asked. */
export function useSaveStatus(userId: string | null, occurrenceId: string) {
  return useQuery({
    queryKey: keys.save(userId ?? '', occurrenceId),
    queryFn: () => fetchSaveStatus(occurrenceId),
    enabled: userId !== null,
  });
}

/**
 * Saves or unsaves. Afterwards every date's save status is asked again,
 * because "every week" changes the other dates of the shiur too, and so
 * does My Schedule.
 */
export function useChangeSave(userId: string | null, occurrenceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scope, saved }: { scope: SaveScope; saved: boolean }) =>
      saved ? saveShiur(occurrenceId, scope) : unsaveShiur(occurrenceId, scope),
    onSuccess: (status) => {
      if (!userId) return;
      queryClient.setQueryData(keys.save(userId, occurrenceId), status);
      void queryClient.invalidateQueries({ queryKey: keys.saves(userId) });
      void queryClient.invalidateQueries({ queryKey: keys.schedule(userId) });
    },
  });
}

/** Whether the user follows this shul or maggid shiur. Pass null for a guest. */
export function useFollowStatus(userId: string | null, publisherId: string) {
  return useQuery({
    queryKey: keys.follow(userId ?? '', publisherId),
    queryFn: () => fetchFollowStatus(publisherId),
    enabled: userId !== null,
  });
}

/** Follows or unfollows; My Schedule and the list of follows are asked again after. */
export function useChangeFollow(userId: string | null, publisherId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean) =>
      follow ? followPublisher(publisherId) : unfollowPublisher(publisherId),
    onSuccess: (status) => {
      if (!userId) return;
      queryClient.setQueryData(keys.follow(userId, publisherId), status);
      void queryClient.invalidateQueries({ queryKey: keys.schedule(userId) });
      void queryClient.invalidateQueries({ queryKey: keys.following(userId) });
    },
  });
}

/** Everyone the user follows, A to Z. Pass null for a guest. */
export function useFollowing(userId: string | null) {
  return useQuery({
    queryKey: keys.following(userId ?? ''),
    queryFn: fetchFollowing,
    enabled: userId !== null,
  });
}

/** The next 14 days of My Schedule. Pass null for a guest. */
export function useMySchedule(userId: string | null) {
  return useQuery({
    queryKey: keys.schedule(userId ?? ''),
    queryFn: fetchMySchedule,
    enabled: userId !== null,
    refetchInterval: REFRESH_MS,
  });
}
