# SDD ledger — plan: docs/superpowers/plans/2026-12-28-first-look.md
Spec: docs/superpowers/specs/2026-12-28-gaming-treasure-design.md (read). Branch: claude/gaming-treasure-design (not main).
Commit trailers required: Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com> / Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di

## Pre-flight
| Pair / task | Produces vs consumes | Finding |
|---|---|---|
| 1-2 | Engine, createRandom, shuffle used by solitaire | agree |
| 1-4 | GAMES, searchGames used by homepage | agree |
| 2-5 | SolitaireState, moves, foundationMove, canAutoFinish used by table | agree; no validator defined for loadGame - ruling A |
| 3-4 | savedSlugs feeds Continue playing | may hold slugs that are unready - ruling B |
| 3-5 | loadGame/saveGame/recordResult | win could be counted again on reload - ruling C |
| 4-5 | Base.astro; homepage links /solitaire before it exists | acceptable between tasks |
| 4-6, 5-6 | styles modified in 6 | sequential, no conflict |
| 1 self | e2e script exists before playwright config (Task 4) | vitest must only collect tests/unit - ruling D |
| 2,3,4,6 self | tests against interfaces | agree |
| 5 self | near-won stored position test needs state to pass validation | full 52-card state satisfies A |

Ruling A: Task 5 defines isSolitaireState in engine.ts (52 unique ids, right shape) - loadGame needs a guard - small move if wrong.
Ruling B: homepage shows only ready games from savedSlugs - avoids dead links - trivial.
Ruling C: on a win, record once and clearGame immediately - prevents double counts - trivial.
Ruling D: vitest include = tests/unit/**/*.test.ts - keeps suites apart - trivial.

## Progress
Task 1: implemented 1a20a41..c3bb65d, in review. Ruling: subagents credit their own model in trailer - accurate - trivial. Ruling: 'players' says '1 player' (spec s4) - trivial. Note: npm audit 9 build-time advisories, no non-downgrade fix - revisit at final.
Audit advisories: only build-time parsers of our own markup, nothing shipped - accepted.
Task 1: complete (commits 1a20a41..c3bb65d, review clean)
Task 1: minor (deferred): no pinned seed output test for createRandom/shuffle
Ruling: tiles use GameInfo.players verbatim (section 5 wording) - more informative - copy tweak if wrong.
Task 2: implemented c3bb65d..21ea567 (implementer a9aaccb8411acc80b), in review
Task 2: complete (commits c3bb65d..21ea567, review clean)
Task 2: minor (deferred): validator checked only on final states in random play; legalMoves/apply agreement tested on two small boards; moves should use Number.isSafeInteger
Task 3: implemented 21ea567..0ee7524 (implementer a5eeed1132e680c89), in review
Task 3: complete (commits 21ea567..0ee7524, review clean)
Task 3: minor (deferred): getSetting does not type-check values (Task 5 must validate drawCount itself); stats accept won > played
Task 4: implemented 0ee7524..b1bcb6e (implementer a27b7c754742f9b0b), in review. Ruling: Surprise me is a link (works without JS) - fine.
Task 4: review b1bcb6e: 1 Important (Continue thumbnail loses gradient when tile filtered). Ruling: also send minor "damaged save layout jump" to the loop - it is a named Review Focus input.
Task 4: minor (deferred): Surprise me test cannot fail with one ready game; status text not announced on return to All / says "0 of 12" on no match; origin test covers only /; chest mark duplicated in favicon; Treasure Word tile drawing uses coloured letter tiles close to Wordle's look - redraw with coin/compass marks (spec s5)
Task 4: fix round 1/5 (2 addressed, 0 open; commits b1bcb6e..eecc231)
Task 4: complete (commits 0ee7524..eecc231, review clean)
Task 4: minor (deferred): no all-tiles check that referenced ids sit outside tiles; GROUND_DEFS only included by index.astro; inline script duplicates savedSlugs checks
Owner asked for pushes to GitHub: pushed branch through 
Task 5: implemented eecc231..c1334f4 (implementer aed59880a34cc8118), DONE_WITH_CONCERNS: all minor (real devices untested; tallest column slightly below fold 1280x800; sideways phone scrolls; bfcache could double count) - in review
Task 5: review c1334f4: 1 Important (drop at home plays a move to neighbour). Ruling: also fix minors wheel scroll in drag, Play again focus, seed reload loses game, held keys cancelled, and missing event.buttons check - same files, player-visible, cheap.
Task 5: minor (deferred): save replaced by seeded deal not counted as played (Ruling: leave - seeds are a test aid, no links to them); extract Icon/Win/Settings/bar when game 2 arrives; tallest desktop column below fold (Task 6); bfcache may double count
Ruling: a drop covering an illegal pile by more than half the card's width goes home, rather than to a legal pile beside it - carried into Task 6 - feel tweak if wrong.
Task 5: fix round 1/5 (6 addressed, 0 open; commits c1334f4..5b98953)
Task 5: complete (commits eecc231..5b98953, review clean)
Task 5: minor (deferred): seed can return via Back after Rules anchor; swallowed release with a still mouse keeps card lifted until next move

