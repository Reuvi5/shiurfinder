// What the /join address remembers: the invitation's token (?token=), from
// the link in the invitation email (FR-18).

/** /join's search params. routes.tsx checks them with parseJoinSearch. */
export interface JoinSearch {
  token?: string;
}

/** Keeps only a non-empty string token, so a bad link (?token[]=x) shows "not found" instead of crashing. */
export function parseJoinSearch(search: Record<string, unknown>): JoinSearch {
  return { token: typeof search.token === 'string' && search.token ? search.token : undefined };
}

/** This page's own address, for sign-in and sign-up to come back to. */
export function joinPath(token: string): string {
  return `/join?token=${encodeURIComponent(token)}`;
}
