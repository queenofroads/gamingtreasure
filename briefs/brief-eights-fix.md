# Crazy Eights: one fix

Worktree /home/user/gt/t-eights, branch claude/table-eights. E2E_PORT 4600 (three ports from there).
**Fault:** tap an eight while the cards are still being dealt (up to about half a second after they appear) and the "Choose the next suit" box opens partly off the right edge of a phone and stays there, so Diamonds and Clubs are out of reach. Happens every time at 360 and 390 px wide.
**Cause:** `placeSuits()` in src/games/crazy-eights/Table.tsx measures the card with getBoundingClientRect while it is still flying.
**Change:** work out the box's place from where the card will rest (offsetLeft and offsetTop of its unmoved place, not the moving picture), so it is right at once. It must also be right for an eight that was just drawn, after the window changes size, and in a long hand of several rows. Resting cards must get the same place as before.
**Test first, seen failing:** phone, motion on: tap an eight straight after the deal, and all four suits are inside the screen and can be tapped. The same for an eight just drawn. Choose the deal by a fixed seed or saved position, as the other tests in tests/e2e/crazy-eights.spec.ts do.
**Rules:** change only that table and its tests. No subagents, no push. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. If something doesn't fit, stop and ask.
**Proof:** `npm run build`; `E2E_PORT=4600 npx playwright test tests/e2e/crazy-eights.spec.ts --trace off`, all passing.
One commit, ending with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status, commit, proof results, anything unsure.
