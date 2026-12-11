# How the code fits together

Read this before adding a feature. For setup and commands, see the [README](../README.md).

## Where things are

Every folder, plus the files that are one of a kind. A feature's usual files
(controller, service, queries, ...) follow `map/`'s pattern, so they're only
listed there. Every file also starts with a line saying what it does.

```
server/                    The API (NestJS). Runs on http://localhost:3000
  prisma/                    schema.prisma (the tables), migrations/, seed.ts (demo data)
  scripts/                   guard-local-db.js: stops commands that could wipe the shared database
  src/
    main.ts                  starts the server
    app.setup.ts             settings both the real server and the test server get
    app.module.ts            the list of features the server is made of
    features/                each feature's own routes and logic
      map/                     the map (FR-5): the pattern every feature copies
        map.controller.ts        routes: /map/search, /map/filters, /map/shul/:id/today
        map.validation.ts        what a request is allowed to contain
        map.service.ts           the logic: turns rows into what the website shows
        map.queries.ts           the SQL
        map.constants.ts         fixed numbers (radius, 7-day window, ...)
        map.module.ts            tells NestJS which files belong to the feature
      shiur-page/              one date of a shiur (FR-9): /shiur-page/:occurrenceId
      publishers/              shul and maggid shiur pages (FR-10): /publishers/:id
      portal/                  posting a shiur (FR-20): /portal/options, POST /portal/shiurim
      publisher-requests/      asking to add a shul or maggid shiur (FR-17): POST /publisher-requests
      team/                    a publisher's team and invitations (FR-18): /team/...; team.emails.ts: the invitation
      moderation/              approving or rejecting publisher requests (FR-23): /moderation/requests/...
      account/                 account settings (FR-4): GET, PATCH and DELETE /account
      schedule/                saves, follows, My Schedule (FR-11, FR-12): /schedule, /saves/..., /follows/...
      reports/                 reporting a date isn't happening (FR-16): GET and POST /reports/:occurrenceId
      health/                  /health: is the server up, can it reach the database
      db-status/               /db-status: is the AWS database up, and starting it (db-status.aws.ts talks to AWS)
    core/                    shared logic every feature uses
      auth/                    login (Better Auth): /auth/..., SignedInGuard, @CurrentUser(); auth.email.ts: its emails
      config/                  which website addresses may call the server
      database/                the one Prisma connection; test-db.setup.ts readies the test database
      email/                   EmailService: sends any feature's emails (SES, the console, or a list in tests)
      errors/                  error.filter.ts: turns every error into { code, message }
      testing/                 test-app.ts (the whole server for API tests), test-data.ts (test rows)
      time/                    ny-time.ts: New York time to UTC (nyTimeToUtc)
      validation/              zod-validation.pipe.ts: checks requests against a Zod schema

web/                       The website (React + Vite). Runs on http://localhost:5173
  src/
    main.tsx                 starts the website
    App.tsx                  loads Google Maps and the router
    routes.tsx               which page each web address shows
    core/                    shared logic every feature uses
      api.ts                   get(), post(), put(), patch() and del() to the server; the error messages users see
      auth.ts                  who is signed in (useCurrentUser); sign up, in and out
      useSignInFirst.ts        for pages that need an account: sends a guest to sign in and back
      config.ts                settings from .env (server URL, Maps key, Map ID)
    components/              shared UI used by several features
      ShiurRow.tsx             one shiur in a list
      MapPopup.tsx             a popup below or above a map pin
      PublisherLink.tsx        a shul's or maggid shiur's name as a link to their page
    features/                each feature's own pages, UI and logic
      account/               sign in, sign up (FR-2) and account settings (FR-4)
        SignInPage.tsx         /sign-in?redirect=… : signs in, then goes back to that page
        SignUpPage.tsx         /sign-up : makes the account, then "check your email"
        ForgotPasswordPage.tsx /forgot-password : emails a link to choose a new password
        ResetPasswordPage.tsx  /reset-password?token=… : where that link leads; sets the new one
        AccountPage.tsx        /account : name, topics, who they follow, alerts, dark mode, sign out, delete
        AccountButton.tsx      the dark mode switch, and "Sign in" or the user's name, on the map screen
        useDarkMode.ts         light or dark for every page; dark-mode.ts decides which
        account.search.ts      ?redirect= and ?error=, and that a redirect stays on our site
        account.api.ts         its calls; account.errors.ts turns Better Auth's errors into ours
        GoogleButton.tsx       "Continue with Google", on the sign-in and sign-up pages
      map/                   the map screen
        MapScreen.tsx          the screen; runs the one search both halves use
        SidePanel.tsx          left half: search, filters, Weekly and Featured lists
        MapView.tsx            right half: the Google map and pins
        ShulCard.tsx           the popup when a pin is clicked
        map.search.ts          what the web address remembers (?shul=&shiur=)
        map.api.ts             the map's calls to the server
        ...                    smaller pieces, hooks, helpers
      shiur-page/            one date of a shiur (FR-9)
        ShiurCard.tsx          the popup on the map, at the shiur's building
        ShiurPage.tsx          the same details at /shiur/:id (where Share links go)
        ShiurInfo.tsx          the details and buttons both of them show
        shiur-page.format.ts   dates, badges, and the calendar and directions links
      publisher-page/        shul page (/shul/:id) and maggid shiur page (/maggid/:id)
      publisher-portal/      the "Post a shiur" form at /portal (FR-20)
        Combobox.tsx           a list you can pick from or type a new name in
      publisher-requests/    /become-publisher : ask to add a shul, or yourself as a maggid shiur (FR-17)
      team/                  teams (FR-18)
        TeamPage.tsx           /team/:publisherId : who is on it, invite by email, remove, leave
        JoinPage.tsx           /join?token=… : the invitation email's link
        MyPublishersSection.tsx "Shuls and maggidei shiur" on /account, and the moderator page link
      moderation/            /moderator : approve or reject new shuls and maggidei shiur (FR-23)
      schedule/              saves, follows and My Schedule (FR-11, FR-12, FR-13)
        SchedulePage.tsx       /schedule : the next 14 days, by day, with "Add all" to Google or Apple / Outlook
        SaveButton.tsx         Save on a shiur ("This date" / "Every week"); used by ShiurInfo
        FollowButton.tsx       Follow on a shul or maggid shiur; used by ShulCard and PublisherHeader
        MyScheduleLink.tsx     the "My Schedule" link in the map's header, once signed in
        FollowingSection.tsx   "Shuls and maggidei shiur I follow", with Unfollow, on /account
        SignInLink.tsx         what Save and Follow show a guest: sign in, then come back
        schedule.format.ts     why each row is there, the days, and the one calendar file
        schedule.api.ts        its calls and hooks
      reports/               the Report button and the "unverified report" notice (FR-16)
      db-status/             /status (is the database up, Start button), the red "database is down" bar, and the account page's Database button

shared/                    the data types the server and website both use, so they always agree on what's sent
  common.ts                  data types several features use, and the error shape
  index.ts                   lists every file here
  <feature>.ts               one file per feature, e.g. map.ts

docs/                      SRS, design doc, architecture, API, progress
```

