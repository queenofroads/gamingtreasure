import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { checkers, isCheckersState, squareName, type CheckersState } from '../../src/games/checkers/engine';

const SAVE = 'gt:game:checkers';
const STATS = 'gt:stats:checkers';
/** Longer than a bot's pause and its thinking together. */
const LATE = 2000;

/** A position reached by playing these turns from the start. */
function played(turns: string, dark: 0 | 1 = 0): CheckersState & { people: boolean } {
  const names = Array.from({ length: 64 }, (_, square) => squareName(square));
  let state = checkers.create(0, { first: dark }) as CheckersState & { people: boolean };
  for (const turn of turns.split(' ').filter(Boolean)) {
    const [from, ...path] = turn.split('-').map((name) => names.indexOf(name));
    const next = checkers.apply(state, { from: from!, path }) as typeof state;
    if (next === state) throw new Error(`Not a legal turn: ${turn}`);
    state = next;
  }
  if (!isCheckersState(state)) throw new Error('Not a position the game accepts');
  return { ...state, people: false };
}

/** Dark has one capture, d4 to f6. */
const FORCED = 'c3-d4 f6-e5';
/** Dark's only turn is a double jump, d2 by f4 to d6. */
const DOUBLE = 'c3-d4 h6-g5 b2-c3 d6-e5 e3-f4 g5-e3';
/** Dark jumps g3 to e5, and then on to c7 or to g7. */
const BRANCH = 'g3-f4 f6-g5 f4-e5 d6-f4 c3-d4 g7-f6 f2-g3 c7-d6';
/** Dark can crown with c7 to d8. */
const CROWN = 'a3-b4 b6-c5 b4-a5 c7-b6 a5-c7 d8-b6 e3-f4 c5-b4 c3-a5-c7 f6-g5';
/** Dark wins with b6 by d8 to f6. */
const NEARLY_WON =
  'c3-d4 d6-c5 b2-c3 c5-b4 a3-c5 f6-e5 d4-f6 b6-d4-b2 a1-c3 e7-g5 g3-h4 d8-e7 h4-f6-d8 a7-b6 e3-d4 b6-c5 ' +
  'd8-b6 c5-e3 d2-f4 h6-g5 f4-h6 f8-e7 h6-f8 h8-g7 f8-h6 b8-c7';
/** After dark's c1 to d2 the bot has one turn, which wins. */
const NEARLY_LOST =
  'a3-b4 b6-a5 c3-d4 a5-c3 d2-b4 a7-b6 e1-d2 d6-e5 e3-f4 e5-c3-e1 g3-h4 e1-g3-e5 b2-a3 e5-d4 h4-g5 h6-f4 ' +
  'b4-a5 d4-c5 h2-g3 f4-h2 a3-b4 c5-a3 g1-f2 f6-g5 a1-b2 e7-f6';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const grid = (page: Page) => page.getByRole('grid', { name: 'Checkers board' });
/** A square by its name, whatever stands on it. */
const at = (page: Page, name: string) => grid(page).getByRole('gridcell', { name: new RegExp(`^${name},`) });
const seats = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('listitem');
const said = (page: Page) => page.getByRole('status');
const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const myTurn = (page: Page) => expect(seats(page).first()).toHaveAttribute('aria-current', 'true', { timeout: 20_000 });
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const turns = async (page: Page) => (await stored(page, SAVE))?.data.moves.length ?? 0;
/** The squares whose names end like this, as in 'can go here'. */
const marked = (page: Page, what: string) =>
  grid(page)
    .getByRole('gridcell', { name: new RegExp(`${what}$`) })
    .evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')!.split(',')[0]).sort());
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

/** Stored before the first visit only, so a reload meets whatever the game left. */
const seed = (page: Page, data: CheckersState & { people?: boolean }) =>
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

async function open(page: Page, state?: CheckersState & { people?: boolean }) {
  await fixBot(page);
  if (state) await seed(page, state);
  await page.goto('/checkers');
  await expect(page.locator('[data-card]')).not.toHaveCount(0);
  await settled(page);
}

const tap = (page: Page, name: string, isMobile: boolean) => (isMobile ? at(page, name).tap() : at(page, name).click());

