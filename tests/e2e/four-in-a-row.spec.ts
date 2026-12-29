import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fourInARow, isFourInARowState, type FourState } from '../../src/games/four-in-a-row/engine';

const SAVE = 'gt:game:four-in-a-row';
const STATS = 'gt:stats:four-in-a-row';
const PLAYERS = 'gt:setting:four-in-a-row:players';
const LEVEL = 'gt:setting:four-in-a-row:level';
const SIDE = 'gt:setting:four-in-a-row:side';
/** Longer than a bot's pause and its thinking together. */
const LATE = 2000;

type State = FourState & { people: boolean };

/** A position reached by dropping into these columns, counted from 1, from the start. */
function played(columns: string, { first = 0, people = false }: { first?: 0 | 1; people?: boolean } = {}): State {
  let state = fourInARow.create(0, { first });
  for (const digit of columns) {
    const next = fourInARow.apply(state, { column: Number(digit) - 1 });
    if (next === state) throw new Error(`Not a legal turn: ${digit}`);
    state = next;
  }
  if (!isFourInARowState(state)) throw new Error('Not a position the game accepts');
  return { ...state, people };
}

/** Whoever opens drops into 4 next and wins along the bottom. */
const ACROSS = '112233';
/** Whoever does not open holds three along the bottom, and takes column 4 after a turn elsewhere. */
const LOSING = '717263';
/** Column 4 is full, with coral on top. */
const FULL = '444444';
/** Forty-one discs with no four in a row, then the last. */
const DRAWN = '151317354461725416754371266566335737422422';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const board = (page: Page) => page.getByRole('group', { name: 'Four in a Row board' });
const column = (page: Page, n: number) => board(page).getByRole('button', { name: new RegExp(`^Column ${n},`) });
const seats = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('listitem');
const said = (page: Page) => page.getByRole('status');
const word = (page: Page) => page.locator('.say');
const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const discs = (page: Page) => page.locator('.rack .disc');
const preview = (page: Page) => page.locator('.rack .aim');
const myTurn = (page: Page) => expect(seats(page).first()).toHaveAttribute('aria-current', 'true', { timeout: 20_000 });
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const turns = async (page: Page) => (await stored(page, SAVE))?.data.moves.length ?? 0;
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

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

/** A worker in the bot's place, which answers with these columns, one each time it is asked. */
const scripted = (page: Page, ...columns: number[]) =>
  page.addInitScript((moves) => {
    window.Worker = class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor() {
        setTimeout(() => this.onmessage?.({ data: { ready: true } }));
      }
      postMessage({ id }: { id: number }) {
        const n = moves.shift();
        // Out of moves: it goes on thinking.
        if (n) setTimeout(() => this.onmessage?.({ data: { id, move: { column: n - 1 } } }), 20);
      }
      terminate() {}
    } as unknown as typeof Worker;
  }, columns);

async function open(page: Page, state?: State) {
  await fixBot(page);
  if (state) await seed(page, state);
  await page.goto('/four-in-a-row');
  await expect(seats(page)).toHaveCount(2);
  await settled(page);
}

const drop = (page: Page, n: number, isMobile: boolean) => (isMobile ? column(page, n).tap() : column(page, n).click());

function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

test.beforeEach(async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 800 });
});

test('the start: seven empty columns, you in gold, and nothing to undo', async ({ page }) => {
  await open(page);
  await expect(board(page).getByRole('button')).toHaveCount(7);
  for (let n = 1; n <= 7; n++) await expect(column(page, n)).toHaveAccessibleName(`Column ${n}, empty`);
  await expect(discs(page)).toHaveCount(0);
  await expect(seats(page).nth(0)).toContainText('You');
  await expect(seats(page).nth(0).locator('use')).toHaveAttribute('href', '#four-gold');
  await expect(seats(page).nth(1)).toContainText('Bot');
  await expect(seats(page).nth(1).locator('use')).toHaveAttribute('href', '#four-coral');
  await expect(seats(page).nth(0)).toContainText('21 discs left');
  await expect(button(page, 'Undo')).toBeDisabled();
  expect(await stored(page, SAVE)).toBeNull();
});

