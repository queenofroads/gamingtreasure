# Building a game table for Gaming Treasure

Gaming Treasure is a free static browser-games site (Astro 7, Preact 11, strict TypeScript). The rules and computer players of every game are finished. You build the screens for the games named in your task.

## Read first, in your worktree
1. `docs/superpowers/plans/2026-12-28-eleven-games.md`: Global Constraints, Review Focus, your games' engine task, Phase C. Global Constraints of `docs/superpowers/plans/2026-12-28-first-look.md`. The design spec `docs/superpowers/specs/2026-12-28-gaming-treasure-design.md`, sections on the look and on your games.
2. `.superpowers/b1-report.md`: how to build a table on the shared parts in `src/table/`, with an example.
3. `src/games/solitaire/Table.tsx`, `table.css`, `src/pages/solitaire.astro`, `tests/e2e/solitaire.spec.ts` as the model, and your games' engines and bots.

## What each game gets
- `src/games/<slug>/Table.tsx` and `table.css`; `src/pages/<slug>.astro` with the table first, then clear rules and a few real questions and answers in plain language, as on the Solitaire page, with title and description. The catalog entry in `src/games/catalog.ts` set to `ready: true`.
- Browser tests in `tests/e2e/<slug>.spec.ts`: start, play, win and lose (or draw), save and resume after a reload, New game, Undo where offered, keyboard-only play, an axe accessibility check, no sideways scrolling and targets that can be tapped at 360x740, no console errors, no requests to other sites, and reduced motion.

## The look
The approved look is a night treasure map: lagoon, sea glass, sand, coral and gold from the shared CSS variables, Caprasimo for headings, Atkinson Hyperlegible for the rest. Your game's cover drawing in `src/art/games.ts` shows how its pieces should look: draw the board and pieces to match. It should look made with care, not like a default web form. Never copy another site's design, wording or art. No brand names. No emoji. Nothing loads from other sites. Text contrast at least 4.5:1; never tell things apart by colour alone. Motion is short, meaningful and off with reduced motion. Never use the words donate or charity.

The board must fit a 1280x800 screen and a 360x740 phone without scrolling to play, as far as the game allows, and use the space well on both. Look at your own screenshots at both sizes (start, middle, selection, settings, end) and improve them until you would be proud of them.

## Rules
- Work only in your own worktree and branch. Other agents build other games at the same time from the same start. Keep shared files (`src/table/`, `src/components/`, `src/layouts/`, `src/lib/`, `catalog.ts`, homepage tests) unchanged except for what you truly need: your own catalog line, and small fixes to a fault you can show. List every shared change in your report. If a homepage test depends on which games are ready, make it read the catalog rather than fixing a number.
- The shared parts are still being reviewed. If you find a fault in them, report it.
- Engines and bots are finished and reviewed. Change one only for a fault you can show, with a test, and report it.
- The first drawing (server HTML) must hold the same space as the real board, so nothing jumps.
- Write the browser tests alongside the screens. Make chance repeatable in tests by replacing `crypto.getRandomValues` or by saved positions.
- Set `ASTRO_TELEMETRY_DISABLED=1`. Playwright and Chromium are installed: never run `playwright install`; pass `--trace off`. Use the `E2E_PORT` given in your task (it uses three ports from there). The machine is shared: run your own spec while working, and the full `npm test`, `npm run build` and `npm run e2e` once at the end.
- No subagents. No new dependencies. Stop only servers you started. Do not push.
- Commit in sensible steps. End each commit message with exactly two lines, with your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`. No model names anywhere else.

## Finish
Write the report file named in your task: what was built, decisions, shared changes, test evidence with commands and results, page weight of each game (compressed bytes of all files the page loads), concerns. Save final screenshots at both sizes to the folder named in your task.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, one line on tests, shared changes, concerns.
