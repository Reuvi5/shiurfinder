// What every call from the website to the server uses: get(), post(), put(), patch() and del() to send a
// request, and messageFor() to turn an error into words for the user.
//
// The calls themselves live in each feature's folder (e.g. features/map/map.api.ts),
// so two people adding calls never edit the same file.

import type { ApiError } from '@shiurfinder/shared';
import { API_URL } from './config';

/** Thrown for any failed request. `code` is the server's error code, e.g. 'SHUL_NOT_FOUND'. */
export class ApiRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/** What the user sees for each error code. Unknown codes fall back to INTERNAL_ERROR. */
const MESSAGES: Record<string, string> = {
  INVALID_REQUEST: 'Something about that search was not valid.',
  SHUL_NOT_FOUND: 'That shul could not be found.',
  SHIUR_NOT_FOUND: 'That shiur could not be found.',
  PUBLISHER_NOT_FOUND: 'That page could not be found.',
  DATE_PASSED: 'That date and time have already passed. Pick a later one.',
  NOT_WEEKLY: 'This shiur happens once, so it can only be saved for its date.',
  // Publishers, teams and moderators (FR-17, FR-18, FR-23).
  TOO_MANY_PENDING:
    'You already have requests waiting for a moderator. Wait for an answer before asking again.',
  REQUEST_NOT_FOUND: 'That request was already answered or no longer exists.',
  TEAM_NOT_FOUND: 'That team could not be found.',
  ALREADY_ON_TEAM: 'That person is already on the team.',
  TOO_MANY_INVITES: 'This team has too many invitations waiting. Cancel some first.',
  INVITE_NOT_FOUND: 'That invitation was already used or cancelled.',
  INVITE_EXPIRED: 'This invitation has expired. Ask for a new one.',
  INVITE_WRONG_EMAIL:
    'This invitation is for a different email. Sign in with the email it was sent to.',
  MEMBER_NOT_FOUND: 'That person is not on the team.',
  CANT_REMOVE_ADMIN: "The team's admin can't be removed. Ask a moderator to change the admin.",
  // Reports (FR-16, features/reports/).
  ALREADY_REPORTED: 'You already reported this date.',
  ALREADY_CANCELLED: 'This date is already cancelled.',
  REPORT_TOO_LATE: 'This date is over, so it can no longer be reported.',
  NOT_SIGNED_IN: 'Sign in to do that.',
  NO_PERMISSION: "You don't have permission to do that.",
  TOO_MANY_REQUESTS: 'Too many requests. Wait a moment and try again.',
  // Login (FR-2): Better Auth's own codes (features/account/).
  INVALID_EMAIL_OR_PASSWORD: 'Wrong email or password.',
  EMAIL_NOT_VERIFIED: 'Verify your email first. We just sent you a new link.',
  INVALID_EMAIL: 'That email address is not valid.',
  PASSWORD_TOO_SHORT: 'Your password needs at least 8 characters.',
  PASSWORD_TOO_LONG: 'That password is too long.',
  TOKEN_EXPIRED: 'That link has expired. Sign in to get a new one.',
  INVALID_TOKEN: "That link didn't work. Sign in to get a new one.",
  RESET_LINK_INVALID: 'That link has expired or was already used. Ask for a new one.',
  // Google sign-in (features/account/account.errors.ts).
  PROVIDER_NOT_FOUND: "Google sign-in isn't available right now. Use your email and password.",
  GOOGLE_NOT_LINKED:
    'That email has an account that isn’t verified yet. Sign in with your password to get a new link, then try Google again.',
  GOOGLE_CANCELLED: 'Google sign-in was cancelled.',
  GOOGLE_FAILED: "Google sign-in didn't work. Try again, or use your email and password.",
  // Database status page (features/db-status/).
  WRONG_ADMIN_KEY: "That admin key isn't right.",
  NO_ADMIN_KEY: "Start is turned off: DB_ADMIN_KEY isn't set on the server.",
  DB_NOT_STOPPED: "The database isn't stopped anymore. Wait for this page to update.",
  AWS_UNAVAILABLE: "AWS didn't answer or refused. Try again in a minute.",
  INTERNAL_ERROR: 'Something went wrong. Try again.',
  NETWORK: 'Something went wrong. Try again.',
};

/** Turns any error into a sentence that's safe to show the user. */
export function messageFor(error: unknown): string {
  const code = error instanceof ApiRequestError ? error.code : 'INTERNAL_ERROR';
  return MESSAGES[code] ?? MESSAGES.INTERNAL_ERROR;
}

/**
 * GET a path on the server and return the JSON.
 * Params that are undefined, null or '' are left out of the URL.
 */
export async function get<T>(path: string, params: Record<string, unknown> = {}): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}?${query}`, { credentials: 'include' });
  } catch {
    // fetch only throws when it can't reach the server at all.
    throw new ApiRequestError('NETWORK', 'Could not reach the server.');
  }

  if (!response.ok) {
    // The server sends { code, message }. If the body isn't JSON, use a generic error.
    const body: Partial<ApiError> = await response.json().catch(() => ({}));
    throw new ApiRequestError(body.code ?? 'INTERNAL_ERROR', body.message ?? 'Request failed');
  }

  return (await response.json()) as T;
}

/**
 * POST JSON to a path on the server and return the JSON reply, or undefined
 * for an empty one (204). Errors work like get().
 */
export function post<T>(path: string, body: unknown = {}): Promise<T> {
  return send<T>('POST', path, body);
}

/** PUT JSON to a path (set something, e.g. save or follow) and return the JSON reply. Errors work like get(). */
export function put<T>(path: string, body?: unknown): Promise<T> {
  return send<T>('PUT', path, body);
}

/** PATCH JSON to a path (change part of something) and return the JSON reply. Errors work like get(). */
export function patch<T>(path: string, body: unknown): Promise<T> {
  return send<T>('PATCH', path, body);
}

/**
 * DELETE a path and return the JSON reply, or undefined for an empty one
 * (204). Errors work like get(). Named `del` because `delete` is a keyword.
 * A body is allowed, for a route that needs to be told which one to remove.
 */
export function del<T = void>(path: string, body?: unknown): Promise<T> {
  return send<T>('DELETE', path, body);
}

/** Sends a request with an optional JSON body, for put(), patch() and del(). */
async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new ApiRequestError('NETWORK', 'Could not reach the server.');
  }

  if (!response.ok) {
    const error: Partial<ApiError> = await response.json().catch(() => ({}));
    throw new ApiRequestError(error.code ?? 'INTERNAL_ERROR', error.message ?? 'Request failed');
  }

  // A 204 (or any empty reply) has no JSON to read.
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