test('a tap or click drops a disc and the bot answers from its worker', async ({ page, isMobile }) => {
  const errors = errorsOf(page);
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') elsewhere.push(request.url());
  });
  await open(page);
  await drop(page, 4, isMobile);
  await expect(said(page)).toHaveText('You dropped a disc in column 4.');
  await expect(column(page, 4)).toHaveAccessibleName('Column 4, 1 disc, top is gold');
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await expect(said(page)).toHaveText(/^Bot dropped a disc in column [1-7]\.$/);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
  await expect(discs(page)).toHaveCount(2);
  await expect(seats(page).nth(0)).toContainText('20 discs left');
  expect(page.workers()[0]!.url()).toContain('bot.worker');
  expect(errors).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test('a click anywhere in a column, top or bottom, drops into it', async ({ page, isMobile }) => {
  await scripted(page);
  await open(page, played('', { people: true }));
  for (const [n, part] of [[2, 0.03], [6, 0.97]] as const) {
    const box = (await column(page, n).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height * part;
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(column(page, n)).toHaveAccessibleName(new RegExp(`^Column ${n}, 1 disc`));
  }
});

test('a second quick tap does not move for the bot', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const press = (n: number) => document.querySelector<HTMLElement>(`[aria-label^="Column ${n},"]`)!.click();
    for (const n of [1, 2, 3]) press(n);
  });
  await expect(said(page)).toHaveText('You dropped a disc in column 1.');
  expect(await turns(page)).toBe(1);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
});

test('a disc hangs over the column under the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a pointer that can hover');
  await open(page, played('1', { first: 1 }));
  await column(page, 5).hover();
  await expect(preview(page)).toHaveCount(1);
  const over = (await preview(page).boundingBox())!;
  const under = (await column(page, 5).boundingBox())!;
  expect(over.x + over.width / 2).toBeCloseTo(under.x + under.width / 2, 0);
  expect(over.y + over.height).toBeLessThanOrEqual((await page.locator('.holes').boundingBox())!.y + 1);
  await page.mouse.move(5, 5);
  await expect(preview(page)).toHaveCount(0);
});

test('after clicking another column the disc hangs there on the next turn', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a pointer that can hover');
  await open(page, played('', { people: true }));
  for (const n of [2, 5, 7]) {
    await column(page, n).click();
    await expect(preview(page)).toHaveCount(1);
  }
});

test('a double-click drops one disc, not one for each player', async ({ page }) => {
  await open(page, played('', { people: true }));
  await column(page, 4).dblclick();
  await expect.poll(() => turns(page)).toBe(1);
  await expect(discs(page)).toHaveCount(1);
});

test('a finger leaves no disc hanging', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a touch screen');
  await scripted(page);
  await open(page, played('', { people: true }));
  await column(page, 3).tap();
  await expect(discs(page)).toHaveCount(1);
  await expect(preview(page)).toHaveCount(0);
});

test('a full column says so and nothing is played', async ({ page, isMobile }) => {
  await open(page, played(FULL));
  await expect(column(page, 4)).toHaveAccessibleName('Column 4, full');
  await expect(column(page, 4)).toHaveAttribute('aria-disabled', 'true');
  if (isMobile) await column(page, 4).tap({ force: true });
  else await column(page, 4).click({ force: true });
  await expect(word(page)).toHaveText('That column is full.');
  await expect(said(page)).toHaveText('That column is full.');
  expect(await turns(page)).toBe(6);
  await expect(preview(page)).toHaveCount(0);
  await expect(word(page)).toHaveText('', { timeout: 8000 });
});

