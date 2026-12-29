import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseMove, viewFor } from '../../src/games/chinese-checkers/bot';
import {
  HOLES,
  POINTS,
  chineseCheckers,
  distanceLeft,
  goalPoint,
  holeName,
  isChineseCheckersState,
  startPoint,
  type ChineseCheckersState,
  type Move,
  type Players,
} from '../../src/games/chinese-checkers/engine';
import { createRandom } from '../../src/lib/random';

const SAVE = 'gt:game:chinese-checkers';
const STATS = 'gt:stats:chinese-checkers';
const PLAYERS = 'gt:setting:chinese-checkers:players';
const COUNT = 'gt:setting:chinese-checkers:count';
const LEVEL = 'gt:setting:chinese-checkers:level';
/** Longer than a bot's pause and its thinking together. */
const LATE = 2500;

type State = ChineseCheckersState & { people: boolean };
type Hop = Extract<Move, { type: 'move' }>;

const checked = (state: State): State => {
  if (!isChineseCheckersState(state)) throw new Error('Not a position the game accepts');
  return state;
};
const deal = (players: Players = 2, people = false): State => ({
  ...chineseCheckers.create(0, { players, first: 0 }),
  people,
});
function after(state: State, move: Move): State {
  const next = chineseCheckers.apply(state, move);
  if (next === state) throw new Error(`Not a legal move: ${JSON.stringify(move)}`);
  return checked({ ...next, people: state.people });
}
const legal = (s: ChineseCheckersState) => chineseCheckers.legalMoves(s).filter((m): m is Hop => m.type === 'move');
/** A step of one row towards the goal. */
const stepOn = (s: State) => {
  const seat = s.turn;
  return legal(s).find(
    (m) => m.path.length === 1 && distanceLeft(after(s, m), seat) === distanceLeft(s, seat) - 1,
  )!;
};
/** Bots play until this is true. */
function playUntil(players: Players, done: (s: State) => boolean): State {
  let state = deal(players);
  const random = createRandom(7);
  for (let i = 0; i < 600; i++) {
    if (done(state)) return state;
    state = after(state, chooseMove(viewFor(state, state.turn), 'normal', random));
  }
  throw new Error('Never happened');
}
const longest = (s: State) => legal(s).reduce((a, b) => (b.path.length > a.path.length ? b : a));
/** With the person to move, and a chain of three hops or more to make. */
const CHAIN = playUntil(2, (s) => s.turn === 0 && legal(s).length > 0 && longest(s).path.length >= 3);

const middle = HOLES.filter((h) => h.point === null).map((h) => h.index);

/** This seat needs one step to fill its goal, and it is its turn. */
function oneShort(players: Players, seat: number, { people = false, filler = false } = {}) {
  const start = deal(players, people);
  const goal = POINTS[goalPoint(players, seat)]!;
  const door = goal.find((h) => HOLES[h]!.neighbours.some((n) => n !== null && middle.includes(n)))!;
  const outside = HOLES[door]!.neighbours.find((n) => n !== null && middle.includes(n))!;
  const rest = goal.filter((h) => h !== door);
  const spare = middle.filter((h) => h !== outside).reverse();
  const pieces = start.pieces.map((holes, other) => {
    if (other === seat) return filler ? [outside, ...spare.splice(0, 9)] : [outside, ...rest];
    if (startPoint(players, other) !== goalPoint(players, seat)) return holes;
    // With `filler`, another player's pieces fill the goal, all but the door.
    return filler ? [...rest, spare.pop()!] : spare.splice(0, 10);
  });
  const state = checked({ ...start, pieces, turn: seat, turns: players * 40 + seat });
  return { state, move: { type: 'move', from: outside, path: [door] } as Hop };
}

