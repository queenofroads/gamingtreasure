# Gaming Treasure: Eleven Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the 11 remaining launch games in the approved look.

**Architecture:** Every game is a pure engine, an optional bot and a Preact table. Engines come first, in four separate worktrees, because they touch no shared files. Then the parts every table shares are taken out of Solitaire, then the tables are built in the same four groups, then everything is joined and reviewed together.

**Tech Stack:** As in `2026-12-28-first-look.md`.

**Spec:** `docs/superpowers/specs/2026-12-28-gaming-treasure-design.md`, section 5.

The owner approved the look and asked for all 11 on 28 December 2026.

## Global Constraints

- Everything in Global Constraints of `2026-12-28-first-look.md` still applies.
- Engines and bots import no browser, storage or UI code. All chance comes from `createRandom(seed)`, never `Math.random`. State is plain JSON.
- `apply` never mutates and returns the identical object for an illegal move. `legalMoves` and `apply` always agree.
- Each engine exports `is<Game>State(d: unknown): d is State`, which rejects damaged data without throwing and accepts every reachable state.
- Bots receive only a view built by `viewFor(state, seat)` that contains nothing a person in that seat could not know. The same view, level and seed give the same move.
- Bot effort is limited by a count of positions, not by the clock. Hard stays under about one second on this machine.
- No brand names. Words are family-safe.

## Review Focus

1. A bot asked to move in an awkward position (no good move, one legal move, near the end) always returns a legal move.
2. A damaged or older save never crashes a game.
3. Local midnight, a changed clock or a daylight-saving change never skips, repeats or breaks the daily word.
4. Large boards on a 360 px phone stay playable: Minesweeper large and chess squares.
5. Leaving or starting a new game while a bot is thinking never lets the old move land in the new game.

## Phase A: engines and bots (four groups at once)

Files per game: `src/games/<slug>/engine.ts`, `src/games/<slug>/bot.ts` where listed, `tests/unit/<slug>.test.ts`. Interfaces: `Engine`, `TurnEngine`, `BotLevel` in `src/games/types.ts`; `DeckCard`, `fullDeck`, `shuffledDeck` in `src/games/cards.ts`. The engine is exported as the slug in camelCase. Bots export `chooseMove(view, level: BotLevel, random: () => number): Move`.

Every game: rule tests written first, a random-play test over many seeds checking the constraints above, and for games with bots a bot-only run of many full games that all finish legally.

### Task A1: Minesweeper, Sudoku, Hangman, Treasure Word

- **Minesweeper:** options `{ size: 'small' | 'medium' | 'large' }`: 9x9 with 10 mines, 16x16 with 40, 16 wide x 30 tall with 99. Mines are placed at the first reveal, so that cell and its neighbours are clear. Moves: reveal, flag, chord. Zero cells open outward. Win when every safe cell is open.
- **Sudoku:** options `{ level: 'easy' | 'medium' | 'hard' }` with 40 to 45, 32 to 36 and 26 to 30 clues. Exactly one solution, proved by a solver. Moves: set, clear, toggle note; setting a number clears that note from its row, column and box. Givens cannot change. `conflicts(state)` lists clashing cells. Creation under one second.
- **Hangman:** six wrong guesses lose. At least 300 words in at least 6 categories; the category is shown. Avoids repeating recent words given a list of them.
- **Treasure Word:** six letters, seven tries. Marks `coin` (right place), `compass` (elsewhere), `none`, with repeated letters counted correctly. `dayNumber(date: Date): number` from the local calendar date, 1 January 2027 being day 1; `wordForDay(day)` works for any day, including earlier ones, and does not repeat within the list. At least 400 common, family-safe answers in a fixed shuffled order. Guesses must be in a permissively licensed word list, stored apart from the engine so it can load separately; its licence is recorded. `shareText(state, day)` never reveals letters.

### Task A2: FreeCell, Crazy Eights

- **FreeCell:** standard deal, 4 cells. Moves carry a count; a run may move only if (free cells + 1) x 2^(empty columns, not counting an empty target) allows it. Helpers `foundationMove` and `canAutoFinish` as in Solitaire.
- **Crazy Eights:** options `{ bots: 1 | 2 | 3 }`; 7 cards each with 1 bot, otherwise 5. Match suit or rank; an eight is always playable and names a suit. A player who cannot play draws until able to, and may not draw when able to play. An empty stock is refilled from the discards under the top card; with nothing left to draw, pass. If everyone passes in turn, the lowest hand wins (eights 50, court cards 10, aces 1), ties shared. The starting card is not an eight. Bot has one level.