## The big picture

```
Browser (web/)                         Server (server/)                    Database (AWS RDS)
───────────────                        ────────────────                    ──────────────────
MapScreen                              MapController   receives & checks
  └ useMapSearch ─ map.api.ts ─ HTTP ─▶ └ MapService  decides
                                             └ MapQueries  SQL ──────────▶  Postgres + PostGIS
         ◀──────────── JSON ({ pins, weekly, featured, ... }) ──────────────
```

The shapes of that JSON live in `shared/`, one file per feature (e.g. `shared/map.ts`).
Both sides import them, so if one side changes a shape, the other side fails to
compile instead of breaking at runtime.

## Server: one folder per feature, three layers per folder

Each feature folder (`map/`, `shiur-page/`, `publishers/`, `portal/`, `reports/`, `schedule/`, `publisher-requests/`, `team/` and `moderation/` today) has the same files:

| File                 | Its job                                                         | Should never     |
| -------------------- | --------------------------------------------------------------- | ---------------- |
| `*.controller.ts`    | Define the routes. Check input, call the service, return.       | contain logic    |
| `*.validation.ts`    | Zod schemas: what a request may contain.                        |                  |
| `*.service.ts`       | The logic: what the rows mean, what to return, what's an error. | contain SQL      |
| `*.queries.ts`       | Fetch from the database. Only this file uses `PrismaService`.   | contain logic    |
| `*.constants.ts`     | Fixed numbers.                                                  |                  |
| `*.module.ts`        | Tells NestJS which files belong to the feature.                 |                  |

