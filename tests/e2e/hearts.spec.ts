import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { DeckCard } from '../../src/games/cards';
import { viewFor, type HeartsState } from '../../src/games/hearts/engine';
import {
  atHand,
  beforeMoon,
  crowded,
  fullTrick,
  gains,
  lastMoon,
  lastTrick,
  legal,
  onePoint,
  reach,
  refusals,
  SAVE,
  scoreSheet,
  seed,
  then,
  thirdCard,
} from './hearts-boards';

const STATS = 'gt:stats:hearts';
const NAMES = ['You', 'Pearl', 'Finn', 'Marlow'];

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const hand = (page: Page) => page.getByRole('group', { name: /^Your hand/ });
const inHand = (page: Page, id: string) => page.locator(`.hand [data-card="${id}"] > button`);
const cards = (page: Page) => page.locator('.hand .place');
const trick = (page: Page) => page.getByRole('group', { name: 'The trick' });
const played = (page: Page) => trick(page).getByRole('img');
const panel = (page: Page) => page.locator('.panel');
const bots = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('listitem');
const status = (page: Page) => page.getByRole('status');
const passButton = (page: Page) => button(page, 'Pass 3 cards');
const stored = (page: Page, key = SAVE) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const data = async (page: Page) => (await stored(page)).data as HeartsState;

/** Waits for cards in flight to land. */
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

async function open(page: Page) {
  await page.goto('/hearts');
  await expect(page.locator('.seats li strong').first()).toHaveText('Pearl');
  await expect(page.locator('.board [data-card], .sheet')).not.toHaveCount(0);
  await settled(page);
}

async function start(page: Page, s: HeartsState) {
  await seed(page, s);
  await open(page);
}

/** The same new deal and the same bots every time. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
      (array as unknown as Uint32Array).fill(7);
      return array;
    };
  });
});

function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Holds every answer from a bot's worker back. */
const slowBot = (page: Page) =>
  page.addInitScript(() => {
    const Real = window.Worker;
    window.Worker = class extends Real {
      set onmessage(hear: any) {
        super.onmessage = (event: MessageEvent) => {
          if (!('id' in event.data)) return hear(event);
          setTimeout(() => hear(event), 1500);
        };
      }
    } as any;
  });

const hidePage = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (value ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

const pick = async (page: Page, count = 3) => {
  for (let i = 0; i < count; i++) await cards(page).nth(i).locator('button').click();
};

test('a fresh deal shows thirteen sorted cards and asks for three to pass', async ({ page }) => {
  const errors = errorsOf(page);
  const elsewhere: string[] = [];
  page.on('request', (r) => !/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && elsewhere.push(r.url()));
  await open(page);
  await expect(hand(page)).toHaveAccessibleName('Your hand, 13 cards');
  const ids = await cards(page).evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.card!));
  const order = (id: string) => 'SHDC'.indexOf(id[0]!) * 20 + (id.slice(1) === '1' ? 14 : Number(id.slice(1)));
  expect(ids).toEqual([...ids].sort((a, b) => order(a) - order(b)));
  await expect(panel(page)).toContainText('Pick three cards to pass left to Pearl.');
  await expect(passButton(page)).toBeDisabled();
  await expect(bots(page)).toHaveCount(3);
  await expect(bots(page).nth(0)).toContainText('Pearl13 cards0 points');
  await expect(bots(page).nth(1)).toContainText('Finn');
  await expect(bots(page).nth(2)).toContainText('Marlow');
  await expect(page.locator('.own')).toContainText('You0 pointsTo play');
  await expect(page.locator('.board')).not.toContainText('this hand');
  await expect(button(page, 'Undo')).toBeDisabled();
  expect(await stored(page)).toBeNull();
  expect(errors).toEqual([]);
  expect(elsewhere).toEqual([]);
});

/** Each bot's total, and what each has taken in this hand. */
const totals = (page: Page) => page.locator('.seats .total');
const gained = (page: Page) => page.locator('.seats .gain');
const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
const gain = (n: number) => (n ? `+${n} this hand` : '');

for (const [name, position] of [['some', gains], ['a total of one', onePoint]] as const) {
  test(`each seat shows its total, and what this hand has brought only when it has: ${name}`, async ({ page }) => {
    const s = position();
    await start(page, s);
    const { scores, taken } = viewFor(s, 0);
    await expect(totals(page)).toHaveText(scores.slice(1).map(points));
    await expect(gained(page)).toHaveText(taken.slice(1).map(gain));
    await expect(page.locator('.own .total')).toHaveText(points(scores[0]!));
    await expect(page.locator('.own .gain')).toHaveText(gain(taken[0]!));
  });
}

/** Where the things round the trick stand. */
const places = (page: Page) =>
  page.evaluate(() =>
    ['.seats', '.seats li:nth-child(3) .total', '.trick', '.hand', '.own strong', '.own .total', '.own em'].map((s) => {
      const { x, y, width, height } = document.querySelector(s)!.getBoundingClientRect();
      // By the middle: a box may grow while its words stay where they were.
      return [s, Math.round(x + width / 2), Math.round(y), Math.round(height)];
    }),
  );

test('nothing moves when a hand’s first points arrive', async ({ page }) => {
  await slowBot(page);
  const s = reach(
    (x) => x.phase === 'playing' && x.trick.length === 4 && viewFor(x, 0).taken.every((n) => !n) && x.trick.some((p) => p.card.suit === 'H'),
  );
  await start(page, s);
  await hidePage(page, true);
  const before = await places(page);
  await button(page, 'Go on').click();
  await expect(page.locator('.board')).toContainText('this hand');
  expect(await places(page)).toEqual(before);
});