/** Three players, and this seat is shut in its own point behind two full rows. */
function shutIn(seat: 0 | 1, people = false): State {
  const wall = middle.slice(-11);
  let pieces = [[...POINTS[0]!], wall.slice(0, 10), [wall[10]!, ...middle.slice(0, 9)]];
  if (seat === 1) {
    // A third of a turn carries each seat's place to the next one's.
    const turned = (h: number) => {
      const { x, y } = HOLES[h]!;
      const [c, s] = [Math.cos((2 * Math.PI) / 3), Math.sin((2 * Math.PI) / 3)];
      return HOLES.find((o) => Math.hypot(o.x - (x * c - y * s), o.y - (x * s + y * c)) < 1e-6)!.index;
    };
    pieces = [pieces[2]!.map(turned), pieces[0]!.map(turned), pieces[1]!.map(turned)];
  }
  return checked({ ...deal(3, people), pieces, turn: seat, turns: 30 + seat });
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const grid = (page: Page) => page.getByRole('grid', { name: 'Chinese Checkers board' });
const at = (page: Page, hole: number) => grid(page).locator(`[data-hole="${hole}"]`);
const seats = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('listitem');
const said = (page: Page) => page.getByRole('status');
const word = (page: Page) => page.locator('.say');
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const myTurn = (page: Page) => expect(seats(page).first()).toHaveAttribute('aria-current', 'true', { timeout: 20_000 });
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const turns = async (page: Page) => (await stored(page, SAVE))?.data.turns ?? 0;
/** The holes whose names end like this, as in 'can go here'. */
const marked = (page: Page, what: string) =>
  grid(page)
    .getByRole('gridcell', { name: new RegExp(`${what}$`) })
    .evaluateAll((all) => all.map((el) => Number((el as HTMLElement).dataset.hole)).sort((a, b) => a - b));
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
const sorted = (holes: number[]) => [...new Set(holes)].sort((a, b) => a - b);

/** Stored before the first visit only, so a reload meets whatever the game left. */
const seed = (page: Page, data: State) =>
  page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key!, value!);
    },
    [SAVE, JSON.stringify({ version: 1, savedAt: Date.now(), data })],
  );

/** The bot chooses the same moves every time. */
const fixBot = (page: Page) =>
  page.addInitScript(() => {
    crypto.getRandomValues = ((array: Uint32Array) => array.fill(12345)) as typeof crypto.getRandomValues;
  });

/** A worker in the bot's place, which answers with these moves, one each time it is asked. */
const scripted = (page: Page, ...moves: Move[]) =>
  page.addInitScript((answers) => {
    window.Worker = class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor() {
        setTimeout(() => this.onmessage?.({ data: { ready: true } }));
      }
      postMessage({ id }: { id: number }) {
        const move = answers.shift();
        // Out of moves: it goes on thinking.
        if (move) setTimeout(() => this.onmessage?.({ data: { id, move } }), 20);
      }
      terminate() {}
    } as unknown as typeof Worker;
  }, moves);

async function open(page: Page, state?: State) {
  await fixBot(page);
  if (state) await seed(page, state);
  await page.goto('/chinese-checkers');
  await expect(page.locator('.star [data-card]')).not.toHaveCount(0);
  await settled(page);
}

const tap = (page: Page, hole: number, isMobile: boolean) => (isMobile ? at(page, hole).tap() : at(page, hole).click());
const play = async (page: Page, { from, path }: Hop) => {
  await at(page, from).click();
  await at(page, path.at(-1)!).click();
};

const centre = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Carries a piece with the mouse, or on the phone with a finger. */
async function drag(page: Page, from: number, to: number, isMobile: boolean, drop = true) {
  const a = await centre(at(page, from));
  const b = await centre(at(page, to));
  const points = [1, 2, 3, 4, 5, 6].map((i) => ({ x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6 }));
  if (!isMobile) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (const { x, y } of points) await page.mouse.move(x, y);
    if (drop) await page.mouse.up();
    return;
  }
  const finger = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
    finger.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [a]);
  for (const point of points) await touch('touchMove', [point]);
  if (drop) await touch('touchEnd', []);
}

function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

test.beforeEach(async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
});

const FIRST = deal();
const OPENING = legal(FIRST)[0]!;
const movableAt = (s: State) => sorted(legal(s).map((m) => m.from));
const targetsFrom = (s: State, from: number) => sorted(legal(s).filter((m) => m.from === from).map((m) => m.path.at(-1)!));

test('the start: 121 holes, ten pieces a side, and only those that can move are marked', async ({ page }) => {
  await open(page);
  await expect(grid(page).getByRole('gridcell')).toHaveCount(121);
  await expect(grid(page).getByRole('row')).toHaveCount(17);
  await expect(page.locator('.star [data-card]')).toHaveCount(20);
  expect(await marked(page, 'can move')).toEqual(movableAt(FIRST));
  const [mine, theirs] = [POINTS[0]![0]!, POINTS[3]![0]!];
  await expect(at(page, mine)).toHaveAccessibleName(new RegExp(`^${holeName(mine)}, your gold piece`));
  await expect(at(page, theirs)).toHaveAccessibleName(new RegExp(`^${holeName(theirs)}, coral piece`));
  await expect(at(page, 60)).toHaveAccessibleName(`${holeName(60)}, empty`);
  await expect(seats(page)).toHaveCount(2);
  await expect(seats(page).nth(0)).toContainText('You');
  await expect(seats(page).nth(0)).toContainText('0 of 10 home');
  await expect(seats(page).nth(1)).toContainText('Bot Coral');
  await expect(button(page, 'Undo')).toBeDisabled();
  expect(await stored(page, SAVE)).toBeNull();
});

