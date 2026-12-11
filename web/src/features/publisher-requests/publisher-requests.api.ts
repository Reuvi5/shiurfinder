// Asking to become a publisher's call to the server (FR-17).

import type { PublisherRequest, PublisherRequestResult } from '@shiurfinder/shared';
import { post } from '../../core/api';

/** Sends the request. It waits for a moderator; the moderators get an email. */
export function sendPublisherRequest(request: PublisherRequest): Promise<PublisherRequestResult> {
  return post('/publisher-requests', request);
}