test('the longest scores fit', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
  await start(page, crowded());
  await expect(totals(page)).toHaveCount(3);
  await expect(page.locator('.own .gain')).toContainText('this hand');
  const { sideways, below, spill } = await fits(page);
  expect(sideways).toBeLessThanOrEqual(0);
  expect(below).toBeLessThanOrEqual(0);
  expect(spill).toBeLessThanOrEqual(1);
  const bad = await page.evaluate(() => {
    const rect = (el: Element) => el.getBoundingClientRect();
    const out = (el: Element, box: Element) => {
      const a = rect(el);
      const b = rect(box);
      return a.left < b.left - 0.5 || a.right > b.right + 0.5 || a.bottom > b.bottom + 0.5;
    };
    const wrong: string[] = [];
    // One line of text each.
    for (const el of document.querySelectorAll('.total, .gain, .own strong, .own em')) {
      if (rect(el).height > parseFloat(getComputedStyle(el).fontSize) * 2.1) wrong.push(`${el.textContent} wraps`);
    }
    for (const li of document.querySelectorAll('.seats li')) {
      for (const el of li.querySelectorAll('.total, .gain')) if (out(el, li)) wrong.push(`${el.textContent} spills`);
    }
    const own = [...document.querySelectorAll('.own strong, .own .total, .own .gain, .own em')];
    own.forEach((el, i) => {
      if (out(el, document.querySelector('.own')!)) wrong.push(`own ${el.textContent} spills`);
      if (i && rect(el).left < rect(own[i - 1]!).right) wrong.push(`own ${el.textContent} overlaps`);
    });
    return wrong;
  });
  expect(bad).toEqual([]);
});

/** Which way the arrow in the middle points, read from where its tip is drawn. */
const pointing = (page: Page) =>
  trick(page)
    .locator('[data-tip]')
    .evaluate((path: SVGPathElement) => {
      const svg = path.ownerSVGElement!.getBoundingClientRect();
      const tip = new DOMPoint(...(path.dataset.tip!.split(' ').map(Number) as [number, number])).matrixTransform(path.getScreenCTM()!);
      const x = tip.x - (svg.left + svg.width / 2);
      const y = tip.y - (svg.top + svg.height / 2);
      return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'across' : 'down';
    });