test('a tap moves a piece and the bot answers, and its path stays marked', async ({ page, isMobile }) => {
  const errors = errorsOf(page);
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') elsewhere.push(request.url());
  });
  await open(page);
  await tap(page, OPENING.from, isMobile);
  await expect(at(page, OPENING.from)).toHaveAccessibleName(/your gold piece.*selected, can move$/);
  expect(await marked(page, 'can go here')).toEqual(targetsFrom(FIRST, OPENING.from));
  await tap(page, OPENING.path.at(-1)!, isMobile);
  await expect(at(page, OPENING.path.at(-1)!)).toHaveAccessibleName(/your gold piece/);
  await expect(said(page)).toHaveText(/^You (moved|hopped) from row \d+, hole \d+ to row \d+, hole \d+(, \d+ hops?)?\.$/);
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await expect(said(page)).toContainText(/^Bot Coral (moved|hopped) from row/);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
  const { last } = (await stored(page, SAVE)).data;
  expect(last.seat).toBe(1);
  await expect(page.locator('.trail [data-step]')).toHaveCount(last.path.length + 1);
  await page.reload();
  await expect(page.locator('.trail [data-step]')).toHaveCount(last.path.length + 1);
  expect(page.workers()[0]?.url() ?? 'bot.worker').toContain('bot.worker');
  expect(errors).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test('a chain of hops is played by its last hole and said with its hops', async ({ page, isMobile }) => {
  const move = longest(CHAIN);
  await scripted(page);
  await open(page, CHAIN);
  await tap(page, move.from, isMobile);
  expect(await marked(page, 'can go here')).toEqual(targetsFrom(CHAIN, move.from));
  await tap(page, move.path.at(-1)!, isMobile);
  await expect(said(page)).toHaveText(
    `You hopped from ${holeName(move.from)} to ${holeName(move.path.at(-1)!)}, ${move.path.length} hops.`,
  );
  await expect(page.locator('.trail [data-step]')).toHaveCount(move.path.length + 1);
});

test('a drag moves a piece, and the page stays where it is', async ({ page, isMobile }) => {
  const errors = errorsOf(page);
  await scripted(page);
  await open(page);
  await drag(page, OPENING.from, OPENING.path.at(-1)!, isMobile);
  await expect(at(page, OPENING.path.at(-1)!)).toHaveAccessibleName(/your gold piece/);
  await expect(at(page, OPENING.from)).toHaveAccessibleName(new RegExp(', empty'));
  expect(await turns(page)).toBe(1);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(errors).toEqual([]);
});

test('a drag to a hole that is no target glides home, and Escape calls a drag off', async ({ page, isMobile }) => {
  await open(page);
  await drag(page, OPENING.from, 60, isMobile);
  await settled(page);
  await expect(at(page, OPENING.from)).toHaveAccessibleName(/selected, can move$/);
  await expect(at(page, 60)).toHaveAccessibleName(`${holeName(60)}, empty`);
  await page.keyboard.press('Escape');
  await drag(page, OPENING.from, OPENING.path.at(-1)!, isMobile, false);
  await page.keyboard.press('Escape');
  await expect(at(page, OPENING.from)).toHaveAccessibleName(/your gold piece(, your goal)?, can move$/);
  await expect(page.locator('[data-dragging], [data-open], [data-over]')).toHaveCount(0);
  if (!isMobile) await page.mouse.up();
  expect(await stored(page, SAVE)).toBeNull();
});

test('a piece is let go by tapping it again or another one, and a stuck one says so', async ({ page, isMobile }) => {
  const [a, b] = movableAt(FIRST) as [number, number];
  const stuck = POINTS[0]!.find((h) => !movableAt(FIRST).includes(h))!;
  await open(page);
  await tap(page, a, isMobile);
  await tap(page, b, isMobile);
  expect(await marked(page, 'can go here')).toEqual(targetsFrom(FIRST, b));
  await tap(page, b, isMobile);
  expect(await marked(page, 'can go here')).toEqual([]);
  await tap(page, stuck, isMobile);
  await expect(word(page)).toHaveText("That piece can't move now.");
  await expect(said(page)).toHaveText("That piece can't move now.");
  await expect(word(page)).toHaveText('', { timeout: 8000 });
});

test('a second quick tap does not move for the bot', async ({ page }) => {
  const next = after(FIRST, OPENING);
  const reply = legal(next)[0]!;
  await open(page);
  await page.evaluate((holes) => {
    for (const hole of holes) document.querySelector<HTMLElement>(`[data-hole="${hole}"]`)!.click();
  }, [OPENING.from, OPENING.path.at(-1)!, reply.from, reply.path.at(-1)!]);
  await expect(said(page)).toContainText(/^You/);
  expect(await turns(page)).toBe(1);
});

