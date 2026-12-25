<p align="center">
  <img src="assets/brand/logo-gradient.png" alt="VersoRefuerzo logo" width="96" />
</p>

<h1 align="center">VersoRefuerzo</h1>

<p align="center">
  <strong>Memorize Bible verses with spaced repetition and mini games.</strong><br />
  Memoriza versículos bíblicos con repetición espaciada y mini juegos.
</p>

<p align="center">
  <a href="https://versorefuerzo.web.app"><strong>Open the app: versorefuerzo.web.app</strong></a><br />
  Free, no ads, Spanish and English, on phones and computers.
</p>

<p align="center">
  <img src="docs/screenshots/hero.jpg" alt="VersoRefuerzo on a computer, showing the verse universe, and on a phone, showing Home" width="900" />
</p>

## What it is

VersoRefuerzo turns each Bible verse you want to learn into a flashcard and
brings it back for review right before you would forget it. You type a
citation such as `Juan 3:16`, the app fetches the text, and you practice a
few minutes a day: reciting from memory, saying the verse into the
microphone, letting its words fade away, listening hands free or playing a
mini game.

It is a non-profit project. It has no ads and no tracking, and every library
is private.

## A look at the app

<p align="center">
  <img src="docs/screenshots/mobile.jpg" alt="Four phone screens: Home, Mi verso universo, Desvanecer and Escuchar" width="900" />
</p>

| | |
| --- | --- |
| ![Home](docs/screenshots/home.jpg) | ![Mi verso universo](docs/screenshots/sky.jpg) |
| **Home.** What is due today, your streak, your universe, a verse of the day and your latest verses. | **Mi verso universo.** The whole Bible as a galaxy. Your verses are its stars and your collections its constellations. |
| ![New verse with a live preview](docs/screenshots/new-verse.jpg) | ![Paths](docs/screenshots/paths.jpg) |
| **Add a verse.** Type a citation, pick a version and see the text before saving it. | **Caminos.** Curated sets of verses that join your library with one tap. |
| ![Classic card, front](docs/screenshots/classic-front.jpg) | ![Classic card, revealed](docs/screenshots/classic-reveal.jpg) |
| **Clásico.** Read the citation, recite the verse from memory and reveal it. | **Grade yourself.** Your grade decides when the card comes back. |
| ![Reciting into the microphone](docs/screenshots/recite.jpg) | ![Words fading from a verse](docs/screenshots/fade.jpg) |
| **Recitarlo.** Say the verse and each word appears as it is heard. | **Desvanecer.** Learn a new verse while its words disappear. |
| ![Listening to a verse](docs/screenshots/listen.jpg) | ![Creating a verse image](docs/screenshots/verse-image.jpg) |
| **Escuchar.** Your verses read aloud, with a pause to say each one first. | **Crear imagen.** Turn a card into a wallpaper or a picture to share. |
| ![Practice hub](docs/screenshots/practice-hub.jpg) | ![Word scramble](docs/screenshots/game-scramble.jpg) |
| **Practicar.** Choose a mode and which verses to use. | **Palabras revueltas.** Tap the words in order to rebuild the verse. |
| ![Verse match](docs/screenshots/game-match.jpg) | ![Library, collections](docs/screenshots/library-collections.jpg) |
| **Empareja versos.** Match each citation with its hint. | **Biblioteca.** Your collections, plus automatic groups by book. |
| ![Library, all verses](docs/screenshots/library-verses.jpg) | ![How it works](docs/screenshots/guide.jpg) |
| **All verses.** Search and filter, always in Bible order. | **Cómo funciona.** A built-in guide to the steps, grades and modes. |

<sub>The pictures use a sample account. Its verses are from the Reina-Valera
1909, which is in the public domain and is not one of the versions the app
offers. The preview under "Add a verse" is the NBLA, with its copyright
notice.</sub>

## Features

### Build your library

- **Add verses by citation.** `Filipenses 4:13`, `Sal 23:1` or a range such
  as `Romanos 8:28-30`. The text comes from API.Bible and is previewed before
  you save.
- **Bible versions.** NBLA and NTV in Spanish, NIV in English. The Spanish
  NVI and RVR1960 are also supported when their Bible ID is configured.
- **Visual memory cues.** 8 card colors, 44 icons and an optional personal
  hint that stays hidden until you ask for it.
- **Paths (Caminos).** Eight curated sets, such as "Primeros pasos" or "El
  camino de Romanos". Their verses enter your review two a day.
- **Collections.** The ones you create, plus automatic groups for each book,
  both Testaments and the Gospels.

### Practice in seven ways