const centre = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Carries a piece with the mouse, or on the phone with a finger. */
async function drag(page: Page, from: string, to: string, isMobile: boolean, drop = true) {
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

test('the start: twelve pieces a side, and only those that can move are marked', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-card]')).toHaveCount(24);
  await expect(grid(page).getByRole('row')).toHaveCount(8);
  await expect(grid(page).getByRole('gridcell')).toHaveCount(64);
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, your piece, can move');
  await expect(at(page, 'b6')).toHaveAccessibleName("b6, bot's piece");
  await expect(at(page, 'd4')).toHaveAccessibleName('d4, empty');
  expect(await marked(page, 'can move')).toEqual(['a3', 'c3', 'e3', 'g3']);
  await expect(seats(page).nth(0)).toContainText('You12 left');
  await expect(seats(page).nth(1)).toContainText('Bot12 left');
  await expect(button(page, 'Undo')).toBeDisabled();
  expect(await stored(page, SAVE)).toBeNull();
});

test('a tap moves a piece and the bot answers', async ({ page, isMobile }) => {
  const errors = errorsOf(page);
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') elsewhere.push(request.url());
  });
  await open(page);
  await tap(page, 'c3', isMobile);
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, your piece, selected, can move');
  expect(await marked(page, 'can go here')).toEqual(['b4', 'd4']);
  await tap(page, 'd4', isMobile);
  await expect(at(page, 'd4')).toHaveAccessibleName(/^d4, your piece/);
  await expect(said(page)).toHaveText('You moved c3 to d4.');
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await expect(said(page)).toContainText(/^Bot moved \w\d to \w\d\.$/);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
  expect(page.workers()[0]!.url()).toContain('bot.worker');
  expect(errors).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test('a drag moves a piece and the bot answers, and the page stays where it is', async ({ page, isMobile }) => {
  const errors = errorsOf(page);
  await open(page);
  await drag(page, 'e3', 'f4', isMobile);
  await expect(at(page, 'f4')).toHaveAccessibleName(/^f4, your piece/);
  await expect(at(page, 'e3')).toHaveAccessibleName('e3, empty');
  await myTurn(page);
  expect(await turns(page)).toBe(2);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(errors).toEqual([]);
});

test('a drag to a square that is no target glides home, with the piece still picked', async ({ page, isMobile }) => {
  await open(page);
  await drag(page, 'c3', 'c5', isMobile);
  await settled(page);
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, your piece, selected, can move');
  await expect(at(page, 'c5')).toHaveAccessibleName('c5, empty');
  expect(await stored(page, SAVE)).toBeNull();
});

test('Escape calls off a drag', async ({ page, isMobile }) => {
  await open(page);
  await drag(page, 'c3', 'd4', isMobile, false);
  await page.keyboard.press('Escape');
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, your piece, can move');
  await expect(page.locator('[data-dragging], [data-open], [data-over]')).toHaveCount(0);
  if (!isMobile) await page.mouse.up();
  expect(await stored(page, SAVE)).toBeNull();
});

test('a piece is let go by tapping it again, another piece or Escape', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, 'c3', isMobile);
  await tap(page, 'e3', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['d4', 'f4']);
  await tap(page, 'e3', isMobile);
  expect(await marked(page, 'can go here')).toEqual([]);
  await tap(page, 'e3', isMobile);
  await page.keyboard.press('Escape');
  expect(await marked(page, 'can go here')).toEqual([]);
  await expect(at(page, 'e3')).toHaveAccessibleName('e3, your piece, can move');
});

test('a second quick tap does not move for the bot', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const press = (square: string) =>
      document.querySelector<HTMLElement>(`[role="gridcell"][aria-label^="${square},"]`)!.click();
    press('c3');
    press('d4');
    press('b6');
    press('a5');
    press('e3');
    press('f4');
  });
  await expect(said(page)).toHaveText('You moved c3 to d4.');
  expect(await turns(page)).toBe(1);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
});

test('a piece that cannot move says so', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, 'b2', isMobile);
  await expect(page.locator('.say')).toHaveText("That piece can't move now.");
  await expect(said(page)).toHaveText("That piece can't move now.");
  await expect(page.locator('.say')).toHaveText('', { timeout: 8000 });
});

test('a capture has to be made, and only the piece that can make it is marked', async ({ page, isMobile }) => {
  await open(page, played(FORCED));
  expect(await marked(page, 'can move')).toEqual(['d4']);
  const before = (await grid(page).boundingBox())!;
  await tap(page, 'c1', isMobile);
  await expect(page.locator('.say')).toHaveText('You have to capture. The marked pieces can.');
  await expect(said(page)).toHaveText('You have to capture. The marked pieces can.');
  expect(await grid(page).boundingBox()).toEqual(before);
  await tap(page, 'd4', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['f6']);
  await tap(page, 'f6', isMobile);
  await expect(said(page)).toContainText('You captured 1 piece, d4 to f6.');
  await expect(seats(page).nth(1)).toContainText('11 left');
});