for (const seat of [0, 1] as const) {
  test(`${seat ? 'a bot' : 'a person'} with no move passes by itself, and words say so`, async ({ page }) => {
    await open(page, shutIn(seat));
    const who = seat ? 'Bot Teal had' : 'You had';
    await expect(word(page)).toContainText(seat ? `${who} no move and passed.` : 'You have no move. Your turn passes.');
    await expect(said(page)).toContainText(seat ? `${who} no move and passed.` : /had no move and passed|Bot Teal/);
    await expect.poll(() => turns(page), { timeout: 10_000 }).toBeGreaterThan(30 + seat);
    if (seat) await myTurn(page);
  });
}

test('with people, a pass names the colour, and Undo goes back past it', async ({ page }) => {
  const before = shutIn(1, true);
  const mine: State = { ...before, turn: 0, turns: 30 };
  checked(mine);
  const move = legal(mine).find((m) => {
    const next = after(mine, m);
    return chineseCheckers.legalMoves(next)[0]!.type === 'pass';
  })!;
  await open(page, mine);
  await play(page, move);
  await expect(said(page)).toHaveText('Teal had no move and passed.', { timeout: 10_000 });
  expect(await turns(page)).toBe(32);
  await button(page, 'Undo').click();
  expect(await turns(page)).toBe(30);
});

test('Undo takes back your move and the bot’s, and a reload keeps the game', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, OPENING.from, isMobile);
  await tap(page, OPENING.path.at(-1)!, isMobile);
  await expect(said(page)).toContainText(/^Bot/);
  await myTurn(page);
  const pieces = (await stored(page, SAVE)).data.pieces;
  await button(page, 'Undo').click();
  await expect(at(page, OPENING.from)).toHaveAccessibleName(/your gold piece(, your goal)?, can move$/);
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(page.locator('.trail [data-step]')).toHaveCount(0);
  await page.waitForTimeout(LATE);
  expect(await stored(page, SAVE)).toBeNull();
  await tap(page, OPENING.from, isMobile);
  await tap(page, OPENING.path.at(-1)!, isMobile);
  await myTurn(page);
  await page.reload();
  await expect(page.locator('.star [data-card]')).toHaveCount(20);
  expect((await stored(page, SAVE)).data.pieces).toEqual(pieces);
});

test('while the hard bot thinks, the page answers and Undo and New game work', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '"hard"'), LEVEL);
  await scripted(page);
  await open(page);
  await play(page, OPENING);
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await button(page, 'Undo').click();
  await expect(at(page, OPENING.from)).toHaveAccessibleName(/can move$/);
  await play(page, OPENING);
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await button(page, 'New game').click();
  await button(page, 'Start a new one').click();
  await expect(at(page, OPENING.from)).toHaveAccessibleName(/can move$/);
  await expect(seats(page).nth(1)).not.toContainText('Thinking');
});

test('the hard bot thinks in the background and answers', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '"hard"'), LEVEL);
  await open(page);
  await play(page, OPENING);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
});

