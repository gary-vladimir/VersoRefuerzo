# Architecture

How VersoRefuerzo is put together, as the code is today. The specification
version 1 was built from is kept in [history/](history/README.md).

- [Overview](#overview)
- [Request flow](#request-flow)
- [Sign-in and sessions](#sign-in-and-sessions)
- [Bible text](#bible-text)
- [Spaced repetition](#spaced-repetition)
- [Practice modes](#practice-modes)
- [Voice](#voice)
- [Mi verso universo](#mi-verso-universo)
- [Paths](#paths)
- [Verse images](#verse-images)
- [Streaks and progress](#streaks-and-progress)
- [Data model](#data-model)
- [API routes](#api-routes)
- [Frontend](#frontend)
- [Folder layout](#folder-layout)

---

## Overview

One Next.js 15 application holds both the user interface and the API. It
runs as a single container on Google Cloud Run, behind Firebase Hosting,
and stores everything in Neon Postgres.

```mermaid
flowchart LR
  user([Browser]) --> hosting[Firebase Hosting<br/>versorefuerzo.web.app]
  hosting --> run[Cloud Run<br/>Next.js container]
  run --> neon[(Neon Postgres<br/>users, verses, collections,<br/>sessions, text cache)]
  run --> bible[API.Bible]
  run --> admin[Firebase Admin SDK]
  user -. Google sign-in .-> auth[Firebase Auth]
```

Design choices that shape the code:

- **Server components by default.** Pages read the database directly on
  the server; client components are used only where there is interaction
  (forms, practice sessions, sheets).
- **Few dependencies.** No UI framework and no animation library. Styling is
  plain CSS with design tokens, and the graphics are drawn on a 2D canvas.
- **The browser does the work it can.** Speech recognition, the reading
  voice, sounds and pictures all run on the device, so they need no server
  and no extra key.
- **Free tier first.** Bible text is cached forever and shared by all
  users, the database is serverless, and the container scales to zero.

## Request flow

1. A request reaches Firebase Hosting, which forwards every path to the
   Cloud Run service. Only the `__session` cookie is passed through.
2. `middleware.ts` runs first:
   - visits to the raw `*.run.app` URL get a permanent redirect to
     `versorefuerzo.web.app`. It reads `X-Forwarded-Host` to tell direct
     visits apart from Hosting traffic;
   - page requests without a session cookie go to `/login` (API routes
     answer 401 JSON instead);
   - the current path is forwarded as `x-pathname`, which the signed-in
     layout uses to send new accounts to `/onboarding` once.
3. The page or route handler calls `getServerUser()`
   (`lib/auth/session.ts`), which verifies the cookie with the Firebase
   Admin SDK and loads the user row. It is memoized per request.
4. Route handlers validate every body with Zod (`lib/validation/`) and talk
   to Postgres through Drizzle (`db/`).

## Sign-in and sessions

- The login page uses the Firebase web SDK with Google as the only
  provider. Desktops use a popup, prepared when the page loads so browsers
  don't block it. Phones use a full-page redirect, since mobile browsers
  often block popups.
- **Same-site sign-in helper.** Firebase's helper pages (`/__/auth/*`) are
  proxied through the app's own domain (`next.config.ts` rewrite), and on
  https the client uses the current host as `authDomain`. This keeps the
  whole sign-in flow on one site, which phones that block third-party
  storage require.
- After sign-in the client posts the ID token to `POST /api/auth/session`.
  The server verifies it, creates or updates the user row, and sets a
  5-day Firebase **session cookie** named `__session` (HttpOnly, SameSite
  Lax, Secure in production). Firebase Hosting only forwards a cookie with
  that exact name.
- Sign-out (`DELETE /api/auth/session`) clears the cookie. Account deletion
  (`DELETE /api/me`) removes the user and, by cascade, all their verses,
  collections and practice history. The shared text cache is kept.

## Bible text

```mermaid
flowchart LR
  input["Juan 3:16"] --> parser[Reference parser<br/>lib/bible/reference.ts]
  parser --> ref["JHN.3.16"]
  ref --> cache{bible_text_cache}
  cache -- hit --> text[Text + copyright]
  cache -- miss --> api[API.Bible] --> clean[cleanPassageText] --> store[Store row] --> text
```

- **Parsing.** `lib/bible/reference.ts` wraps
  `bible-passage-reference-parser`. It accepts Spanish or English book
  names and common abbreviations, and turns them into a canonical USFM
  reference (`JHN.3.16`, `ROM.8.28-ROM.8.30`). Whole books, whole chapters
  and multi-book ranges are rejected because the API needs verse-level
  references. The same module sorts references in Bible order.
- **Fetching.** `lib/bible/apibible.ts` calls API.Bible with an 8-second
  timeout and deduplicates concurrent requests for the same passage.
  `lib/bible/text.ts` removes editorial marks such as the paragraph sign
  and collapses whitespace.
- **Caching.** Each `(reference, version)` pair is fetched once and stored
  in `bible_text_cache` with its copyright line. The cache is shared by all
  users and never invalidated, so after the first request a verse loads
  instantly for everyone.
- **Versions.** `lib/catalog.ts` lists the Spanish NBLA, NTV, NVI and
  RVR1960 and the English NIV, with the language of each. A version is
  offered only when its `APIBIBLE_ID_*` is set. The New Verse form groups
  the dropdown by language and pre-selects with `defaultVersionFor`: the
  last version the user saved if it is in the interface language, otherwise
  NBLA in Spanish and NIV in English.
- **Preview.** The New Verse form calls `GET /api/bible/text` 450 ms after
  the user stops typing a valid citation, so the text is cached before the
  verse is even saved.

## Spaced repetition

The scheduler lives in `lib/srs/` and is pure functions with unit tests.

- **SM-2** (`sm2.ts`). The four buttons map to grades 1, 3, 4 and 5. Passing
  grades grow the interval by the ease factor. "Fácil" gives a new card 4
  days and later multiplies the interval by 1.3, so it always schedules
  further out than "Bien". A failed card returns the same day, keeps its
  repetition count (used as exposure by the chunking and cloze ramps) and
  loses some ease. Intervals are capped at 10 years.
- **Within a session**, "Otra vez" puts the card back at the end of the
  current queue.
- **Daily queue** (`queue.ts`). Due verses are interleaved across
  collections round robin, most overdue first, with a seed per user and
  day so the order is stable for that day.
- **Long verses** (`chunk.ts`). Verses over 25 words are split at natural
  punctuation into 2 or 3 chunks, which are revealed cumulatively as
  repetitions grow.
- **Mastery** (`mastery.ts`). A percentage mixes repetitions (60%) and
  interval (40%). The "mastered" label needs 70%, four repetitions and,
  within the last 30 days, a recall of the full verse graded "Bien" or better
  without the hint. Playing only the games can't graduate a verse.
- **Memory estimate** (`retention.ts`). How likely the verse is to be
  remembered right now: 100% just after a review, 90% on its due date, less
  after that. It is only for display and never moves the schedule.
- **Time zones.** Due dates, "today" and streaks use the user's stored time
  zone (`lib/streak/streak.ts`), kept current by a small client component.

## Practice modes

Every mode except Escuchar records its attempts through
`POST /api/practice/sessions`, which writes the session row and the verse
update in one batch.

| Mode | Route | Kind | Effect on the schedule |
| --- | --- | --- | --- |
| Clásico | `/practice/classic` | Recall | SM-2 grade from the four buttons |
| Escribirlo, inside Clásico | same | Recall | Grade suggested by a tolerant comparison (`lib/bible/compare.ts`) |
| Recitarlo, inside Clásico | same | Recall | Grade suggested from the share of words heard (`lib/speech/align.ts`) |
| Primera letra | `/practice/first-letter` | Recall | SM-2 grade |
| Completa el verso | `/practice/gap` | Recognition, then recall | Becomes recall once half or more of the words are blank (decided on the server) |
| Desvanecer | `/practice/fade` | Recognition | Small ease nudge, marks the verse practiced today |
| Palabras revueltas | `/practice/scramble` | Recognition | Same |
| Empareja versos | `/practice/match` | Recognition | Same, once per matched pair |
| Escuchar | `/practice/listen` | None | Nothing is recorded: hearing a verse does not prove it is remembered |

- **Which verses** (`lib/practice/source.ts`). Every mode can draw from all
  verses, one collection, one automatic group (`lib/bible/groups.ts`: a book,
  a Testament or the Gospels) or a hand-picked list. The choice travels in
  the query string (`?source=collection&collectionId=...`,
  `?source=book&book=PRO`, `?source=custom&verses=...`), so links and reloads
  keep it. `?scope=all` practices everything chosen, not only what is due.
- **Desvanecer** (`lib/srs/fade.ts`) picks the least practiced verse and, in
  a long one, the same part Clásico will ask for next.
- **Focus mode.** On phones the bottom tab bar is hidden during a session
  (`lib/layout/focus.ts`) so it never covers the session's buttons.
- **Randomness** in the games uses a seeded shuffle (`lib/random.ts`) so the
  server and the browser render the same order.

## Voice

- **Recitarlo** uses the browser's speech recognition
  (`lib/speech/recognition.ts`). `lib/speech/align.ts` matches what was heard
  to the words of the verse, in order and forgiving small differences.
- **Escuchar** uses the browser's reading voice (`lib/speech/say.ts`).
  `lib/speech/reading.ts` turns a citation into words ("Juan 3, verso
  16"), cuts long texts into pieces voices can handle and sets the length of
  the pause.
- The app never receives the audio. Some browsers send it to their own speech
  service, which the privacy page explains.
- Firefox has no speech recognition, so the Recitarlo button does not appear
  there.

## Mi verso universo

`/sky` draws the user's library on a map of the Bible. In the code it is
called the sky. No table backs it: everything is derived from the verses and
collections.

- `lib/sky/layout.ts` places the 1189 chapters on a sunflower spiral, with
  Genesis at the center, so a verse has the same place in every user's
  universe.
- `lib/sky/buildSky.ts` turns verses into stars. Their brightness is the
  memory estimate from `lib/srs/retention.ts`.
- `lib/sky/draw.ts` paints one frame on a canvas. The full view, the Home
  card, the shared picture and the "Noche" verse image all use it.
- `components/sky/SkyCanvas.tsx` handles drag, pinch, wheel, taps and arrow
  keys. With reduced motion it draws the finished picture at once.

## Paths

The eight curated sets live in `lib/paths/catalog.ts`.
`POST /api/paths/[id]` adds the verses the user does not have yet and files
the whole set in a collection, in one batch. Calling it again only adds what
is missing. New verses are released two per day, and a second path waits
behind the first, so paths never flood the daily review.

## Verse images

`lib/art/verseArt.ts` paints the picture in the browser and
`lib/art/shareCanvas.ts` hands it to the system share sheet or downloads it.
Nothing is uploaded. Every image carries the version and the publisher's
copyright line, and long passages shrink to fit (`lib/art/fitText.ts`).

## Streaks and progress

- `lib/streak/streak.ts` keeps the current and best streak per user, by local
  day. Missing a day resets the shown streak even before the next practice.
- Home reads the database directly for the verses due today, the counts (new,
  learning, mastered), the streak, the universe card, the verse of the day
  and the recent list.

## Data model

Defined in `db/schema.ts`, migrated with Drizzle (`db/migrations/`).

```mermaid
erDiagram
  users ||--o{ verses : owns
  users ||--o{ collections : owns
  users ||--o{ practice_sessions : records
  verses ||--o{ verse_collections : in
  collections ||--o{ verse_collections : has
  verses ||--o{ practice_sessions : for
  bible_text_cache
```

| Table | Holds |
| --- | --- |
| `users` | Google identity, display name, locale, sound setting, time zone, current and best streak |
| `verses` | Canonical reference, version, icon, color, hint, SM-2 state (JSON), mastery, status, last practiced time, soft-delete time |
| `collections` | Name, description, color, soft-delete time |
| `verse_collections` | Many-to-many link between verses and collections |
| `practice_sessions` | One row per attempt: mode, recall or recognition, grade, outcome, duration, hint use |
| `bible_text_cache` | Shared verse text and copyright per reference and version |

Deleting a verse or collection is a soft delete with a 5-second undo. The
row is removed for good by a cleanup step on a later read
(`lib/softDelete.ts`).

## API routes

Pages read the database directly, so most routes exist for changes. Every
route needs a session except `health` and `auth/session`.

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/auth/session` | POST, DELETE | Sign in and out |
| `/api/me` | GET, PATCH, DELETE | Profile and preferences, account deletion |
| `/api/bible/text` | GET | Text of one passage in one version (the live preview) |
| `/api/bible/versions` | GET | Versions this deployment offers |
| `/api/verses`, `/api/verses/[id]` | GET, POST, PATCH, DELETE | The library |
| `/api/collections`, `/api/collections/[id]` | GET, POST, PATCH, DELETE | Collections (a single one has no GET) |
| `/api/verses/[id]/restore`, `/api/collections/[id]/restore` | POST | Undo a delete |
| `/api/paths/[id]` | POST | Start or complete a path |
| `/api/practice/sessions` | POST | Record an attempt and update the schedule |
| `/api/practice/queue` | GET | The verses due today |
| `/api/stats/home` | GET | Today's numbers and the streak |
| `/api/health` | GET | Liveness check |

## Frontend

- **Layout.** `components/layout/AppShell.tsx` wraps every signed-in page:
  a sidebar on screens 1024px and wider, a bottom tab bar below that, and
  the profile sheet.
- **Design system.** Colors, gradients, radii and shadows are CSS variables
  in `styles/tokens.css`; animations are in `styles/animations.css`. The
  site forces a light color scheme so dark-mode extensions don't recolor
  it. The original visual reference is in `DesignBundle/`.
- **Type.** Plus Jakarta Sans for headings and buttons, Inter for body text
  and Lora for verses, loaded in `app/layout.tsx`. 700 is the heaviest weight
  used, for headings; labels and buttons use 600.
  The files live in `assets/fonts/`, so a build does not depend on Google.
- **Icons.** 44 verse icons (`components/icons/VerseIcons.tsx`): the
  original 18 hand-drawn ones plus 26 from Lucide, on the same 24-unit grid
  and stroke so they read as one family (ISC license in
  `components/icons/LUCIDE_LICENSE.txt`). The list of ids lives in
  `lib/catalog.ts`. The navigation icons are in
  `components/layout/NavIcons.tsx`.
- **Language switch.** `components/i18n/LanguageToggle.tsx` is on every
  screen: in the desktop sidebar, and in each screen header on phones.
  Signed in, it saves `users.locale` and refreshes the page. Signed out, it
  saves the choice on the device (`lib/i18n/device-locale.ts`, in
  localStorage, because Firebase Hosting only forwards the `__session`
  cookie), and the login, legal, not-found and error screens render it on
  the client. A choice made before signing in becomes the account language
  at sign in.
- **Language.** All interface text is in `lib/i18n/` (Spanish and English);
  the user's choice is stored on their account. `strings.ts` has the
  general text, `features.ts` the universe, paths, voice modes and images,
  and `guide.ts` the guide.
- **Sound.** `lib/sounds/player.ts` synthesizes five short cues with the
  Web Audio API: flip, pluck, thud, chime and flame.
- **Resilience.** Route-level error, not-found and loading screens, so a
  database or API outage shows a recoverable card instead of a blank page.

## Folder layout

```text
app/
  (auth)/login/         Sign-in page
  (app)/                Signed-in pages: Home, guide, onboarding, library,
                        practice (hub, seven modes, summary), sky, paths,
                        verses (new, view, edit)
  api/                  Route handlers: auth/session, me, bible/{text,versions},
                        verses, collections, paths, practice/{queue,sessions},
                        stats/home, health
  privacy/, terms/      Public legal pages
components/             UI by area: layout, home, sky, paths, verse, practice,
                        i18n, icons, ui, legal
lib/
  auth/                 Firebase client and admin, session cookie, getServerUser
  bible/                Reference parsing, API.Bible client, text cleanup,
                        book groups, tokenizing, typed-answer comparison
  srs/                  SM-2, queue, chunking, cloze, scramble, fade, mastery,
                        retention estimate
  sky/                  Galaxy layout, stars and canvas painter
  paths/                Curated verse sets
  speech/               Speech recognition, reading voice, matching spoken words
  art/                  Verse images and sharing
  practice/             Source pools and queue loading
  streak/               Time-zone aware streaks
  i18n/                 Interface strings and the guide content
  layout/               Focus mode for practice sessions
  sounds/               Synthesized sound effects
  validation/           Zod schemas
  catalog.ts            Card colors, icons and Bible versions
db/                     Drizzle schema, client and migrations
styles/                 Design tokens, animations and styles by feature
assets/brand/           Logo files
assets/fonts/           The four font families and their license
tests/                  Vitest suites
scripts/                deploy.sh, cloudbuild.yaml, check-migrations.mjs
docs/                   This guide and the others, screenshots, history
middleware.ts           Canonical host redirect and sign-in gate
Dockerfile              Production image (Next.js standalone output)
DesignBundle/           The original visual design prototypes
```
