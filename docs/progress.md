# Progress

What's built and what's left: every requirement in the SRS, plus the work the
design doc adds that isn't a single requirement. Update the row in the same PR
that changes it.

**Done** = everything in the SRS and design doc works. **Partly** = some works;
"Notes" says what doesn't. **Not started** = nothing yet.

## Summary

- **Must (18):** 2 done, 15 partly, 1 not started.
- **Should (5):** 1 done, 2 partly, 2 not started.
- **Sign-in pages are built (FR-2).** Signing in needs a verified email. Emails
  go through Amazon SES when its four values are in `.env`, otherwise the link
  is in the server console. Save, Follow and Report send guests to
  `/sign-in?redirect=...`.
- **Roles are built:** asking to become a publisher (FR-17), teams and
  invitations (FR-18), and moderators approving publishers (FR-23). The portal
  only lets a shul's team post.

Update these counts when a row's status changes.

## Functional requirements

| FR    | What                                   | Priority | Status      | Where to see it                              | Notes                                                                                                                                     |
| ----- | -------------------------------------- | -------- | ----------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| FR-1  | Browse without an account              | Must     | Partly      | Every page                                   | Save, Follow and Report send a guest to `/sign-in?redirect=` and back |
| FR-2  | Sign up and sign in                    | Must     | Partly      | `/sign-up`, `/sign-in`, Sign in on the map   | Emails go through Amazon SES when it's in `.env`; while SES is in its sandbox it only sends to verified addresses. Google sign-in only lets in test users until it's published |
| FR-3  | Choose where distance is measured from | Must     | Partly      | `/`: location button and address search      | Walk and drive times ("5 min walk", Google Routes), saving a home address                                                                 |
| FR-4  | Account settings                       | Must     | Partly      | `/account` (click your name on the map)      | Alert choices are saved, but nothing sends alerts yet (FR-15). Deleting removes the user's SNS topic as well as their rows                |
| FR-5 | Map home screen                        | Must     | Partly | `/` | On a phone, the panel sits above the map instead of sliding up over it; a link to Recommended (FR-14) |
| FR-6  | Featured tab                           | Must     | Partly      | `/`, Featured tab                            | "Newly posted" row of flyers, grouping by day, flyers                                                                                     |
| FR-7  | Weekly tab                             | Must     | Partly      | `/`, Weekly tab                              | The Today / All week choice                                                                                                               |
| FR-8  | Search and filters                     | Must     | Partly      | `/`: search box and Filters                  | Maggid shiur and shul filters (the search box finds them)                                                                                 |
| FR-9  | Shiur page                             | Must     | Partly      | Click any shiur, or `/shiur/:id`             | Flyer |
| FR-10 | Shul and maggid shiur pages            | Must     | Partly      | Click a shul or maggid shiur name on a shiur, or `/shul/:id`, `/maggid/:id` | Logo, photo |
| FR-11 | Save to My Schedule                    | Must     | Done        | Save on any shiur; `/schedule` (My Schedule on the map, once signed in) |  |
| FR-12 | Follow                                 | Must     | Partly      | Follow on a shul's card on the map, and on shul and maggid shiur pages; the list with Unfollow on `/account` | Alerting followers when they post a new shiur (FR-15) |
| FR-13 | Add to Google Calendar                 | Should   | Partly      | Shiur page: Google and Apple/Outlook buttons; My Schedule: "Add all to Google Calendar" and "Add all to Apple / Outlook" | "Add all" is one .ics file (the team chose this over opening Google once per shiur). For Google it also opens Google Calendar's Import page, where the user chooses the file; the shiur page's own buttons don't repeat a weekly shiur yet |
| FR-14 | Recommendations                        | Should   | Not started |                                              |                                                                                                                                           |
| FR-15 | Reminders and alerts                   | Must     | Partly      | Save a shiur starting within 30 minutes      | The SNS plumbing is in (`core/notifications/`): a topic per user at sign-up, removed with the account. Nothing publishes an alert yet, so no alert is ever sent. `POST /sns/events` receives what we publish, refusing anything Amazon didn't sign. Reminders work: a job every minute emails anyone whose saved shiur starts within 30 minutes, written down in `SentAlert` first so nobody is told twice. Browser notifications work too: a browser that subscribes on `/account` gets the notification and no email, as the design document asks. Still to come: alerts for a shiur being changed or cancelled (needs FR-21) and for a followed publisher posting |
| FR-16 | Report that a shiur isn't happening    | Should   | Partly      | Shiur page: Report button | Any signed-in user can report, not only those who saved or follow it (saves and follows exist now; the check isn't added yet). Reports show as "unverified"; the publisher confirming or dismissing them, and being alerted, need FR-18, FR-22 and FR-15 |
| FR-17 | Register as a publisher                | Must     | Partly      | `/become-publisher`, or "Add a shul" on `/account` | A maggid shiur's title and photo (photos need S3) |
| FR-18 | Team and roles                         | Must     | Done        | `/team/:id` from `/account`; the invitation email's `/join` link | Only the admin invites and removes; delegates can post and leave |
| FR-19 | Linked shiurim                         | Should   | Done        | `/portal`: "Posting for" a maggid shiur, or a shul picking one | One shiur, one pin, on both pages. A maggid shiur can post at any approved shul without the shul's OK (the team chose this) |
| FR-20 | Create a weekly or featured shiur      | Must     | Partly      | `/portal`                                    | A shul's team posts for it; a maggid shiur's team posts as them at any approved shul (FR-19). Flyer upload; alerting followers (FR-15) |
| FR-21 | Change or cancel                       | Must     | Not started |                                              |                                                                                                                                           |
| FR-22 | Listings table                         | Should   | Not started |                                              |                                                                                                                                           |
| FR-23 | Verification and management            | Must     | Partly      | `/moderator` (moderators only, linked from `/account`) | Approving and rejecting publishers works. Reviewing reports, editing any listing, suspending accounts, changing the admin |