test('New game asks first, and counts the one left', async ({ page }) => {
  await open(page, CHAIN);
  await button(page, 'New game').click();
  const question = page.getByRole('dialog', { name: 'Bury this game and start a new one?' });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Keep playing' }).click();
  expect(await turns(page)).toBe(CHAIN.turns);
  await button(page, 'New game').click();
  await question.getByRole('button', { name: 'Start a new one' }).click();
  await expect(page.locator('.trail [data-step]')).toHaveCount(0);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

const HOME = 'All ten pieces are home.';
const FULL = 'Every hole in the goal is taken, so it counts.';
const LIMIT = 'After 300 rounds, the closest to home wins.';

test('a win is told and counted once, and Play again starts over', async ({ page, isMobile }) => {
  const { state, move } = oneShort(2, 0);
  await open(page, state);
  await expect(seats(page).first()).toContainText('9 of 10 home');
  await tap(page, move.from, isMobile);
  await tap(page, move.path[0]!, isMobile);
  await expect(heading(page, 'You won!')).toBeFocused();
  await expect(said(page)).toContainText(/You won\.$/);
  await expect(page.locator('.end p')).toContainText(HOME);
  await expect(page.getByText('1 win from 1 game on this device.')).toBeVisible();
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  expect(await stored(page, SAVE)).toBeNull();
  expect(await marked(page, 'can move')).toEqual([]);
  await button(page, 'Play again').click();
  await expect(grid(page).locator('[tabindex="0"]')).toBeFocused();
  await expect(page.locator('.end')).toHaveCount(0);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
});

for (const [players, seat, title] of [
  [2, 1, 'The bot won.'],
  [3, 1, 'Bot Teal won.'],
  [4, 2, 'Bot Coral won.'],
  [6, 5, 'Bot Pearl won.'],
] as const) {
  test(`with ${players} players, the real bot wins and the heading is "${title}"`, async ({ page }) => {
    const { state } = oneShort(players, seat);
    await open(page, state);
    await expect(heading(page, title)).toBeVisible({ timeout: 20_000 });
    await expect(said(page)).toContainText(/You lost\.$/);
    await expect(page.locator('.end p')).toContainText(HOME);
    expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
  });
}

test('a goal filled with help from the other side wins after 30 rounds', async ({ page }) => {
  const { state, move } = oneShort(2, 0, { filler: true });
  await open(page, state);
  await play(page, move);
  await expect(heading(page, 'You won!')).toBeVisible();
  await expect(page.locator('.end p')).toContainText(FULL);
});

test('with people, the winner is named by colour and nothing is counted', async ({ page }) => {
  const { state, move } = oneShort(3, 1, { people: true });
  await open(page, state);
  await play(page, move);
  await expect(heading(page, 'Teal won!')).toBeVisible();
  await expect(said(page)).toContainText('Teal won!');
  await expect(page.locator('.end p')).toHaveText(HOME);
  expect(await stored(page, STATS)).toBeNull();
});

for (const people of [false, true]) {
  const title = people ? 'Gold and Coral won!' : 'You and Bot Coral won!';
  test(`a win shared at the round limit: "${title}"`, async ({ page }) => {
    const state = checked({ ...deal(2, people), turns: 598 });
    const mine = stepOn(state);
    const theirs = stepOn(after(state, mine));
    if (!people) await scripted(page, theirs);
    await open(page, state);
    await play(page, mine);
    if (people) await play(page, theirs);
    await expect(heading(page, title)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.end p')).toContainText(LIMIT);
    if (people) expect(await stored(page, STATS)).toBeNull();
    else expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  });
}

test('two bots share a win without you', async ({ page }) => {
  const state = checked({ ...deal(3), turns: 898, turn: 1 });
  const first = stepOn(state);
  const second = stepOn(after(state, first));
  await scripted(page, first, second);
  await open(page, state);
  await expect(heading(page, 'Bot Teal and Bot Night won.')).toBeVisible({ timeout: 10_000 });
});

for (const [players, names] of [
  [2, ['You', 'Bot Coral']],
  [3, ['You', 'Bot Teal', 'Bot Night']],
  [4, ['You', 'Bot Plum', 'Bot Coral', 'Bot Night']],
  [6, ['You', 'Bot Plum', 'Bot Teal', 'Bot Coral', 'Bot Night', 'Bot Pearl']],
] as const) {
  test(`${players} players: their seats, their pieces and a round of turns`, async ({ page }) => {
    const errors = errorsOf(page);
    await page.addInitScript(([key, n]) => localStorage.setItem(key as string, String(n)), [COUNT, players] as const);
    await open(page);
    await expect(seats(page)).toHaveCount(players);
    for (const [i, name] of names.entries()) await expect(seats(page).nth(i).locator('strong')).toContainText(name);
    await expect(page.locator('.star [data-card]')).toHaveCount(10 * players);
    // Nothing in a seat is cut short or laid over anything else, whoever is to play.
    const clash = await seats(page).evaluateAll((all) =>
      all.flatMap((seat) => {
        const em = seat.querySelector('em')!;
        em.textContent = 'Thinking';
        const name = seat.querySelector('strong')!;
        const line = seat.querySelector(':scope > span')!.getBoundingClientRect();
        const word = em.getBoundingClientRect();
        const fits = name.scrollWidth <= name.clientWidth && line.right <= word.left &&
          word.right <= seat.getBoundingClientRect().right;
        em.textContent = '';
        return fits ? [] : [seat.textContent];
      }),
    );
    expect(clash).toEqual([]);
    await page.reload();
    await play(page, legal(deal(players))[0]!);
    await expect.poll(() => turns(page), { timeout: 30_000 }).toBe(players);
    await myTurn(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(errors).toEqual([]);
  });
}

/** The hole one arrow away, or with two ways up or down, the one named. */
const next = (hole: number, direction: number) => HOLES[hole]!.neighbours[direction]!;

test('the keyboard alone plays, with one Tab stop', async ({ page }) => {
  await scripted(page);
  await open(page);
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
  await grid(page).locator('[tabindex="0"]').focus();
  const start = Number(await grid(page).locator('[tabindex="0"]').getAttribute('data-hole'));
  expect(movableAt(FIRST)).toContain(start);
  const press = async (key: string, hole: number) => {
    await page.keyboard.press(key);
    await expect(at(page, hole)).toBeFocused();
  };
  // Along the front row of the bottom point, which the focus starts on.
  const row = HOLES.filter((h) => h.row === HOLES[start]!.row).map((h) => h.index);
  await press('Home', row[0]!);
  await press('ArrowRight', next(row[0]!, 0));
  await press('ArrowLeft', row[0]!);
  await press('End', row.at(-1)!);
  await press('Home', row[0]!);
  await page.keyboard.press('Enter');
  await expect(at(page, row[0]!)).toHaveAccessibleName(/selected, can move$/);
  await page.keyboard.press('Escape');
  await expect(at(page, row[0]!)).toHaveAccessibleName(/your gold piece(, your goal)?, can move$/);
  await page.keyboard.press(' ');
  const target = next(row[0]!, 4);
  // Up twice and back down zigzags about one column.
  const up = HOLES[row[0]!]!.x < 0 ? 5 : 4;
  await press('ArrowUp', next(row[0]!, up));
  await press('ArrowDown', row[0]!);
  const goTo = targetsFrom(FIRST, row[0]!).includes(target) ? target : next(row[0]!, up);
  await press('ArrowUp', next(row[0]!, up));
  if (goTo !== next(row[0]!, up)) await press('ArrowLeft', goTo);
  await page.keyboard.press('Enter');
  await expect(at(page, goTo)).toHaveAccessibleName(/your gold piece/);
  await expect(at(page, goTo)).toBeFocused();
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
});

const PICKS = 'the players, the board and the bar fit the screen, and each hole has its own tap area';
for (const players of [2, 6] as const) {
  test(`${PICKS}, ${players} players`, async ({ page }) => {
    await page.addInitScript(([key, n]) => localStorage.setItem(key as string, String(n)), [COUNT, players] as const);
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    const size = page.viewportSize()!;
    for (const part of [seats(page).first(), seats(page).last(), grid(page), page.locator('.bar')]) {
      const box = (await part.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    const wrong = await grid(page).evaluate((board) => {
      const cells = [...board.querySelectorAll<HTMLElement>('[data-hole]')];
      return cells.flatMap((cell) => {
        const box = cell.getBoundingClientRect();
        const spacing = box.width;
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        // Just short of half a hole spacing each way is still this hole.
        const reach = spacing * 0.47;
        const hit = [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].every(
          ([dx, dy]) => document.elementFromPoint(x + dx!, y + dy!)?.closest('[data-hole]') === cell,
        );
        return hit && spacing >= 25.9 ? [] : [`${cell.dataset.hole} ${spacing}`];
      });
    });
    expect(wrong).toEqual([]);
  });
}

for (const players of [3, 6] as const) {
  test(`with ${players} players the count and whose turn it is never print over each other`, async ({ page }) => {
    await page.addInitScript(([key, n]) => localStorage.setItem(key as string, String(n)), [COUNT, players] as const);
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[1280, 800], [768, 1024], [360, 740], [320, 568], [740, 360], [667, 375]] as const) {
      await page.setViewportSize({ width, height });
      for (const status of ['Thinking', 'To play']) {
        const bad = await seats(page).evaluateAll((all, status) => {
          return all.flatMap((li, seat) => {
            const em = li.querySelector('em')!;
            const count = li.querySelector('span:not(.of, .visually-hidden)')!;
            const was = em.textContent;
            em.textContent = status;
            // The longest count there is.
            count.firstChild!.textContent = '10';
            const [a, b] = [count.getBoundingClientRect(), em.getBoundingClientRect()];
            const inside = li.getBoundingClientRect();
            const over = a.width > 1 && a.left + count.scrollWidth > b.left && a.top < b.bottom && b.top < a.bottom;
            const out = b.right > inside.right + 0.5;
            em.textContent = was;
            return over || out ? [`seat ${seat}`] : [];
          });
        }, status);
        expect(bad, `${width}x${height} ${status}`).toEqual([]);
      }
    }
  });
}

test('the board is the same size before the pieces are there', async ({ page, browser, baseURL }) => {
  const bare = await browser.newPage({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL });
  await bare.goto('/chinese-checkers');
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  const place = async (on: Page) => {
    const { x, y, width, height } = (await on.locator('.star').boundingBox())!;
    return { x, y: y - (await on.locator('.table').boundingBox())!.y, width, height };
  };
  expect(await place(bare)).toEqual(await place(page));
  await bare.close();
});

for (const screen of ['the start', 'a picked piece', 'six players', 'a won game', 'a pass'] as const) {
  test(`${screen} has no serious problems for axe`, async ({ page }) => {
    const won = oneShort(2, 0);
    await scripted(page);
    await open(
      page,
      screen === 'six players' ? deal(6) : screen === 'a won game' ? won.state : screen === 'a pass' ? shutIn(0, true) : undefined,
    );
    if (screen === 'a picked piece') await at(page, OPENING.from).click();
    if (screen === 'a won game') {
      await play(page, won.move);
      await heading(page, 'You won!').waitFor();
    }
    await settled(page);
    const { violations, passes } = await new AxeBuilder({ page }).analyze();
    expect(passes.length).toBeGreaterThan(0);
    const serious = violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(' ')).join(', ')}`);
    expect(serious).toEqual([]);
  });
}

for (const motion of ['reduce', 'no-preference'] as const) {
  test(`pieces ${motion === 'reduce' ? 'do not move about with reduced motion' : 'hop along their path without it'}`, async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.addInitScript(() => {
      (window as any).moved = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        (window as any).moved.push((args[0] as Keyframe[]).length);
        return animate.apply(this, args);
      };
    });
    const move = longest(CHAIN);
    await scripted(page);
    await open(page, CHAIN);
    await tap(page, move.from, isMobile);
    await tap(page, move.path.at(-1)!, isMobile);
    await expect(said(page)).toContainText('hops.');
    const moved = await page.evaluate(() => (window as any).moved as number[]);
    if (motion === 'reduce') {
      expect(moved).toEqual([]);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    } else {
      // A take off, a top and a landing for every hop.
      expect(moved).toContain(move.path.length * 2 + 1);
    }
  });
}

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const radio = (page: Page, name: string | RegExp) => dialog(page).getByRole('radio', { name });
const choose = async (page: Page, ...names: (string | RegExp)[]) => {
  await button(page, 'Settings').click();
  for (const name of names) await radio(page, name).check();
  await button(page, 'Done').click();
};
const newGame = async (page: Page) => {
  await button(page, 'New game').click();
  const sure = button(page, 'Start a new one');
  if (await sure.isVisible()) await sure.click();
};

test('Settings offers who plays, how many and how the bots play', async ({ page }) => {
  await open(page);
  await button(page, 'Settings').click();
  await expect(dialog(page).locator('legend')).toHaveText(['Who plays', 'Players', 'The bots play']);
  await expect(radio(page, 'Against bots')).toBeChecked();
  await expect(radio(page, '2 players')).toBeChecked();
  await expect(radio(page, 'Normal A fair match')).toBeChecked();
  await expect(dialog(page)).toContainText('Who plays, and how many, start with your next game. You always start.');
  await expect(dialog(page)).toContainText("This counts from the bots' next turn.");
  await radio(page, /^People on this device/).check();
  await expect(dialog(page).locator('legend')).toHaveText(['Who plays', 'Players']);
  await expect(dialog(page)).not.toContainText("the bots' next turn");
});

test('two people play, every word names the colour and nothing is counted', async ({ page }) => {
  await open(page);
  await choose(page, /^People on this device/);
  expect(await stored(page, PLAYERS)).toBe('people');
  await newGame(page);
  await expect(seats(page).nth(0).locator('strong')).toHaveText('Gold');
  await expect(seats(page).nth(1).locator('strong')).toHaveText('Coral');
  await expect(at(page, POINTS[0]![0]!)).toHaveAccessibleName(/, gold piece/);
  await play(page, OPENING);
  await expect(said(page)).toContainText(/^Gold (moved|hopped) from/);
  await expect(seats(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(LATE);
  expect(await turns(page)).toBe(1);
  await play(page, legal(after(FIRST, OPENING))[0]!);
  await expect(said(page)).toContainText(/^Coral (moved|hopped) from/);
  await button(page, 'Undo').click();
  expect(await turns(page)).toBe(1);
  await newGame(page);
  expect(await stored(page, STATS)).toBeNull();
});

test('a game keeps its players when the settings change, and after a reload', async ({ page }) => {
  await open(page, { ...after(after(deal(3, true), legal(deal(3))[0]!), legal(after(deal(3), legal(deal(3))[0]!))[0]!) });
  await choose(page, 'Against bots', '6 players');
  expect(await stored(page, COUNT)).toBe(6);
  await page.reload();
  await expect(seats(page)).toHaveCount(3);
  await expect(seats(page).nth(0).locator('strong')).toHaveText('Gold');
  await newGame(page);
  await expect(seats(page)).toHaveCount(6);
  await expect(seats(page).nth(0).locator('strong')).toContainText('You');
});

test('the level chosen is the one the bot is asked for, from its next turn', async ({ page }) => {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    (window as any).levels = [];
    Worker.prototype.postMessage = function (this: Worker, message: any) {
      (window as any).levels.push(message.level);
      return post.call(this, message);
    } as typeof post;
  });
  await open(page);
  const levels = () => page.evaluate(() => (window as any).levels as string[]);
  await play(page, OPENING);
  await myTurn(page);
  await choose(page, /^Easy/);
  expect(await stored(page, LEVEL)).toBe('easy');
  const from = (await marked(page, 'can move'))[0]!;
  await at(page, from).click();
  await at(page, (await marked(page, 'can go here'))[0]!).click();
  await expect.poll(levels).toEqual(['normal', 'easy']);
});

for (const players of [2, 6] as const) {
  test(`the end leaves the last position in view, ${players} players`, async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
    const { state, move } = oneShort(players, 0);
    await open(page, state);
    await play(page, move);
    await heading(page, 'You won!').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const board = (await grid(page).boundingBox())!;
    const end = (await page.locator('.end').boundingBox())!;
    const size = page.viewportSize()!;
    if (isMobile) expect(end.y).toBeGreaterThanOrEqual(board.y + board.height - 1);
    else expect(end.x).toBeGreaterThanOrEqual(board.x + board.width);
    expect(end.x + end.width).toBeLessThanOrEqual(size.width);
    // Every hole that holds a piece is still on the screen.
    for (const hole of state.pieces.flat()) await expect(at(page, hole)).toBeInViewport();
    await expect(button(page, 'Play again')).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height] of [[1024, 768], [1112, 700]] as const) {
  test(`on a ${width} by ${height} screen the end is in view beside the board`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a desktop or tablet size');
    await page.setViewportSize({ width, height });
    const { state, move } = oneShort(2, 0);
    await open(page, state);
    await play(page, move);
    await heading(page, 'You won!').waitFor();
    const board = (await grid(page).boundingBox())!;
    const end = (await page.locator('.end').boundingBox())!;
    expect(end.x).toBeGreaterThanOrEqual(board.x + board.width);
    expect(end.x + end.width).toBeLessThanOrEqual(width);
    await expect(button(page, 'Play again')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.end h2')).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height] of [[667, 375], [740, 360], [844, 390]] as const) {
  test(`on a phone held sideways, ${width} by ${height}, holes can be tapped and the end is in view beside them`, async ({ page, isMobile }) => {
    await page.setViewportSize({ width, height });
    const { state, move } = oneShort(2, 0);
    await open(page, state);
    expect((await at(page, 60).boundingBox())!.width).toBeGreaterThanOrEqual(25.9);
    await tap(page, move.from, isMobile);
    await tap(page, move.path[0]!, isMobile);
    await heading(page, 'You won!').waitFor();
    const board = (await grid(page).boundingBox())!;
    const end = (await page.locator('.end').boundingBox())!;
    expect(end.x).toBeGreaterThanOrEqual(board.x + board.width);
    expect(end.x + end.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator('.end h2')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.end p')).toBeInViewport({ ratio: 1 });
    for (const name of ['Play again', 'Try another']) await expect(page.locator('.end').getByText(name)).toBeInViewport({ ratio: 1 });
  });
}

test('the page says how to play, when a goal is blocked and answers the questions', async ({ page }) => {
  await page.goto('/chinese-checkers');
  await expect(page).toHaveTitle('Chinese Checkers: play free against bots or friends | Gaming Treasure');
  await expect(page.locator('meta[name=description]')).toHaveAttribute(
    'content',
    'Play Chinese Checkers free in your browser, against bots with three levels or with friends on the same device. Undo any move as you play. No ads and no sign-up.',
  );
  const guide = page.locator('.guide');
  await expect(guide.locator('h2')).toHaveText(['How to play', 'Blocked goals', 'Questions']);
  await expect(guide.locator('h3')).toHaveText(['Playing', 'Is it free?', 'Can we play together?', 'Is my game saved?']);
  await expect(guide.locator('li')).toHaveCount(4);
  await expect(guide).toContainText('Be the first to move all ten of your pieces into the point of the star opposite your own.');
  await expect(guide).toContainText('A piece may pass through any point of the star, but may only stop in the middle, its own starting point or its goal. Once in its goal it cannot leave.');
  await expect(guide).toContainText('For the first 30 rounds you need all ten of your own pieces in your goal.');
  await expect(guide).toContainText('If 300 rounds pass with no winner, whoever is closest to home wins.');
  await expect(guide).toContainText('Yes, on the same device. Choose people in Settings, then start a new game and pass the device round.');
  await expect(guide.locator('svg use')).toHaveCount(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
