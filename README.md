<p align="center">
  <a href="https://black-bow.black-bow.workers.dev"><img src="docs/hero.webp" width="100%" alt="Four black satin ribbon ends hang over wrapping paper. The last one is pulled, everything goes tight and snaps into a bow. A tag says Black Bow, a plan isn’t real until everyone pulls."></a>
</p>

<h1 align="center">Black Bow</h1>

<p align="center">A phone app for small plans between friends. It is only on when everyone has pulled their end of the ribbon.</p>

<p align="center"><a href="https://black-bow.black-bow.workers.dev"><b>Try it</b></a>. No account, and sample plans to play with.</p>

<p align="center"><i>The rest is told by the ribbon.</i></p>

<h2 align="center">I start as a thought about momos</h2>

<p align="center">Somebody types a plan. The words pick my paper and the hour picks its colours.<br>Then I get one end for each friend.</p>

<p align="center">
  <img src="docs/words.webp" width="270" hspace="7" alt="On a phone, typing Film tonight rolls the momo paper away and prints popcorn. Football on Sunday prints footballs.">
  <img src="docs/hours.webp" width="270" hspace="7" alt="On a phone, sliding a black tape measure from morning to night turns the same momo paper from yellow to red, pink and blue.">
</p>

<h2 align="center">Three phones, one of me</h2>

<p align="center">Asha and Meera have pulled. Kabir has not, and nobody can see that.<br>Then the last end is pulled. I tie on all three phones at once, with a loop for each friend.</p>

<p align="center"><img src="docs/together.webp" width="100%" alt="Three phone screens holding one shared plan. Kabir’s end is dragged down, and the bow snaps shut on all three screens at the same moment."></p>

<h2 align="center">Sometimes I just fall</h2>

<p align="center">If the deadline comes first, I come undone.<br>One friend short or two, it looks exactly the same. Nobody learns who did not pull.</p>

<p align="center"><img src="docs/same.webp" width="100%" alt="Asha’s phone in two versions of the same evening. In one Meera pulled too, in the other nobody else did. After the deadline both screens are identical and say, This one didn’t tie."></p>

<h2 align="center">On the day, pull me loose</h2>

<p align="center">The parcel opens on when, where, who and what to bring.<br>If it really happened, I am sewn into your quilt.</p>

<p align="center">
  <img src="docs/open.webp" width="270" hspace="7" alt="On a phone, a finger pulls the tail of the bow. The ribbon slides off, the paper folds back and the plan’s details are inside.">
  <img src="docs/quilt.webp" width="270" hspace="7" alt="The quilt on a phone: four stitched squares, each with its own paper and bow, for plans that happened.">
</p>

<h2 align="center">What I am made of</h2>

<p align="center">I am not a video. I am 29 beads that swing and stretch 120 times a second,<br>given width, then lit so the shine slides when I move.</p>

<p align="center"><img src="docs/satin.webp" width="100%" alt="The same ribbon three ways, swinging and pulled tight together: as a string of beads, as a wire mesh, and as black satin."></p>

<p align="center">And I can keep a secret. Until the last pull, every phone hears the same two words.</p>

<p align="center"><img src="docs/not-yet.svg" width="100%" alt="Three phones pull one by one. Each ribbon runs up to one small server. Every phone says Not yet until the last pull, then all three say It’s on."></p>

<p align="center"><a href="docs/how-it-works.md">How the ribbon and the secret work, in detail</a></p>

---

### Run it

You need Node 22.13 or newer.

```
npm install
npm run web        # or: npm run ios, npm run android
```

This needs no server and no key. Plans stay on the device and you pass one phone round.

<details>
<summary><b>Pull from your own phones</b>, with the small server</summary>

`server` is one Cloudflare Worker. To try it on your own computer, with no account:

```
npm run build:shared
npm run server
```

Open http://localhost:8787 in two different browsers. Wrap a plan in one, send the link to the other, and pull both ends.

To put it online, make a free Cloudflare account, run `npx wrangler login`, then `npm run deploy`. Wrangler prints an address ending in `workers.dev`. To use that server from the phone apps:

```
EXPO_PUBLIC_BLACKBOW_SERVER=https://black-bow.your-name.workers.dev npm run ios
```

[Costs, limits and what to know before you run it for other people](docs/how-it-works.md#running-the-server)

</details>

<details>
<summary><b>Checks and builds</b></summary>

```
npm test
npm run test:server    # the privacy rule, against the real server on your computer
npm run lint
npm run typecheck
npm run build:web      # dist/web, no server
npm run build:ios      # dist/ios
npm run build:android  # dist/android
```

</details>

### Built with

React Native and Expo SDK 57, Skia for drawing, Reanimated for the ribbon, and a Cloudflare Worker with Durable Objects.

### Good to know

- The three screens above are three browsers on one shared plan. It has not been tested on real phones yet.
- With only two people, a ribbon that does not tie tells you who did not pull. The app says so.
- Anyone with the link can pick any name in the plan. There are no accounts.
- Whoever runs the server could read a plan that is still open. The app's privacy page says this too.
- Invite links open the web app, not the installed one.
- The friends and plans in these pictures are made up. The pictures come from the web build at phone size.

### Licence

Proprietary, all rights reserved. The fonts are under the SIL Open Font License, with the texts in `assets/fonts`: Sansita Swashed by Omnibus-Type and Atkinson Hyperlegible Next by the Braille Institute. Version 1 was written with Prathmesh Shukla.