## Other work from the design doc

Things the design doc plans that aren't one FR.

| What                                                         | Status      | Notes                                                                    |
| ------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------ |
| Website refreshes its data every minute                      | Done        | Map, shiur page and publisher pages                                      |
| Change history (who changed a shiur, and when)               | Partly      | Written when a shiur is created; changes come with FR-21                 |
| Nightly job that keeps weekly shiurim' dates 8 weeks ahead   | Not started | Today a weekly shiur gets 8 weeks of dates once, when it's posted        |
| Role check on every change (shul team, delegate, moderator)  | Partly      | Posting (FR-19, FR-20), teams (FR-18) and the moderator page (FR-23) check it, with tests; FR-21 will need it too |
| Image uploads to Amazon S3 (flyers, logos, photos)           | Not started | Needed by FR-6, FR-9, FR-10, FR-20                                       |
| Hosting on Render, with an uptime monitor and our own domain | Not started | Publishing Google sign-in (FR-2) waits for this: Google needs a home page, privacy and terms pages on our domain |
| Sentry error reports                                         | Not started |                                                                          |
| Database status page (`/status`), not in the design doc      | Done        | Start hasn't been tried on a stopped database yet |

## Non-functional requirements

These apply to every feature. Each feature PR checks the ones it touches.

| NFR   | What                                                               | Where it stands                                                                  |
| ----- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| NFR-1 | Map and side panel load within 6 seconds                           | Not measured yet                                                                 |
| NFR-2 | Search and filter counts update within 3 seconds                   | Not measured yet                                                                 |
| NFR-3 | Changes show within 3 minutes; alerts within 5, reminders within 1 | Changes show within a minute (the website refreshes). Alerts not built           |
| NFR-4 | Role checked on every change; only approved publishers show        | Unapproved ones are hidden everywhere, with tests. Every change so far checks the role, with tests that the wrong role is refused |
| NFR-5 | Location never stored; personal data private                       | Location is only sent with a search, never saved                                 |
| NFR-6 | Topics, languages and roles changeable without code                | Topics and languages are tables; new ones can be added from the portal           |