test('the keyboard alone plays, with one Tab stop', async ({ page }) => {
  await scripted(page);
  await open(page, played('', { people: true }));
  await expect(board(page).locator('[tabindex="0"]')).toHaveCount(1);
  await page.locator('.bar button, .bar a').last().focus();
  await page.keyboard.press('Tab');
  await expect(column(page, 4)).toBeFocused();
  await expect(preview(page)).toHaveCount(1);
  for (const [key, n] of [['ArrowRight', 5], ['End', 7], ['ArrowRight', 7], ['Home', 1], ['ArrowLeft', 1], ['ArrowRight', 2]] as const) {
    await page.keyboard.press(key);
    await expect(column(page, n)).toBeFocused();
  }
  await expect(board(page).locator('[tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(said(page)).toHaveText('Gold dropped a disc in column 2.');
  await expect(column(page, 2)).toBeFocused();
  await page.keyboard.press(' ');
  await expect(said(page)).toHaveText('Coral dropped a disc in column 2.');
  for (const n of [1, 3, 4, 5, 6, 7]) {
    await page.keyboard.press(String(n));
    await expect(said(page)).toHaveText(new RegExp(`column ${n}\\.$`));
    await expect(column(page, n)).toBeFocused();
  }
  expect(await turns(page)).toBe(8);
  await page.keyboard.press('8');
  await page.keyboard.press('Control+3');
  expect(await turns(page)).toBe(8);
  await page.keyboard.press('Tab');
  await expect(board(page).locator(':focus')).toHaveCount(0);
});

test('a key held down drops only one disc', async ({ page }) => {
  await scripted(page);
  await open(page, played('', { people: true }));
  await column(page, 4).focus();
  for (const key of ['Enter', '3']) {
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.up(key);
  }
  expect(await turns(page)).toBe(2);
});

test('the board can be read cell by cell', async ({ page }) => {
  await scripted(page);
  await open(page, played('445'));
  const table = page.getByRole('table', { name: 'The board, from the top row down' });
  await expect(table.getByRole('row')).toHaveCount(7);
  await expect(table.getByRole('cell')).toHaveCount(42);
  const rows = table.getByRole('row');
  await expect(rows.nth(6).getByRole('cell')).toHaveText(['empty', 'empty', 'empty', 'gold', 'gold, last disc', 'empty', 'empty']);
  await expect(rows.nth(5).getByRole('cell').nth(3)).toHaveText('coral');
  await expect(rows.nth(6).getByRole('rowheader')).toHaveText('Row 1');
});

test('the last disc is marked, one at a time', async ({ page }) => {
  await scripted(page, 2);
  await open(page);
  await column(page, 4).click();
  await myTurn(page);
  await expect(page.locator('.rack [data-last]')).toHaveCount(1);
  const mark = (await page.locator('.rack [data-last]').boundingBox())!;
  const two = (await column(page, 2).boundingBox())!;
  expect(mark.x).toBeGreaterThanOrEqual(two.x - 1);
  expect(mark.x + mark.width).toBeLessThanOrEqual(two.x + two.width + 1);
});

test('a win is told, marked and counted once', async ({ page, isMobile }) => {
  await open(page, played(ACROSS));
  await drop(page, 4, isMobile);
  await expect(heading(page, 'You won!')).toBeFocused();
  await expect(said(page)).toHaveText('You dropped a disc in column 4. You won.');
  await expect(page.locator('.end p')).toContainText('Four in a row.');
  await expect(page.getByText('1 win from 1 game on this device.')).toBeVisible();
  await expect(page.locator('.rack [data-win]')).toHaveCount(4);
  // One line in two strokes, both lying on the four discs from end to end.
  const strokes = await page.locator('.rack .line line').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  expect(strokes).toHaveLength(2);
  expect(strokes[1]).toEqual(strokes[0]);
  const first = (await column(page, 1).boundingBox())!;
  const fourth = (await column(page, 4).boundingBox())!;
  expect(strokes[0].left).toBeCloseTo(first.x + first.width / 2, 0);
  expect(strokes[0].right).toBeCloseTo(fourth.x + fourth.width / 2, 0);
  await expect(page.getByRole('cell', { name: /in the winning four/ })).toHaveCount(4);
  await expect(preview(page)).toHaveCount(0);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  expect(await stored(page, SAVE)).toBeNull();
  await page.reload();
  await expect(seats(page)).toHaveCount(2);
  await expect(discs(page)).toHaveCount(0);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  await expect(heading(page, 'You won!')).toHaveCount(0);
});

test('a loss to the real bot is told and counted once, and Play again starts over', async ({ page, isMobile }) => {
  await open(page, played(LOSING));
  await drop(page, 1, isMobile);
  await expect(heading(page, 'The bot won.')).toBeFocused({ timeout: 20_000 });
  await expect(said(page)).toHaveText('Bot dropped a disc in column 4. You lost.');
  await expect(page.locator('.rack [data-win]')).toHaveCount(4);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
  await button(page, 'Play again').click();
  await expect(discs(page)).toHaveCount(0);
  await expect(board(page).locator('[tabindex="0"]')).toBeFocused();
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

/** The columns before the last, the last, who plays it, the heading and the detail. */
for (const [ending, before, last, how, title, detail] of [
  ['your four', ACROSS, 4, 'you', 'You won!', 'Four in a row.'],
  ["the bot's four", ACROSS, 4, 'bot', 'The bot won.', 'Four in a row.'],
  ['a four by gold, with two people', ACROSS, 4, 'people', 'Gold won!', 'Four in a row.'],
  ['a four by coral, with two people', LOSING + '1', 4, 'people', 'Coral won!', 'Four in a row.'],
  ['a full board after your disc', DRAWN.slice(0, -1), 2, 'you', "It's a draw.", 'The board is full.'],
  ['a full board after the bot’s disc', DRAWN.slice(0, -1), 2, 'bot', "It's a draw.", 'The board is full.'],
  ['a full board, with two people', DRAWN.slice(0, -1), 2, 'people', "It's a draw.", 'The board is full.'],
] as const) {
  test(`${ending} is told in words`, async ({ page }) => {
    // Which seat opens, so that the last turn is the person's or the bot's.
    const seatOfLast = how === 'you' ? 0 : 1;
    const first = how === 'people' ? 0 : (((seatOfLast - before.length) % 2 + 2) % 2 as 0 | 1);
    await scripted(page, ...(how === 'bot' ? [last] : []));
    await open(page, played(before, { first, people: how === 'people' }));
    if (how !== 'bot') await column(page, last).click();
    await expect(heading(page, title)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.end p')).toContainText(detail);
    if (how === 'people') {
      await expect(said(page)).toContainText(title);
      expect(await stored(page, STATS)).toBeNull();
    }
    await expect(page.locator('.rack [data-win]')).toHaveCount(detail === 'Four in a row.' ? 4 : 0);
  });
}

test('Undo takes back your disc and the bot’s, and a reload keeps the game', async ({ page, isMobile }) => {
  await open(page);
  await drop(page, 4, isMobile);
  await expect(said(page)).toContainText(/^Bot/);
  await myTurn(page);
  const cells = (await stored(page, SAVE)).data.board;

  await page.reload();
  await expect(discs(page)).toHaveCount(2);
  expect((await stored(page, SAVE)).data.board).toEqual(cells);
  await button(page, 'Undo').click();
  await expect(discs(page)).toHaveCount(0);
  await expect(button(page, 'Undo')).toBeDisabled();
  await page.waitForTimeout(LATE);
  expect(await stored(page, SAVE)).toBeNull();
});

test('while the bot thinks, the page answers and Undo and New game work', async ({ page }) => {
  // A bot that never answers.
  await scripted(page);
  await open(page);
  await column(page, 4).click();
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await button(page, 'Undo').click();
  await expect(discs(page)).toHaveCount(0);
  await column(page, 3).click();
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await button(page, 'New game').click();
  await button(page, 'Start a new one').click();
  await expect(discs(page)).toHaveCount(0);
  await expect(seats(page).nth(1)).not.toContainText('Thinking');
});

test('the hard bot thinks in the background and answers', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '"hard"'), LEVEL);
  await open(page);
  await column(page, 4).click();
  await myTurn(page);
  expect(await turns(page)).toBe(2);
});

test('New game asks first', async ({ page }) => {
  await open(page, played('4455'));
  await button(page, 'New game').click();
  const question = page.getByRole('dialog', { name: 'Bury this game and start a new one?' });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Keep playing' }).click();
  expect(await turns(page)).toBe(4);
  await button(page, 'New game').click();
  await question.getByRole('button', { name: 'Start a new one' }).click();
  await expect(discs(page)).toHaveCount(0);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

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
  await expect(dialog(page).locator('legend')).toHaveText(['Who plays', 'The bot plays', 'You play']);
  await expect(radio(page, 'Against the bot')).toBeChecked();
  await expect(radio(page, 'Normal A fair match')).toBeChecked();
  await expect(radio(page, 'Gold, and you start')).toBeChecked();
  await expect(radio(page, 'Coral, and the bot starts')).not.toBeChecked();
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
  await column(page, 1).click();
  await myTurn(page);
  await choose(page, /^Easy/);
  expect(await stored(page, LEVEL)).toBe('easy');
  await column(page, 1).click();
  await expect.poll(levels).toEqual(['normal', 'easy']);
});

test('with coral the bot starts in gold, and only a new game changes sides', async ({ page }) => {
  await open(page);
  await choose(page, 'Coral, and the bot starts');
  expect(await stored(page, SIDE)).toBe('coral');
  await expect(seats(page).nth(0).locator('use')).toHaveAttribute('href', '#four-gold');
  await newGame(page);
  await expect(said(page)).toContainText(/^Bot dropped/);
  await myTurn(page);
  await expect(seats(page).nth(0).locator('use')).toHaveAttribute('href', '#four-coral');
  await expect(seats(page).nth(1).locator('use')).toHaveAttribute('href', '#four-gold');
  await expect(discs(page).locator('use')).toHaveAttribute('href', '#four-gold');
  // Nothing of the bot's opening can be taken back, and it is not yet a game to keep.
  await expect(button(page, 'Undo')).toBeDisabled();
  expect(await stored(page, SAVE)).toBeNull();
});

test('two people play both sides, every word names the colour and nothing is counted', async ({ page }) => {
  await open(page);
  await choose(page, /^Two people/);
  expect(await stored(page, PLAYERS)).toBe('people');
  await newGame(page);
  await expect(seats(page).nth(0)).toContainText('Gold');
  await expect(seats(page).nth(1)).toContainText('Coral');
  await column(page, 4).click();
  await expect(said(page)).toHaveText('Gold dropped a disc in column 4.');
  await expect(seats(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(LATE);
  expect(await turns(page)).toBe(1);
  await column(page, 4).click();
  await expect(said(page)).toHaveText('Coral dropped a disc in column 4.');
  await button(page, 'Undo').click();
  expect(await turns(page)).toBe(1);
  await newGame(page);
  expect(await stored(page, STATS)).toBeNull();
});

test('a game keeps its people and its side when the settings change, and after a reload', async ({ page }) => {
  await open(page, played('44', { people: true }));
  await choose(page, 'Against the bot', 'Coral, and the bot starts');
  await page.reload();
  await expect(seats(page).nth(0)).toContainText('Gold');
  await expect(seats(page).nth(1)).toContainText('Coral');
  await expect(column(page, 4)).toHaveAccessibleName('Column 4, 2 discs, top is coral');
  await page.waitForTimeout(LATE);
  expect(await turns(page)).toBe(2);
});

test('the players, the board and the bar fit the screen, with every column 44 px or more', async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  const size = page.viewportSize()!;
  for (let n = 1; n <= 7; n++) expect((await column(page, n).boundingBox())!.width).toBeGreaterThanOrEqual(44);
  for (const part of [seats(page).first(), board(page), page.locator('.rack'), word(page), page.locator('.bar')]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
});

test('the board is the same size before the game is there', async ({ page, browser, baseURL }) => {
  const bare = await browser.newPage({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL });
  await bare.goto('/four-in-a-row');
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  // Measured from the table's top, as a page without script has a line above it.
  const place = async (on: Page) => {
    const { x, y, width, height } = (await on.locator('.rack').boundingBox())!;
    return { x, y: y - (await on.locator('.table').boundingBox())!.y, width, height };
  };
  expect(await place(bare)).toEqual(await place(page));
  await bare.close();
});

for (const screen of ['the start', 'a full column', 'a won game'] as const) {
  test(`${screen} has no serious problems for axe`, async ({ page }) => {
    await open(page, screen === 'a full column' ? played(FULL) : screen === 'a won game' ? played(ACROSS) : undefined);
    if (screen === 'a full column') await column(page, 4).click({ force: true });
    if (screen === 'a won game') {
      await column(page, 4).click();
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
  test(`a disc ${motion === 'reduce' ? 'does not move with reduced motion' : 'falls into place without it'}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await scripted(page);
    await open(page);
    await column(page, 4).click();
    await expect(discs(page)).toHaveCount(1);
    const falls = await discs(page).evaluate((el) => el.getAnimations().length);
    if (motion === 'reduce') {
      expect(falls).toBe(0);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    } else expect(falls).toBe(1);
  });
}

test('the page says how to play, when it is a draw and answers the questions', async ({ page }) => {
  await page.goto('/four-in-a-row');
  await expect(page).toHaveTitle('Four in a Row: play free against the bot or a friend | Gaming Treasure');
  await expect(page.locator('meta[name=description]')).toHaveAttribute(
    'content',
    'Play Four in a Row free in your browser, against a bot with three levels or with a friend on the same device. Undo any move as you play. No ads and no sign-up.',
  );
  const guide = page.locator('.guide');
  await expect(guide.locator('h2')).toHaveText(['How to play', "When it's a draw", 'Questions']);
  await expect(guide.locator('h3')).toHaveText(['Playing', 'Is it free?', 'Can two of us play?', 'Is my game saved?']);
  await expect(guide.locator('li')).toHaveText([
    'Gold goes first. If you let the bot start, it plays gold.',
    'A disc falls to the lowest empty space in its column.',
    'Players take turns, one disc each.',
  ]);
  await expect(guide).toContainText('Drop your discs into the columns. The first to line up four wins: across, up and down, or on a slant.');
  await expect(guide).toContainText(
    'Tap a column to drop a disc in it. On a keyboard, use Tab to reach the board, then press 1 to 7 to drop a disc in that column, or choose one with the arrow keys and press Enter or Space.',
  );
  await expect(guide).toContainText('If the board fills and nobody has four in a row, the game is a draw.');
  await expect(guide).toContainText('Choose two people in Settings, then start a new game and pass the device over after each turn.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

for (const [width, height] of [[1024, 768], [1112, 700]] as const) {
  test(`on a ${width} by ${height} screen the end is in view beside the board`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a desktop or tablet size');
    await page.setViewportSize({ width, height });
    await open(page, played(ACROSS));
    await column(page, 4).click();
    await heading(page, 'You won!').waitFor();
    const rack = (await page.locator('.rack').boundingBox())!;
    const end = (await page.locator('.end').boundingBox())!;
    expect(end.x).toBeGreaterThanOrEqual(rack.x + rack.width);
    expect(end.x + end.width).toBeLessThanOrEqual(width);
    await expect(button(page, 'Play again')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.end h2')).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height] of [[667, 375], [740, 360], [844, 390]] as const) {
  test(`on a phone held sideways, ${width} by ${height}, columns can be tapped and the end is in view beside them`, async ({ page, isMobile }) => {
    await page.setViewportSize({ width, height });
    await open(page, played(ACROSS));
    expect((await column(page, 1).boundingBox())!.width).toBeGreaterThanOrEqual(44);
    // All of the board fits the height of the screen at once.
    expect((await page.locator('.rack').boundingBox())!.height).toBeLessThanOrEqual(height);
    await drop(page, 4, isMobile);
    await heading(page, 'You won!').waitFor();
    const rack = (await page.locator('.rack').boundingBox())!;
    const end = (await page.locator('.end').boundingBox())!;
    expect(end.x).toBeGreaterThanOrEqual(rack.x + rack.width);
    expect(end.x + end.width).toBeLessThanOrEqual(width);
    await expect(page.locator('.end h2')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.end p')).toBeInViewport({ ratio: 1 });
    for (const name of ['Play again', 'Try another']) await expect(page.locator('.end').getByText(name)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('the end leaves the last position in view', async ({ page, isMobile }) => {
  await open(page, played(ACROSS));
  await column(page, 4).click();
  await heading(page, 'You won!').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const rack = (await page.locator('.rack').boundingBox())!;
  const end = (await page.locator('.end').boundingBox())!;
  if (isMobile) expect(end.y).toBeGreaterThanOrEqual(rack.y + rack.height);
  else expect(end.x).toBeGreaterThanOrEqual(rack.x + rack.width);
  expect(end.x + end.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(button(page, 'Play again')).toBeInViewport({ ratio: 1 });
});