test('a double jump with one way on is played whole from its first landing', async ({ page, isMobile }) => {
  await open(page, played(DOUBLE));
  await tap(page, 'd2', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['d6', 'f4']);
  await tap(page, 'f4', isMobile);
  await expect(at(page, 'd6')).toHaveAccessibleName(/^d6, your piece/);
  await expect(said(page)).toContainText('You captured 2 pieces, d2 to d6.');
  expect((await stored(page, SAVE)).data.moves.at(-1)).toHaveLength(3);
});

test('a jump that branches waits on each landing, and Escape goes back to the start', async ({ page, isMobile }) => {
  await open(page, played(BRANCH));
  await tap(page, 'g3', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['c7', 'e5', 'g7']);
  await tap(page, 'e5', isMobile);
  await expect(at(page, 'e5')).toHaveAccessibleName('e5, your piece, selected, can move');
  await expect(at(page, 'g3')).toHaveAccessibleName('g3, empty');
  expect(await marked(page, 'can go here')).toEqual(['c7', 'g7']);
  expect(await turns(page)).toBe(8);
  await page.keyboard.press('Escape');
  await expect(at(page, 'g3')).toHaveAccessibleName('g3, your piece, can move');
  await expect(at(page, 'e5')).toHaveAccessibleName('e5, empty');

  await tap(page, 'g3', isMobile);
  await tap(page, 'e5', isMobile);
  await tap(page, 'g7', isMobile);
  await expect(at(page, 'g7')).toHaveAccessibleName(/^g7, your piece/);
  expect((await stored(page, SAVE)).data.moves.at(-1)).toHaveLength(3);
});

test('a branching jump can be dragged one landing at a time', async ({ page, isMobile }) => {
  await open(page, played(BRANCH));
  await drag(page, 'g3', 'e5', isMobile);
  await expect(at(page, 'e5')).toHaveAccessibleName('e5, your piece, selected, can move');
  await settled(page);
  await drag(page, 'e5', 'c7', isMobile);
  await expect(at(page, 'c7')).toHaveAccessibleName(/^c7, your piece/);
  await expect(said(page)).toContainText('You captured 2 pieces, g3 to c7.');
});

test('letters lie under the pieces, and no corner mark is drawn where a letter is', async ({ page }) => {
  // The bot's last move left a corner of the board marked.
  await open(page, played('c3-b4 f6-g5 b4-a5 g5-h4'));
  const under = await grid(page)
    .locator('.rank, .file')
    .evaluateAll((all) =>
      all.every((letter) => {
        const piece = letter.parentElement!.querySelector('.piece');
        return getComputedStyle(letter).zIndex === 'auto' && (!piece || !!(letter.compareDocumentPosition(piece) & 4));
      }),
    );
  expect(under).toBe(true);
  const marks = (name: string) =>
    at(page, name).evaluate((el) => getComputedStyle(el, '::before').backgroundImage.split('rgba(0, 0, 0, 0) 0px, rgba(0, 0, 0, 0) 0px').length - 1);
  // h4 has neither letter; a1 has both, so one corner and its two strokes are left out at each.
  expect(await marks('h4')).toBe(0);
  await at(page, 'h4').evaluate((el) => el.parentElement!.parentElement!.querySelector('[data-square="56"]')!.setAttribute('data-last', 'true'));
  expect(await marks('a1')).toBe(4);
});

test('a man that reaches the far row is crowned', async ({ page, isMobile }) => {
  await open(page, played(CROWN));
  await tap(page, 'c7', isMobile);
  await tap(page, 'd8', isMobile);
  await expect(at(page, 'd8')).toHaveAccessibleName(/^d8, your king/);
  await expect(said(page)).toContainText('You moved c7 to d8 and were crowned.');
  await expect(at(page, 'd8').locator('use')).toHaveAttribute('href', '#checker-night-king');
});

