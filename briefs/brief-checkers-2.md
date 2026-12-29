# Checkers, part 2 of 2: who plays, the ending, and the page

Same worktree, branch, port and rules as part 1. First `git merge claude/games-join` (your own commit line as usual) so you have FreeCell and the newest shared parts. Use the words below as they are; if one is not true of the game as built, stop and say so. Follow "Bots or people on one device" in docs/building-a-table.md word for word.

## 1. The board, two small things
- Letters and numbers lie under the pieces, not over them, and corner marks of the last move never cover a letter. A piece may hide its square's letter.
- "You moved c7 to d8 and were crowned." for the person; "Bot moved ... and was crowned." for others.

## 2. Settings (tests first)
- "Who plays": "Against the bot" / "Two people on this device", note "Take turns and pass the device over". Key 'checkers:players', values 'bots' and 'people', first is the default.
- "The bot plays": Easy / Normal / Hard, key 'checkers:level', default Normal. Notes: "Makes mistakes", "A fair match", "Thinks further ahead". It counts from the bot's next turn, and says so.
- "You play": "Dark, and you start" / "Coral, and the bot starts", key 'checkers:side', values 'dark' and 'light'. With coral the board is flipped, so your pieces are at the bottom, and dark is seat 1. Shown only for games against the bot.
- One line below: "Who plays, and your colour, start with your next game."
- With two people: seats are "Dark" and "Coral", the board never turns, both sides can be moved, every word names the colour ("Dark moved c3 to d4."), nothing is counted in the statistics.
- A game keeps its people and its side when a setting changes in the middle, also after a reload.

## 3. The ending
Headings: "You won!" / "The bot won." / "Dark won!" / "Coral won!" / "It's a draw."
Detail, from endReason: captured: "Every piece was captured." blocked: "[You / The bot / Dark / Coral] had no move left." (the side that lost) repetition: "The same position came up three times." quiet: "Eighty turns went by with no capture and no plain piece moved."
The final position stays readable: the end stands beside the board on a desktop, and on a phone in place of what is below it or over the board's lower half, whichever shows more of the last position. Try both and choose by the pictures.

## 4. The page, in the layout of src/pages/freecell.astro
**How to play**
Take all your opponent's pieces, or leave them with no move, and you win. Dark goes first.
- Pieces move one square diagonally forward, on the dark squares.
- To capture, jump over a piece next to yours into the empty square behind it. If you can then jump again, you must.
- If you can capture, you have to. When there is more than one way, choose any.
- A piece that reaches the far side is crowned, and its turn ends. Kings move and capture backwards as well.

*Moving pieces* (h3): Drag a piece where you want it, or tap it and then tap one of the marked squares. Pieces that can move have a thin ring. On a keyboard, use Tab to reach the board, the arrow keys to move around it, Enter or Space to pick up and put down, and Escape to let go.

**When it's a draw** (middle section, one small drawing of two kings facing each other, made from the pieces): "The game is a draw when the same position comes up three times, or when 80 turns go by, 40 each, with no capture and no plain piece moved."

**Questions**
- Is it free? and Is my game saved? (the answers on the FreeCell page)
- Can two of us play? "Yes, on the same device. Choose two people in Settings, then start a new game and pass the device over after each turn."

Title "Checkers: play free against the bot or a friend | Gaming Treasure". Description: "Play Checkers free in your browser, against a bot with three levels or with a friend on the same device. Undo any move as you play. No ads and no sign-up."
Catalog `ready: true`; remove the exception in catalog.test.ts; update homepage tests that name or count ready games.

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4820 npx playwright test tests/e2e/checkers.spec.ts tests/e2e/home.spec.ts --trace off`, with the real counts. Unit: a whole game between two seats at each level finishes.
Screenshots at scale 2, both sizes, in the same folder: checkers-settings, -coral (flipped), -people, -won, -lost, -page (full page). Look at them.
Final message as in part 1.