for (const [at, direction] of [[0, 'left'], [1, 'right'], [2, 'across']] as const) {
  test(`while passing ${direction} an arrow points that way`, async ({ page }) => {
    await start(page, atHand(at));
    await expect(trick(page).locator('svg')).toBeVisible();
    await expect(trick(page).locator('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(await pointing(page)).toBe(direction);
    // In the middle of the circle.
    const [arrow, middle] = await Promise.all([trick(page).locator('svg').boundingBox(), trick(page).boundingBox()]);
    expect(Math.abs(arrow!.x + arrow!.width / 2 - (middle!.x + middle!.width / 2))).toBeLessThan(2);
    expect(Math.abs(arrow!.y + arrow!.height / 2 - (middle!.y + middle!.height / 2))).toBeLessThan(2);
    await pick(page);
    await passButton(page).click();
    await expect(panel(page)).toContainText('gave you the marked cards');
    await expect(trick(page).locator('[data-tip]')).toHaveCount(0);
  });
}

test('a hand without passing has no arrow', async ({ page }) => {
  await start(page, atHand(3));
  await expect(trick(page).locator('[data-tip]')).toHaveCount(0);
});

test('a card is picked, put back, and a fourth is turned away', async ({ page }) => {
  await start(page, atHand(0));
  const one = cards(page).nth(0).locator('button');
  const name = (await one.getAttribute('aria-label'))!;
  await one.click();
  await expect(one).toHaveAccessibleName(`${name}, picked`);
  await expect(one).toHaveAttribute('aria-pressed', 'true');
  await one.click();
  await expect(one).toHaveAccessibleName(name);
  await pick(page);
  await expect(passButton(page)).toBeEnabled();
  await cards(page).nth(3).locator('button').click();
  await expect(panel(page)).toContainText('Three is enough. Put one back first.');
  await expect(status(page)).toHaveText('Three is enough. Put one back first.');
  await expect(hand(page).getByRole('button', { name: /picked/ })).toHaveCount(3);
  await one.click();
  await expect(panel(page)).toContainText('Pick three cards to pass left to Pearl.');
  await expect(passButton(page)).toBeDisabled();
});

for (const [at, direction, to, from] of [
  [0, 'left', 'Pearl', 'Marlow'],
  [1, 'right', 'Marlow', 'Pearl'],
  [2, 'across', 'Finn', 'Finn'],
] as const) {
  test(`three cards pass ${direction}, and the three received stay marked until the first trick is collected`, async ({ page }) => {
    const before = atHand(at);
    await start(page, before);
    await expect(panel(page)).toContainText(`Pick three cards to pass ${direction} to ${to}.`);
    await pick(page);
    await passButton(page).click();
    await expect(panel(page)).toContainText(`${from} gave you the marked cards.`);
    await expect(hand(page)).toHaveAccessibleName('Your hand, 13 cards');
    const marked = hand(page).getByRole('button', { name: /marked/ });
    await expect(marked).toHaveCount(3);
    const s = await data(page);
    const received = viewFor(s, 0).received!;
    const got = await marked.evaluateAll((all) => all.map((el) => (el.parentElement as HTMLElement).dataset.card!));
    // The bots may already have led one of them.
    expect(got.sort()).toEqual(received.map((c) => c.id).sort());
    await expect(status(page)).toContainText(new RegExp(`You passed three cards ${direction} to ${to}\\. You got the .+ and the .+\\.|played`));

    // Play out the first trick: the marks go with it.
    for (let i = 0; i < 4 && !(await data(page)).tricks.length; i++) {
      await expect(panel(page)).toContainText(/Your turn\.|takes it|You take it/, { timeout: 15_000 });
      if (await button(page, 'Go on').count()) await button(page, 'Go on').click();
      else await hand(page).getByRole('button', { name: /can be played/ }).first().click();
    }
    await expect(marked).toHaveCount(0);
    await expect(panel(page)).not.toContainText('marked cards');
  });
}

test('what was passed and got is told once everybody has passed', async ({ page }) => {
  await slowBot(page);
  await page.addInitScript(() => {
    const said: string[] = ((window as any).said = []);
    new MutationObserver(() => {
      const text = document.querySelector('[role=status]')?.textContent;
      if (text?.trim() && said.at(-1) !== text) said.push(text);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  let s = atHand(1);
  await start(page, s);
  await pick(page);
  await passButton(page).click();
  await expect(panel(page)).toContainText('Waiting for the others to pass.');
  await expect(bots(page).nth(0)).toContainText('Thinking');
  await expect(panel(page)).toContainText('gave you the marked cards', { timeout: 20_000 });
  s = await data(page);
  const got = viewFor(s, 0).received!;
  expect(got).toHaveLength(3);
  const said = await page.evaluate(() => (window as any).said as string[]);
  const told = said.find((t) => t.startsWith('You passed'))!;
  expect(told).toMatch(/^You passed three cards right to Marlow\. You got the [^,]+, the [^,]+ and the [^,]+\.( Your turn\.)?$/);
  expect(said.filter((t) => t !== told && /passed|got/.test(t))).toEqual([]);
});

test('a hand without passing says so', async ({ page }) => {
  const s = atHand(3);
  await start(page, s);
  await expect(panel(page)).toContainText('No passing this time.');
  await expect(hand(page).getByRole('button', { name: /marked/ })).toHaveCount(0);
  await expect(passButton(page)).toHaveCount(0);
});

for (const [name, position, words, wrong] of [
  ['following suit', refusals.follow, /You have to follow (clubs|diamonds|spades|hearts)\./, (s: HeartsState, c: DeckCard) => c.suit !== s.trick[0]!.card.suit],
  ['the two of clubs', refusals.twoOfClubs, /The two of clubs starts the hand\./, (_: HeartsState, c: DeckCard) => c.id !== 'C2'],
  ['hearts not broken', refusals.unbroken, /Hearts can't be led yet\./, (_: HeartsState, c: DeckCard) => c.suit === 'H'],
  ['no points on the first trick', refusals.firstTrick, /No points on the first trick\./, (_: HeartsState, c: DeckCard) => c.suit === 'H' || c.id === 'S12'],
] as const) {
  test(`a card that may not be played says why: ${name}`, async ({ page }) => {
    const s = position();
    await start(page, s);
    const card = s.hands[0]!.find((c) => wrong(s, c))!;
    expect(legal(s)).not.toContain(card.id);
    await expect(hand(page).getByRole('button', { name: /can be played/ })).toHaveCount(legal(s).length);
    await inHand(page, card.id).click();
    await expect(panel(page)).toContainText(words);
    await expect(status(page)).toHaveText(words);
    if (name === 'following suit') {
      const suit = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }[s.trick[0]!.card.suit];
      await expect(panel(page)).toContainText(`You have to follow ${suit}.`);
    }
    await expect(cards(page)).toHaveCount(s.hands[0]!.length);
    expect((await data(page)).hands[0]).toHaveLength(s.hands[0]!.length);
  });
}

test('the cards that can be played stand up, by more than colour', async ({ page }) => {
  const s = refusals.follow();
  await start(page, s);
  const can = legal(s);
  const cannot = s.hands[0]!.find((c) => !can.includes(c.id))!;
  const top = async (id: string) => (await inHand(page, id).boundingBox())!.y;
  const row = async (id: string) => (await page.locator(`.hand [data-card="${id}"]`).boundingBox())!.y;
  expect((await row(can[0]!)) - (await top(can[0]!))).toBeGreaterThanOrEqual(5);
  expect((await row(cannot.id)) - (await top(cannot.id))).toBeLessThan(1);
});

test('a second quick tap does not play for a bot', async ({ page }) => {
  const s = refusals.twoOfClubs();
  await start(page, s);
  await page.evaluate((ids) => {
    for (const id of ids) document.querySelector<HTMLElement>(`.hand [data-card="${id}"] > button`)?.click();
  }, ['C2', 'C2', ...s.hands[0]!.map((c) => c.id)]);
  await expect(cards(page)).toHaveCount(12);
  expect((await data(page)).trick).toHaveLength(1);
});

test('two quick passes pass once', async ({ page }) => {
  await slowBot(page);
  await start(page, atHand(0));
  await pick(page);
  await page.evaluate(() => {
    const pass = document.querySelector<HTMLButtonElement>('.panel button')!;
    pass.click();
    pass.click();
  });
  await expect(cards(page)).toHaveCount(10);
  expect((await data(page)).passed.filter(Boolean)).toHaveLength(1);
});

test('a finished trick says who takes it, gets a ring and is collected after a moment', async ({ page }) => {
  const s = thirdCard();
  await start(page, s);
  await inHand(page, legal(s)[0]!).click();
  const began = Date.now();
  await expect(panel(page)).toContainText(/(Pearl takes|Finn takes|Marlow takes|You take) it\./);
  await expect(played(page)).toHaveCount(4);
  await expect(page.locator('.spot[data-winner]')).toHaveCount(1);
  await expect(page.locator('.spot[data-winner]')).toHaveAccessibleName(/takes the trick$/);
  await expect(button(page, 'Go on')).toBeVisible();
  await expect(bots(page).locator('em', { hasText: /./ })).toHaveCount(0);
  await expect.poll(async () => (await data(page)).tricks.length, { timeout: 5000, intervals: [50] }).toBe(1);
  expect(Date.now() - began).toBeGreaterThanOrEqual(1300);
  await expect(status(page)).toContainText(/takes? the trick|played/);
});

test('points in the trick are counted in the words', async ({ page }) => {
  const s = fullTrick();
  await seed(page, s);
  await page.goto('/hearts');
  const winner = NAMES[viewFor(s, 0).winner!]!;
  await expect(panel(page)).toContainText(new RegExp(`${winner} takes it, \\d+ points?\\.`));
  await button(page, 'Go on').click();
  await expect(status(page)).toContainText(new RegExp(`${winner} takes the trick, \\d+ points?\\.`));
});

for (const way of ['a tap on the trick', 'the Go on button'] as const) {
  test(`${way} collects the trick at once, and only once`, async ({ page }) => {
    await slowBot(page);
    const s = fullTrick();
    await start(page, s);
    await page.evaluate((go) => {
      const what = document.querySelector<HTMLElement>(go ? '.panel button' : '.trick')!;
      what.click();
      what.click();
    }, way === 'the Go on button');
    await expect.poll(async () => (await data(page)).tricks.length, { timeout: 900 }).toBe(s.tricks.length + 1);
    await page.waitForTimeout(1700);
    expect((await data(page)).tricks.length).toBe(s.tricks.length + 1);
    expect((await data(page)).trick.length).toBeLessThanOrEqual(1);
  });
}

test('the wait stops while the page is not seen', async ({ page }) => {
  const s = fullTrick();
  await start(page, s);
  await hidePage(page, true);
  await page.waitForTimeout(2000);
  expect((await data(page)).tricks.length).toBe(s.tricks.length);
  await hidePage(page, false);
  await expect.poll(async () => (await data(page)).tricks.length).toBe(s.tricks.length + 1);
});

test('Undo during the wait takes the card back, and the trick is not collected', async ({ page }) => {
  const s = thirdCard();
  await start(page, s);
  await inHand(page, legal(s)[0]!).click();
  await expect(button(page, 'Go on')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(played(page)).toHaveCount(3);
  await expect(cards(page)).toHaveCount(s.hands[0]!.length);
  await page.waitForTimeout(1900);
  await expect(played(page)).toHaveCount(3);
  // An untouched position again is still a started game.
  expect((await data(page)).trick).toHaveLength(3);
});

test('Undo after a trick goes back to the person’s last card', async ({ page }) => {
  await slowBot(page);
  const s = thirdCard();
  await start(page, s);
  await inHand(page, legal(s)[0]!).click();
  await button(page, 'Go on').click();
  await expect(played(page)).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(played(page)).toHaveCount(3);
  await expect(cards(page)).toHaveCount(s.hands[0]!.length);
});

test('Undo goes back to the pass', async ({ page }) => {
  await start(page, atHand(0));
  await pick(page);
  await passButton(page).click();
  await expect(panel(page)).toContainText('gave you the marked cards');
  await button(page, 'Undo').click();
  await expect(panel(page)).toContainText('Pick three cards to pass left to Pearl.');
  await expect(cards(page)).toHaveCount(13);
  await expect(hand(page).getByRole('button', { name: /picked|marked/ })).toHaveCount(0);
  await expect(button(page, 'Undo')).toBeDisabled();
  expect(await stored(page)).toBeNull();
});

test('a reload keeps a pass, a trick under way and a finished trick', async ({ page }) => {
  await open(page);
  await pick(page);
  await slowBot(page);
  await page.reload();
  // Nothing was passed yet, so nothing was saved.
  await expect(hand(page).getByRole('button', { name: /picked/ })).toHaveCount(0);
  await pick(page);
  await passButton(page).click();
  await expect(cards(page)).toHaveCount(10);
  await page.reload();
  await expect(cards(page)).toHaveCount(10);
  await expect(panel(page)).toContainText('gave you the marked cards', { timeout: 20_000 });
});

test('a reload in the middle of a trick and on a finished one', async ({ page }) => {
  const s = thirdCard();
  await start(page, s);
  await page.reload();
  await expect(played(page)).toHaveCount(3);
  await inHand(page, legal(s)[0]!).click();
  await expect(button(page, 'Go on')).toBeVisible();
  await page.reload();
  await expect(played(page)).toHaveCount(4);
  await expect(button(page, 'Go on')).toBeVisible();
  await expect(played(page)).toHaveCount(0, { timeout: 5000 });
  expect((await data(page)).tricks).toHaveLength(1);
});

test('after a hand the score sheet has a row for each, and Next hand deals on', async ({ page }) => {
  const s = scoreSheet(3);
  await start(page, s);
  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(1 + 3 + 1);
  await expect(table.getByRole('row').first()).toHaveText('HandYouPearlFinnMarlow');
  await expect(table.locator('tr[data-newest] th')).toHaveText('3');
  const totals = viewFor(s, 0).scores;
  await expect(table.getByRole('row').last()).toHaveText(`Total${totals.join('')}`);
  await expect(hand(page)).toHaveCount(0);
  await expect(trick(page)).toHaveCount(0);
  await page.reload();
  await expect(table.getByRole('row')).toHaveCount(5);
  await page.evaluate(() => {
    const next = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Next hand')!;
    next.click();
    next.click();
  });
  await expect(cards(page)).toHaveCount(13);
  expect((await data(page)).hand).toBe(3);
  await expect(status(page)).toContainText('A new hand. No passing this time.');
});

test('many hands scroll inside the sheet, newest in view', async ({ page }) => {
  await start(page, scoreSheet(7));
  const scroller = page.getByRole('region', { name: 'Scores' });
  await expect(page.locator('tr[data-newest]')).toBeInViewport({ ratio: 1 });
  const { inner, outer, top } = await scroller.evaluate((el) => ({ inner: el.scrollHeight, outer: el.clientHeight, top: el.scrollTop }));
  if (inner > outer) expect(top).toBeGreaterThan(0);
  await expect(button(page, 'Next hand')).toBeInViewport({ ratio: 1 });
});

test('a moon is told', async ({ page }) => {
  await start(page, beforeMoon());
  await button(page, 'Go on').click();
  await expect(page.locator('.sheet .moon')).toHaveText('Pearl shot the moon! 26 points for everyone else.');
  await expect(status(page)).toContainText('Pearl shot the moon!');
  await expect(page.getByRole('row').last()).toHaveText('Total2602626');
  // With the sheet up, only the totals.
  await expect(totals(page)).toHaveText(['0 points', '26 points', '26 points']);
  await expect(page.locator('.seats')).not.toContainText('this hand');
});

test('a moon in the last hand is shown above the totals at the end', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
  await start(page, lastMoon());
  await button(page, 'Go on').click();
  const moon = page.locator('.end .moon');
  await expect(moon).toHaveText('Pearl shot the moon! 26 points for everyone else.');
  await expect(moon).toBeInViewport({ ratio: 1 });
  const totals = page.locator('.end .totals');
  await expect(totals).toContainText(/^You\s\d+, Pearl\s\d+/);
  const [above, below] = await Promise.all([moon.boundingBox(), totals.boundingBox()]);
  expect(above!.y + above!.height).toBeLessThanOrEqual(below!.y + 1);
  await settled(page);
  const { sideways, below: past, spill } = await fits(page);
  expect(sideways).toBeLessThanOrEqual(0);
  expect(past).toBeLessThanOrEqual(0);
  expect(spill).toBeLessThanOrEqual(1);
});

test('an end without a moon says nothing of one', async ({ page }) => {
  await start(page, lastTrick(true));
  await button(page, 'Go on').click();
  await expect(page.locator('.end .totals')).toBeVisible();
  await expect(page.locator('.end')).not.toContainText('moon');
});

for (const won of [true, false]) {
  test(`the end as ${won ? 'winner' : 'loser'} shows the totals and is counted once`, async ({ page }) => {
    const s = lastTrick(won);
    await start(page, s);
    await button(page, 'Go on').click();
    const title = page.getByRole('heading', { level: 2, name: /fewest points/ });
    if (won) await expect(title).toHaveText('You won with the fewest points!');
    else await expect(title).toHaveText(/^(Pearl|Finn|Marlow) won with the fewest points\.$/);
    await expect(title).toBeFocused();
    await expect(page.locator('.end p')).toContainText(/You\s\d+, Pearl\s\d+, Finn\s\d+, Marlow\s\d+\./);
    await expect(page.locator('.end p')).toContainText(`${won ? 1 : 0} ${won ? 'win' : 'wins'} from 1 game on this device.`);
    await expect(status(page)).toContainText(won ? 'You won.' : 'You lost.');
    expect(await stored(page)).toBeNull();
    expect(await stored(page, STATS)).toEqual({ played: 1, won: won ? 1 : 0 });
    await page.reload();
    await expect(cards(page)).toHaveCount(13);
    expect(await stored(page, STATS)).toEqual({ played: 1, won: won ? 1 : 0 });
  });
}

test('Play again deals at once', async ({ page }) => {
  await start(page, lastTrick(true));
  await button(page, 'Go on').click();
  await expect(button(page, 'Play again')).toBeInViewport({ ratio: 1 });
  await button(page, 'Play again').click();
  await expect(cards(page)).toHaveCount(13);
  await expect(panel(page)).toContainText('Pick three cards to pass left to Pearl.');
});

test('New game asks first, and stops the wait', async ({ page }) => {
  await open(page);
  await button(page, 'New game').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const s = fullTrick();
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [SAVE, JSON.stringify({ version: 1, savedAt: Date.now(), data: s })]);
  await page.reload();
  await button(page, 'New game').click();
  await expect(page.getByRole('dialog', { name: 'Bury this game and deal a new one?' })).toBeVisible();
  await button(page, 'Deal a new one').click();
  await expect(cards(page)).toHaveCount(13);
  await page.waitForTimeout(1700);
  await expect(panel(page)).toContainText('Pick three cards');
  expect(await stored(page)).toBeNull();
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

test('the pass and a whole trick by keyboard alone', async ({ page }) => {
  await open(page);
  const focused = () => page.evaluate(() => (document.activeElement as HTMLElement).parentElement!.dataset.card);
  const ids = () => cards(page).evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.card!));
  const all = await ids();
  // One Tab stop for the whole hand.
  await expect(hand(page).locator('button[tabindex="0"]')).toHaveCount(1);
  await button(page, 'Settings').or(page.getByRole('link', { name: 'Rules' })).last().focus();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe(all[0]);
  await page.keyboard.press('Tab');
  await expect(hand(page).locator(':focus')).toHaveCount(0);
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe(all[0]);
  await page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe(all[12]);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await expect(passButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toContainText('gave you the marked cards');
  await expect(hand(page).locator(':focus')).toHaveCount(1);

  for (let i = 0; i < 3 && !(await data(page)).tricks.length; i++) {
    await expect(panel(page)).toContainText(/Your turn\.|takes it|You take it/, { timeout: 15_000 });
    if (await button(page, 'Go on').count()) break;
    for (let step = 0; step < 13; step++) {
      if (/can be played/.test((await page.locator(':focus').getAttribute('aria-label')) ?? '')) break;
      await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('Enter');
  }
  await expect.poll(async () => (await data(page)).tricks.length, { timeout: 15_000 }).toBe(1);
  await expect(hand(page).locator(':focus')).toHaveCount(1);
});

/**
 * Every text and attribute on the page, but for the drawings every page carries, the shapes of the
 * icons, whose paths read like card ids, and the rules under the table, which are the same for every
 * deal and speak of the queen of spades.
 */
const pageText = (page: Page) =>
  page.evaluate(() =>
    [document.body, ...document.body.querySelectorAll('*')]
      .filter((el) => !el.closest('defs, script, template, .guide'))
      .flatMap((el) => [
        ...[...el.attributes].filter((a) => a.name !== 'd' && el.tagName !== 'ASTRO-ISLAND').map((a) => a.value),
        ...[...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!),
      ])
      .join('\n'),
  );

async function namesNoBotCard(page: Page) {
  const s = await data(page);
  const text = await pageText(page);
  const names = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const ranks: Record<number, string> = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
  // All that the bots hold, what the person gave them included.
  const hidden = s.hands.slice(1).flat();
  expect(hidden.length).toBeGreaterThan(0);
  const named = hidden.filter((c) =>
    new RegExp(`(?<![A-Za-z0-9])(${c.id}|${ranks[c.rank] ?? c.rank} of ${names[c.suit]})(?![0-9])`, 'i').test(text),
  );
  expect(named.map((c) => c.id)).toEqual([]);
}

test('nothing on the page names a card that a bot holds', async ({ page }) => {
  await slowBot(page);
  await start(page, atHand(0));
  await pick(page);
  await passButton(page).click();
  await expect(cards(page)).toHaveCount(10);
  await namesNoBotCard(page);
  await expect(panel(page)).toContainText('gave you the marked cards', { timeout: 20_000 });
  await namesNoBotCard(page);
});

test('nor while tricks are played', async ({ page }) => {
  const s = fullTrick();
  await start(page, s);
  await namesNoBotCard(page);
  await button(page, 'Go on').click();
  await expect(panel(page)).toContainText(/turn/);
  await namesNoBotCard(page);
});

test('cards fly from the hand and from the bots’ fans to the trick', async ({ page }) => {
  await page.addInitScript(() => {
    const flights: string[] = ((window as any).flights = []);
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const id = (this as HTMLElement).dataset.card;
      const from = (args[0] as Keyframe[])[0]!.transform;
      if (id && from) flights.push(`${id} to ${(this.parentElement!.closest('[data-pile]') as HTMLElement).dataset.pile} ${from}`);
      return animate.apply(this, args);
    };
  });
  const s = refusals.twoOfClubs();
  await start(page, s);
  await page.evaluate(() => ((window as any).flights.length = 0));
  await inHand(page, 'C2').click();
  const flights = () => page.evaluate(() => ((window as any).flights as string[]).join('\n'));
  await expect.poll(flights).toMatch(/^C2 to trick translate\(-?[\d.]+px, [\d.]+px\)/m);
  // Pearl sits at the top left, and her card starts from there.
  await expect.poll(flights).toMatch(new RegExp(`^seat1-${s.hands[1]!.length - 1} to trick translate\\(-[\\d.]+px, -[\\d.]+px\\)`, 'm'));
});

test('with reduced motion nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const moved: string[] = ((window as any).moved = []);
    const look = () => {
      for (const { effect } of document.getAnimations()) {
        const { duration, delay } = effect!.getComputedTiming();
        if (Number(duration) > 0 || Number(delay) > 0) moved.push((effect as KeyframeEffect).target!.outerHTML.slice(0, 80));
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await start(page, thirdCard());
  await hand(page).getByRole('button', { name: /can be played/ }).first().click();
  await expect(button(page, 'Go on')).toBeVisible();
  await expect(played(page)).toHaveCount(0, { timeout: 5000 });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (window as any).moved)).toEqual([]);
});

test.describe('settings', () => {
  const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
  const level = (page: Page, name: string) => dialog(page).getByRole('radio', { name, exact: true });
  const LEVELS = ['Easy Make mistakes', 'Normal A fair match', 'Hard Think further ahead'];

  /** Notes the level of every question to a bot. */
  const listen = (page: Page) =>
    page.addInitScript(() => {
      const asked: string[] = ((window as any).asked = []);
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, ...args: any[]) {
        if (args[0]?.level) asked.push(args[0].level);
        return (post as any).apply(this, args);
      };
    });
  const asked = (page: Page) => page.evaluate(() => (window as any).asked as string[]);

  test('offers three levels, normal at first, and keeps the one chosen', async ({ page }) => {
    await open(page);
    await button(page, 'Settings').click();
    await expect(dialog(page).getByRole('group', { name: 'The bots play' }).getByRole('radio')).toHaveCount(3);
    for (const name of LEVELS) await expect(level(page, name)).toBeVisible();
    await expect(level(page, LEVELS[1]!)).toBeChecked();
    await expect(dialog(page)).toContainText("This counts from the bots' next turn.");
    await level(page, LEVELS[2]!).check();
    expect(await stored(page, 'gt:setting:hearts:level')).toBe('hard');
    await page.reload();
    await button(page, 'Settings').click();
    await expect(level(page, LEVELS[2]!)).toBeChecked();
  });

  test('the bots play at the level chosen, from their next turn', async ({ page }) => {
    await listen(page);
    await start(page, atHand(0));
    await button(page, 'Settings').click();
    await level(page, LEVELS[0]!).check();
    await button(page, 'Done').click();
    await pick(page);
    await passButton(page).click();
    await expect(panel(page)).toContainText('gave you the marked cards', { timeout: 20_000 });
    await expect(panel(page)).toContainText('Your turn.', { timeout: 20_000 });
    const before = await asked(page);
    expect(before.length).toBeGreaterThanOrEqual(3);
    expect(new Set(before)).toEqual(new Set(['easy']));

    await button(page, 'Settings').click();
    await level(page, LEVELS[2]!).check();
    await button(page, 'Done').click();
    await hand(page).getByRole('button', { name: /can be played/ }).first().click();
    await expect.poll(async () => (await asked(page)).length, { timeout: 20_000 }).toBeGreaterThan(before.length);
    expect(new Set((await asked(page)).slice(before.length))).toEqual(new Set(['hard']));
  });

  test('a level that is not one of the three counts as normal', async ({ page }) => {
    await listen(page);
    await page.addInitScript(() => localStorage.setItem('gt:setting:hearts:level', '"wizard"'));
    await start(page, atHand(0));
    await pick(page);
    await passButton(page).click();
    await expect.poll(() => asked(page), { timeout: 20_000 }).toContain('normal');
    await button(page, 'Settings').click();
    await expect(level(page, LEVELS[1]!)).toBeChecked();
  });

  test('nothing of the card back shows while it is locked', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gt:setting:card-back', '"golden"'));
    await open(page);
    await expect(page.locator('#card-back-shown')).toHaveAttribute('href', '#card-back-plain');
    await button(page, 'Settings').click();
    await expect(dialog(page).getByRole('radio')).toHaveCount(3);
    expect(await dialog(page).innerText()).not.toMatch(/card back|golden|gift|classic/i);
  });

  test('once unlocked the card back comes last, and can be changed', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gt:setting:golden-chest', 'true'));
    await open(page);
    await expect(page.locator('#card-back-shown')).toHaveAttribute('href', '#card-back-golden');
    await button(page, 'Settings').click();
    await expect(dialog(page).getByRole('group')).toHaveCount(2);
    await expect(dialog(page).getByRole('group').last()).toHaveAccessibleName('Card back');
    await dialog(page).getByRole('radio', { name: /^Classic/ }).check();
    await expect(page.locator('#card-back-shown')).toHaveAttribute('href', '#card-back-plain');
  });
});

test.describe('the page under the table', () => {
  /** The words as read, with the line breaks of the source gone. */
  const words = (page: Page, selector: string) => page.locator(selector).allInnerTexts().then((all) => all.map((t) => t.replace(/\s+/g, ' ').trim()));

  test('has its title and description', async ({ page }) => {
    await page.goto('/hearts');
    await expect(page).toHaveTitle('Hearts: play free against three bots | Gaming Treasure');
    await expect(page.locator('meta[name=description]')).toHaveAttribute(
      'content',
      'Play Hearts free in your browser against three bots, with three levels. Pass three cards, dodge the queen of spades, or shoot the moon. No ads and no sign-up.',
    );
  });

  test('says how to play', async ({ page }) => {
    await page.goto('/hearts');
    await expect(page.getByRole('heading', { level: 2, name: 'How to play' })).toHaveAttribute('id', 'rules');
    await expect(page.getByRole('heading', { level: 3, name: 'Playing cards' })).toBeVisible();
    expect(await words(page, '.how > p, .how li')).toEqual([
      'Take as few points as you can. When someone reaches 100, the player with the fewest points wins.',
      'Each hand starts with 13 cards each. Pick three to pass on: to the left, then to the right, then across. Every fourth hand, nobody passes.',
      "The two of clubs starts. Follow the suit that was led if you can. If you can't, play any card.",
      'The highest card of the suit that was led takes the trick and leads the next one.',
      "You can't lead a heart until one has been played, unless you have nothing else.",
      "On the first trick you can't play a card that costs points, unless you have nothing else.",
      'Tap a raised card to play it. To pass, tap three cards and then the button. A finished trick is cleared away by itself, or at once if you tap it. On a keyboard, use Tab to reach your cards, the arrow keys to move along them, and Enter or Space to play.',
    ]);
  });

  test('shows what costs points, with a drawing for each', async ({ page }) => {
    await page.goto('/hearts');
    const section = page.getByRole('region', { name: 'What costs points' });
    expect(await words(page, '.draws p')).toEqual([
      'Every heart costs 1 point.',
      'The queen of spades costs 13.',
      'Shooting the moon: take every heart and the queen of spades in one hand, and you get nothing while everyone else gets 26.',
    ]);
    await expect(section.locator('strong')).toHaveText(['heart', 'queen of spades', 'Shooting the moon:']);
    const drawings = section.locator('svg[aria-hidden="true"]');
    await expect(drawings).toHaveCount(3);
    for (const one of await drawings.all()) {
      const box = (await one.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThan(40);
    }
  });

  test('answers four questions', async ({ page }) => {
    await page.goto('/hearts');
    await expect(page.locator('.questions h3')).toHaveText([
      'Is it free?',
      'Is my game saved?',
      'What if two players tie?',
      'Do the bots see my cards?',
    ]);
    expect(await words(page, '.questions p')).toEqual([
      'Yes. There are no ads, nothing to download and no account to make.',
      "Yes, after every move, in this browser on this device. Come back later and it will be waiting. It will not follow you to another device, and clearing your browser's data or using a private window means it won't be kept.",
      'If the lowest score is shared when someone reaches 100, you play another hand until one player is ahead.',
      'No. They know only what a player in their seat would know.',
    ]);
  });

  test('reads well and does not scroll sideways', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations, passes } = await new AxeBuilder({ page }).analyze();
    expect(passes.length).toBeGreaterThan(0);
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});

const fits = (page: Page) =>
  page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - innerWidth,
    below: document.querySelector('.board')!.getBoundingClientRect().bottom - innerHeight,
    spill: Math.max(
      ...[...document.querySelectorAll('.board *:not(.scroller *):not(svg *):not(.visually-hidden)')].map(
        (el) => el.getBoundingClientRect().bottom - document.querySelector('.board')!.getBoundingClientRect().bottom,
      ),
    ),
  }));

