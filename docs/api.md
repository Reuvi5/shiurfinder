# API

Every route the server answers, its error codes, and the outside services the
app uses. The exact shapes of each request and reply are the types in
`shared/` (named below), so this file doesn't repeat them.

For how the code behind each route is laid out, see
[architecture.md](architecture.md).

## Routes

The server runs on http://localhost:3000. "Sign-in" says whether the route
needs an account (`@UseGuards(SignedInGuard)`, see `server/src/core/auth/`).

| Route | What it does | Sign-in | Input | Reply (in `shared/`) | Errors |
| --- | --- | --- | --- | --- | --- |
| `GET /health` | Is the server up, can it reach the database | No | none | `{ status, db, postgis }` | none (`db: "down"` instead) |
| `GET /push/key` | The key a browser needs to subscribe to notifications (FR-15). `publicKey` is null when Web Push isn't set up, and the website then doesn't offer it | No | none | `PushKey` (push.ts) | none |
| `PUT /push/subscriptions` | Remember this browser, so alerts reach it as notifications instead of emails. Sending it twice is fine | Yes | body: `NewPushSubscription` (push.ts) | 204 | `NOT_SIGNED_IN`, `INVALID_REQUEST` |
| `DELETE /push/subscriptions` | Forget this browser. Only your own: the endpoint is matched against your rows | Yes | body: `{ endpoint }` | 204 | `NOT_SIGNED_IN`, `INVALID_REQUEST` |
| `POST /sns/events` | Where Amazon posts what we published: subscription confirmations and shiur events (FR-15). Not for the website. No sign-in, because Amazon can't sign in: Amazon's signature is checked instead, and a message without a real one is refused. Amazon sends `text/plain`, parsed for this path in `app.setup.ts` | No | body: Amazon's message | `{ ok: true }` | `NOT_FROM_SNS` |
| `GET /db-status` | Can the server query the database, and what AWS says about it (`available`, `stopped`, `starting`, ...). Never calls AWS for a local database | No | none | `DbStatus` (db-status.ts) | none (`problem` says why AWS couldn't be asked) |
| `POST /db-status/start` | Start the AWS database if it's stopped. No sign-in, since accounts are in the database: it needs `DB_ADMIN_KEY` instead. 5 wrong keys locks it for 15 minutes | No | body: `StartDatabase` (db-status.ts) | `DbStatus` (db-status.ts) | `INVALID_REQUEST`, `NO_ADMIN_KEY`, `WRONG_ADMIN_KEY`, `TOO_MANY_REQUESTS`, `DB_NOT_STOPPED`, `AWS_UNAVAILABLE` |
| `GET /map/search` | Pins and the Weekly and Featured lists (FR-5, FR-8) | No | `lat`, `lng` (required); `radiusMiles` (up to 100), `q`, `topic`, `language`, `audience`, `dayOfWeek` (0 = Sunday), `afterTime`, `beforeTime` (`"19:30"`) | `MapSearchResult` (map.ts) | `INVALID_REQUEST` |
| `GET /map/filters` | The choices the Filters panel offers | No | none | `FilterOptions` (map.ts) | none |
| `GET /map/shul/:id/today` | The card that opens when a pin is clicked | No | `lat`, `lng` (optional, for distance) | `ShulTodayResult` (map.ts) | `SHUL_NOT_FOUND`, `INVALID_REQUEST` |
| `GET /shiur-page/:occurrenceId` | One date of a shiur (FR-9) | No | `lat`, `lng` (optional, for distance) | `ShiurDetails` (shiur-page.ts) | `SHIUR_NOT_FOUND`, `INVALID_REQUEST` |
| `GET /publishers/:id` | A shul's or maggid shiur's page (FR-10). Check `type` in the reply | No | none | `PublisherPageResult` (publishers.ts) | `PUBLISHER_NOT_FOUND` |
| `GET /portal/options` | What the "Post a shiur" form's lists offer: the shuls they can post at (`asShul` says if they can post for the shul itself) and `myMaggideiShiur`, the maggidei shiur they can post as (FR-19, FR-20) | Yes | none | `PortalOptions` (portal.ts) | `NOT_SIGNED_IN` |
| `POST /portal/shiurim` | Post a weekly or featured shiur: for one of the user's shuls, or as their maggid shiur (`maggidShiur: { id }`) at any approved shul (FR-19, FR-20) | Yes | body: `NewShiur` (portal.ts) | `NewShiurResult` (portal.ts) | `NOT_SIGNED_IN`, `INVALID_REQUEST`, `SHUL_NOT_FOUND` (also someone else's shul), `DATE_PASSED` |
| `POST /publisher-requests` | Ask to add a shul, or yourself as a maggid shiur. Saved unapproved with you as admin; emails the moderators (FR-17) | Yes | body: `PublisherRequest` (publisher-requests.ts) | `PublisherRequestResult` | `NOT_SIGNED_IN`, `INVALID_REQUEST`, `TOO_MANY_PENDING` |
| `GET /team/mine` | The publishers I'm on the team of, with my role and whether each is approved (FR-18) | Yes | none | `MyPublisher[]` (team.ts) | `NOT_SIGNED_IN` |
| `GET /team/:publisherId` | Who is on the team; the admin (or a moderator) also sees open invitations | Yes | none | `Team` (team.ts) | `NOT_SIGNED_IN`, `TEAM_NOT_FOUND` (also when not on it) |
| `POST /team/:publisherId/invites` | Email an invitation to join as a delegate. Again to the same email sends a new link. Admin or moderator | Yes | body: `NewInvite` (team.ts) | nothing (204) | `NOT_SIGNED_IN`, `TEAM_NOT_FOUND`, `NO_PERMISSION`, `INVALID_REQUEST`, `ALREADY_ON_TEAM`, `TOO_MANY_INVITES` |
| `DELETE /team/:publisherId/invites/:inviteId` | Cancel an invitation. Admin or moderator | Yes | none | nothing (204) | `NOT_SIGNED_IN`, `TEAM_NOT_FOUND`, `NO_PERMISSION`, `INVITE_NOT_FOUND` |
| `DELETE /team/:publisherId/members/:userId` | Remove a delegate (admin or moderator), or leave (your own id) | Yes | none | nothing (204) | `NOT_SIGNED_IN`, `TEAM_NOT_FOUND`, `NO_PERMISSION`, `MEMBER_NOT_FOUND`, `CANT_REMOVE_ADMIN` |
| `GET /team/invites/:token` | What an invitation is for, for the `/join` page | No | none | `InviteInfo` (team.ts) | `INVITE_NOT_FOUND` |
| `POST /team/invites/:token/accept` | Join the team as a delegate. Only the account with the invited email | Yes | none | `JoinedTeam` (team.ts) | `NOT_SIGNED_IN`, `INVITE_NOT_FOUND`, `INVITE_EXPIRED`, `INVITE_WRONG_EMAIL` |
| `GET /moderation/requests` | Publishers waiting for approval, oldest first (FR-23). Moderators only | Yes | none | `PendingPublisher[]` (moderation.ts) | `NOT_SIGNED_IN`, `NO_PERMISSION` |
| `POST /moderation/requests/:id/approve` | Approve it: it shows right away; its admins get an email (FR-17) | Yes | none | nothing (204) | `NOT_SIGNED_IN`, `NO_PERMISSION`, `REQUEST_NOT_FOUND` |
| `POST /moderation/requests/:id/reject` | Remove the request and what was posted for it; its admins get an email with the reason (FR-17) | Yes | body: `Rejection` (moderation.ts) | nothing (204) | `NOT_SIGNED_IN`, `NO_PERMISSION`, `INVALID_REQUEST`, `REQUEST_NOT_FOUND` |
| `GET /schedule` | My Schedule: the next 14 days of saved dates and followed publishers' shiurim, soonest first (FR-11, FR-12) | Yes | none | `MyScheduleResult` (schedule.ts) | `NOT_SIGNED_IN` |
| `GET /saves/:occurrenceId` | Is this date saved, and how ("this date", "every week") | Yes | none | `SaveStatus` (schedule.ts) | `NOT_SIGNED_IN` |
| `PUT /saves/:occurrenceId` | Save this date or every week (FR-11). Saving twice is fine | Yes | body: `SaveRequest` (schedule.ts) | `SaveStatus` (schedule.ts) | `NOT_SIGNED_IN`, `INVALID_REQUEST`, `SHIUR_NOT_FOUND`, `NOT_WEEKLY` |
| `DELETE /saves/:occurrenceId` | Remove that save | Yes | `scope` (`ONE_DATE` or `EVERY_WEEK`) | `SaveStatus` (schedule.ts) | `NOT_SIGNED_IN`, `INVALID_REQUEST` |
| `GET /follows` | Everyone the user follows, A to Z, for the account page (FR-12). Unapproved ones are left out | Yes | none | `FollowingResult` (schedule.ts) | `NOT_SIGNED_IN` |
| `GET /follows/:publisherId` | Is the user following this shul or maggid shiur | Yes | none | `FollowStatus` (schedule.ts) | `NOT_SIGNED_IN` |
| `PUT /follows/:publisherId` | Follow (FR-12). Following twice is fine | Yes | none | `FollowStatus` (schedule.ts) | `NOT_SIGNED_IN`, `PUBLISHER_NOT_FOUND` |
| `DELETE /follows/:publisherId` | Unfollow (FR-12) | Yes | none | `FollowStatus` (schedule.ts) | `NOT_SIGNED_IN` |
| `GET /account` | The signed-in user's settings, and every topic they can pick (FR-4) | Yes | none | `AccountSettings` (account.ts) | `NOT_SIGNED_IN` |
| `PATCH /account` | Change some settings; anything left out stays. Returns all of them (FR-4) | Yes | body: `AccountChanges` (account.ts) | `AccountSettings` (account.ts) | `NOT_SIGNED_IN`, `INVALID_REQUEST` (also for a topic that doesn't exist) |
| `DELETE /account` | Delete the account and all its personal data; signs them out (FR-4) | Yes | none | nothing (204) | `NOT_SIGNED_IN` |
| `GET /reports/:occurrenceId` | A date's open (unverified) reports, newest first. Never says who sent them (FR-16) | No | none | `ShiurReports` (reports.ts) | `SHIUR_NOT_FOUND` |
| `POST /reports/:occurrenceId` | Report that a date isn't happening; marks it `REPORTED` unless the publisher changed it. Returns the open reports (FR-16) | Yes | body: `NewReport` (reports.ts) | `ShiurReports` (reports.ts) | `NOT_SIGNED_IN`, `INVALID_REQUEST`, `SHIUR_NOT_FOUND`, `ALREADY_CANCELLED`, `REPORT_TOO_LATE`, `ALREADY_REPORTED` |
| `/auth/...` | Sign up, sign in, sign out, who is signed in, the email link, password reset (FR-2). Answered by Better Auth, not our code. Signing in needs a verified email | No | see [Better Auth's list](https://www.better-auth.com/docs/concepts/api) | Better Auth's own | Better Auth's own, e.g. `EMAIL_NOT_VERIFIED`, `INVALID_EMAIL_OR_PASSWORD` (their wording is in `web/src/core/api.ts` too) |

Who may change what is checked in each service, not by the route (NFR-4): a
shul's team posts for it, a maggid shiur's team posts as them at any approved shul, its admin manages the team, and only moderators
answer publisher requests.

An unapproved shul, maggid shiur or shiur answers the same "not found" as a
missing one, so nobody can tell it exists before a moderator approves it (NFR-4).

Saves, follows and My Schedule only ever read or change the signed-in user's
own, taken from the login cookie, never from the request (NFR-5).

## Errors

Every error is `{ code, message }` (`ApiError` in `shared/common.ts`). The
website shows its own wording for each `code` (`web/src/core/api.ts`); `message`
is for developers.

| Code | Status | When |
| --- | --- | --- |
| `INVALID_REQUEST` | 400 | The input broke a rule (`message` names the field), or a picked id doesn't exist or doesn't fit (a room from another shul) |
| `DATE_PASSED` | 400 | A featured shiur's date and time are already over |
| `NOT_WEEKLY` | 400 | "Every week" was picked for a one-time (featured) shiur |
| `TOO_MANY_PENDING` | 400 | Asking to add a publisher with 3 requests already waiting |
| `TOO_MANY_INVITES` | 400 | A team with 20 invitations already waiting |
| `INVITE_EXPIRED` | 400 | Accepting an invitation more than 7 days old |
| `CANT_REMOVE_ADMIN` | 400 | Removing a team's admin (a moderator's job, FR-23) |
| `ALREADY_CANCELLED` | 400 | Reporting a date that is already cancelled |
| `REPORT_TOO_LATE` | 400 | Reporting a date that is over (its end time, or start plus its length, 60 minutes if none) |
| `BAD_REQUEST` | 400 | Any other 400 thrown without a code |
| `NOT_SIGNED_IN` | 401 | The route needs an account and there isn't one |
| `NO_PERMISSION` | 403 | Signed in, but not allowed: not a moderator, or a delegate changing the team |
| `INVITE_WRONG_EMAIL` | 403 | Accepting an invitation that was sent to a different email |
| `SHUL_NOT_FOUND` | 404 | No such shul, or not approved |
| `SHIUR_NOT_FOUND` | 404 | No such shiur date, or not approved |
| `ALREADY_REPORTED` | 409 | This user already has an open report on this date |
| `PUBLISHER_NOT_FOUND` | 404 | No such shul or maggid shiur, or not approved |
| `TEAM_NOT_FOUND` | 404 | No such publisher, or the user isn't on its team |
| `INVITE_NOT_FOUND` | 404 | An invitation link that's made up, used or cancelled |
| `MEMBER_NOT_FOUND` | 404 | Removing someone who isn't on the team |
| `REQUEST_NOT_FOUND` | 404 | Approving or rejecting a request that's gone or already answered |
| `ALREADY_ON_TEAM` | 409 | Inviting someone already on the team |
| `NOT_FOUND` | 404 | Any other 404, e.g. a route that doesn't exist |
| `TOO_MANY_REQUESTS` | 429 | Too many requests (nothing sends it yet) |
| `INTERNAL_ERROR` | 500 | A bug on our side. Logged with its stack trace |

To add one, throw a Nest exception with a `code`, e.g.
`new NotFoundException({ code: 'SHUL_NOT_FOUND', message })`, and add its
wording to `web/src/core/api.ts`.

## Outside services

| Service | Used for | Setting in `.env` | Without it |
| --- | --- | --- | --- |
| Google Maps JavaScript API | The map and its pins | `VITE_GOOGLE_MAPS_BROWSER_KEY`, `VITE_GOOGLE_MAPS_MAP_ID` | The map is grey; search and lists still work. A made-up Map ID loads the map with no pins |
| Google Places API | The address search on the map and for a new shul at `/become-publisher` | `VITE_GOOGLE_MAPS_BROWSER_KEY` | No address suggestions, so no new shuls |
| Google Geocoding API | Nothing yet | `GOOGLE_MAPS_SERVER_KEY` | Nothing breaks |
| Google Maps directions link | The Directions buttons | none (a plain link) | Only that button |
| Google Calendar link and .ics file | Add to Calendar on the shiur page (FR-13) | none (a link, and a file the website builds) | Only those buttons |
| Better Auth | Accounts and sign-in, inside our own server | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `WEB_ORIGIN` | The real server won't start without the secret |
| Google sign-in | "Continue with Google" on the sign-in and sign-up pages (FR-2). Google Cloud project `shiurfinder-515904`, owned by Oriel. Its OAuth client allows the origin `https://shiurfinder.xyz` and the redirect URIs `http://localhost:3000/auth/callback/google`, `https://shiurfinder.xyz/auth/callback/google` and `https://shiurfinder.xyz/api/auth/callback/google` (`BETTER_AUTH_URL` plus `/auth/callback/google`) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The button says it isn't available; email sign-in still works. A server address not on the client's list gets `redirect_uri_mismatch` from Google. While Google's app is in testing, only its test users (up to 100, added on the project's Audience page) can sign in. Publishing needs a hosted site with privacy and terms pages |
| Amazon SES | Account emails: verification, "already have an account", password reset (FR-2, `core/auth/auth.email.ts`); new publisher requests to moderators, approved or rejected (FR-17), team invitations (FR-18). All through `core/email/` | `SES_FROM_EMAIL`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Without all four, emails are printed in the server console. If SES fails, it's logged and the request still works. Tests never send. While SES is in its sandbox it only sends to verified addresses |
| AWS RDS (PostgreSQL + PostGIS) | The shared database | `DATABASE_URL`, plus your IP on its firewall | The app hangs with no error |
| AWS RDS API | `/status`: what state the database is in, and starting it. `features/db-status/db-status.aws.ts` | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (with `rds:DescribeDBInstances`, `rds:StartDBInstance`), `DB_ADMIN_KEY`. The database name and region come from `DATABASE_URL` | `/status` still says whether the database answers, but not why, and has no Start button |

The Hebrew date uses Node's built-in `Intl`, so it needs no service.

**Planned** in the design doc ("Build or buy"), not built yet:

| Service             | Will be used for                                         |
| ------------------- | -------------------------------------------------------- |
| AWS SNS             | Alert and reminder emails; carries our own events to `POST /sns/events` |
| web-push            | Browser notifications (`core/notifications/push.ts`, `web/public/sw.js`). Needs `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`; without them alerts go by email |
| Google Routes API   | Walking and driving times                                |
| Amazon S3           | Flyers, shul logos and maggid shiur photos               |
| Render              | Hosting the website and server, kept awake by an uptime monitor |
| Sentry              | Reporting server errors to the team                      |

Every service must stay in a free tier, and the app must keep working if one
fails (SRS 4.3). Move each one up to the table above when it's built.
