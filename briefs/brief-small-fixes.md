# Three small shared fixes

Worktree /home/user/gt/small-fixes, branch claude/small-fixes. E2E_PORT 4740 (three ports from there). Write each test first and see it fail.

1. **A finished game kept on the device is not "Continue playing".** Treasure Word keeps a finished word (`keepFinished`), and the homepage would list it.
   - src/lib/storage.ts: `saveGame(slug, version, data, finished = false)` adds `finished: true` beside version, savedAt and data only when it is true. `savedSlugs()` skips saves with `finished === true`. loadGame reads them as before. Old saves without the field still count as unfinished.
   - src/table/useGame.ts: pass whether the game is over wherever it saves.
   - src/pages/index.astro: the inline check must agree and skip them too.
   - Tests: unit for storage; browser for the homepage (a finished save: no "Continue playing" and no space held for it; an unfinished one: as today); table test with `&keep=yes` in tests/e2e/table.spec.ts.
2. **A daily game ignores `?seed=`.** In src/table/useGame.ts, when `keepFinished` is set, a seed in the address is neither used nor allowed to skip the save, so today's word cannot be replayed and counted twice. Games without `keepFinished` are unchanged. Test with the harness: finish with `&keep=yes`, open the same address again with a seed, and the finished game is shown, still counted once. Change any present test that relies on the old way, and say which.
3. **Two-word titles stay on one line in the game bar.** "Crazy Eights" wraps at 740 to 768 px wide with five tools (Back to games, New game, Undo, Rules, Settings). Fix it in src/table/table.css, for example by using the compact bar at a wider size. The longest title is "Chinese Checkers", and that must fit too with all five tools at every width from 320 to 1280, with no sideways scroll and tools at least 44 px high. Solitaire at 360 and 1280 must look exactly as before. Test at 320, 600, 740, 768, 820, 900, 1024 and 1280 (the harness may set the title from the address).

Read docs/building-a-table.md first, and correct it where these change what it says.

Rules: no new dependencies, no subagents, no push. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. Touch nothing under src/games except where a call must change. If something is unclear or doesn't fit the code, stop and ask.

Proof: `npx vitest run`, `npm run build`, `E2E_PORT=4740 npm run e2e -- --trace off`, all passing.
One commit per fix. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, proof results, anything unsure.