/**
 * How many cards have their rank or suit covered. Both stand in the top left corner of a big card;
 * a small one has the suit at the top right.
 */
const covered = (page: Page, selector: string, small: boolean) =>
  page.locator(selector).evaluateAll((all, across) => {
    return all.filter((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return across.some((x) =>
        [0.06, 0.28].some((y) => !el.contains(document.elementFromPoint(left + width * x, top + height * y))),
      );
    }).length;
  }, small ? [0.08, 0.3, 0.75, 0.92] : [0.08, 0.22]);

for (const [name, position] of [
  ['passing', () => atHand(0)],
  ['a finished trick', fullTrick],
  ['the score sheet', () => scoreSheet(7)],
] as const) {
  test(`${name} fits the screen without scrolling`, async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
    await slowBot(page);
    await start(page, position());
    await hidePage(page, true);
    await settled(page);
    const { sideways, below, spill } = await fits(page);
    expect(sideways).toBeLessThanOrEqual(0);
    expect(below).toBeLessThanOrEqual(0);
    expect(spill).toBeLessThanOrEqual(1);
    for (const one of await page.locator('.board button').all()) {
      const box = (await one.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    // Phone cards stand side by side; big ones overlap and keep their left corner clear.
    expect(await covered(page, '.hand .card', isMobile)).toBe(0);
    expect(await covered(page, '.spot .card', isMobile)).toBe(0);
  });
}

for (const seat of [0, 1, 2, 3]) {
  test(`a trick taken by ${NAMES[seat]} covers no rank or suit`, async ({ page, isMobile }) => {
    await start(page, reach((s) => s.trick.length === 4 && viewFor(s, 0).winner === seat));
    await hidePage(page, true);
    await settled(page);
    await expect(page.locator(`.spot[data-winner][data-seat="${seat}"]`)).toHaveCount(1);
    expect(await covered(page, '.spot .card', isMobile)).toBe(0);
  });
}

test('at 360 wide the hand is two rows of at most seven, and on a desktop one row', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const rows = await cards(page).evaluateAll((all) => {
    const tops = all.map((el) => Math.round(el.getBoundingClientRect().top));
    return [...new Set(tops)].map((t) => tops.filter((other) => other === t).length);
  });
  expect(rows).toEqual(isMobile ? [7, 6] : [13]);
});

