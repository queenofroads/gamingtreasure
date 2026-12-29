# Chess, part 1 of 2: the pieces, and playing

Worktree /home/user/gt/t-chess, branch claude/table-chess. E2E_PORT 4900 (three ports from there).
The rules and bot are finished: src/games/chess/engine.ts, position.ts, bot.ts. The board is finished: src/table/SquareBoard.tsx. The sibling to follow closely is src/games/checkers/ (Table.tsx, pieces.ts, table.css, page, tests), with docs/building-a-table.md, word for word. Everything Checkers has, Chess has in the same way: Settings (keys chess:players, chess:level, chess:side with 'white' and 'black'), two people, flipped board, hints, ending beside the board, statistics. Part 2 (not yours) is the page's words and the catalog line.

## The board, two additions (tests first; Checkers must look and work as before)
- `alert?: number | null`: marks one square with its own shape (a coral frame with a small mark, not colour alone) and adds "in check" to its spoken name.
- A piece that can be taken gets its own mark, four gold corner brackets round it, so it can't be taken for the picked piece with its full ring. The last move's corner marks must stay clearly different: smaller and sand coloured.

## Files
- src/games/chess/pieces.ts (pure), Table.tsx, table.css, bot.worker.ts, and the piece drawings
- src/pages/chess.astro with only table and heading; exception in tests/unit/catalog.test.ts with a comment that part 2 removes it
- tests/unit/chess-pieces.test.ts, tests/e2e/chess.spec.ts

## Pieces
- Six drawings of our own, as symbols, from the cover's style: `king` and `knight` in src/art/shapes.ts are the start; draw queen, rook, bishop and pawn to match. White is ivory with a dark edge, black is night with a seaglass edge. Each must be told apart at 42 px by its outline alone, on both square colours. Nothing copied from an existing chess set.
- `piecesOf(state): { id, square, kind, side }[]` follows `state.moves` from the start, so that ids last through captures, en passant, castling (king and rook both move) and promotion (the pawn keeps its id and changes kind). Unit test: 200 random games agree with `state.board` after every move, and no id changes hands.

## Playing
- Tap, drag and keyboard as in Checkers. Targets from `movesFrom`. Castling is a move of the king by two squares. Names: "white knight", "your" is not needed.
- **Promotion:** the pawn shows on its new square and a small choice opens beside it, inside the board: Queen, Rook, Bishop, Knight, with drawings and words, focus on Queen, arrows between them, Escape takes the pawn back. Nothing is played before the choice. It must fit at 360 px, on every file and either way round.
- **Hints when a tap can't be done:** a piece with no move while in check: "You're in check. The marked pieces can help." A piece that is pinned (it has moves by its own way of moving, but none is legal): "That would leave your king in check." Otherwise "That piece can't move now." Find out which from the position; test each.
- `alert` is the square of the king in check. "Check." is read out once with the move.
- `describe` in plain words, not notation: "You moved the knight from g1 to f3.", "Bot took your bishop on c4 with the queen.", "You castled on the king's side.", "... and became a queen." With two people, "White" and "Black".
- Taken pieces stand in small drawings on each player's line in Seats, by value, with the name count in words for a screen reader ("took 2 pawns, 1 knight"). At 360 px they overlap rather than wrap.
- White starts. chess:side 'white' "White, and you start" is the default, 'black' "Black, and the bot starts" flips the board and makes the bot (seat 1) white.
- **Ending**, headings as in Checkers with White and Black. Detail from endReason: checkmate "Checkmate." stalemate "Stalemate: [You / The bot / White / Black] had no move, but was not in check." (with "were" for You) repetition "The same position came up three times." fifty-moves "Fifty moves each went by with no capture and no pawn moved." material "Neither side has enough pieces left to checkmate."
- The hard bot may think for a while: the page stays quick, "Thinking" shows, and Undo and New game work meanwhile.

## Tests, written alongside and seen failing first
All that tests/e2e/checkers.spec.ts covers, plus: castling both sides, either colour; en passant; promotion by tap, drag and keyboard, each of the four, and Escape; the check mark and its words; each hint; pinned pieces; every ending from saved positions reached by real moves (the state is checked by isChessState, so build them by playing moves through the engine); taken pieces after Undo; every square at least 42 px at 360x740.

## Learned from Checkers (all in its code now; do the same)
- On a phone held sideways (667x375, 740x360, 844x390) the end stands beside the board, whole and in view; squares stay at 42 px or more and the page scrolls. Test it as checkers.spec.ts does.
- With two people chosen, Settings shows only who plays.
- Squares and pieces are drawn before the fonts and pieces arrive without anything jumping.

## Rules
No new dependencies, no subagents, no push. Don't change engines, bots or other games. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. If something is unclear or doesn't fit the code, stop and ask. Commit early and often, the board's additions first, then the pieces, then the game. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4900 npx playwright test tests/e2e/chess.spec.ts tests/e2e/checkers.spec.ts --trace off`, with the real pass and fail counts.
Screenshots at scale 2 in /tmp/claude-0/s/002657796599/scratchpad/shots/tables/: chess-start, -selected (with something to take), -check, -promote, -black (flipped), -won, each at 1280x800 and 360x740 (names end -desktop.png and -phone.png). Look at them, above all at the pieces, and improve until they are as good as the cover drawing.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, proof results, anything unsure.
