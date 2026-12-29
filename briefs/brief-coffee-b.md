# Coffee B: the Golden Chest card back

Worktree /home/user/gt/coffee-b, branch claude/coffee-gift (coffee A plus the latest games-base). E2E_PORT 4720 (three ports from there).
The Thanks page already stores the setting `golden-chest` = true on the device. This part makes the gift real. Read src/art/{shapes,deck,chest}.ts, src/components/Card.tsx, src/table/{Choice.tsx,TableArt.astro}, src/games/solitaire/Table.tsx (its Settings), src/pages/thanks.astro, src/lib/storage.ts, tests/e2e/coffee.spec.ts and docs/building-a-table.md first.

## 1. The drawing
- `goldenBack(place)` beside `cardBack` in src/art/shapes.ts: same outline, border and size as cardBack (100 by 140, white edge), but a deep coral-red ground, a gold inner frame, and our treasure chest in the middle in gold, with a few small coins. Symmetrical enough to look right upside down is not needed. It must read clearly at 45 px wide: few, bold shapes. Our own drawing, using the existing colours and gradients only.
- In src/art/deck.ts keep the id `card-back`, which tables already point at, but make it a switch:
  `card-back-plain` and `card-back-golden` hold the two drawings, and `card-back` holds one `<use id="card-back-shown" href="#card-back-plain"/>`.
  No table changes its `#card-back` reference.

## 2. src/table/cardBack.tsx
    export function showCardBack(): void       // points #card-back-shown at the right drawing; does nothing if the page has no pack
    export default function CardBackChoice()   // null unless the gift is unlocked
- Unlocked means getSetting('golden-chest', false) === true.
- Setting key `card-back`, values 'golden' and 'plain'. Once unlocked the default is 'golden', so the gift is seen without searching for it. While locked it is always plain, whatever is stored.
- CardBackChoice uses the existing Choice: legend "Card back"; options "Golden Chest" with note "Your thank-you gift", and "Classic" with note "The blue pattern". It changes the cards on the table at once, without a new deal.
- Solitaire: call showCardBack before the first cards are seen, and put <CardBackChoice /> last in its Settings. Nothing about the gift is shown or hinted at while locked.
- Add two sentences to docs/building-a-table.md saying what a card game with face-down cards must do.

## 3. Thanks page
Show the Golden Chest card back beside or below the "is ready on this device" sentence, only when that sentence is shown. About 90 px wide, slightly tilted, `aria-hidden`. It must not push the button off a 360x740 screen.

## 4. Tests, written first and seen failing
- Unit: locked is plain even if 'golden' is stored; unlocked defaults to golden; unlocked with 'plain' stays plain; damaged values are safe.
- Browser, Solitaire: locked shows the plain back and no "Card back" setting; after visiting /thanks the golden back shows on face-down cards and the stock; choosing Classic changes it at once, keeps the game in progress as it was, and lasts after a reload.
- /thanks shows the picture only when the gift is really stored.
- Present tests keep passing; the Solitaire page may not grow by more than 3 KB compressed.

## Rules
No new dependencies, no subagents, no push. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. COFFEE_SETUP stays empty. Don't touch the other games. No "donate", "charity" or "support us". If something is unclear or doesn't fit the code, stop and ask.

## Proof
`npx vitest run`, `npm run build`, `E2E_PORT=4720 npx playwright test tests/e2e/coffee.spec.ts tests/e2e/solitaire*.spec.ts tests/e2e/quality.spec.ts --trace off` (check the exact Solitaire file names), all passing.
Screenshots at scale 2 to /tmp/claude-0/s/002657796599/scratchpad/shots/coffee-b/: solitaire-golden-1280.png, solitaire-golden-360.png, setting-360.png, thanks-1280.png, thanks-360.png. Look at them and improve the drawing until it looks as good as the rest of the pack at both sizes.
Commit after each numbered step. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, results of the proof commands, anything unsure.
