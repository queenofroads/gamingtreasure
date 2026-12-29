# Hearts, part 2 of 2: clearer scores, Settings, and the page

Same worktree, branch, port and rules as part 1. First `git merge claude/games-join` (your commit lines as usual). Use the words below as they are; if one is not true of the game as built, stop and say so. One commit per section. Write tests first this time and see them fail.

## 1. Clearer scores (mine to correct: the brief's "24 · +5" can't be understood)
- Each bot's box: "47 points", and below it "+13 this hand", only when it is more than 0. The place is kept, so nothing jumps. The person's own line the same: "You  47 points  +13 this hand  To play". "1 point" in the singular. All must fit at 360 wide.
- On the score sheet and at the end the boxes show only the total.
- While passing, the empty circle holds an arrow, drawn by us, that points to who gets the cards (left, across or right), so that the direction is seen as well as read.

## 2. Settings
- "The bots play": Easy "Make mistakes" / Normal "A fair match" / Hard "Count the cards", key 'hearts:level', default Normal, and the line "This counts from the bots' next turn."
- `<CardBackChoice />` last, as the guide says. Test that nothing of it shows while locked.

## 3. The page, in the layout of src/pages/freecell.astro
**How to play**
Take as few points as you can. When someone reaches 100, the player with the fewest points wins.
- Each hand starts with 13 cards each. Pick three to pass on: to the left, then to the right, then across. Every fourth hand, nobody passes.
- The two of clubs starts. Follow the suit that was led if you can. If you can't, play any card.
- The highest card of the suit that was led takes the trick and leads the next one.
- You can't lead a heart until one has been played, unless you have nothing else.
- On the first trick you can't play a card that costs points, unless you have nothing else.

*Playing cards* (h3): Tap a raised card to play it. To pass, tap three cards and then the button. A finished trick is cleared away by itself, or at once if you tap it. On a keyboard, use Tab to reach your cards, the arrow keys to move along them, and Enter or Space to play.

**What costs points** (middle section, small drawings from the pack: a heart card; the queen of spades; both together)
- "Every **heart** costs 1 point."
- "The **queen of spades** costs 13."
- "**Shooting the moon:** take every heart and the queen of spades in one hand, and you get nothing while everyone else gets 26."

**Questions**
- Is it free? and Is my game saved? (the answers on the FreeCell page)
- What if two players tie? "If the lowest score is shared when someone reaches 100, you play another hand until one player is ahead."
- Do the bots see my cards? "No. They know only what a player in their seat would know."

Title "Hearts: play free against three bots | Gaming Treasure". Description: "Play Hearts free in your browser against three bots, with three levels. Pass three cards, dodge the queen of spades, or shoot the moon. No ads and no sign-up."
Catalog `ready: true`; remove the exception in catalog.test.ts; update homepage tests that name or count ready games.

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4860 npx playwright test tests/e2e/hearts.spec.ts tests/e2e/home.spec.ts --trace off`, with the real counts.
Screenshots at scale 2, both sizes, same folder: hearts-pass, -turn, -trick, -score again, and -settings, -page (full page). Look at them.
Final message as in part 1.