## Owner approved the look (28 Dec) and asked for the other 11 games
Plan: docs/superpowers/plans/2026-12-28-eleven-games.md on branch claude/games-base (383bcdc7095c50685b07c9dfd5d74e63ca4efc56). Worktrees /home/user/gt/{base,puzzles,cards,board,tricks}.
Ruling: four parallel implementers in separate worktrees, new files only - owner asked why only one agent was working; isolation removes the conflict risk - costs more usage.
Owner also asked: push to GitHub when Task 6 passes; then send the playable version.
A2: implemented 383bcdc..85fe3fa (a6c25366681457250), in review
Owner added Chinese Checkers (13th game): task A5, worktree /home/user/gt/star from 3b088f6
A1: implemented 383bcdc..990c155 (a0bcbe37cc30cb90b), in review. Ruling: treasureWord(allowedWords) factory accepted - lets 156KB list load lazily.
A2: review: FreeCell approved. Crazy Eights 1 Important (plan-mandated): unlimited refills make 1 in 5 games over 100 moves. Ruling: one refill per round (plan updated on claude/games-base) - guarantees an end, longest ~200 moves - easy to relax. Fix sent to a6c25366681457250.
A2: for Phase C: hands can reach 31 cards on a 360px phone; FreeCell hasLegalMove stays true on pointless moves; foundations final.
Task 6: implemented 5b98953..44f0f1b (implementer a399f6ae78881d08f), in review together with whole First Look branch review (Ruling: combined, so the owner gets the preview sooner; a whole-site review follows in Phase D)
Preview artifact created (private): slug 2605e4db-f747-4d4c-b726-c8784ebc3746, https://claude.ai/artifact/5hKoeZCYGpFk5z9E2nRcJH , version 1798462957-bb6d. Built by scratchpad/tools/preview.py (folder "files" since _ names are refused; index.html is a shell with an iframe). Republish to the same slug.
A2: fix round 1 committed c1559ee (85fe3fa..c1559ee), in re-review. Long games ~200 moves accepted: bot moves are automatic, person's own actions stay well below.
A1: review 990c155: 1 Important (offensive words in guess list) + 4 cheap minors sent to a0bcbe37cc30cb90b, fix round 1. Phase C note: Treasure Word screen must compare saved state.day with dayNumber(new Date()); treasureWord(allowed) is a factory.
Task 6 + branch review of 1a20a41..44f0f1b (af50b39c384ffc9c4): Task 6 compliant; verdict With fixes. Important: (1) Back button/bfcache or second tab overwrites newer save with old game; (2) with storage blocked Draw three cannot be chosen. Fix round 1 goes to a399f6ae78881d08f. Triage of deferred minors is in that review: B1 must extract Card type, drag, flight (needs data-stock today), bar, icons, win, settings + CSS; getSetting validator; shared drawing ids check; Surprise me test once 2 games ready. Before launch: trailing slash choice, npm audit recheck. Phone sideways 740x360 overflows ~47px (leave).
A2: fix round 1/5 (1 addressed, 0 open; commits 85fe3fa..c1559ee)
A2: complete (commits 383bcdc..c1559ee, review clean) on claude/games-cards, waiting to be joined after First Look is accepted
Task 6 + branch: fix round 1 dispatched to a399f6ae78881d08f from 44f0f1b (stale save overwrite, blocked-storage settings/stats, undo wording)
A1: fix round 1 committed 7aa3798 (990c155..7aa3798), in re-review
A1: fix round 1/5 (4 addressed, 1 open - slurs/vulgar words still in guess list; commits 990c155..7aa3798)
A1: fix round 2 dispatched to a0bcbe37cc30cb90b: read the full list, not stem searches
A1: fix round 2 committed a309872 (7aa3798..a309872), 136 words removed after full read; in re-review
First Look fix round 1: ca81215 merged ff onto claude/gaming-treasure-design (44f0f1b..ca81215), in re-review. Helper: src/lib/storage.ts watchSave(slug, onChange): stop fn. For B1: a newer save version must not be discarded by an old tab.
A1: fix round 2/5 (8 named words addressed, 4 clear + borderline words open; commits 7aa3798..a309872)
A1: round 3 sends exact words only. Ruling: round 3 is checked by comparing the exact word sets myself, no third full read - the change is a fixed list - an odd word may remain, easy to remove later.
A1: fix round 3/5 (all addressed; commits a309872..3516523, exact sets compared)
A1: complete (commits 383bcdc..3516523, review clean) on claude/games-puzzles
First Look: fix round 1/5 (3 addressed, 1 new open - older-version tab destroys newer-version save; commits 44f0f1b..ca81215). Round 2 to a399f6ae78881d08f.
First Look: minor (accepted) clearing site data in another tab ends the game on the table; two tabs within ms can overwrite.
Plan: B1 (shared parts, exact names) and B2 (Crazy Eights first) written on claude/games-base. Ruling: Crazy Eights proves the shared parts before other bot games - avoids redoing five tables - costs some waiting. Preview script must handle the worker's absolute /_astro path.
28 Dec 21:00 UTC: all four running agents had hit a usage limit (reset 16:30 UTC). Resumed: a399f6ae78881d08f (fix round 2, uncommitted work in main checkout), a5ac0f95b0d896d30 (A3), a1e72bba6718c1245 (A4), ac7a9a0965ec99e65 (A5). Self check-in scheduled hourly via send_later.
Owner decision (28 Dec): use a Buy Me a Coffee link instead of our own Stripe payment links. Waiting for the owner's page address. Ruling: header button + footer link built now on claude/coffee-link (worktree gt/coffee, from ca81215), hidden while the address is empty; popup with story and the card after a win come in the trust phase. Spec section 6 to be updated (no amounts, no Thanks page unlock via Stripe).
Owner has Vercel; told that free Hobby doesn't allow tip requests, asked Hobby or Pro. Host undecided.
First Look: fix round 2 committed 1e8dfcb (ca81215..1e8dfcb), in re-review. Watch: 'a finger drags without scrolling' (phone) failed once in ~180 runs. API: clearGame(slug, version), watchSave(slug, version, onChange), LoadResult adds 'newer'. Update B1 plan's useGame accordingly (notice).
First Look: fix round 2/5 (addressed, approved; commits ca81215..1e8dfcb). First Look COMPLETE, pushed.
First Look: minor (deferred) held setting can return after same value re-stored; no notice on ?seed= visit over a newer save.
Owner: Cloudflare account made. Plugin/connector not connected in this session; owner asked to follow developers.cloudflare.com/agent-setup/prompt.md (host blocked, request approval).
Joined on claude/games-base (ae81deb): First Look + A1 + A2. 486/486 unit, build clean.
A3: implemented 383bcdc..c820a2d (a5ac0f95b0d896d30), in review.
B1: dispatched from ae81deb in /home/user/gt/base.
Preview artifact republished with the Solitaire fixes.
A4: implemented 383bcdc..dca3fb5 (a1e72bba6718c1245), in review.
A5: implemented 3b088f6..1677ec0 (ac7a9a0965ec99e65), in review. Cloudflare plugin installed in session (user scope); account connection waits for the owner's sign-in via the claude.ai connector.
A4: review dca3fb5: 1 Important (hard merges unequal cards) + minors sent to a1e72bba6718c1245, round 1. Rulings: src/games/tricks.ts accepted (new shared file, no conflict); no losing limit in Spades (longest test game 44 hands; scores can sink far below zero, easy to add later).
Coffee link: 022eb09 on claude/coffee-link. Ruling: I read the whole source diff and screenshots myself instead of a separate reviewer (small, no game logic); it is covered again by the Phase D review. Join into games-base after B1 (playwright.config changed: E2E ports, two servers).
To check in Phase C: Solitaire at 320 px reported slightly wider than the screen (earlier review measured no overflow at 320). 
Spec section 6 update still to do.
A3: review of c820a2d: Approved, no Critical/Important (chess checked against chess.js, 18,795 positions). Ruling: do the 5 minors now, before the screens build on them; easy chess SLIP_CHANCE 0.4 -> about 0.7 so beginners can win. Costs little if wrong (one number).
Task A3: complete (commits 383bcdc..dc2519c, review clean; I read the polish diff myself). Ready to join after B1.
A5: review 1677ec0: 1 Important (plan-mandated early win with one piece). Ruling: first 30 rounds need all ten own pieces, then the old anti-blocking rule; simulated by the reviewer. Costs one constant if wrong. Sent to ac7a9a0965ec99e65, round 1.
Task A4: fix round 1/5 (addressed; commits dca3fb5..f7e176e). I read the source diff and replayed the reviewer's repro scripts: hard now plays the ace; bad hand numbers rejected. Task A4: complete. Ready to join after B1.
Pending: B1 (a9ad052fd0ccb1955), A5 round 1 (ac7a9a0965ec99e65).
Task A5: fix round 1/5 (addressed; 1677ec0..ffeb83a, source diff read by me). Task A5: complete. How-to-play must mention the round 30 change. All Phase A engines complete; join board, tricks, star, coffee after B1's report.
B1: implemented ae81deb..67d4d40 (a9ad052fd0ccb1955), in review by a91cbb67e4b510ade in /home/user/gt/b1-review. Joined board, tricks, star, coffee into claude/games-base; coffee merge has a resolved playwright.config conflict, uncommitted until the full test run (bvu17g14n) passes.
Next: B2 Crazy Eights + puzzle tables. Chinese Checkers still needs a catalog entry and cover art.
Joined all (953 unit, e2e pass) at b4a4870 on claude/games-base.
Tables dispatched from b4a4870 in parallel with B1's review (Ruling: saves an hour; costs merging small shared fixes): t-eights, t-grid (Minesweeper, Sudoku), t-words (Hangman, Treasure Word). Brief: scratchpad/table-brief.md
Ruling: Crazy Eights has one bot level, per spec section 5 and A2; my dispatch wrongly said three. Corrected to a66e0843b9316e165. Agents: grid a9832111d232ddf74, words a651562d14ee75571, eights a66e0843b9316e165.
B1: review 67d4d40: 3 Important (mode change stalls; dead worker freezes bot; wrong guide recipes) + minors. Round 1 sent to a9ad052fd0ccb1955 in /home/user/gt/base from b4a4870. Ruling: who plays is fixed at each deal and stored with the game; changes apply next game. Guide corrections sent to eights and words agents.
Owner asked for a chief of staff: a standing independent checker. Send it every finished piece and every milestone; relay its findings to the owner honestly.
Cloudflare connector now works (one account) but may not see or change Workers, Pages, zones or billing (403). Owner must reconnect with Workers edit permission before launch. Docs checked: static asset requests are free and unlimited on Workers Free; 20,000 files, 25 MiB each. Commercial-use terms on the free plan not yet checked.
Chief of staff agent: a06c911f229cc10f5, first audit running (scratchpad/chief/).
OWNER INSTRUCTION: split work into small parts, builders on model sonnet, chief of staff (opus) checks each part. Plan: small-parts.md beside this file. Replaces separate reviewers per task.
Chief report 1 (scratchpad/chief/report-1.md): acted on: pushed claude/games-base b4a4870; spec section 6 rewritten in our own words, no gift/Thanks page at launch (told owner); small-parts.md rewritten; builders asked to commit progress. Correct to owner: Vercel claim is "probably not allowed"; Buy Me a Coffee reportedly 5% fee and pays through Stripe.
OWNER DECISION: "No make it and have stripe linked wat he had": Stripe Payment Links with amounts, plus the Golden Chest gift. Replaces the Buy Me a Coffee page. Spec section 6 updated. Coffee A in /home/user/gt/coffee-a (claude/coffee-stripe).
Cover part 976af5f built (a8abd0a847d5cc12b), with the chief for checking. Backed up t-cover, t-eights, t-grid, t-words.
29 Dec 07:03 UTC: usage limit stopped all agents about 22:50 UTC (reset 02:00); the one-off check-in arrived 8 h late. Now a repeating hourly scheduled task. Resumed: base a9ad052fd0ccb1955, eights a66e0843b9316e165, words a651562d14ee75571, coffee-a afa2ce51fdd1ce424, chief a06c911f229cc10f5. WAITING, resume when eights or words finishes (to save usage): grid a9832111d232ddf74 (0340c37, clean).
Cover part ACCEPTED by the chief (976af5f + spelling alias). Join into games-base after the B1 fix. Phase D: README should not state a number of coming games. Before coffee goes live: open each real Stripe link and compare its amount with its button and its return to /thanks; COFFEE stays off until part B (card back) is done.
B1 fix round 1: 0f6844b, c086cdd done (975 unit, 283 e2e). Joined cover and design. games-base 7a51a65 pushed. Parked: two side-by-side windows of one bot game (other window jumps to a new deal; possible double count): rare, Ruling: accept for launch. Chief to check b4a4870..c086cdd.
Resumed grid a9832111d232ddf74 07:12 UTC (merging games-base 7a51a65). Chief checking b4a4870..c086cdd.
Coffee A built c0fd9d3 (141 e2e, 44 unit), pushed. To chief for check. Next: Coffee B card back (Sonnet).
Coffee B started in /home/user/gt/coffee-b (claude/coffee-gift), brief scratchpad/brief-coffee-b.md, port 4720, Sonnet. Ruling: started before the chief's verdict on A, as it only adds to A; A fixes get merged in.
Coffee A ACCEPTED by chief (c0fd9d3). B1 code accepted; guide fixed at eb85f0a (68 table e2e), pushed. Later: test that /thanks keeps noindex when launch removes it elsewhere.
Built, with chief: Crazy Eights 651b355 (351 e2e), Hangman + Treasure Word 9042b57 (365 e2e); both pushed. Then join to games-base and update preview.
Small fixes part (Sonnet): /home/user/gt/small-fixes, brief-small-fixes.md, port 4740. Running: Coffee B abb0c29bfeb98679b (4720), grid a9832111d232ddf74 (4620).
Built, to chief: Minesweeper + Sudoku de74bf2 (975 unit; e2e 368 then fix, 86 rerun), pushed.
Join trial: /home/user/gt/join claude/games-join 4485ee4 (eights+words+grid), 982 unit, e2e running (port 4760). Preview prepared in scratchpad/preview2/a/b with tools/preview.py (now handles worker+words); WAIT for chief verdicts before publishing. Coffee B built 231fc9c (1016 unit, 215 e2e), pushed; to chief.
FreeCell 1/2 started (Sonnet): /home/user/gt/t-freecell, brief-freecell-1.md, port 4780, from games-join.
Chief: Hangman + Treasure Word ACCEPTED (9042b57), preview ok. Crazy Eights: one Fix (suit box off screen when eight tapped mid-deal), preview ok as is; Sonnet fixing in t-eights (brief-eights-fix.md). Pending verdicts: Minesweeper, Sudoku, Coffee B.
games-join 4485ee4: full e2e finished exit 0, pushed. Preview still waits for Minesweeper/Sudoku verdicts.
Chief: Minesweeper ACCEPTED, Coffee B ACCEPTED, Sudoku Fix (typing without focus; own numbers red), eights fix done abc119e (72 e2e).
games-join 878d127 = eights+words+grid+coffee A+B, 1023 unit, pushed. First full e2e on 4485ee4 had 1 FAILURE (midnight test read save before the word list came: proved with slowed list, test fixed 23c829e). Full e2e on 878d127 running (port 4760).
PREVIEW updated: version 1798530500-4ec4, six games, built from 878d127 (scratchpad/preview2/a/b, thanks page left out).
Sonnet running: sudoku-fix (4800, brief-sudoku-fix.md, also gift in Crazy Eights), t-freecell part 1 (4780), small-fixes (4740).
Small fixes built aecce30 (977 unit, 293 e2e), pushed, with chief. Join after the running e2e on games-join ends.
Small fixes ACCEPTED (aecce30); join after e2e. Next: shared square board brief.
Checkers part 1 + shared SquareBoard: Sonnet in t-checkers (claude/table-checkers, port 4820, brief-checkers-1.md), starts from games-join 878d127 + small fixes.
FreeCell part 1 built fdee867 (164 e2e, 982 unit), pushed; I looked at pictures: good. Chief checking. Part 2 (page) with same builder, brief-freecell-2.md.
FULL e2e on games-join 878d127: 565 passed, 9 skipped, 0 failed. games-base fast-forwarded to 878d127, pushed. games-join now 549cfb3 = + small fixes (1025 unit; browser tests on this join not run yet).
FreeCell part 2 built 7c00440 (984 unit, 100 e2e), pushed. Waiting chief on part 1. Next: trick table + Hearts brief.
Hearts part 1 + shared TrickTable: Sonnet in t-hearts (claude/table-hearts, 4860, brief-hearts-1.md) from 549cfb3. FreeCell page looked at: good.
FreeCell ACCEPTED (part 1), page 7c00440, notice one line c1947fa. Sudoku fix + eights gift built d57e0da (126 e2e). Both merged into games-join; full e2e running on 4760. Chief: 'simulated finger drag with no time between steps swallows the next tap' = likely cause of the rare phone drag test failure.
Usage limit stopped agents ~08:10-11:30 UTC; all resumed. Full e2e on 629269f: 650 passed, 1 FAILED (treasure-word midnight button again). REAL cause: Keyboard attached its listener in useEffect, after paint, so letters typed at once were lost; fixed with useLayoutEffect + deterministic test (failed before, passes after; midnight x10 180/180). Earlier word-list explanation was a second, separate cause. Chief: gift in eights ACCEPTED, FreeCell page ACCEPTED, Sudoku one more fix (arrow rule) with builder a8fe083. Then: merge, FULL e2e, preview with 7 games.
Checkers part 1 + SquareBoard built 50ae1df (1027 unit, 52 e2e), pushed; pictures good. With chief. Part 2 brief-checkers-2.md with same builder aae6eb1.
Sudoku arrow fix a8e7a08 (52 e2e) merged: games-join c94d091, 1027 unit, pushed. FULL e2e running on it (join-e2e4.log). When it passes: build, tools/preview.py, publish 7 games at the same link, tell owner, fast-forward games-base.
SquareBoard + Checkers part 1 ACCEPTED. Chess brief ready: brief-chess-1.md (adds alert prop + own capture mark). Dispatch Sonnet when Checkers part 2 lands (worktree t-chess from claude/table-checkers, port 4900). Optional later: drop judged by finger, in drag.ts.
OWNER 29 Dec: "okay ..i go slow then" (about usage limits). RULING: after Checkers 2 and Hearts 1 finish, ONE Sonnet builder at a time; chief checks in batches; few messages to the owner. After those two and the 7-game preview: move ledger, small-parts and briefs into the repo, push, and give the owner one short message for a fresh chat.
OWNER 29 Dec: 'push to main whatever u did o i can check' -> main may be pushed (accepted, tested work). Hearts part 1 built 282bee2 (1025 unit, 102 e2e), pushed branch, needs chief (batch with Checkers 2).
MAIN pushed at owner's request: dcca5f1 = games-join = games-base (7 games; full e2e on c94d091: 657 passed, 9 skipped, 0 failed; after it only the README changed). PREVIEW updated: version 1798545331-446a, seven games. Next: Checkers 2 lands -> chief checks Checkers 2 + Hearts 1 in one batch -> Chess, ONE builder at a time.
Checkers part 2 built 944ac7c (1032 unit, 142 e2e), pushed; pictures good. With chief together with Hearts part 1 (282bee2). Small to do: hide "The bot plays" when two people are chosen. ONE builder: Hearts part 2 (a4680c2, brief-hearts-2.md). Then Chess.
CHIEF: Hearts part 1 ACCEPTED. Checkers part 2: ONE FIX (sideways phones 667x375, 740x360: end is off screen; side layout only from 50rem in checkers/table.css) + hide "The bot plays" with two people: main session does both on claude/table-checkers. For the SPADES brief: TrickTable needs a way to fill only the trick's place (bidding, hand visible); sideways phone: trick and hand together on screen, solve once in the shared table. Hearts part 2: show the moon line at the end too.
Checkers fix done by main session (96 e2e, 1032 unit, 6 new tests seen failing), pushed, merged into games-join locally. Waiting: Hearts part 2 -> chief -> join -> full e2e -> preview + main (9 games).
Hearts part 2 built 7070058 (194 e2e), pushed; joined with Checkers: games-join 62d8e39 pushed (9 games). Hard note now "Think further ahead" in Hearts. RUNNING on it: full e2e (join-e2e5.log), chief's check of Hearts 2 + Checkers fix. When both pass: preview (9 games) + main. Chess part 1 dispatched (Sonnet, worktree t-chess from 62d8e39, port 4900, brief-chess-1.md): the only builder.
CHIEF: Checkers fix and Hearts part 2 ACCEPTED (62d8e39). Cosmetic, later: 'To play' before the hand's points in the person's line in Hearts. Only the full e2e (join-e2e5.log) stands before preview + main.
NINE GAMES: full e2e on 62d8e39: 901 passed, 11 skipped, 0 failed; 1032 unit. Pushed to main, games-join, games-base. Preview version 1798549393-693f (nine games; bots checked inside it). Notes, briefs and preview tools are kept on branch claude/notes: refresh it after each milestone. Suggest the fresh chat when Chess part 1 is done, not while its builder runs.
OWNER 29 Dec: 'Put site online' = GO-AHEAD to put the nine-game site (main 62d8e39) on Cloudflare Workers at a workers.dev address, once the connector has Workers edit permission. noindex stays; coffee hidden.
Chess part 1 built 0f90e01 (1037 unit; chess+checkers+board e2e 244 passed), pushed; with chief. Next Chess part 2 (page, catalog; taken pieces clearer on phone), then join.
CLOUDFLARE: owner reconnected the connector twice, still no Workers scope. Plan: own environment "gamingtreasure" (network_only move), then request_credential for api.cloudflare.com (token from template "Edit Cloudflare Workers"), then wrangler deploy of main's dist with a dummy CLOUDFLARE_API_TOKEN. Check the workers.dev subdomain for the owner's name/email before using it.
STOPPED at the owner's request, 29 Dec 13:11 UTC (saving allowance; they want to try something else). Hourly task turned off. Chief stopped in the middle of checking Chess part 1 (0f90e01): NOT accepted yet. Site NOT online: environment "gamingtreasure" made, a key for api.cloudflare.com is saved but Cloudflare answers "Invalid format for Authorization header" (6111), so what was pasted is probably not the plain token. Start again only when the owner asks.
RESUMED at the owner's request, 29 Dec (new session, agents allowed again, one builder at a time). Chess part 1 rechecked (1037 unit; chess+checkers+board e2e 244 passed). Chess part 2 built by Sonnet: 5cb298b, 9f9e3fa. Opus checker: BOTH CHESS PARTS ACCEPTED; pushed claude/table-chess 9f9e3fa. Not yet on main or in the preview (ten games when joined). Builder reported: 1037 unit, build ok, chess+home e2e 199 passed, coffee 74 passed. Checker reran chess+checkers+board: 247 passed, 5 skipped.
Chess and Checkers, minor, open: (1) sideways phones: the end panel can be partly below the screen unless the board is scrolled to the middle (e2e test scrolls first, so hides it); (2) the check mark covers the top of the king's cross; (3) against the bot a screen reader is not told your colour directly; (4) "took the rook with the pawn and became a knight" reads oddly.
Next: join to games-base/main on the owner's yes, then Four in a Row.
MAIN pushed at the owner's request: 9f9e3fa (ten games). Full e2e on it: 1054 passed, 14 skipped, 0 failed. games-base and games-join still at 62d8e39: start new work from main. Preview not republished.
Sideways-phone end panel fixed (d02203b, src/table/End.tsx), full e2e 1054 passed, 14 skipped, 0 failed. On main; preview updated to 1798555091-6940. Next: Four in a Row.
Four in a Row built on claude/table-four (cba8f48), Opus checker's must-fix and double-click fault fixed. Full e2e: see result below. Eleven games when joined; waiting for the owner's yes for main. Minor open: end partly off screen at 568x320 and on an upright tablet; two screenfuls sideways.

  19 skipped
  1141 passed (12.3m)
MAIN at cba8f48 (eleven games) on the owner's yes; preview updated to 1798567764-027e. Left to build: Chinese Checkers, Spades.
Chinese Checkers built on claude/table-star (a77dff2), Opus checker's must-fix fixed; full e2e below. Twelve games when joined; waiting for the owner's yes for main. Minor open: 'Bot Night' cut off at 320px with 3 players; sideways phones must scroll.
  ✓  1268 [phone] › tests/e2e/table.spec.ts:426:1 › a page without cards does not carry the pack (85ms)

  21 skipped
  1247 passed (13.1m)
MAIN at a77dff2 (twelve games) on the owner's yes; preview updated to 1798577477-00d4. Left to build: Spades, then homepage/finishing pages, coffee part C, launch.
MAIN at 4958d49 on the owner's yes: About, Help and Privacy pages (full e2e: only failure was the outdated keyboard-order test, then fixed). Site is live on Vercel (gamingtreasure.vercel.app, noindex). Contact email not given yet (CONTACT_SETUP in src/lib/site.ts). Spades postponed: owner asked for the pages only. MobilePay QR advised against until a business ID.
MAIN at 18dd0c4 on the owner's yes: contact address lovegamestreasures@gmail.com (the site's own, public) on About, Help, Privacy.