To add a feature, copy that layout, then add the new module to `imports` in
`server/src/app.module.ts`.

`server/src/core/` holds what every feature uses:

- `auth/`: login, through Better Auth (see "Login" below).
- `config/`: settings several parts read, like which website may call us.
- `database/`: the one Prisma connection.
- `errors/`: every error the server sends is `{ code, message }`. Throw a Nest
  exception with a `code` (e.g. `new NotFoundException({ code: 'SHUL_NOT_FOUND', message })`)
  and the filter does the rest.
- `validation/`: `ZodValidationPipe`, which runs a schema on a request.

## Website: one folder per feature

`web/src/features/map/` holds everything for the map screen: components, hooks
and helpers, including `map.api.ts`, its calls to the server. Only things used by
several features live outside it:

- `core/api.ts`: `get()`, `post()`, `put()`, `patch()` and `del()` for sending a request, and the error messages users see.
- `core/config.ts`: values from `.env`, including the Map ID. Pins and popups are
  Advanced Markers, which only draw on a map with a real Map ID, so every `<Map>`
  passes `mapId={MAP_ID}`.
- `routes.tsx`: which page each web address shows.
- `App.tsx`: loads Google Maps and the router.

When a component is needed by two features (a generic button, say), move it to
`web/src/components/`. Today that's `ShiurRow`: one shiur in a list, used by the
map and the shul, maggid shiur and shiur pages. Clicking it opens the shiur page.

**One search feeds the whole map screen.** `MapScreen` runs `useMapSearch` once
and passes the results to both `SidePanel` and `MapView`, so the pins and the list
can't disagree. The only other search is FilterPanel's "Show N shiurim" preview,
which shares the same cache.

