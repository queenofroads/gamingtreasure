# Gaming Treasure

A free website of card, board and puzzle games that open straight in the browser, on a phone or a
computer. No ads, no download and no account.

**It is not online yet.** So far it has the homepage and one finished game, Solitaire. The other
11 games are shown on the homepage as "Coming soon". Every page asks search engines to stay away
until launch.

Unfinished games, wins and settings are kept on the player's own device. Nothing is sent anywhere,
and the pages load nothing from other websites.

To show a "Buy me a coffee" link, put the address of your page on buymeacoffee.com in `src/lib/site.ts`.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.23.4 or newer.

```sh
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:4321. Changes to the files show up at once.

## Build it

```sh
npm run build      # checks the code, then writes the finished site to dist/
npm run preview    # serves that finished site on your computer
```

## Test it

```sh
npm test           # game rules, catalog and saving
npm run e2e        # the real pages in a browser, at computer and phone size
```

The browser tests build the site themselves. They also check accessibility, reduced motion, and that
nothing is requested from another website. They need the Chromium that belongs to the Playwright version
in `package.json`. If it is missing on your own computer, run `npx playwright install chromium` once.

To see the same Solitaire deal every time, add a number to the address: `/solitaire?seed=10`.

## What is where

| Folder | What it holds |
|---|---|
| `src/pages/` | One file for each page |
| `src/layouts/` | The frame round every page: header, footer, fonts |
| `src/components/` | Shared parts, such as playing cards, dialogs and the game search |
| `src/games/` | `catalog.ts`, the list of games, and a folder for each game that is built |
| `src/art/` | The drawings, made as SVG when the site is built |
| `src/lib/` | Saving on the device, and shuffling |
| `src/styles/` | Colours, type and buttons used everywhere |
| `tests/unit/`, `tests/e2e/` | Rule tests, and browser tests |
| `docs/` | The design and the plan |

It is made with Astro, Preact and TypeScript. The fonts are Caprasimo for headings and Atkinson
Hyperlegible for everything else. Both are open fonts, served from this site.

## Add a game

Solitaire is the example to follow.

1. **Rules:** write `src/games/<slug>/engine.ts` using the `Engine` type in `src/games/types.ts`. It
   says which moves are legal and what they do, with nothing about the screen. Include a check for saved
   games, like `isSolitaireState`, so a damaged save cannot break the page.
2. **Rule tests:** add `tests/unit/<slug>.test.ts`.
3. **Table:** write `src/games/<slug>/Table.tsx`, what the player sees and taps. Save with
   `src/lib/storage.ts`, and use its `watchSave` so that an old tab never overwrites newer progress.
4. **Page:** add `src/pages/<slug>.astro` with the table, how to play and a few common questions.
5. **Homepage:** set `ready: true` for the game in `src/games/catalog.ts`. A game that is not one of the
   first 12 also needs its own entry there and a drawing in `src/art/games.ts`.
6. **Browser tests:** add `tests/e2e/<slug>.spec.ts`, and add the game to the accessibility and motion
   checks in `tests/e2e/quality.spec.ts`.

If you change what a saved game looks like, raise the engine's `version`. Older saves are then dropped
with a short message.
