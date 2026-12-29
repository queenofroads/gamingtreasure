# FreeCell, part 1 of 2: the board and playing on it

Worktree /home/user/gt/t-freecell, branch claude/table-freecell. E2E_PORT 4780 (three ports from there).
The rules are finished in src/games/freecell/engine.ts. You build the table. The sibling to follow closely is src/games/solitaire/Table.tsx with its table.css and tests/e2e/solitaire.spec.ts: the same way of tapping, dragging, keyboard, flights, focus and finishing. Read those, the engine, and docs/building-a-table.md first. Part 2 (not yours) adds the rules text, questions and the catalog line.

## Files
- src/games/freecell/Table.tsx, src/games/freecell/table.css
- src/pages/freecell.astro: only the table, heading and `<TableArt cards ... />` for now, copied from solitaire.astro's shape. Keep the catalog `ready: false`; leave a short placeholder-free page (no "coming soon" text). tests/unit/catalog.test.ts expects a page only for ready games: name FreeCell there as the one exception, with a comment that part 2 removes it.
- tests/e2e/freecell.spec.ts

## The board
- One grid of eight equal columns at every size. Top row: cells 1 to 4 on the left, foundations 1 to 4 on the right, with a slightly wider gap between the two groups. Below: the eight tableau columns, all cards face up. No stock, waste, face-down cards or Settings.
- Fits 1280x800 and 360x740 without scrolling at the deal. Phone cards are about 40 px wide and use the pack's small drawings, as Solitaire does. A column of up to 19 cards still fits by closing the steps, always leaving each card's rank and suit readable.
- An empty cell shows a quiet dashed place with its own simple mark (from the page's marks, drawn by us, different from the foundation's coin); an empty column as in Solitaire.
- First drawing (server HTML): the same empty board, so nothing jumps.

## Playing
- `useGame`: slug 'freecell', engine freecell, isState isFreeCellState, options `() => null`, started `s.moves > 0`, cards true, undoStop `() => true`.
- Tap a card to pick it up with everything on it, tap a place to put it. Double tap sends one card to a foundation if it fits, and otherwise to the first free cell. Drag works for one card or a run, from cells and columns. Cards on a foundation stay there: they cannot be picked up, only be a target.
- A tap on a card that is not the head of a proper run says why: "Those cards are not in order." A run longer than can be moved says "You can move N cards at once now." with N from maxRun. The words are read out and also shown under the board for a few seconds, in a place kept free for them, so nothing jumps.
- Names read out: "cell 2", "foundation 1", "column 5". describe tells of the move: "7 of hearts and 2 more moved to column 3." When the move wins, return ''.
- Keyboard and focus exactly as in Solitaire. Escape clears the selection or cancels a drag.
- "Finish" button when canAutoFinish(state) is true, playing foundation moves from both cells and columns, lowest first, as in Solitaire. It must stop and hand the game back if nothing fits.
- When `hasLegalMove` is false and the game is not won: a calm notice in the board, "No moves left. Undo a few, or start a new game." with nothing covering the cards and Undo still working.
- Win: End with heading "You found the treasure!" and "Solved in N moves.", as in Solitaire.

## Tests, written alongside and seen failing first
Deal is the same for the same seed; tap and drag a card to a cell, a column and a foundation; a run moves, and one too long is refused with the right number; double tap; foundation cards stay; Undo back to the first deal; save and reload; New game asks first; Finish plays to the win and counts once; the stuck notice from a saved position; keyboard only; axe; no sideways scroll and every target can be tapped at 360x740; reduced motion; no console errors; no requests to other sites. Saved positions must be real ones: 52 cards, accepted by isFreeCellState.

## Rules
No new dependencies, no subagents, no push. Don't change src/table, Solitaire or the engine; if copying from Solitaire feels wrong somewhere, say so in your report rather than refactoring. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. Own drawings only, from the colours and marks we have. If something is unclear or doesn't fit the code, stop and ask.

## Proof
`npx vitest run tests/unit/catalog.test.ts tests/unit/freecell*.test.ts`, `npm run build`, `E2E_PORT=4780 npx playwright test tests/e2e/freecell.spec.ts tests/e2e/solitaire.spec.ts --trace off`, all passing.
Screenshots at scale 2 in /tmp/claude-0/s/002657796599/scratchpad/shots/tables/: freecell-start, -selected, -long, -stuck, -won, each at 1280x800 and 360x740 (names end -desktop.png and -phone.png). Look at them beside Solitaire's look and improve until they are as good.
Commit in sensible steps, early and often. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, proof results, anything unsure.