| Mode | What you do | Moves the schedule |
| --- | --- | --- |
| Clásico | Recite, reveal and grade. You can also type the verse (Escribirlo) or say it (Recitarlo) and get a suggested grade. | Yes |
| Primera letra | Recite with only the first letter of each word | Yes |
| Completa el verso | Choose the missing words; more go missing as you improve | Once half or more are missing |
| Desvanecer | Read a verse several times while its words disappear | No |
| Palabras revueltas | Put the shuffled words back in order | No |
| Empareja versos | Connect citations with hints | No |
| Escuchar | Hear your verses, with a pause to say each one first | No |

Every mode can use all your verses, one collection, one group of books or a
hand-picked list.

### See your progress

- **Mi verso universo.** All 1189 chapters of the Bible as a galaxy, with
  Genesis at the center and Revelation at the rim. Each verse is a star that
  dims as your memory of it fades and lights up again when you review it.
- **Home at a glance.** Verses due today, a daily streak and how many verses
  are new, being learned and mastered.
- **Verse images.** A phone wallpaper or a square picture in three styles,
  with the full text or only its first letters, so the lock screen becomes a
  review.

### Made for everyone

- **Spanish and English** on every screen, with an ES / EN switch, even
  before signing in.
- **Phones and computers**, with keyboard support, reduced motion and sound
  effects you can turn off.
- **Private.** Google sign-in, one library per account, and an option to
  delete the account with everything in it.

## How the memorization works

1. **Add** a verse and give it a color, an icon and a hint.
2. **Recite** what is due today, reveal it and grade yourself honestly:
   Otra vez, Difícil, Bien or Fácil.
3. **The schedule adapts.** Easy cards come back after days, then weeks, then
   months. Hard ones come back sooner, and "Otra vez" returns in the same
   session.

A verse counts as mastered after several successful reviews and a recent
recall of the full text without the hint. The games alone cannot get it
there.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend and backend | Next.js 15 (App Router, server components, route handlers), React 19, TypeScript |
| Styling | Hand-written CSS with design tokens, no UI framework |
| Graphics, voice and sound | Canvas 2D, the browser's speech recognition and reading voice, Web Audio |
| Authentication | Firebase Authentication (Google) with an HttpOnly session cookie |
| Database | Neon serverless Postgres, Drizzle ORM, versioned SQL migrations |
| Bible data | API.Bible for the text, `bible-passage-reference-parser` for citations |
| Validation and dates | Zod, Day.js with time zones |
| Quality | Vitest, ESLint, TypeScript strict mode, GitHub Actions on every push |
| Hosting | Docker on Google Cloud Run behind Firebase Hosting |

```mermaid
flowchart LR
  user([Browser]) --> hosting[Firebase Hosting<br/>versorefuerzo.web.app]
  hosting --> run[Cloud Run<br/>Next.js container]
  run --> neon[(Neon Postgres)]
  run --> bible[API.Bible]
  run --> admin[Firebase Admin<br/>session check]
  user -. Google sign-in .-> auth[Firebase Auth]
```

Each verse text is fetched from API.Bible once and then kept in Postgres for
every user, so the app stays fast and within free tiers.

## Run it locally

You need Node 20 and pnpm, or Docker with the included devcontainer, plus
free accounts on Firebase, Neon and API.Bible.

```bash
git clone https://github.com/gary-vladimir/VersoRefuerzo.git
cd VersoRefuerzo
pnpm install
cp .env.example .env      # fill in the values, see docs/DEVELOPMENT.md
pnpm db:migrate
pnpm dev                  # http://localhost:3000
```

## Documentation

| Document | What it covers |
| --- | --- |
| [Development](docs/DEVELOPMENT.md) | Setup step by step, environment variables, database, scripts, common changes, troubleshooting |
| [Architecture](docs/ARCHITECTURE.md) | How the app is built: requests, sign-in, Bible text, scheduler, practice modes, data model, folders |
| [Testing](docs/TESTING.md) | Automated tests, the manual test plan and known limitations |
| [Deployment](docs/DEPLOYMENT.md) | Production setup, shipping a version, rolling back |
| [History](docs/history/README.md) | The original idea, specification and plan of version 1 |

## Status

Live at <https://versorefuerzo.web.app>. Known limitations are listed in
[docs/TESTING.md](docs/TESTING.md#known-limitations).

## Credits

Bible text is provided by [API.Bible](https://scripture.api.bible/) and shown
with each version's copyright notice. Citations are parsed with
[Bible Passage Reference Parser](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser).
26 of the verse icons are from [Lucide](https://lucide.dev/)
([license](components/icons/LUCIDE_LICENSE.txt)). The fonts are Plus Jakarta
Sans, Inter, Lora and JetBrains Mono
([license](assets/fonts/OFL.txt)).

Created by Gary Vladimir Núñez López. This is a non-commercial project; a
license has not been chosen yet.