test('Undo takes back your move and the bot’s, and a reload keeps the game', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, 'c3', isMobile);
  await tap(page, 'd4', isMobile);
  await expect(said(page)).toContainText(/^Bot/);
  await myTurn(page);
  const board = (await stored(page, SAVE)).data.board;

  await page.reload();
  await expect(at(page, 'd4')).toHaveAccessibleName(/^d4, your piece/);
  expect((await stored(page, SAVE)).data.board).toBe(board);
  await button(page, 'Undo').click();
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, your piece, can move');
  await expect(page.locator('[data-card]')).toHaveCount(24);
  await expect(button(page, 'Undo')).toBeDisabled();
  await page.waitForTimeout(LATE);
  expect(await stored(page, SAVE)).toBeNull();
});

test('New game asks first', async ({ page }) => {
  await open(page, played(FORCED));
  await button(page, 'New game').click();
  const question = page.getByRole('dialog', { name: 'Bury this game and start a new one?' });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Keep playing' }).click();
  expect(await turns(page)).toBe(2);
  await button(page, 'New game').click();
  await question.getByRole('button', { name: 'Start a new one' }).click();
  expect(await marked(page, 'can move')).toEqual(['a3', 'c3', 'e3', 'g3']);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

test('a win is told and counted once', async ({ page, isMobile }) => {
  await open(page, played(NEARLY_WON));
  await tap(page, 'b6', isMobile);
  await tap(page, 'd8', isMobile);
  if (await grid(page).getByRole('gridcell', { name: /^f6, empty, can go here/ }).count()) await tap(page, 'f6', isMobile);
  await expect(heading(page, 'You won!')).toBeFocused();
  await expect(said(page)).toHaveText('You won.');
  await expect(page.getByText('1 win from 1 game on this device.')).toBeVisible();
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  expect(await stored(page, SAVE)).toBeNull();
  await page.reload();
  await expect(page.locator('[data-card]')).toHaveCount(24);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  await expect(heading(page, 'You won!')).toHaveCount(0);
});

test('a loss is told and counted once, and Play again starts over', async ({ page, isMobile }) => {
  await open(page, played(NEARLY_LOST));
  await tap(page, 'c1', isMobile);
  await tap(page, 'd2', isMobile);
  await expect(heading(page, 'The bot won.')).toBeFocused({ timeout: 10_000 });
  await expect(said(page)).toHaveText('You lost.');
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
  await button(page, 'Play again').click();
  await expect(page.locator('[data-card]')).toHaveCount(24);
  await expect(grid(page).locator('[tabindex="0"]')).toBeFocused();
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

test('the keyboard alone plays, with one Tab stop', async ({ page }) => {
  await open(page);
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
  await grid(page).locator('[tabindex="0"]').focus();
  await expect(at(page, 'a3')).toBeFocused();
  const press = async (key: string, on: string) => {
    await page.keyboard.press(key);
    await expect(at(page, on)).toBeFocused();
  };
  await press('ArrowRight', 'b3');
  await press('ArrowRight', 'c3');
  await press('Home', 'a3');
  await press('ArrowLeft', 'a3');
  await press('End', 'h3');
  await press('ArrowDown', 'h2');
  await press('ArrowUp', 'h3');
  await press('ArrowLeft', 'g3');
  await page.keyboard.press('Enter');
  await expect(at(page, 'g3')).toHaveAccessibleName('g3, your piece, selected, can move');
  await press('ArrowUp', 'g4');
  await press('ArrowRight', 'h4');
  await page.keyboard.press(' ');
  await expect(at(page, 'h4')).toHaveAccessibleName(/^h4, your piece/);
  await expect(at(page, 'h4')).toBeFocused();
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
});

test('turned round, the arrows still go the way they point', async ({ page }) => {
  // Seat 0 has the light pieces here, and the bot opens.
  await open(page, played('', 1));
  await myTurn(page);
  const box = async (name: string) => (await at(page, name).boundingBox())!;
  expect((await box('h1')).x).toBeLessThan((await box('a1')).x);
  expect((await box('h1')).y).toBeLessThan((await box('h8')).y);
  await expect(at(page, 'a6').locator('.file')).toHaveCount(0);
  await expect(at(page, 'a8').locator('.file')).toHaveAttribute('data-mark', 'a');
  await expect(at(page, 'h8').locator('.rank')).toHaveAttribute('data-mark', '8');

  await at(page, 'd6').focus();
  for (const [key, on] of [['ArrowRight', 'c6'], ['ArrowUp', 'c5'], ['ArrowLeft', 'd5'], ['ArrowDown', 'd6'], ['Home', 'h6'], ['End', 'a6']]) {
    await page.keyboard.press(key!);
    await expect(at(page, on!)).toBeFocused();
  }
  const name = (await marked(page, 'can move'))[0]!;
  await at(page, name).focus();
  await page.keyboard.press('Enter');
  expect((await marked(page, 'can go here')).length).toBeGreaterThan(0);
});

test('the players, the board and the bar fit the screen, with squares of 42 px or more', async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  const size = page.viewportSize()!;
  const square = (await at(page, 'a1').boundingBox())!;
  expect(square.width).toBeGreaterThanOrEqual(42);
  expect(square.height).toBeCloseTo(square.width, 1);
  for (const part of [seats(page).first(), grid(page), page.locator('.say'), page.locator('.bar')]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
});

test('the board is the same size before the pieces are there', async ({ page, browser, baseURL }) => {
  const bare = await browser.newPage({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL });
  await bare.goto('/checkers');
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  // Measured from the table's top, as a page without script has a line above it.
  const place = async (on: Page) => {
    const { x, y, width, height } = (await grid(on).boundingBox())!;
    return { x, y: y - (await on.locator('.table').boundingBox())!.y, width, height };
  };
  expect(await place(bare)).toEqual(await place(page));
  await bare.close();
});

for (const [screen, state] of [
  ['the start', undefined],
  ['a picked piece', undefined],
  ['a won game', played(NEARLY_WON)],
] as const) {
  test(`${screen} has no serious problems for axe`, async ({ page }) => {
    await open(page, state);
    if (screen === 'a picked piece') await at(page, 'c3').click();
    if (screen === 'a won game') {
      await at(page, 'b6').click();
      await at(page, 'f6').click();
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
  test(`pieces ${motion === 'reduce' ? 'do not move about with reduced motion' : 'glide without it'}`, async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.addInitScript(() => {
      (window as any).moved = 0;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        (window as any).moved++;
        return animate.apply(this, args);
      };
    });
    await open(page);
    await tap(page, 'c3', isMobile);
    await tap(page, 'd4', isMobile);
    await expect(said(page)).toContainText(/^Bot/);
    await drag(page, 'e3', 'e4', isMobile);
    const moved = await page.evaluate(() => (window as any).moved as number);
    if (motion === 'reduce') {
      expect(moved).toBe(0);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    } else expect(moved).toBeGreaterThan(0);
  });
}

const PLAYERS = 'gt:setting:checkers:players';
const LEVEL = 'gt:setting:checkers:level';
const SIDE = 'gt:setting:checkers:side';
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const radio = (page: Page, name: string) => dialog(page).getByRole('radio', { name });
const choose = async (page: Page, ...names: (string | RegExp)[]) => {
  await button(page, 'Settings').click();
  for (const name of names) await dialog(page).getByRole('radio', { name }).check();
  await button(page, 'Done').click();
};
const newGame = async (page: Page) => {
  await button(page, 'New game').click();
  const sure = button(page, 'Start a new one');
  if (await sure.isVisible()) await sure.click();
};

test('Settings offers who plays, how the bot plays and your colour', async ({ page }) => {
  await open(page);
  await button(page, 'Settings').click();
  await expect(dialog(page).getByRole('group')).toHaveCount(3);
  await expect(dialog(page).locator('legend')).toHaveText(['Who plays', 'The bot plays', 'You play']);
  await expect(radio(page, 'Against the bot')).toBeChecked();
  await expect(radio(page, 'Two people on this device Take turns and pass the device over')).not.toBeChecked();
  await expect(radio(page, 'Easy Makes mistakes')).not.toBeChecked();
  await expect(radio(page, 'Normal A fair match')).toBeChecked();
  await expect(radio(page, 'Hard Thinks further ahead')).not.toBeChecked();
  await expect(radio(page, 'Dark, and you start')).toBeChecked();
  const [who, bot] = await dialog(page).getByRole('group').evaluateAll((all) => all.map((g) => g.getBoundingClientRect().toJSON()));
  expect(bot!.top - who!.bottom).toBeGreaterThanOrEqual(16);
  await expect(dialog(page)).toContainText('Who plays, and your colour, start with your next game.');
  await expect(dialog(page)).toContainText("This counts from the bot's next turn.");
  await radio(page, 'Two people on this device').check();
  await expect(dialog(page).locator('legend')).toHaveText(['Who plays']);
  await expect(dialog(page)).not.toContainText("the bot's next turn");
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
  await at(page, 'c3').click();
  await at(page, 'd4').click();
  await myTurn(page);
  await choose(page, /^Hard/);
  expect(await stored(page, LEVEL)).toBe('hard');
  const before = await turns(page);
  const name = (await marked(page, 'can move'))[0]!;
  await at(page, name).click();
  await at(page, (await marked(page, 'can go here'))[0]!).click();
  await expect.poll(levels).toEqual(['normal', 'hard']);
  expect(await turns(page)).toBeGreaterThan(before);
});

test('with coral the board is turned, the bot starts, and only a new game changes sides', async ({ page }) => {
  await open(page);
  await choose(page, 'Coral, and the bot starts');
  expect(await stored(page, SIDE)).toBe('light');
  // The game on the table keeps its side.
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, your piece, can move');
  await newGame(page);
  await expect(at(page, 'h8')).toBeVisible();
  await myTurn(page);
  expect((await stored(page, SAVE))?.data.dark ?? 1).toBe(1);
  await expect(seats(page).nth(0)).toContainText('You12 left');
  await expect(seats(page).nth(0).locator('use')).toHaveAttribute('href', '#checker-coral');
  const y = async (name: string) => (await at(page, name).boundingBox())!.y;
  expect(await y('b6')).toBeGreaterThan(await y('c3'));
  await expect(at(page, 'b6')).toHaveAccessibleName(/^b6, your piece/);
  // Nothing of the bot's opening can be taken back.
  await expect(button(page, 'Undo')).toBeDisabled();
});

test('two people play both sides, every word names the colour and nothing is counted', async ({ page }) => {
  await open(page);
  await choose(page, /^Two people/, 'Against the bot', /^Two people/);
  expect(await stored(page, PLAYERS)).toBe('people');
  await newGame(page);
  await expect(seats(page).nth(0)).toContainText('Dark12 left');
  await expect(seats(page).nth(1)).toContainText('Coral12 left');
  await expect(at(page, 'c3')).toHaveAccessibleName('c3, dark piece, can move');
  await at(page, 'c3').click();
  await at(page, 'd4').click();
  await expect(said(page)).toHaveText('Dark moved c3 to d4.');
  await expect(seats(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(at(page, 'f6')).toHaveAccessibleName('f6, coral piece, can move');
  await page.waitForTimeout(LATE);
  expect(await turns(page)).toBe(1);
  await at(page, 'f6').click();
  await at(page, 'e5').click();
  await expect(said(page)).toHaveText('Coral moved f6 to e5.');
  // The board has not turned.
  expect((await at(page, 'a1').boundingBox())!.x).toBeLessThan((await at(page, 'h1').boundingBox())!.x);
  await at(page, 'a3').click();
  await expect(page.locator('.say')).toHaveText('Dark has to capture. The marked pieces can.');
  // One Undo takes back one turn.
  await button(page, 'Undo').click();
  expect(await turns(page)).toBe(1);
  await newGame(page);
  expect(await stored(page, STATS)).toBeNull();
});

test('a game keeps its people and its side when the settings change, and after a reload', async ({ page }) => {
  await open(page, { ...played(FORCED), people: true });
  await choose(page, 'Against the bot', 'Coral, and the bot starts');
  await page.reload();
  await expect(seats(page).nth(0)).toContainText('Dark12 left');
  await expect(at(page, 'd4')).toHaveAccessibleName('d4, dark piece, can move');
  expect((await at(page, 'a1').boundingBox())!.x).toBeLessThan((await at(page, 'h1').boundingBox())!.x);
});

/** Each is one turn from its end; the turn follows. */
const YOU_BLOCKED =
  'a3-b4 d6-c5 b4-d6 e7-c5 c3-b4 c5-a3 d2-c3 d8-e7 c3-b4 b6-a5 e1-d2 a5-c3-e1 c1-d2 a3-c1 a1-b2 c1-a3 d2-c3 e1-d2 g3-h4 d2-f4 h2-g3 f4-h2 f2-g3 h2-f4 g1-f2 h6-g5'; // f2-e3, f4-d2-b4
const BOT_BLOCKED =
  'g3-f4 h6-g5 f4-h6 f6-g5 c3-d4 g5-f4 e3-g5 e7-f6 g5-e7 d8-f6 h2-g3 f8-e7 h6-f8 d6-e5 f8-d6-f4 f6-g5 f4-h6 h8-g7 h6-f8 b6-c5 d4-b6-d8 b8-c7 d8-b6 a7-c5 a3-b4 c5-a3'; // f2-e3
const REPEATING =
  'e3-d4 b6-a5 d2-e3 f6-g5 c1-d2 d6-c5 d4-b6 a7-c5 c3-b4 a5-c3 b2-d4-b6 c7-a5 e3-d4 g5-h4 d2-c3 e7-f6 e1-d2 b8-a7 d4-e5 f6-d4-b2 a1-c3 a7-b6 a3-b4 f8-e7 f2-e3 h4-f2 h2-g3 e7-f6 e3-f4 h6-g5 g1-e3 d8-c7 f4-h6-f8 f6-e5 f8-g7 h8-f6 e3-d4 b6-c5 d4-b6-d8 e5-d4 c3-e5-g7 a5-c3-e1 d8-c7 e1-d2 c7-d8 d2-e1 d8-e7 e1-d2 e7-d8'; // d2-e1
const QUIET =
  'c3-d4 f6-e5 d4-f6 g7-e5 b2-c3 h6-g5 e3-f4 g5-e3 d2-f4 b6-a5 f4-g5 e5-d4 c3-e5 d6-f4 g3-e5 a5-b4 a3-c5 e7-f6 g5-e7 d8-f6-d4 h2-g3 d4-c3 a1-b2 c3-a1 e1-d2 c7-b6 f2-e3 b6-d4-f2 g1-e3 b8-c7 g3-f4 f8-g7 f4-g5 g7-f6 g5-e7 a1-b2 c1-a3 c7-d6 e3-f4 a7-b6 f4-g5 b6-c5 d2-e3 d6-e5 g5-h6 h8-g7 h6-f8 c5-b4 a3-c5 e5-d4 f8-g7 d4-f2 e7-d8 f2-g1 c5-b6 g1-h2 g7-h8 h2-g3 b6-a7 g3-f4 a7-b8 f4-g5 h8-g7 g5-h6 g7-f8 h6-g5 b8-a7 g5-f6 d8-c7 f6-e5 a7-b6 e5-f4 c7-d6 f4-g3 b6-a7 g3-h4 a7-b6 h4-g5 d6-c5 g5-h4 f8-e7 h4-g3 e7-f8 g3-h2 b6-c7 h2-g1 c7-b8 g1-h2 b8-c7 h2-g1 c5-b4 g1-f2 c7-b6 f2-e1 b4-a5 e1-d2 f8-g7 d2-c1 g7-f8 c1-b2 b6-a7 b2-a3 a5-b6 a3-b2 b6-c5 b2-c1 c5-b6 c1-d2 f8-g7 d2-e1 g7-f6 e1-f2 b6-c7 f2-g3 f6-g7 g3-f2 g7-f8 f2-g1 c7-d8 g1-f2 a7-b6 f2-g3 b6-a7 g3-f4 a7-b8 f4-e3 f8-e7 e3-f2 e7-f6 f2-e1 d8-c7 e1-d2 c7-b6 d2-c1 f6-e5 c1-b2 e5-d6 b2-a3 b6-a7 a3-b4'; // a7-b6
const BOT_TAKES_ALL =
  'c3-b4 d6-c5 b4-d6 e7-c5 d2-c3 c7-d6 c3-b4 f8-e7 g3-f4 b6-a5 e1-d2 a5-c3-e1 c1-d2 e1-g3-e5 g1-f2 f6-g5 a3-b4 c5-a3-c1 h2-g3 g7-f6 a1-b2 c1-a3 g3-f4 e5-g3-e1-c3'; // e3-d4, c3-e5

for (const [ending, turnsBefore, last, people, title, detail] of [
  ['your taking every piece', NEARLY_WON, 'b6-d8-f6', false, 'You won!', 'Every piece was captured.'],
  ["the bot's taking every piece", BOT_TAKES_ALL, 'e3-d4', false, 'The bot won.', 'Every piece was captured.'],
  ['Coral taking every piece, with two people', `${BOT_TAKES_ALL} e3-d4`, 'c3-e5', true, 'Coral won!', 'Every piece was captured.'],
  ['your having no move once the bot has moved', NEARLY_LOST, 'c1-d2', false, 'The bot won.', 'You had no move left.'],
  ['a bot with no move', BOT_BLOCKED, 'f2-e3', false, 'You won!', 'The bot had no move left.'],
  ['your having no move', YOU_BLOCKED, 'f2-e3', false, 'The bot won.', 'You had no move left.'],
  ['a repeated position', REPEATING, 'd2-e1', false, "It's a draw.", 'The same position came up three times.'],
  ['eighty quiet turns', QUIET, 'a7-b6', false, "It's a draw.", 'Eighty turns went by with no capture and no plain piece moved.'],
  ['Dark having no move, with two people', `${YOU_BLOCKED} f2-e3`, 'f4-d2-b4', true, 'Coral won!', 'Dark had no move left.'],
  ['Coral having no move, with two people', BOT_BLOCKED, 'f2-e3', true, 'Dark won!', 'Coral had no move left.'],
] as const) {
  test(`${ending} is told in words`, async ({ page }) => {
    await open(page, { ...played(turnsBefore), people });
    for (const square of last.split('-')) {
      // A jump that can only go one way is played whole by its last square.
      if (await heading(page, title).count()) break;
      await at(page, square).click();
    }
    await expect(heading(page, title)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.end p')).toContainText(detail);
    if (people) await expect(said(page)).toContainText(title);
  });
}

test('the end leaves the last position in view', async ({ page, isMobile }) => {
  await open(page, played(NEARLY_WON));
  await at(page, 'b6').click();
  await at(page, 'f6').click();
  await heading(page, 'You won!').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const board = (await grid(page).boundingBox())!;
  const end = (await page.locator('.end').boundingBox())!;
  const size = page.viewportSize()!;
  if (isMobile) expect(end.y).toBeGreaterThanOrEqual(board.y + board.height);
  else expect(end.x).toBeGreaterThanOrEqual(board.x + board.width);
  expect(end.x + end.width).toBeLessThanOrEqual(size.width);
  await expect(button(page, 'Play again')).toBeInViewport({ ratio: 1 });
});

test('the page says how to play, when it is a draw and answers the questions', async ({ page }) => {
  await page.goto('/checkers');
  await expect(page).toHaveTitle('Checkers: play free against the bot or a friend | Gaming Treasure');
  await expect(page.locator('meta[name=description]')).toHaveAttribute(
    'content',
    'Play Checkers free in your browser, against a bot with three levels or with a friend on the same device. Undo any move as you play. No ads and no sign-up.',
  );
  const guide = page.locator('.guide');
  await expect(guide.locator('h2')).toHaveText(['How to play', "When it's a draw", 'Questions']);
  await expect(guide.locator('h3')).toHaveText(['Moving pieces', 'Is it free?', 'Can two of us play?', 'Is my game saved?']);
  await expect(guide.locator('li')).toHaveCount(4);
  await expect(guide).toContainText('Take all your opponent\'s pieces, or leave them with no move, and you win. Dark goes first.');
  await expect(guide).toContainText('80 turns go by, 40 each, with no capture and no plain piece moved.');
  await expect(guide).toContainText('Choose two people in Settings, then start a new game and pass the device over after each turn.');
  await expect(guide.locator('svg use')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

for (const [width, height] of [[1024, 768], [1112, 700]] as const) {
  test(`on a ${width} by ${height} screen the end is in view beside the board`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a desktop or tablet size');
    await page.setViewportSize({ width, height });
    await open(page, played(NEARLY_WON));
    await at(page, 'b6').click();
    await at(page, 'f6').click();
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
  test(`on a phone held sideways, ${width} by ${height}, squares can be tapped and the end is in view beside them`, async ({ page, isMobile }) => {
    await page.setViewportSize({ width, height });
    await open(page, played(NEARLY_WON));
    expect((await at(page, 'a1').boundingBox())!.width).toBeGreaterThanOrEqual(42);
    await tap(page, 'b6', isMobile);
    await grid(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await tap(page, 'f6', isMobile);
    await heading(page, 'You won!').waitFor();
    const board = (await grid(page).boundingBox())!;
    const end = (await page.locator('.end').boundingBox())!;
    expect(end.x).toBeGreaterThanOrEqual(board.x + board.width);
    expect(end.x + end.width).toBeLessThanOrEqual(width);
    await expect(page.locator('.end h2')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.end p')).toBeInViewport({ ratio: 1 });
    for (const name of ['Play again', 'Try another']) await expect(page.locator('.end').getByText(name)).toBeInViewport({ ratio: 1 });
  });
}