### Task A3: Four in a Row, Checkers, Chess

- **Four in a Row:** 7 columns, 6 rows. Options for this and the next two: `{ first: 0 | 1 }`.
- **Checkers:** 8x8 on dark squares, 12 each. Captures are forced and multi-jumps must be finished; any capture may be chosen. Reaching the far row crowns the piece and ends the turn. Kings move one square either way. No moves loses. Draw after 80 single turns without a capture or a man moving, or on the third repeat.
- **Chess:** full rules with castling, en passant and choice of promotion. Draws by stalemate, third repeat, 50 moves and insufficient material, applied automatically. Tests include move counts from the starting position (20, 400, 8902, 197281) and the position `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -` (48, 2039, 97862). `moveName(state, move)` gives standard notation; `inCheck(state)`.
- **Bots:** search with levels that differ clearly. Hard beats easy in at least 9 of 10 seeded games; easy makes human-like slips but does not ignore a win on the spot in Four in a Row.

### Task A4: Hearts, Spades

- **Hearts:** pass three left, right, across, then none, repeating. Two of clubs leads. No points on the first trick unless there is no choice. Hearts cannot be led until broken unless only hearts remain. Hearts 1 each, queen of spades 13. Taking all 26 gives the other three 26. The game ends when someone has 100 or more; lowest wins, and a tie for lowest plays another hand.
- **Spades:** seats 0 and 2 against 1 and 3. Each bids 0 to 13, 0 being nil. Spades are trumps and cannot be led until broken unless only spades remain. A made contract scores 10 per bid trick and 1 per extra; missed loses 10 per bid trick. Nil gains or loses 100; a failed nil's tricks count for the partner's contract. Every 10 bags costs 100. First to 500 wins, the higher score if both reach it, and another hand if tied.
- **Both:** the state keeps the finished trick, so the table can show it, and the deal rotates.
- **Bots:** three levels. Over many seeded games hard scores better than easy by a clear margin.

### Task A5: Chinese Checkers (added by the owner on 28 December 2026)

- Slug `chinese-checkers`, category board, players text "Bots or same device", placed after Checkers. It is the 13th game.
- The usual six-pointed star of 121 holes with 10 pieces each. Options `{ players: 2 | 3 | 4 | 6, first: number }`. Two sit opposite, three in alternate points, four in two opposite pairs, six in every point. Everyone plays for themselves.
- A turn is one step to a neighbouring empty hole, or a chain of hops over single adjacent pieces of any colour into the empty hole beyond, stopping wherever the player likes. Nothing is captured. A move may not end where it began.
- A piece may pass through any hole. It may stop only in its own start point, its own goal point or the middle; once in its goal it may move within the goal but not leave.
- A player wins by filling the goal point. For the first 30 rounds that takes all ten of the player's own pieces. After 30 complete rounds, to stop a stay-at-home piece blocking a win, a goal also counts as filled when every hole in it is taken and at least one of the pieces is the player's own. The game ends at the first winner. A player with no move passes.
- If 300 rounds pass with no winner, the player with the shortest total distance left wins, ties shared.
- Bots: three levels. Hard beats easy in at least 9 of 10 seeded two-player games, and bots always bring their last pieces home.

- [ ] For each group: tests first, build, full suite, commit. Then a separate reviewer for each group.
- [ ] Join the four branches after First Look Task 6 is accepted. Solitaire then uses the shared card type.

## Phase B: shared table parts

### Task B1

- [ ] Take the game bar, settings dialog, win panel, saving with undo, drag handling and result counting out of Solitaire into shared pieces, with Solitaire's browser tests unchanged and passing. Add a seat panel for bots, a level setting, and a background worker that runs `chooseMove` and drops answers to cancelled questions.

Exact names are written into this plan once Task 6 has settled the code they come from.

## Phase C: tables (the same four groups at once)

- [ ] Each game gets `src/games/<slug>/Table.tsx`, `src/pages/<slug>.astro` with rules and questions, and browser tests for start, finish, save and resume, keyboard play, accessibility and a 360 px phone.
- [ ] Chess, Checkers and Four in a Row offer a bot or two people on one device.

## Phase D: joining up

- [ ] All 13 games are ready in the catalog. The main homepage button becomes "Play today's word"; "Surprise me" can reach every game.
- [ ] Whole-site review, fixes, push, and a private playable preview for the owner.