**The shiur popup (FR-9).** Clicking a shiur, in the side panel or in a shul's
card on the map, opens `ShiurCard` (from `features/shiur-page/`) just below the
shiur's building. It takes the shul card's place, so there's only ever one
popup. Which pin and shiur are open is kept in the web address
(`/?shul=…&shiur=…`, see `features/map/map.search.ts`), so every click is a step
in the browser's history and Back goes back through them. The card fetches its own
details from `/shiur-page/:occurrenceId`. The same details also have their own
page at `/shiur/:id`, which is the link Share sends. That page adds a small map
of the building, and shows distance only if the user already allowed location
(it never shows the browser's location prompt to someone opening a shared link). The side panel follows
the map: it rings the open shiur's row, or with no shiur open, every row of the
clicked pin's shul. It switches tabs if needed and scrolls to the first ringed
row. Each tab remembers its own scroll position for when the user switches back. The Hebrew date is worked
out on the server with Node's built-in `Intl` Hebrew calendar, so there's no
extra package.

**Map popups open below or above their pin.** Both the shul card and the shiur
popup use `components/MapPopup.tsx`, because Google's InfoWindow can only open
above its point. The shul card always opens below. The shiur popup opens on
the side away from the user's dot (above when the user is south of the shul),
so it never covers it. The popup stops scrolls and drags inside it from
reaching the map.

**The map is moved, not held.** `MapView` gives the map only a `defaultCenter`.
Passing `center` would make it jump back to the search point on every
re-render, so it could never move to a clicked shiur or stay where the user
dragged it. Instead:

- `MoveMap` pans to the search point when it changes.
- `FocusMap` runs when a popup opens. For a shiur, it fits the user's blue dot
  and the shul in view (no closer than street level) so the user sees how far
  it is. With location off, there's no dot, so it just zooms to the shul. For
  a shul pin, it only pans enough to fit the card.

**Posting a shiur (FR-20).** `/portal` needs sign-in and shows `ShiurForm`.
`GET /portal/options` fills its lists, and `POST /portal/shiurim` saves. "Posting
for" picks who posts it: one of the user's shuls, or their own maggid shiur at any
approved shul (FR-19). As a maggid shiur, they're sent as the shiur's
`maggidShiur`, so it's one shiur with both: one pin, on both pages. They can pick
the shul's rooms but not add one (only its team can).
The maggid shiur, room, topic and language are `Combobox`es: pick from the list or
type a new name. Each is sent as `{ id }` or `{ name }` (`PickOrNew` in
`shared/portal.ts`). A typed name that matches an existing one, ignoring capitals,
reuses it, so "gemara" doesn't add a second Gemara.

The server checks that picked ids exist and fit together (a picked room must be the
shul's own). It then saves everything in one transaction: any new maggid shiur,
room, topic or language, then the shiur and its dates. A featured shiur gets one
date; a weekly one gets 8 weeks of dates (the nightly job in the design doc will keep
them topped up). The map reads the same tables, so at an approved shul the shiur is on it as soon
as the request returns. The form then clears TanStack Query's cache so the map
doesn't show old results. A typed-in maggid shiur is saved unapproved: the shiur
shows, but not their name, until a moderator approves them (NFR-4).

**Saves, follows and My Schedule (FR-11, FR-12).** `server/src/features/schedule/`.
Every route needs an account, and the user always comes from `@CurrentUser()`,
so nobody can read or change someone else's (NFR-5). A save is one `SavedShiur`
row: "this date" has the `occurrenceId`, "every week" leaves it empty and
covers every date of the shiur. The database's unique rule doesn't stop two
"every week" rows (it counts every empty `occurrenceId` as different), so
`addSave` checks first. A one-time shiur can only be saved for its date
(`NOT_WEEKLY`). `GET /schedule` is one query: the next 14 days of saved dates,
every date of "every week" saves, and every date of followed shuls and maggidei
shiur, each marked with why it's there. Changed and cancelled dates stay in,
with the publisher's reason, so the page can highlight them.

On the website it's `web/src/features/schedule/`. Save and Follow send a guest
to `/sign-in?redirect=` and back (FR-1). Their status queries are keyed by the
user's id, so after switching accounts nothing from the last person shows
(NFR-5). Saving "every week" changes every date of the shiur, so it asks every
date's status again. "Add all" (FR-13) is one .ics file made in the
browser: a shiur saved "every week" is one event that repeats weekly, written
in New York time (`TZID=America/New_York`, not UTC, or an 8pm Monday shiur
repeats on Tuesdays and moves an hour when the clocks change), with cancelled
weeks taken out and changed weeks moved. Everything else is one event per date,
with the same id the shiur page's own calendar button uses, so adding it twice
updates it. Google has no link that adds many events at once, so "Add all to
Google Calendar" downloads the same file and opens Google Calendar's Import
page, where the user chooses it.

**Reporting a date (FR-16).** The shiur's Report button (`features/reports/ReportButton.tsx`,
shown by `ShiurInfo`) sends a guest to `/sign-in?redirect=` and comes back. A signed-in
user picks one of the SRS's three reasons: maggid shiur unavailable, shul closed, or
Other with a write-in. `POST /reports/:occurrenceId` saves it in `Report.reason` as text
("Shul closed", "Other: moved upstairs"), so no schema change was needed, and marks the
date `REPORTED`. A date the publisher marked `CHANGED` keeps that status, so their change
note isn't lost; its report still shows. The map's lists already show a "Reported" badge
for that status. `ReportNotice` lists the open reports as "Unverified report" to everyone
(`GET /reports/:occurrenceId`), without saying who sent them. One open report per person
per date; none for a cancelled date or one that's over. For now any signed-in user can
report; the SRS limits it to people who saved or follow the shiur (FR-11, FR-12). The
publisher confirming (cancels the date) or dismissing a report, and being alerted, come
with teams, the listings table and alerts (FR-18, FR-22, FR-15).

## Login (FR-2)

Login is Better Auth, running inside our server (`server/src/core/auth/`).
It answers everything under `/auth/` itself: `POST /auth/sign-up/email`,
`/auth/sign-in/email`, `/auth/sign-out`, `GET /auth/get-session` and the rest
([its list](https://www.better-auth.com/docs/concepts/api)). `app.setup.ts` hands
those requests to it before NestJS reads the body, because Better Auth reads the
body itself. It keeps users, sessions and password hashes in the `User`,
`Session` and `Account` tables.

The login is an HttpOnly cookie that page scripts can't read, so a script on the
page can't steal it. A browser on another website can't use it either: Better
Auth refuses any login request whose `Origin` isn't one of ours (`WEB_ORIGIN`).

**A route that needs an account:**

```ts
@Post(':id/save')
@UseGuards(SignedInGuard)
save(@CurrentUser() user: SignedInUser) { ... }   // user = { id, isModerator }
```

A guest gets `401 NOT_SIGNED_IN`, which the website shows as "Sign in to do that."
The guard only checks that *someone* is signed in. Whether *this* person may change
*this* shul's shiurim is up to the feature's service (NFR-4).

**Signing in needs a verified email.** Sign-up emails a link and doesn't sign
anyone in. Opening the link (within an hour) verifies the email, signs them in,
and goes to `/sign-in?redirect=…`, which passes them on to the page they came
from. Signing in before that is refused with `EMAIL_NOT_VERIFIED` and sends a
new link. The emails are in `core/auth/auth.email.ts`; until Amazon SES is set
up they're printed in the server console, so copy the link from there.

Because of this, sign-up never says "Email already in use": a taken email gets
the same "check your email" answer, so nobody can find out who has an account.
The owner of that email is told someone tried instead. This goes against the
SRS's example error for FR-2, on purpose.

**On the website**, `core/auth.ts` has `useCurrentUser()` (who is signed in, or
null). The pages are in `features/account/`. To send a guest to sign in and
back again (FR-1):

```tsx
const here = useRouterState({ select: (state) => state.location.href });
<Link to="/sign-in" search={{ redirect: here }}>Sign in</Link>
```

`safeRedirect()` (`account.search.ts`) only goes back to a page on our own
site, so a link can't send someone who just signed in to a fake copy of it.

**In API tests**, `signUp(app, data)` from `core/testing/test-app.ts` makes a
verified user and returns the `Cookie` to send as them. SQL tests that just
need a user row use `data.user()`.

**Google sign-in.** "Continue with Google" (`GoogleButton.tsx`) sends the
browser to Google, which sends it back through `/auth/callback/google` to
`/sign-in?redirect=…`, signed in. It's on only when `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are set (`googleSignIn()` in `auth.config.ts`); without
them the button says so and email still works. Google's emails count as
verified. A Google account is linked to an existing account with the same
email only if that account is already verified, so nobody can sign up with
someone else's Gmail and wait for them to use Google. If it fails, Google's
`?error=` is worded by `redirectError()` (`account.errors.ts`).

**Forgot password.** "Forgot password?" on the sign-in page goes to
`/forgot-password`, which emails a link (printed in the console, like the
verification link). It answers the same whether or not the email has an
account. The link works once, for an hour, and goes through the server to
`/reset-password?token=…`, or `?error=INVALID_TOKEN`. A new password signs them
out everywhere and also marks the email verified (the link proves it's theirs).
An account made with Google can set a password this way too. Deleting an
account also deletes its unused reset links.

**Account emails** (`auth.email.ts`) go through Amazon SES once its four values
are in `.env`; until then they're printed in the server console. A failed send
is logged (never with the link) and the request carries on, so sign-up works
with SES down. The SES setup itself is shared with every other email
(`core/email/email.ts`, see "Emails" below).

## Account settings (FR-4)

`/account` shows the signed-in user's settings from `GET /account`. Each change
saves on its own with `PATCH /account`, which takes only the fields that
changed and returns all of them. The user id always comes from the login, never
the request, so nobody can see or change someone else's account. `UserTopic` has
no foreign key to `Topic`, so the service checks picked topics exist, and leaves
out ones removed since.

**Deleting** (`DELETE /account`) deletes the `User` row. The database removes
everything else of theirs with it (`onDelete: Cascade` in `schema.prisma`):
sessions, logins, saves, follows, topics, reports, alerts and team places. Change
history keeps the change but forgets who made it. Add a new table that points at
a user with `onDelete: Cascade` too, or deleting stops removing all their data
(FR-4), and add it to the test in `account.db.test.ts`.

**Dark mode** is one choice for every page: the `dark` class on `<html>`, which
Tailwind's `dark:` styles look for. It's kept in the browser, so guests have it
too, and copied into the account at sign-up. Signed in, the account's choice
wins. `index.html` applies it before the page draws, so it doesn't flash white.
Every new page needs `dark:` styles, or it looks broken in dark mode.

## Publishers, teams and moderators (FR-17, FR-18, FR-23)

The roles (SRS 1.5) and where each is stored:

| Role | Stored as | How someone gets it |
| --- | --- | --- |
| Guest | nothing | not signed in |
| User | a `User` with a verified email | signs up (FR-2) |
| Publisher admin | `TeamMember` with role `ADMIN` | asks at `/become-publisher` (FR-17) |
| Delegate | `TeamMember` with role `DELEGATE` | the admin invites them by email (FR-18) |
| Moderator | `User.isModerator = true` | set by hand in the database; sign-up can't set it |

`SignedInGuard` only checks someone is signed in. Who may do what is checked
in each service (NFR-4): the portal (a shul's team or a moderator for the
shul; a maggid shiur's team as that maggid shiur, at any approved shul), `team.service.ts` and `moderation.service.ts`.

**Asking (FR-17).** `POST /publisher-requests` saves an unapproved `Publisher`
with the asker as its `ADMIN`, and emails every moderator. They can already
invite their team and post; nothing shows to the public until it's approved,
since every public query checks `Publisher.approved`. Three requests waiting
per person, at most.

**Approving (FR-23).** `/moderator` lists every unapproved publisher, oldest
first, with its contact to check. Approve sets `approved`; Reject deletes it,
with its team, invitations, rooms and shiurim (the team chose deleting over
keeping a "rejected" row: the email is the record). Either way the admins get
an email. Two moderators answering at once: the second gets
`REQUEST_NOT_FOUND`, and no second email goes out. Reviewing reports, editing
listings, suspending accounts and changing the admin are FR-23 too, not built yet.

**Teams and invitations (FR-18).** The admin (or a moderator) invites by email
at `/team/:id`. The email links to `/join?token=…`, which works for 7 days.
Only a sha256 of the token is saved (`TeamInvite.tokenHash`), so reading the
database isn't enough to join. A guest is sent to sign in or sign up with
`?redirect=` back to `/join`, so it works for someone with no account yet. Only
the account with the invited email can accept. Inviting the same email again
replaces the old link. A delegate can leave; nobody can remove the admin here.
Deleting the person who sent an invite keeps the invite (`invitedById` goes to
null, like change history): it belongs to the team.

## Emails

`core/email/`: `EmailService.send()` sends one email and never throws; a
failure is logged without the email's body (it may hold a link that lets
someone in). Write an email with `writeEmail(to, subject, lines, button)`; it
escapes everything, so a name someone typed can't add HTML. Keep each
feature's wording in its own `<feature>.emails.ts`.

How it leaves the server is decided once, at startup (`chooseSender`): SES when
its four values are in `.env`, otherwise the server console. In tests
(`NODE_ENV=test`) nothing is sent: emails go into `EmailService.sent`, so a
test can read the link, e.g. `app.get(EmailService).sent`.

## Database notes

**Why raw SQL.** A shul's location is a PostGIS `geography(Point, 4326)` column.
Prisma has no type for it, so `schema.prisma` declares it `Unsupported(...)`.
Prisma still creates and migrates the column but can't read or filter it, so
every distance query is raw SQL in `map.queries.ts`. Simple lookups (like
`findApprovedShul`) still use the normal Prisma client.

**Longitude comes first.** `ST_MakePoint(lng, lat)`, not `(lat, lng)`. Getting this
backwards puts Teaneck in the Indian Ocean and the query silently returns nothing.

**Times are stored UTC, shown in New York time.** `Occurrence.startsAt` is UTC in
a `TIMESTAMP` column *without* a time zone. To filter by New York day or time, convert in two steps:

```sql
(o."startsAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York'
```

`map.queries.ts` has this as `STARTS_AT_NY`; use it. Going the other way (a New York
date and time the user typed, to UTC), `portal.queries.ts` has `nyMoment()`. The one-step version
(`o."startsAt" AT TIME ZONE 'America/New_York'`) looks right but shifts every
time the wrong way, so a 10am shiur shows up in the afternoon.

**The pins and the list share one WHERE.** `searchFilters()` in `map.queries.ts`
is used by both queries. If they drifted apart you'd see a pin with nothing
behind it. To add a filter, add one line there.

**Typo-tolerant search.** The search box uses `similarity()` from the `pg_trgm`
extension, so "gemora" still finds "Gemara".

**Tables not used yet.** `schema.prisma` already has the tables for alerts from
the design document. Used so far: Publisher, Room, Shiur, Occurrence, Topic,
Language and Audience, SavedShiur and Follow, for login User, Session, Account
and Verification, UserTopic for account settings, and Report for reports.

## Privacy rules the code follows

- The user's location is only sent as part of a search and is never saved (NFR-5).
- Saves and follows are private: every query takes the signed-in user's id
  from the login cookie and only touches their own rows (NFR-5).
- An unapproved shul returns the same "not found" as a missing one, so nobody
  can see it exists before a moderator approves it (NFR-4). The shul and maggid
  shiur pages do the same, and also hide shiurim at unapproved shuls and the
  names of unapproved maggidei shiur. The map and the shiur page hide those
  names too, and the search box can't find them.
- Anything in a `VITE_` variable ends up in the public JavaScript. No secrets there.
- Passwords are stored only as hashes (in `Account.password`). Nobody can make
  themselves a moderator at sign-up: `isModerator` is set by us, in the database.

## Tests

- **Unit tests** go in a `tests/` folder beside the code they test
  (`features/map/tests/filters.test.ts` tests `features/map/filters.ts`) and
  never touch a database: a service is tested with a fake `*.queries.ts`, so
  its logic is checked without SQL.
- **SQL tests** (`*.db.test.ts`) test the `*.queries.ts` files on a real
  Postgres + PostGIS database, because the filters (distance, New York day and
  time, approved only) live in the SQL. `server/src/core/database/test-db.setup.ts`
  checks the database is local and brings its tables up to date first.
  `TestData` in `server/src/core/testing/test-data.ts` makes the rows and
  removes them after. Each test file puts its shuls at its own `testPlace`, far
  from the others, so one file's search never finds another file's rows.
- **API tests** (also `*.db.test.ts`) send real requests to the whole server
  with `supertest`, to check the parts work together: validation, service, SQL
  and the `{ code, message }` errors. `startTestApp()` in
  `server/src/core/testing/test-app.ts` starts the server with the same
  settings as `main.ts` (both use `app.setup.ts`).
- Everything runs in UTC (`vitest.config.ts`), so a time shown in the computer's
  own time zone instead of New York fails a test.

How to run them: README, "Tests". Rules: CLAUDE.md, "Tests".