test('the hand keeps its height as it empties', async ({ page }) => {
  const heights: number[] = [];
  for (const s of [refusals.twoOfClubs(), fullTrick(), lastTrickStart()]) {
    await page.goto('/thanks');
    await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [SAVE, JSON.stringify({ version: 1, savedAt: Date.now(), data: s })]);
    await open(page);
    const box = (await hand(page).boundingBox())!;
    heights.push(box.height, box.y);
  }
  expect(heights.slice(2, 4)).toEqual(heights.slice(0, 2));
  expect(heights.slice(4, 6)).toEqual(heights.slice(0, 2));
});
/** One card each is left. */
const lastTrickStart = () => {
  let s = lastTrick(true);
  s = then(s);
  return s.phase === 'finished' ? fullTrick() : s;
};

test('the table is the same size in the first drawing, and nothing moves as it comes to life', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    (window as any).shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) (window as any).shift += (entry as any).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  // Hold the scripts back so the page is painted before they run.
  await page.route('**/*.js', async (route) => {
    await new Promise((done) => setTimeout(done, 400));
    await route.continue();
  });
  await page.goto('/hearts', { waitUntil: 'commit' });
  const board = page.locator('.board');
  await board.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const parts = () =>
    page.evaluate(() =>
      ['.board', '.seats', '.trick', '.panel', '.hand'].map((s) => {
        const { y, height } = document.querySelector(s)!.getBoundingClientRect();
        return [s, Math.round(y), Math.round(height)];
      }),
    );
  const early = await parts();
  await expect(cards(page)).toHaveCount(13);
  await settled(page);
  expect(await parts()).toEqual(early);
  expect(await page.evaluate(() => (window as any).shift)).toBeLessThan(0.01);
});

test.describe('accessibility', () => {
  const SCREENS: Record<string, (page: Page) => Promise<unknown>> = {
    'the pass': async (page) => {
      await open(page);
      await pick(page);
    },
    'the person’s turn': (page) => start(page, refusals.follow()),
    'a finished trick': async (page) => {
      await start(page, fullTrick());
      await hidePage(page, true);
    },
    'the score sheet': (page) => start(page, scoreSheet(7)),
    'the settings': async (page) => {
      await open(page);
      await button(page, 'Settings').click();
      await page.getByRole('dialog', { name: 'Settings' }).waitFor();
    },
    'the end': async (page) => {
      await start(page, lastTrick(false));
      await button(page, 'Go on').click();
      await page.getByRole('heading', { level: 2, name: /fewest/ }).waitFor();
    },
  };
  for (const [name, visit] of Object.entries(SCREENS)) {
    test(`${name} has no problems`, async ({ page }) => {
      const errors = errorsOf(page);
      await visit(page);
      await settled(page);
      const { violations, passes } = await new AxeBuilder({ page }).analyze();
      expect(passes.length).toBeGreaterThan(0);
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});
