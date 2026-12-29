# Coffee A: payment links, popup, Thanks page

Worktree /home/user/gt/coffee-a, branch claude/coffee-stripe. E2E_PORT 4700 (three ports from there).
Replaces the Buy Me a Coffee page link with the design in /tmp/claude-0/s/002657796599/scratchpad/spec-latest.md, section 6 ("The popup", "Switch"). Read that section, then src/lib/site.ts, src/components/{CoffeeLink,Header,Footer,MapScene}.astro, src/components/dialog.css and Dialog.tsx, src/lib/storage.ts, src/pages/404.astro, tests/e2e/{servers,coffee.spec}.ts, tests/unit/site.test.ts, playwright.config.ts.

## 1. src/lib/site.ts
Replace COFFEE_URL, coffeeLink and COFFEE_LINK with:

    /** Fill in every part. While any is empty, nothing about coffee appears anywhere on the site. */
    export const COFFEE_SETUP: CoffeeSetup = {
      name: '', photo: '', story: [],
      links: { espresso: '', cappuccino: '', cake: '', other: '' },
    };
    export interface CoffeeSetup { name: string; photo: string; story: string[]; links: Record<'espresso' | 'cappuccino' | 'cake' | 'other', string> }
    export function paymentLink(address: string): string | null
    export function coffeeReady(setup: CoffeeSetup): CoffeeSetup | null
    export const COFFEE: CoffeeSetup | null

- paymentLink accepts only `https://buy.stripe.com/<one path part of letters and digits>`, trimmed; also refuses `/test_...` addresses unless import.meta.env.MODE is 'coffee-test'. No user name, port, query or other host.
- coffeeReady returns null unless name, photo, at least one story paragraph and all four links are good, and all four links differ.
- photo is a path in public/ starting with "/", never another site.
- In 'coffee-test' mode COFFEE comes from a made-up setup in the environment as now (TEST_COFFEE_SETUP, JSON). A normal build must never contain the made-up values. Test story text must be obviously a test ("Test story, not real.").
- Each field gets a short plain comment a non-technical owner can follow.

## 2. src/components/CoffeePopup.astro, once per page from Base.astro, only when COFFEE is set
- A native <dialog> drawn with the site's dialog styles, opened with showModal by any `[data-coffee-open]` button through a small script (no Preact). Escape, the close button and a press outside close it; focus returns to the button that opened it.
- Wording and order exactly as in the design section. Heading "<name> makes Gaming Treasure". Photo with alt "<name>".
- The four choices are ordinary links to Stripe in the same tab, all the same size and style, at least 44 px high, amounts shown as "€3", "€5", "€10". `referrerpolicy="strict-origin"`. No amount highlighted.
- Fits 360x740 without the page behind moving; the popup itself may scroll.

## 3. CoffeeLink.astro
Header and footer links become buttons with `data-coffee-open`, same look and text as today, no new-tab hint. Shown only when COFFEE is set. The Solitaire table keeps its size and place.

## 4. src/pages/thanks.astro
- Heading "Thank you!". Text: "That was kind of you. Your Golden Chest card back is ready on this device." Then a link: "Back to your game" to the most recent saved game (first of savedSlugs() that is ready in the catalog), else "Pick a game" to "/#games". The page must read well before its script runs.
- Its script calls setSetting('golden-chest', true) and setSetting('coffee-at', Date.now()). If storage is blocked the page still works.
- Never say that a payment was received. `noindex`. Use the map look and the chest drawing in src/art/chest.ts. Nobody links to this page.
- The card back itself is the next part: don't build it or a setting for it.

## 5. Tests, written first and seen failing
- Unit (tests/unit/site.test.ts): paymentLink good and bad addresses, in the style of the present table (http, look-alikes, user name, port, query, test link in a normal build, dashboard.stripe.com, empty); coffeeReady with each part missing, and with two equal links; COFFEE_SETUP as committed is either wholly empty or ready.
- Browser (tests/e2e/coffee.spec.ts, servers.ts, playwright.config.ts): keep the present checks that still apply. Without a setup, no page mentions coffee, except /thanks. With one: opens from header and footer, by mouse and keyboard, on the homepage, Solitaire and the not found page; the four links and their order; focus goes in and comes back; Escape; no request to another site before a press; axe; no sideways scroll at 320, 360 and 1280. Opening it during Solitaire loses nothing. /thanks stores both settings and links to the saved game, or to the games without one. Never let a test really load stripe.com: block it.
- Remove the README line about buymeacoffee.com and explain COFFEE_SETUP in two sentences.

## Rules
Our own words: no "donate", "charity" or "support us". No invented name, story or photo in the real setup. No new dependencies, no subagents, no push. ASTRO_TELEMETRY_DISABLED=1; never `playwright install`; `--trace off`. Don't touch src/table, src/games or the catalog. If something here is unclear or doesn't fit the code, stop and ask.

## Proof
`npx vitest run tests/unit/site.test.ts`, `npm run build` (and `grep -ri "test story\|buy.stripe.com" dist` finds nothing), `E2E_PORT=4700 npx playwright test tests/e2e/coffee.spec.ts tests/e2e/home.spec.ts tests/e2e/quality.spec.ts --trace off`, all passing.
Screenshots at scale 2 to /tmp/claude-0/s/002657796599/scratchpad/shots/coffee2/: popup-1280.png, popup-360.png, thanks-1280.png, thanks-360.png. Look at them and improve them until they match the rest of the site.
Commit after each numbered step. End each message with exactly two lines, your own model name in the first: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01JvifPXJ8gTHw4MeF1kc7di`.
Final message: status (DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED), commits, results of the proof commands, anything unsure.
