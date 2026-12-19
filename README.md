# Black Bow

Small plans between two to six friends. A plan isn't real until everyone pulls.

![A tied black bow on momo wrapping paper, filling a laptop window, with a tag that says It’s on](docs/hero.jpg)

## What it does

Someone wraps a plan: what, when, where. Everyone in it gets one end of a black satin ribbon. You pull your end to say yes. When every end has been pulled the bow ties on every phone at the same moment, and the plan is on.

If it has not tied by the deadline, it comes undone and nobody is told who did not pull. A yes means something because a no costs nothing.

- **Every plan has its own paper.** The words pick the print, so momos get momos and football gets footballs. The hour picks the colours. The box and the ribbon's woven edge change too, and the bow has one loop for each person.
- **Two taps.** Chai now, film tonight or football on Sunday, with the people you last planned with already picked.
- **From your own phones.** Send a link or an eight character code. Nobody makes an account. This needs the small server described below.
- **Or from one phone.** Pass it round the group. Pulling and not pulling end on the same screen.
- **After it ties.** You get a countdown and a picture to send. You can still let go, but now the group sees it, and your loop slips.
- **On the day.** Pull a loose end to untie the bow. The parcel opens on the details and a shared checklist.
- **Kept.** Plans that happened are sewn into a quilt, paper, bow and all.

There is no feed, no followers and no chat.

![On a phone: the table, a plan waiting for your end, the quilt of kept plans, and the picture you can send](docs/phone.jpg)

## How the ribbon works

The ribbon is simulated, not played back. The code is in `src/ribbon` and runs as Reanimated worklets on the UI thread, drawn with Skia.

- **Rope.** While an end hangs, it is a chain of 29 points under gravity with distance constraints, stepped 120 times a second whatever the frame rate. Pulling past its length raises the tension, which straightens the satin and tugs the parcel. Haptic ticks and small sounds get closer together as it tightens.
- **Satin.** Each point carries a position in depth and a width direction, so the ribbon can twist and fold. The strip becomes a small mesh that is lit per vertex. The bright streak is worked out from which way the satin faces, so it slides when the ribbon moves.
- **The snap.** Each person's ribbon becomes one loop of the bow. On the last pull every ribbon goes tight, then each point springs to its place from wherever it was, at whatever speed it had.
- **Untying.** Pulling a tail shortens its loop. Past the end, the bow opens, slides off, and the paper folds back.

The ribbon stops simulating once it has settled, so a still screen costs nothing. The sounds are made by `scripts/make-sounds.mjs` from filtered noise and struck notes.

## Keeping a no private

Until a plan ties, what you are shown depends on your own pull and nothing else. There is no count, not even a rough one.

An earlier version said "at least two others" from four people up. That is safe for one person looking at one screen. It stops being safe when two friends compare screens, or when one person opens the link under two names. So the count is gone, and the tests show why it had to go.

- The rule is checked for every set of friends who might compare notes, not only for one viewer.
- At the deadline the pulls are deleted. A plan that missed by one and a plan nobody touched leave identical data behind.
- Letting go before the tie is silent. Letting go after it shows your name.

Some things no design can hide. With two people, if you pulled and it did not tie, you know. If everyone but one compares notes, they know too. The app says so when you pick only one friend.

`src/engine/__tests__/privacy.test.ts` and `server/test/parcel.test.ts` check the rule by brute force over every combination of pulls for groups of two to six. The server tests cover every request, every error, forged tokens and what gets written to storage. `npm run test:server` repeats it against the real server on your computer, comparing status, headers and bodies byte for byte. It also checks that a pull takes the same time whoever else is in.

## Run it

You need Node 22.13 or newer. The project uses Expo SDK 57.

```
npm install
npm run web        # in a browser
npm run ios        # needs Xcode
npm run android    # needs Android Studio
```

This runs without a server. Plans stay on the device and everything works by passing one phone round.

Checks and production bundles:

```
npm test
npm run test:server
npm run lint
npm run typecheck
npm run build:web      # dist/web, no server
npm run build:ios      # dist/ios
npm run build:android  # dist/android
```

The web build is a single page app, so a host has to serve `index.html` for unknown paths. Invite links depend on that.

## Pulling from your own phones

`server` holds one Cloudflare Worker. It serves the web app and keeps each shared plan in its own Durable Object. It works on the free Workers plan, which at the time of writing (December 2026) allows 100,000 requests a day and 5 GB of storage. Past the daily limit, requests fail until the next day. Cloudflare can change this, so check the current [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).

To try it on your own computer, with no account:

```
npm run build:shared
npm run server
```

Open http://localhost:8787 in two different browsers. Wrap a plan in one, send the link to the other, and pull both ends.

To put it online:

1. Make a free Cloudflare account.
2. Run `npx wrangler login` and allow it in the browser.
3. Run `npm run deploy`. It builds the web app and uploads it with the server.
4. Wrangler prints an address ending in `workers.dev`. Open it and wrap a plan.

Cloudflare describes `workers.dev` addresses as meant for personal and hobby projects. For anything bigger, add your own domain in the Cloudflare dashboard.

To use the same server from the phone apps, build them with its address:

```
EXPO_PUBLIC_BLACKBOW_SERVER=https://black-bow.your-name.workers.dev npm run ios
```

Invite links open the web app. They do not open the installed app yet, because that needs a domain you own and files that prove it.

What to know before you run it for other people:

- Pulls are deleted from the plan when it ties or when the deadline passes. The whole plan goes two days after a missed deadline, or a week after the day itself.
- Cloudflare can restore a Durable Object to any point in the last 30 days. Whoever runs the server could use that, or read a plan that is still open. The app tells people this on its privacy page.
- There are no accounts, so anyone with the link can pick any name in the plan. They cannot see whether that person has already pulled.
- The server writes no logs of its own, and Cloudflare's log collection is switched off in `server/wrangler.jsonc`.

## What needs a key

Nothing. The only setting is `EXPO_PUBLIC_BLACKBOW_SERVER`, and it is optional.

The plans and friends you start with are samples and are marked as samples. In a sample plan you can play everyone's ends and move the date, so the whole loop fits in a minute.

## Project structure

- `src/engine` is plain TypeScript with no React: plan states, what each person may see, time zones, papers, quick plans and the messages between phone and server.
- `src/ribbon` is the simulation, the bow, the satin and the parcel drawing.
- `src/stage` is the live canvas, its layout, and the still pictures used in lists and for sending.
- `src/table` places the parcels on the table and the squares in the quilt.
- `src/data` is storage, the store, the server connection, sample plans and sharing.
- `src/app` is the screens, routed by Expo Router. `src/plan` and `src/wrap` hold their larger parts.
- `src/ui` is type, buttons, tags, icons and sound.
- `server` is the Worker. All its rules are in `server/src/parcel.ts`, which knows nothing about Cloudflare and is tested on its own.

![The table on a laptop, with three quick plans and three wrapped ones](docs/table.jpg)

## Licence

Proprietary, all rights reserved. The fonts are under the SIL Open Font License, with the licence texts in `assets/fonts`: Sansita Swashed by Omnibus-Type and Atkinson Hyperlegible Next by the Braille Institute.

Version 1 was written with Prathmesh Shukla.
