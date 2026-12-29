# Checkers, part 1 of 2: a shared square board, and playing on it

Worktree /home/user/gt/t-checkers, branch claude/table-checkers. E2E_PORT 4820 (three ports from there).
The rules and the bot are finished: src/games/checkers/engine.ts, rules.ts, bot.ts. You build the table. Read first: docs/building-a-table.md (follow it word for word), src/table/ (people.ts, bots.ts, flight.ts, drag.ts, Seats.tsx, table.css), tests/harness/Coins.tsx, and as finished siblings src/games/crazy-eights/Table.tsx (bots) and src/games/sudoku/Table.tsx (a grid with the keyboard).
Part 2 (not yours) adds Settings, bot levels, two people on one device, the ending's wording, the rules text and the catalog line. Chess will use your board next, so nothing about checkers may be in it.

## Files
- src/table/SquareBoard.tsx and src/table/square-board.css: the shared board
- src/games/checkers/pieces.ts (pure), Table.tsx, table.css, bot.worker.ts
- src/pages/checkers.astro: only table, heading and `<TableArt />` for now. Keep the catalog `ready: false`, with no "coming soon" text. tests/unit/catalog.test.ts expects a page only for ready games: name checkers there as an exception, with a comment that part 2 removes it.
- tests/unit/checkers-pieces.test.ts, tests/e2e/checkers.spec.ts

## SquareBoard
Draws 64 squares and the pieces it is given; knows no rules. Squares are numbered 0 to 63 from the top left, as in both engines.
Props: `label` (name of the grid); `flipped` (seat 0 plays from the far side: the board is drawn turned round, numbers stay the same); `pieces: { id: string; square: number; name: string; drawing: ComponentChildren }[]`; `selected: number | null`; `targets: ReadonlySet<number>` (where the picked piece may go); `movable: ReadonlySet<number>` (squares whose piece can be picked up now); `last: readonly number[]` (squares of the last move); `squareName(square)`; `onSquare(square)`; `onDrop(from, to)`; `children` for a notice over the board.
- One role="grid" with rows and gridcells and a roving tabindex: one Tab stop, arrows move by what is seen on screen (also when flipped), Home and End within the row, Enter or Space is onSquare. Escape is the table's.
- A cell's accessible name: square name, then the piece's name or "empty", then "selected", "can move" or "can go here" as it applies. Example: "c3, your piece, can move".
- Letters a to h and numbers 1 to 8 are drawn small inside the edge squares, aria-hidden, correct when flipped.
- Marks tell by shape as well as colour: selected = a gold ring; a target = a gold dot, or a gold ring round a piece that would be taken there; the last move = a soft sand tint with corner marks. `movable` pieces get a thin seaglass ring.
- Pieces are laid over the squares with a lasting `data-card={id}`, and move with createFlight, as in Solitaire. No motion with reduced motion. Dragging uses beginDrag with the target squares as open piles; a drop elsewhere glides home. Dragging and tapping both work with mouse and finger, and the page does not scroll while a piece is dragged.
- Size: square cells, as large as fits. 1280x800 and 360x740 show players, board and bar with no scrolling. At 360 wide a square is at least 42 px. Same size in the first drawing, without pieces, so nothing jumps.

## Checkers
- `piecesOf(state): { id, square, king, side }[]` in pieces.ts follows `state.moves` from the start so each piece keeps its id ("d1" to "d12", "l1" to "l12"). Take the captured squares from `captured` in the rules. Unit test: for 30 random full games, after every turn the pieces agree with `state.board`, and no id changes hands.
- Look: like the cover drawing `checkers()` in src/art/games.ts: sand and deep lagoon squares, night pieces with a seaglass ring, coral pieces with a light ring, and a king as two stacked discs with a gold crown. Put the piece drawings in the page once as symbols and use them; no gradients that stop working when hidden.
- `withPeople` from the start (key 'checkers:players', people never chosen yet as there is no Settings), seat 0 dark, `options: () => ({ first: 0, people: false })`, level 'normal', `started`, `isBot`, `undoStop`, `counts` and `takeBack` exactly as the guide says.
- Tap a piece to pick it, tap a target to move. Tapping another of your movable pieces picks that one; tapping the picked one, or Escape, lets go.
- Jumps: a move is a whole path. Keep the steps chosen so far. The targets are the next landing squares of all legal moves that begin with those steps, plus any final square that only one of those moves ends on. If after a tap one legal move remains, play it whole. If several remain, show the piece on the landing square and wait for the next tap; Escape goes back to the start.
- Forced captures: when a capture is on, only pieces that can capture are movable. Tapping another of your pieces says "You have to capture. The marked pieces can." It is read out and shown for a few seconds in a place kept free for it. A piece with no move says "That piece can't move now."
- describe: "You moved c3 to d4.", "Bot captured 2 pieces, a5 to e5.", with "and was crowned" when it happens. Return '' if it ends the game.
- Seats: "You" with the dark piece drawn small and "N left"; "Bot" the same with coral.
- Ending for now: End with heading "You won!", "The bot won." or "It's a draw.", stats and onAgain. Part 2 adds the reason.

## Tests, written alongside and seen failing first
Unit as above. In the browser, at both sizes: a tap and a drag move a piece and the bot answers; a second quick tap does not move for the bot; a target and Escape; a forced capture and its words; a double jump with one way on, and one that branches (from saved positions reached by real moves, accepted by isCheckersState); crowning; Undo takes back yours and the bot's; save and reload; New game asks first; a win and a loss from saved positions near the end, counted once; keyboard only, with arrows also right on a flipped board (test the board itself in tests/harness if the game cannot flip yet); axe; no sideways scroll and squares of at least 42 px at 360x740; reduced motion; no console errors; no requests to other sites. The bot in tests: fix `crypto.getRandomValues`, as the guide says.

## Rules
No new dependencies, no subagents, no push. Don't change the engine, bot or other files in src/table; if one gets in your way, stop and ask. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. Own drawings only. If something is unclear or doesn't fit the code, stop and ask.

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4820 npx playwright test tests/e2e/checkers.spec.ts --trace off`, all passing. Report the real pass and fail counts.
Screenshots at scale 2 in /tmp/claude-0/s/002657796599/scratchpad/shots/tables/: checkers-start, -selected, -capture (a branching jump), -kings, -won, each at 1280x800 and 360x740 (names end -desktop.png and -phone.png). Look at them beside Solitaire and the cover drawing, and improve until they are as good.
Commit in sensible steps, the board first. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, proof results, anything unsure.
