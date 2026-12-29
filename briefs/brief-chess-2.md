# Chess, part 2 of 2: the page, the catalog line, and the phone look of taken pieces

Repository: /home/user/gamingtreasure, branch claude/table-chess (already checked out, dependencies installed). E2E_PORT 4900.
Part 1 is done (0f90e01): table, pieces, settings, ending, tests. 1037 unit tests and the chess, checkers and square-board browser tests pass.
Follow docs/building-a-table.md. The sibling page to copy closely is src/pages/checkers.astro (and its tests in tests/e2e/checkers.spec.ts that cover the page and settings).
Use the words below as they are. Check each against src/games/chess/engine.ts and the table; if one is not true of the game as built, stop and say so.

## 1. The page, src/pages/chess.astro
**How to play**
Trap the other king so that it cannot escape, and you win. That is checkmate. White goes first.
- A king moves one square any way. A queen moves any distance in a straight line or diagonally. A rook moves in straight lines, a bishop diagonally.
- A knight jumps two squares one way and one square to the side, over anything in between.
- A pawn moves one square forward, or two from its first square, and captures one square diagonally forward.
- You may never leave your own king in check.
- Castling: if neither the king nor the rook has moved, nothing stands between them and the king is not in check, does not cross an attacked square and does not land on one, move the king two squares towards the rook.
- En passant: a pawn that has just moved two squares past yours can be captured as if it had moved one, but only on your very next turn.
- A pawn that reaches the far side becomes a queen, rook, bishop or knight, as you choose.

*Moving pieces* (h3): the same paragraph as on the Checkers page.

**When it's a draw** (middle section, one small drawing of the two kings facing each other, made from the chess pieces, like the Checkers drawing): "The game is a draw when a player has no move but is not in check, when the same position comes up three times, when fifty moves each go by with no capture and no pawn moved, or when neither side has enough pieces left to checkmate."

**Questions**
- Is it free? and Is my game saved? (the answers on the Checkers page)
- Can two of us play? "Yes, on the same device. Choose two people in Settings, then start a new game and pass the device over after each turn."

Title "Chess: play free against the bot or a friend | Gaming Treasure". Description: "Play Chess free in your browser, against a bot with three levels or with a friend on the same device. Undo any move as you play. No ads and no sign-up."

## 2. Catalog
`ready: true` for chess in src/games/catalog.ts; remove the `unfinished` exception and its comment in tests/unit/catalog.test.ts; update homepage tests that name or count ready games.

## 3. Taken pieces on a phone
The small taken pieces on each player's line are hard to tell apart on a phone. Screenshot a game with many captures at 360x740 first. If they are hard to read, make them larger or less overlapped, without the line wrapping or the board moving; squares stay 42 px or more. If they already read well, leave them and say so.

## Tests
Write the page tests (as checkers.spec.ts has: how to play, draws, questions, axe on the page) before the page text, and see them fail first.

## Rules
No new dependencies, no subagents, no push. Don't change engines, bots or other games. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. If something is unclear or doesn't fit the code, stop and ask. Commit early and often. End each commit message with exactly these two lines, your own model name in the first:
Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JvifPVRfKE6nwHms67ih7m

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4900 npx playwright test tests/e2e/chess.spec.ts tests/e2e/home.spec.ts --trace off`, with the real pass and fail counts.
Screenshots at scale 2, at 1280x800 and 360x740 (names end -desktop.png and -phone.png), in /tmp/claude-0/s/249287419878/scratchpad/shots/: chess-page (full page), chess-taken. Look at them. Stop any server you started.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, proof results, anything unsure.
