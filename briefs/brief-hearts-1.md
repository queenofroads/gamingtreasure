# Hearts, part 1 of 2: a shared table for trick games, and playing on it

Worktree /home/user/gt/t-hearts, branch claude/table-hearts. E2E_PORT 4860 (three ports from there).
The rules and bots are finished: src/games/tricks.ts, src/games/hearts/engine.ts, bot.ts. You build the table. Read first: docs/building-a-table.md (follow it word for word, above all its notes on Hearts), src/table/, and the finished sibling src/games/crazy-eights/Table.tsx with table.css and tests/e2e/crazy-eights.spec.ts: same look, cards, small fans, flights, focus and hints.
Part 2 (not yours) adds Settings (bot level, card back), the rules text and the catalog line. Spades will use your shared table next, so nothing about Hearts may be in it.

## Files
- src/table/TrickTable.tsx and src/table/trick-table.css: the shared table
- src/games/hearts/Table.tsx, table.css, bot.worker.ts
- src/pages/hearts.astro: only table, heading and `<TableArt cards />` for now. Keep the catalog `ready: false`, with no "coming soon" text. tests/unit/catalog.test.ts expects a page only for ready games: name hearts there as an exception, with a comment that part 2 removes it.
- tests/e2e/hearts.spec.ts

## TrickTable
Draws what it is given; knows no rules. Seats run clockwise: 0 the person at the bottom, 1 left, 2 across, 3 right.
Props: `seats` (four of `{ name, line, held }`: `line` is any content such as points, `held` the cards in that hand), `turn`, `thinking`, `trick: Play[]`, `winner: number | null`, `hand: DeckCard[]`, `playable: ReadonlySet<string>`, `picked: ReadonlySet<string>`, `onCard(card)`, `onTrick()`, `panel` (words and buttons in the middle, below the trick), `children` (put in place of the trick and hand: a score sheet or the end).
- Three bots in one row at the top, in the order left, across, right, each with name, a small fan of card backs, the count and `line`. The person's own `line` stands just above their hand. Use Seats if it fits, otherwise the same markup and classes, with the turn told in words.
- The trick is four places in a diamond in the middle: each card lies toward the seat that played it, slightly overlapping, all ranks and suits readable. A played card flies there from its hand. When the trick is finished, the winning card gets a gold ring.
- The hand is sorted as the engine gives it. On a desktop it is one row, overlapping if needed. At 360 wide it is two rows of at most seven, cards at least 44 px wide, with every rank and suit readable. When it is the person's turn, cards that can be played are raised, as in Crazy Eights; others stay readable, not faded away. The hand keeps its height as it empties, so nothing jumps.
- One Tab stop per group and arrow keys within the hand, as in Crazy Eights. Card names: "queen of spades, can be played", "..., picked".
- 1280x800 and 360x740 show everything without scrolling. Same size in the first drawing.

## Hearts
- `useGame` slug 'hearts', cards true, options `() => null`, `started` and `undoStop` exactly as the guide gives them. `useBots` level 'normal', isBot seat > 0. Names: You, Pearl (left), Finn (across), Marlow (right). showCardBack as the guide says; the Settings line for it comes in part 2.
- **Passing:** panel "Pick three cards to pass left to Pearl." (right to Marlow, across to Finn). Tapping picks a card or puts it back; a fourth tap says "Three is enough. Put one back first." The button "Pass 3 cards" works only with three picked. Then the three received cards are marked until the first trick is collected, and the panel says who gave them: "Marlow gave you the marked cards." In a hand without passing: "No passing this time."
- **Playing:** `playable` from `legalCards` for seat 0 when it is seat 0's turn and the trick is not full. A tap on another card says why, in these words: "You have to follow clubs." / "The two of clubs starts the hand." / "Hearts can't be led yet." / "No points on the first trick." Work out which one is true from the position, and test each. Say and show it as Crazy Eights does.
- **A finished trick** stays 1.4 s with "Pearl takes it." and ", 5 points" when it holds points, then play `collect`. A tap on the trick or the panel's "Go on" button collects at once. The timer runs only in a page that is seen, belongs to that exact position (check `game.live()`), and is cleared by Undo, New game and unmounting. No bot turn starts before it.
- **line** for each seat: the total score, and what the seat has taken this hand: "24 · +5". In words for a screen reader: "24 points, 5 this hand".
- **After a hand** (phase finished, game not over): a score sheet in place of trick and hand: a real table with a row per hand and the totals, the newest row marked, a line "Pearl shot the moon! 26 points for everyone else." when it is so, and the button "Next hand". Many hands scroll inside the sheet, newest in view.
- **The end:** End with heading "You won with the fewest points!" or "Pearl won with the fewest points.", the four totals as its detail, stats and onAgain.
- **describe:** "Pearl played the queen of spades." and for the person's own likewise; after a pass, "You passed three cards left to Pearl. You got the 4 of clubs, ..."; collect: "Pearl takes the trick, 5 points." Add "Your turn." when it becomes theirs. Bots' passing says nothing about which cards.
- Nothing on the page, in any attribute or label, may tell what a bot holds or passed. Use ids for bots' cards that don't name the card (their place in the hand is enough for the flight; the played card can start from the seat's fan).

## Tests, written alongside and seen failing first
In the browser at both sizes: pick, put back, a fourth card, pass each way (left, right, across, none) from saved positions reached by real moves; each of the four refusals; a second quick tap does not play for a bot; a trick is collected by itself, by a tap, and not twice; Undo during the wait, after a trick, and back to the pass; save and reload during passing, in a trick, on a full trick and on the score sheet; next hand; a moon; the end as winner and as loser, counted once; New game asks first; keyboard only through a whole trick and the pass; no bot card named anywhere in the page's HTML; axe; no sideways scroll and targets that can be tapped at 360x740; reduced motion; no console errors; no requests to other sites. Saved positions must pass isHeartsState. Bots in tests: fix `crypto.getRandomValues`, as the guide says.

## Rules
No new dependencies, no subagents, no push. Don't change engines, bots or other files in src/table; if one gets in your way, stop and ask. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. Own drawings only. If something is unclear or doesn't fit the code, stop and ask.

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4860 npx playwright test tests/e2e/hearts.spec.ts --trace off`, all passing. Report the real pass and fail counts.
Screenshots at scale 2 in /tmp/claude-0/s/002657796599/scratchpad/shots/tables/: hearts-pass, -turn, -trick (finished), -score (a score sheet with several hands), -won, each at 1280x800 and 360x740 (names end -desktop.png and -phone.png). Look at them beside Crazy Eights and improve until they are as good.
Commit in sensible steps, the shared table first. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, proof results, anything unsure.
