# FreeCell, part 2 of 2: the page

Same worktree and rules as part 1. Use the words below as they are; if one is not true of the game as built, stop and say so.

1. `src/pages/freecell.astro`, in Solitaire's layout (`guide`, sections how / a middle one / questions):

**How to play**
Build four foundations, one for each suit, from ace up to king. Get all 52 cards there and you win. Every card is face up from the start, so it's all about planning.
- In the eight columns, place a card on one that is one higher and the other colour, such as a red 6 on a black 7.
- The four cells at the top left hold one card each. Use them to get a card out of the way.
- Any card can go in an empty column.
- Once a card is on a foundation, it stays there.

*Moving cards* (h3): Drag a card where you want it, or tap it and then tap one of the marked places. Double-tap a card to send it to a foundation or, if it doesn't fit there, to a free cell. On a keyboard, use Tab to reach a card, Enter or Space to pick it up and put it down, and Escape to let go.

**How many cards can move together** (middle section, with two small drawings made like Solitaire's: one of four empty cells, one of two filled and two empty)
- Four empty cells: "With **four empty cells** you can move five cards in a row at once: one more than the cells you have free."
- Two empty: "With **two empty cells** you can move three. The fuller your cells, the harder it gets, so empty them when you can."
- Then: "Each empty column doubles the number, unless that column is where the cards are going."

**Questions**
- Is it free? (Solitaire's answer)
- Can every deal be won? "Nearly every one. Only about one deal in 80,000 can't be solved. If you get stuck, undo a few moves and try another way." 
- Is my game saved? (Solitaire's answer)

2. Catalog `ready: true`; remove the exception in tests/unit/catalog.test.ts; update homepage tests that count or name ready games.
3. Tests: the numbers in the middle section agree with the engine's maxRun (unit test: 4 free = 5, 2 free = 3, doubled with an empty column, not when it is the target); the page's words pass axe; the homepage opens FreeCell.

Proof: `npx vitest run`, `npm run build`, `E2E_PORT=4780 npx playwright test tests/e2e/freecell.spec.ts tests/e2e/home.spec.ts --trace off`, all passing. Screenshots freecell-page-desktop.png and -phone.png (full page) in the same folder; look at them.
