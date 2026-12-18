// Types for asking to become a publisher (FR-17): a shul, or a maggid shiur
// for themselves. The request waits until a moderator approves it (FR-23,
// shared/moderation.ts), then the person who asked gets an email.

/** POST /publisher-requests body for a shul. lat/lng come from the address search, so it gets a pin. */
export interface ShulRequest {
  type: 'SHUL';
  name: string;
  /** one line, e.g. "950 Queen Anne Rd, Teaneck, NJ 07666" */
  address: string;
  lat: number;
  lng: number;
  /** how a moderator can check it's real: a phone number, the shul's email or website */
  contact: string;
}

/** POST /publisher-requests body for a maggid shiur asking for themselves. */
export interface MaggidShiurRequest {
  type: 'MAGGID_SHIUR';
  /** as it should show, e.g. "Rabbi Dovid Cohen" */
  name: string;
  bio?: string;
  contact: string;
}

export type PublisherRequest = ShulRequest | MaggidShiurRequest;

/** POST /publisher-requests response. */
export interface PublisherRequestResult {
  publisherId: string;
}
