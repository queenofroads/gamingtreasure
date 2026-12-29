import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chess, isChessState, type ChessState } from '../../src/games/chess/engine';

const SAVE = 'gt:game:chess';
const STATS = 'gt:stats:chess';
/** Longer than a bot's pause and its thinking together. */
const LATE = 2000;

type State = ChessState & { people: boolean };
const squareOf = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);

/** A position reached by playing these turns, such as 'e2e4' or 'b7a8q', from the start. */
function played(turns: string, { white = 0, people = false }: { white?: 0 | 1; people?: boolean } = {}): State {
  let state = chess.create(0, { first: white });
  for (const turn of turns.split(' ').filter(Boolean)) {
    const next = chess.apply(state, {
      from: squareOf(turn),
      to: squareOf(turn.slice(2)),
      ...(turn.length > 4 && { promotion: turn.slice(4) as 'q' }),
    });
    if (next === state) throw new Error(`Not a legal turn: ${turn}`);
    state = next;
  }
  if (!isChessState(state)) throw new Error('Not a position the game accepts');
  return { ...state, people };
}
/** With the person to move in seat 0, whichever colour that is. */
const mine = (turns: string) => played(turns, { white: (turns.split(' ').filter(Boolean).length % 2) as 0 | 1 });

/** White and black both ready to castle either way; White to move. */
const CASTLE = 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 c1e3 d7d6 b1c3 c8e6 d1e2 d8e7';
/** White's pawn on e5 may take d5 in passing. */
const PASSING = 'e2e4 a7a6 e4e5 d7d5';
/** White's pawn on b7 can take on a8 or on c8. */
const PROMOTE = 'a2a4 b7b5 a4b5 g8f6 b5b6 f6g8 b6b7 g8f6';
/** The bishop on b4 gives check. */
const CHECK = 'd2d4 e7e6 c2c4 f8b4';
/** The knight on c3 is pinned. */
const PINNED = `${CHECK} b1c3 a7a6`;
/** The bishop on d2 is pinned, and may only move along the line. */
const PINNED_BISHOP = 'e2e4 e7e6 d2d4 f8b4 c1d2 a7a6';
/** White mates with h5 to f7. */
const MATE = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6';
/** Black mates with d8 to h4. */
const FOOL = 'f2f3 e7e5 g2g4';
/** White leaves Black no move with c8 to e6. */
const STALE_BLACK = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6';
/** Black leaves White no move with c1 to e3. */
const STALE_WHITE = 'a2a3 e7e6 a3a4 d8h4 a1a3 h4a4 h2h4 h7h5 a3h3 a4c2 f2f3 c2d2 e1f2 d2b2 d1d6 b2b1 d6h2 b1c1 f2g3';
const REPEAT = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1';
/** Ends with f5 to f4, when only the kings are left, or so little that nobody can mate. */
const MATERIAL =
  'g2g3 b8a6 f2f3 a6b4 g1h3 b4c2 d1c2 h7h5 c2c7 d8c7 h3f2 c7c1 f2d1 c1d2 b1d2 a8b8 d2b1 d7d5 e1d2 e8d7 b2b3 e7e6 h2h3 f7f6 ' +
  'a2a3 f8a3 b1a3 a7a6 d1c3 h8h7 c3d5 e6d5 a1b1 d7e6 b3b4 b7b5 a3b5 b8b5 h1g1 b5b4 b1b4 h5h4 g3h4 h7h4 b4h4 c8b7 g1g7 f6f5 ' +
  'g7b7 e6f6 b7b2 f6e5 e2e4 f5e4 f3e4 d5e4 f1a6 e5f5 h4e4 f5e4 a6f1 g8f6 b2b8 e4f5 b8c8 f6d7 d2e2 f5f4 c8c1 d7f8 e2d2 f8d7 ' +
  'c1c2 f4e4 d2c1 d7f8 c2g2 e4e3 g2g7 e3f4 g7g1 f4e3 g1h1 e3f4 h3h4 f8e6 h4h5 f4g3 c1d2 g3g4 h1h3 e6f8 h3e3 g4h5 f1d3 f8h7 ' +
  'd3h7 h5h4 e3c3 h4h5 d2e2 h5h4 e2f3 h4g5 c3a3 g5h6 h7b1 h6g7 a3b3 g7f7 b3a3 f7e6 b1h7 e6e5 a3a4 e5e6 h7g6 e6d7 a4a8 d7c7 ' +
  'a8a3 c7b6 g6h5 b6c5 a3c3 c5b6 f3f4 b6b5 f4f5 b5a5 c3b3 a5a4 f5f4 a4b3';
/** Ends with d6 to f5, the hundredth turn with no capture and no pawn moved. */
const FIFTY =
  'g1f3 b8a6 f3g1 a6b4 g1h3 g8f6 b1a3 b4a6 h3g5 f6g4 a3b5 a6b4 b5d4 b4d5 g5f3 h8g8 f3e5 a8b8 d4c6 g4f6 c6d4 g8h8 e5c6 f6e4 ' +
  'd4f5 e4g5 c6d4 d5b6 d4b5 b6c4 f5g3 g5e6 g3e4 e6f4 e4g3 f4h3 b5a3 h3g5 a3b1 g5e4 b1a3 c4b6 a3c4 e4c5 g3f5 h8g8 f5h4 b8a8 ' +
  'h4f5 c5b3 f5h4 b3d4 h4f3 b6a4 c4e5 d4e6 h1g1 a4c3 f3d4 c3b1 d4f3 b1a3 e5g6 a8b8 a1b1 e6c5 b1a1 c5e4 g1h1 e4g3 g6e5 g3f5 ' +
  'h1g1 g8h8 g1h1 f5d6 e5d3 h8g8 f3e5 d6b5 d3b4 b5d4 b4a6 b8a8 e5f3 a3c4 a6b4 c4b6 b4d3 d4f5 d3f4 g8h8 f3d4 f5d6 d4b3 h8g8 ' +
  'f4g6 a8b8 g6f4 d6f5';
/** For each column, a game in which White can then promote there, and the turn that does. */
const WHITE_PROMOTES: [string, string][] = [
  ['b2b4 a7a5 b4a5 e7e5 a5a6 g7g6 a6b7 g6g5', 'b7a8'],
  ['c2c4 d7d6 c4c5 f7f5 c5d6 g7g5 d6c7 e7e5', 'c7b8'],
  ['a2a4 g7g5 h2h3 f7f6 e2e3 b7b5 a4b5 c7c6 b5c6 f8h6 c6d7 e8f7', 'd7c8'],
  ['f2f4 g7g5 f4g5 g8f6 g5f6 b7b6 f6e7 c7c5', 'e7d8'],
  ['a2a3 c7c5 h2h4 d7d6 c2c4 g7g6 g2g4 d8d7 b2b3 g8f6 g1h3 f8h6 d2d3 h6g5 h4g5 a7a5 g5f6 d7e6 f6e7 h7h6 c1b2 f7f5 g4f5 e6d5 f5g6 d5f5 g6g7 f5g6 g7h8r e8f7', 'e7e8'],
  ['h2h3 e7e5 d2d4 g8f6 d4e5 b8a6 a2a4 b7b5 e5f6 b5a4 f6g7 a6b4', 'g7f8'],
  ['h2h4 f7f5 e2e3 b8a6 f2f3 h7h6 h4h5 h8h7 a2a4 c7c5 c2c4 g7g5 h5g6 d8a5 g6h7 e7e6', 'h7g8'],
  ['g2g4 f7f6 a2a3 a7a6 c2c3 d7d5 e2e3 e8d7 g4g5 e7e5 g5f6 d8e8 f6g7 f8c5', 'g7h8'],
];
/** The same for Black. */
const BLACK_PROMOTES: [string, string][] = [
  ['a2a4 b8c6 g1h3 e7e5 h3g5 b7b5 b1c3 b5a4 g2g4 a4a3 d2d4 a3b2 g5e4', 'b2a1'],
  ['b2b3 d7d6 a2a3 c7c6 f2f3 c6c5 g1h3 c5c4 g2g3 c4b3 h3f4 a7a5 e1f2 b3c2 d2d4', 'c2b1'],
  ['e2e3 e7e6 f2f4 d7d6 e1e2 e6e5 d1e1 e5f4 b1c3 f4e3 b2b4 e3d2 c3d5', 'd2c1'],
  ['b1a3 d7d6 d2d3 b7b6 g2g4 c7c5 c2c3 c5c4 f2f3 c4d3 c1g5 d3e2 g5f6', 'e2d1'],
  ['b1a3 a7a5 h2h4 e7e5 e2e4 f7f5 f1c4 f5e4 h1h3 g7g5 c4b5 g5h4 b2b3 h7h6 h3h2 b8a6 c2c3 f8b4 g1e2 a5a4 a3c2 a4b3 a2a4 b3c2 a1b1 c2d1q e1d1 h6h5 d2d3 e4d3 d1d2 d3e2 h2h1', 'e2e1'],
  ['e2e4 g7g5 b1c3 b8a6 h2h3 f7f6 d2d3 g5g4 d1e2 g4h3 e4e5 h3g2 f2f3', 'g2f1'],
  ['a2a3 h7h5 h2h3 d7d6 e2e3 e7e5 f1e2 b7b6 g2g3 c7c6 d2d4 e5d4 c2c4 d4e3 b2b4 e3f2 e1f1', 'f2g1'],
  ['f2f4 g7g5 e2e4 g5f4 g2g3 f4g3 c2c3 g3h2 g1h3 h7h5 d1b3 b7b5 d2d4 h8h7 b3c2 c7c5 c2b3 b8a6 c3c4 b5c4 f1c4 d8b6 b3d1 c5d4 h3f2 f7f5 h1f1', 'h2h1'],
];

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const grid = (page: Page) => page.getByRole('grid', { name: 'Chess board' });
/** A square by its name, whatever stands on it. */
const at = (page: Page, name: string) => grid(page).getByRole('gridcell', { name: new RegExp(`^${name},`) });
const seats = (page: Page) => page.getByRole('list', { name: 'Players' }).getByRole('listitem');
const said = (page: Page) => page.getByRole('status');
const word = (page: Page) => page.locator('.say');
const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const chooser = (page: Page) => page.getByRole('group', { name: 'Promote the pawn' });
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

/** A worker in the bot's place, which answers with these turns, one each time it is asked. */
const scripted = (page: Page, ...turnsToPlay: string[]) =>
  page.addInitScript((moves) => {
    const square = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);
    window.Worker = class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor() {
        setTimeout(() => this.onmessage?.({ data: { ready: true } }));
      }
      postMessage({ id }: { id: number }) {
        const turn = moves.shift();
        // Out of moves: it goes on thinking.
        if (turn) setTimeout(() => this.onmessage?.({ data: { id, move: { from: square(turn), to: square(turn.slice(2)) } } }), 20);
      }
      terminate() {}
    } as unknown as typeof Worker;
  }, turnsToPlay);

async function open(page: Page, state?: State) {
  await fixBot(page);
  if (state) await seed(page, state);
  await page.goto('/chess');
  await expect(page.locator('.squares [data-card]')).not.toHaveCount(0);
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

test('the start: sixteen pieces a side, and only those that can move are marked', async ({ page }) => {
  await open(page);
  await expect(page.locator('.squares [data-card]')).toHaveCount(32);
  await expect(grid(page).getByRole('row')).toHaveCount(8);
  await expect(grid(page).getByRole('gridcell')).toHaveCount(64);
  await expect(at(page, 'b1')).toHaveAccessibleName('b1, white knight, can move');
  await expect(at(page, 'e8')).toHaveAccessibleName('e8, black king');
  await expect(at(page, 'd4')).toHaveAccessibleName('d4, empty');
  await expect(at(page, 'd1').locator('use')).toHaveAttribute('href', '#chess-white-queen');
  expect(await marked(page, 'can move')).toEqual(['a2', 'b1', 'b2', 'c2', 'd2', 'e2', 'f2', 'g1', 'g2', 'h2']);
  await expect(seats(page).nth(0)).toContainText('You');
  await expect(seats(page).nth(1)).toContainText('Bot');
  await expect(seats(page).locator('.taken')).toHaveText(['', '']);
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
  await tap(page, 'g1', isMobile);
  await expect(at(page, 'g1')).toHaveAccessibleName('g1, white knight, selected, can move');
  expect(await marked(page, 'can go here')).toEqual(['f3', 'h3']);
  await tap(page, 'f3', isMobile);
  await expect(at(page, 'f3')).toHaveAccessibleName(/^f3, white knight/);
  await expect(said(page)).toHaveText('You moved the knight from g1 to f3.');
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await expect(said(page)).toContainText(/^Bot moved the \w+ from \w\d to \w\d\.$/);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
  expect(page.workers()[0]!.url()).toContain('bot.worker');
  expect(errors).toEqual([]);
  expect(elsewhere).toEqual([]);
});

test('a drag moves a piece and the bot answers, and the page stays where it is', async ({ page, isMobile }) => {
  const errors = errorsOf(page);
  await open(page);
  await drag(page, 'e2', 'e4', isMobile);
  await expect(at(page, 'e4')).toHaveAccessibleName(/^e4, white pawn/);
  await expect(at(page, 'e2')).toHaveAccessibleName('e2, empty');
  await myTurn(page);
  expect(await turns(page)).toBe(2);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(errors).toEqual([]);
});

test('a drag to a square that is no target glides home, with the piece still picked', async ({ page, isMobile }) => {
  await open(page);
  await drag(page, 'e2', 'e5', isMobile);
  await settled(page);
  await expect(at(page, 'e2')).toHaveAccessibleName('e2, white pawn, selected, can move');
  await expect(at(page, 'e5')).toHaveAccessibleName('e5, empty');
  expect(await stored(page, SAVE)).toBeNull();
});

test('Escape calls off a drag', async ({ page, isMobile }) => {
  await open(page);
  await drag(page, 'e2', 'e4', isMobile, false);
  await page.keyboard.press('Escape');
  await expect(at(page, 'e2')).toHaveAccessibleName('e2, white pawn, can move');
  await expect(page.locator('[data-dragging], [data-open], [data-over]')).toHaveCount(0);
  if (!isMobile) await page.mouse.up();
  expect(await stored(page, SAVE)).toBeNull();
});

test('a piece is let go by tapping it again, another piece or Escape', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, 'e2', isMobile);
  await tap(page, 'g1', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['f3', 'h3']);
  await tap(page, 'g1', isMobile);
  expect(await marked(page, 'can go here')).toEqual([]);
  await tap(page, 'g1', isMobile);
  await page.keyboard.press('Escape');
  expect(await marked(page, 'can go here')).toEqual([]);
  await expect(at(page, 'g1')).toHaveAccessibleName('g1, white knight, can move');
});

test('a second quick tap does not move for the bot', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const press = (square: string) =>
      document.querySelector<HTMLElement>(`[role="gridcell"][aria-label^="${square},"]`)!.click();
    for (const square of ['e2', 'e4', 'e7', 'e5', 'd2', 'd4']) press(square);
  });
  await expect(said(page)).toHaveText('You moved the pawn from e2 to e4.');
  expect(await turns(page)).toBe(1);
  await myTurn(page);
  expect(await turns(page)).toBe(2);
});

test('a piece that cannot move says so, and the word goes away', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, 'a1', isMobile);
  await expect(word(page)).toHaveText("That piece can't move now.");
  await expect(said(page)).toHaveText("That piece can't move now.");
  await expect(word(page)).toHaveText('', { timeout: 8000 });
  // The other side's pieces say nothing.
  await tap(page, 'a8', isMobile);
  await expect(word(page)).toHaveText('');
});

test('a king in check is marked, and a piece that cannot help says so', async ({ page, isMobile }) => {
  await open(page, played(CHECK));
  await expect(at(page, 'e1')).toHaveAccessibleName(/^e1, white king, in check/);
  await expect(page.locator('.alert')).toHaveCount(1);
  await expect(at(page, 'e1').locator('.alert')).toBeVisible();
  const before = (await grid(page).boundingBox())!;
  for (const square of ['a1', 'e2']) {
    await tap(page, square, isMobile);
    await expect(word(page)).toHaveText("You're in check. The marked pieces can help.");
    await expect(said(page)).toContainText("You're in check. The marked pieces can help.");
  }
  expect(await grid(page).boundingBox()).toEqual(before);
  await tap(page, 'b1', isMobile);
  await tap(page, 'c3', isMobile);
  await expect(page.locator('.alert')).toHaveCount(0);
});

test('a check is said once, with the move that gave it', async ({ page }) => {
  await open(page, played('d2d4 e7e6 c2c4', { people: true }));
  await at(page, 'f8').click();
  await at(page, 'b4').click();
  await expect(said(page)).toHaveText('Black moved the bishop from f8 to b4. Check.');
  await at(page, 'a1').click();
  await expect(word(page)).toHaveText("White is in check. The marked pieces can help.");
});

test('the bot’s check is said too', async ({ page }) => {
  await scripted(page, 'f8b4');
  await open(page, played('d2d4 e7e6'));
  await at(page, 'c2').click();
  await at(page, 'c4').click();
  await expect(said(page)).toHaveText('Bot moved the bishop from f8 to b4. Check.');
  await expect(at(page, 'e1')).toHaveAccessibleName(/in check/);
});

for (const people of [false, true]) {
  test(`a pinned piece says why it cannot move${people ? ', with two people' : ''}`, async ({ page, isMobile }) => {
    await open(page, played(PINNED, { people }));
    expect(await marked(page, 'can move')).not.toContain('c3');
    await tap(page, 'c3', isMobile);
    const why = people ? "That would leave White's king in check." : 'That would leave your king in check.';
    await expect(word(page)).toHaveText(why);
    await expect(said(page)).toHaveText(why);
  });
}

test('a pinned piece that can still move goes only along the line', async ({ page, isMobile }) => {
  await open(page, played(PINNED_BISHOP));
  await tap(page, 'd2', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['b4', 'c3']);
});

for (const [colour, white, row, opening] of [
  ['White', 0, '1', CASTLE],
  ['Black', 1, '8', `${CASTLE} a2a3`],
] as const) {
  for (const [side, to, rookFrom, rookTo] of [
    ["king's", 'g', 'h', 'f'],
    ["queen's", 'c', 'a', 'd'],
  ] as const) {
    test(`${colour} castles on the ${side} side`, async ({ page, isMobile }) => {
      await scripted(page);
      await open(page, played(opening, { white }));
      await tap(page, `e${row}`, isMobile);
      expect(await marked(page, 'can go here')).toEqual(expect.arrayContaining([`c${row}`, `g${row}`]));
      await tap(page, `${to}${row}`, isMobile);
      const name = colour.toLowerCase();
      await expect(said(page)).toHaveText(`You castled on the ${side} side.`);
      await expect(at(page, `${to}${row}`)).toHaveAccessibleName(new RegExp(`^${to}${row}, ${name} king`));
      await expect(at(page, `${rookTo}${row}`)).toHaveAccessibleName(new RegExp(`^${rookTo}${row}, ${name} rook`));
      await expect(at(page, `${rookFrom}${row}`)).toHaveAccessibleName(`${rookFrom}${row}, empty`);
      await expect(page.locator('.squares [data-card]')).toHaveCount(32);
    });
  }
}

test('a pawn is taken in passing', async ({ page, isMobile }) => {
  await scripted(page);
  await open(page, played(PASSING));
  await tap(page, 'e5', isMobile);
  expect(await marked(page, 'can go here')).toEqual(['d6', 'e6']);
  await tap(page, 'd6', isMobile);
  await expect(said(page)).toHaveText("You took the bot's pawn on d5 with the pawn.");
  await expect(at(page, 'd5')).toHaveAccessibleName('d5, empty');
  await expect(seats(page).nth(0).locator('.taken')).toHaveText('took 1 pawn');
});

const fitsInBoard = async (page: Page) => {
  const board = (await grid(page).boundingBox())!;
  const box = (await chooser(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(board.x);
  expect(box.y).toBeGreaterThanOrEqual(board.y);
  expect(box.x + box.width).toBeLessThanOrEqual(board.x + board.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(board.y + board.height + 0.5);
  for (const each of await chooser(page).getByRole('button').all()) {
    const b = (await each.boundingBox())!;
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(42);
    expect(await each.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  return box;
};

test('a tap on the last row asks which piece, and nothing is played before the answer', async ({ page, isMobile }) => {
  await open(page, played(PROMOTE, { people: true }));
  await tap(page, 'b7', isMobile);
  await tap(page, 'a8', isMobile);
  await expect(chooser(page).getByRole('button')).toHaveText(['Queen', 'Rook', 'Bishop', 'Knight']);
  await expect(button(page, 'Queen')).toBeFocused();
  await expect(at(page, 'a8')).toHaveAccessibleName('a8, white pawn');
  await expect(at(page, 'b7')).toHaveAccessibleName('b7, empty');
  expect(await turns(page)).toBe(8);
  await fitsInBoard(page);
  // Tapping the pawn again changes nothing.
  await tap(page, 'a8', isMobile);
  await expect(chooser(page)).toBeVisible();
  // Any other square takes it back.
  await tap(page, 'e5', isMobile);
  await expect(chooser(page)).toHaveCount(0);
  await expect(at(page, 'b7')).toHaveAccessibleName('b7, white pawn, can move');
  await expect(at(page, 'a8')).toHaveAccessibleName('a8, black rook');
  expect(await turns(page)).toBe(8);
});

for (const [piece, letter] of [['Queen', 'q'], ['Rook', 'r'], ['Bishop', 'b'], ['Knight', 'n']] as const) {
  test(`a pawn becomes a ${piece.toLowerCase()}`, async ({ page, isMobile }) => {
    await open(page, played(PROMOTE, { people: true }));
    await tap(page, 'b7', isMobile);
    await tap(page, 'c8', isMobile);
    await chooser(page).getByRole('button', { name: piece }).click();
    await expect(at(page, 'c8')).toHaveAccessibleName(new RegExp(`^c8, white ${piece.toLowerCase()}`));
    await expect(at(page, 'c8').locator('use')).toHaveAttribute('href', `#chess-white-${piece.toLowerCase()}`);
    await expect(said(page)).toContainText(`White took Black's bishop on c8 with the pawn and became a ${piece.toLowerCase()}.`);
    expect((await stored(page, SAVE)).data.moves.at(-1)).toBe(`b7c8${letter}`);
    await expect(chooser(page)).toHaveCount(0);
  });
}

test('a drag to the last row asks too, and Escape takes the pawn back', async ({ page, isMobile }) => {
  await open(page, played(PROMOTE, { people: true }));
  await drag(page, 'b7', 'a8', isMobile);
  await expect(button(page, 'Queen')).toBeFocused();
  expect(await turns(page)).toBe(8);
  await page.keyboard.press('Escape');
  await expect(chooser(page)).toHaveCount(0);
  await expect(at(page, 'b7')).toHaveAccessibleName('b7, white pawn, can move');
  await expect(at(page, 'a8')).toHaveAccessibleName('a8, black rook');
  await expect(at(page, 'b7')).toBeFocused();
  expect(await turns(page)).toBe(8);
  await drag(page, 'b7', 'a8', isMobile);
  await button(page, 'Knight').click();
  await expect(at(page, 'a8')).toHaveAccessibleName(/^a8, white knight/);
});

test('the keyboard promotes against the bot, with arrows between the four', async ({ page }) => {
  await scripted(page);
  await open(page, played(PROMOTE));
  await at(page, 'b7').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Queen')).toBeFocused();
  for (const [key, name] of [
    ['ArrowRight', 'Rook'], ['ArrowDown', 'Bishop'], ['ArrowRight', 'Knight'], ['ArrowRight', 'Queen'],
    ['ArrowLeft', 'Knight'], ['ArrowUp', 'Bishop'], ['Home', 'Queen'], ['End', 'Knight'],
  ]) {
    await page.keyboard.press(key!);
    await expect(button(page, name!)).toBeFocused();
  }
  expect(await turns(page)).toBe(8);
  await page.keyboard.press(' ');
  await expect(at(page, 'a8')).toHaveAccessibleName(/^a8, white knight/);
  await expect(at(page, 'a8')).toBeFocused();
  await expect(said(page)).toContainText("You took the bot's rook on a8 with the pawn and became a knight.");
});

test('Undo and New game drop a choice that is open', async ({ page }) => {
  await open(page, played(PROMOTE, { people: true }));
  await at(page, 'b7').click();
  await at(page, 'a8').click();
  await button(page, 'Undo').click();
  await expect(chooser(page)).toHaveCount(0);
  expect(await turns(page)).toBe(7);
});

for (const [who, games, white, people] of [
  ['White', WHITE_PROMOTES, 0, false],
  ['Black, at the bottom of the board,', BLACK_PROMOTES, 0, true],
  ['Black, with the board turned,', BLACK_PROMOTES, 1, false],
] as const) {
  test(`the choice for ${who} fits on every column`, async ({ page }) => {
    await fixBot(page);
    for (const [before, last] of games) {
      const state = played(before, { white, people });
      await page.goto('/chess');
      await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [
        SAVE,
        JSON.stringify({ version: 1, savedAt: Date.now(), data: state }),
      ]);
      await page.reload();
      await at(page, last.slice(0, 2)).click();
      await at(page, last.slice(2)).click();
      await expect(chooser(page)).toBeVisible();
      await settled(page);
      const box = await fitsInBoard(page);
      // Beside the pawn, not over it.
      const pawn = (await at(page, last.slice(2)).boundingBox())!;
      expect(box.y >= pawn.y + pawn.height - 1 || box.y + box.height <= pawn.y + 1).toBe(true);
      expect(box.x).toBeLessThanOrEqual(pawn.x + 1);
      expect(box.x + box.width).toBeGreaterThanOrEqual(pawn.x + pawn.width - 1);
    }
  });
}

test('taken pieces stand on their taker’s line, and Undo gives them back', async ({ page, isMobile }) => {
  await scripted(page, 'c6d4');
  await open(page, played('e2e4 b8c6 d2d4'));
  // Black is to move in this save, so the bot takes first.
  await expect(seats(page).nth(1).locator('.taken')).toHaveText('took 1 pawn');
  await expect(said(page)).toHaveText('Bot took your pawn on d4 with the knight.');
  await tap(page, 'd1', isMobile);
  await tap(page, 'd4', isMobile);
  await expect(seats(page).nth(0).locator('.taken')).toHaveText('took 1 knight');
  await expect(seats(page).nth(0).locator('.taken use')).toHaveAttribute('href', '#chess-black-knight');
  await button(page, 'Undo').click();
  await expect(seats(page).nth(0).locator('.taken')).toHaveText('');
  await expect(seats(page).nth(0).locator('.taken use')).toHaveCount(0);
  await expect(seats(page).nth(1).locator('.taken')).toHaveText('took 1 pawn');
});

test('many taken pieces overlap on one line, by value, and are counted in words', async ({ page }) => {
  // One turn short of the end, so the save is still a game.
  await scripted(page);
  await open(page, mine(MATERIAL.slice(0, -5)));
  for (const seat of [0, 1]) {
    const line = seats(page).nth(seat).locator('.taken');
    await expect(line).toHaveText(/^took \d+ pawns?, /);
    const boxes = await line.locator('svg').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
    expect(boxes.length).toBeGreaterThan(8);
    expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(1);
    const card = (await seats(page).nth(seat).boundingBox())!;
    for (const box of boxes) expect(box.right).toBeLessThanOrEqual(card.x + card.width);
    const order = await line.locator('use').evaluateAll((all) => all.map((el) => el.getAttribute('href')!.split('-').at(-1)!));
    const value = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
    expect(order).toEqual([...order].sort((a, b) => value.indexOf(a) - value.indexOf(b)));
  }
});

test('on a phone each kind of taken piece stands apart, drawn larger', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone size');
  await scripted(page);
  await open(page, mine(MATERIAL.slice(0, -5)));
  for (const seat of [0, 1]) {
    const pieces = await seats(page)
      .nth(seat)
      .locator('.taken svg')
      .evaluateAll((all) =>
        all.map((el) => ({ ...el.getBoundingClientRect().toJSON(), kind: el.firstElementChild!.getAttribute('href')!.split('-').at(-1) })),
      );
    const same: number[] = [];
    const apart: number[] = [];
    for (let i = 1; i < pieces.length; i++) {
      (pieces[i].kind === pieces[i - 1].kind ? same : apart).push(pieces[i].x - pieces[i - 1].x);
    }
    expect(Math.min(...apart)).toBeGreaterThanOrEqual(13);
    expect(Math.min(...apart)).toBeGreaterThan(Math.max(...same) + 4);
    // Copies of one kind may overlap, but each still shows.
    expect(Math.min(...same)).toBeGreaterThanOrEqual(6.5);
    expect(pieces[0].height).toBeGreaterThanOrEqual(27);
    const card = (await seats(page).nth(seat).boundingBox())!;
    for (const piece of pieces) expect(piece.right).toBeLessThanOrEqual(card.x + card.width);
  }
  // The taller line has not pushed the board down, or past the foot of the players' room.
  const room = (await page.locator('.chess .players').boundingBox())!;
  for (const card of await seats(page).all()) {
    const box = (await card.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(room.y + room.height);
  }
  expect((await at(page, 'a1').boundingBox())!.width).toBeGreaterThanOrEqual(42);
});

test('Undo takes back your move and the bot’s, and a reload keeps the game', async ({ page, isMobile }) => {
  await open(page);
  await tap(page, 'e2', isMobile);
  await tap(page, 'e4', isMobile);
  await expect(said(page)).toContainText(/^Bot/);
  await myTurn(page);
  const board = (await stored(page, SAVE)).data.board;

  await page.reload();
  await expect(at(page, 'e4')).toHaveAccessibleName(/^e4, white pawn/);
  expect((await stored(page, SAVE)).data.board).toBe(board);
  await button(page, 'Undo').click();
  await expect(at(page, 'e2')).toHaveAccessibleName('e2, white pawn, can move');
  await expect(page.locator('.squares [data-card]')).toHaveCount(32);
  await expect(button(page, 'Undo')).toBeDisabled();
  await page.waitForTimeout(LATE);
  expect(await stored(page, SAVE)).toBeNull();
});

test('while the hard bot thinks, the page answers and Undo and New game work', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gt:setting:chess:level', '"hard"'));
  // A bot that never answers.
  await scripted(page);
  await open(page);
  await at(page, 'e2').click();
  await at(page, 'e4').click();
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await button(page, 'Undo').click();
  await expect(at(page, 'e2')).toHaveAccessibleName('e2, white pawn, can move');
  await at(page, 'd2').click();
  await at(page, 'd4').click();
  await expect(seats(page).nth(1)).toContainText('Thinking');
  await button(page, 'New game').click();
  await button(page, 'Start a new one').click();
  await expect(at(page, 'd2')).toHaveAccessibleName('d2, white pawn, can move');
  await expect(seats(page).nth(1)).not.toContainText('Thinking');
});

test('the hard bot thinks in the background and answers', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gt:setting:chess:level', '"hard"'));
  await open(page);
  await at(page, 'e2').click();
  await at(page, 'e4').click();
  await myTurn(page);
  expect(await turns(page)).toBe(2);
});

test('New game asks first', async ({ page }) => {
  await open(page, played(CHECK));
  await button(page, 'New game').click();
  const question = page.getByRole('dialog', { name: 'Bury this game and start a new one?' });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Keep playing' }).click();
  expect(await turns(page)).toBe(4);
  await button(page, 'New game').click();
  await question.getByRole('button', { name: 'Start a new one' }).click();
  await expect(page.locator('.alert')).toHaveCount(0);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

test('a win is told and counted once', async ({ page, isMobile }) => {
  await open(page, played(MATE));
  await tap(page, 'h5', isMobile);
  await tap(page, 'f7', isMobile);
  await expect(heading(page, 'You won!')).toBeFocused();
  await expect(said(page)).toHaveText("You took the bot's pawn on f7 with the queen. You won.");
  await expect(page.locator('.end p')).toContainText('Checkmate.');
  await expect(page.getByText('1 win from 1 game on this device.')).toBeVisible();
  await expect(at(page, 'e8')).toHaveAccessibleName(/in check/);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  expect(await stored(page, SAVE)).toBeNull();
  await page.reload();
  await expect(page.locator('.squares [data-card]')).toHaveCount(32);
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 1 });
  await expect(heading(page, 'You won!')).toHaveCount(0);
});

test('a loss to the real bot is told and counted once, and Play again starts over', async ({ page, isMobile }) => {
  await open(page, played('f2f3 e7e5'));
  await tap(page, 'g2', isMobile);
  await tap(page, 'g4', isMobile);
  await expect(heading(page, 'The bot won.')).toBeFocused({ timeout: 20_000 });
  await expect(said(page)).toHaveText('Bot moved the queen from d8 to h4. You lost.');
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
  await button(page, 'Play again').click();
  await expect(page.locator('.squares [data-card]')).toHaveCount(32);
  await expect(grid(page).locator('[tabindex="0"]')).toBeFocused();
  expect(await stored(page, STATS)).toEqual({ played: 1, won: 0 });
});

test('the keyboard alone plays, with one Tab stop', async ({ page }) => {
  await open(page);
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
  await grid(page).locator('[tabindex="0"]').focus();
  await expect(at(page, 'a2')).toBeFocused();
  const press = async (key: string, on: string) => {
    await page.keyboard.press(key);
    await expect(at(page, on)).toBeFocused();
  };
  await press('ArrowRight', 'b2');
  await press('End', 'h2');
  await press('Home', 'a2');
  await press('ArrowDown', 'a1');
  await press('ArrowRight', 'b1');
  await page.keyboard.press('Enter');
  await expect(at(page, 'b1')).toHaveAccessibleName('b1, white knight, selected, can move');
  await press('ArrowUp', 'b2');
  await press('ArrowUp', 'b3');
  await press('ArrowRight', 'c3');
  await page.keyboard.press(' ');
  await expect(at(page, 'c3')).toHaveAccessibleName(/^c3, white knight/);
  await expect(at(page, 'c3')).toBeFocused();
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
});

test('turned round, the arrows still go the way they point', async ({ page }) => {
  // Seat 0 has the black pieces here, and the bot opens.
  await open(page, played('', { white: 1 }));
  await myTurn(page);
  const box = async (name: string) => (await at(page, name).boundingBox())!;
  expect((await box('h1')).x).toBeLessThan((await box('a1')).x);
  expect((await box('h1')).y).toBeLessThan((await box('h8')).y);
  await expect(at(page, 'a8').locator('.file')).toHaveAttribute('data-mark', 'a');
  await expect(at(page, 'h8').locator('.rank')).toHaveAttribute('data-mark', '8');
  await at(page, 'd6').focus();
  for (const [key, on] of [['ArrowRight', 'c6'], ['ArrowUp', 'c5'], ['ArrowLeft', 'd5'], ['ArrowDown', 'd6'], ['Home', 'h6'], ['End', 'a6']]) {
    await page.keyboard.press(key!);
    await expect(at(page, on!)).toBeFocused();
  }
});

test('the players, the board and the bar fit the screen, with every square 42 px or more', async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  const size = page.viewportSize()!;
  const squares = await grid(page)
    .getByRole('gridcell')
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  for (const square of squares) {
    expect(square.width).toBeGreaterThanOrEqual(42);
    expect(square.height).toBeCloseTo(square.width, 1);
  }
  for (const part of [seats(page).first(), grid(page), word(page), page.locator('.bar')]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
});

test('the board is the same size before the pieces are there', async ({ page, browser, baseURL }) => {
  const bare = await browser.newPage({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL });
  await bare.goto('/chess');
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

for (const screen of ['the start', 'a picked piece', 'a check', 'the choice of piece', 'a won game'] as const) {
  test(`${screen} has no serious problems for axe`, async ({ page }) => {
    await open(
      page,
      screen === 'a check' ? played(CHECK)
      : screen === 'the choice of piece' ? played(PROMOTE, { people: true })
      : screen === 'a won game' ? played(MATE)
      : undefined,
    );
    if (screen === 'a picked piece') await at(page, 'g1').click();
    if (screen === 'the choice of piece') {
      await at(page, 'b7').click();
      await at(page, 'a8').click();
      await chooser(page).waitFor();
    }
    if (screen === 'a won game') {
      await at(page, 'h5').click();
      await at(page, 'f7').click();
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
    await tap(page, 'e2', isMobile);
    await tap(page, 'e4', isMobile);
    await expect(said(page)).toContainText(/^Bot/);
    await drag(page, 'd2', 'd5', isMobile);
    const moved = await page.evaluate(() => (window as any).moved as number);
    if (motion === 'reduce') {
      expect(moved).toBe(0);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    } else expect(moved).toBeGreaterThan(0);
  });
}

const PLAYERS = 'gt:setting:chess:players';
const LEVEL = 'gt:setting:chess:level';
const SIDE = 'gt:setting:chess:side';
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
  await expect(radio(page, 'White, and you start')).toBeChecked();
  await expect(radio(page, 'Black, and the bot starts')).not.toBeChecked();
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
  await at(page, 'e2').click();
  await at(page, 'e4').click();
  await myTurn(page);
  await choose(page, /^Easy/);
  expect(await stored(page, LEVEL)).toBe('easy');
  const name = (await marked(page, 'can move'))[0]!;
  await at(page, name).click();
  await at(page, (await marked(page, 'can go here'))[0]!).click();
  await expect.poll(levels).toEqual(['normal', 'easy']);
});

test('with black the board is turned, the bot starts, and only a new game changes sides', async ({ page }) => {
  await open(page);
  await choose(page, 'Black, and the bot starts');
  expect(await stored(page, SIDE)).toBe('black');
  // The game on the table keeps its side.
  await expect(at(page, 'e2')).toHaveAccessibleName('e2, white pawn, can move');
  await newGame(page);
  await expect(said(page)).toContainText(/^Bot moved/);
  await myTurn(page);
  expect((await stored(page, SAVE))?.data.white ?? 1).toBe(1);
  await expect(seats(page).nth(0).locator('use').first()).toHaveAttribute('href', '#chess-black-king');
  const y = async (name: string) => (await at(page, name).boundingBox())!.y;
  expect(await y('e7')).toBeGreaterThan(await y('e2'));
  await expect(at(page, 'e7')).toHaveAccessibleName('e7, black pawn, can move');
  // Nothing of the bot's opening can be taken back.
  await expect(button(page, 'Undo')).toBeDisabled();
});

test('two people play both sides, every word names the colour and nothing is counted', async ({ page }) => {
  await open(page);
  await choose(page, /^Two people/);
  expect(await stored(page, PLAYERS)).toBe('people');
  await newGame(page);
  await expect(seats(page).nth(0)).toContainText('White');
  await expect(seats(page).nth(1)).toContainText('Black');
  await at(page, 'e2').click();
  await at(page, 'e4').click();
  await expect(said(page)).toHaveText('White moved the pawn from e2 to e4.');
  await expect(seats(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(LATE);
  expect(await turns(page)).toBe(1);
  await at(page, 'd7').click();
  await at(page, 'd5').click();
  await expect(said(page)).toHaveText('Black moved the pawn from d7 to d5.');
  await at(page, 'e4').click();
  await at(page, 'd5').click();
  await expect(said(page)).toHaveText("White took Black's pawn on d5 with the pawn.");
  // The board has not turned.
  expect((await at(page, 'a1').boundingBox())!.x).toBeLessThan((await at(page, 'h1').boundingBox())!.x);
  await button(page, 'Undo').click();
  expect(await turns(page)).toBe(2);
  await newGame(page);
  expect(await stored(page, STATS)).toBeNull();
});

test('a game keeps its people and its side when the settings change, and after a reload', async ({ page }) => {
  await open(page, played(CHECK, { people: true }));
  await choose(page, 'Against the bot', 'Black, and the bot starts');
  await page.reload();
  await expect(seats(page).nth(0)).toContainText('White');
  await expect(at(page, 'b1')).toHaveAccessibleName('b1, white knight, can move');
  expect((await at(page, 'a1').boundingBox())!.x).toBeLessThan((await at(page, 'h1').boundingBox())!.x);
});

const YOU_WON = 'You won!';
const BOT_WON = 'The bot won.';
const DRAW = "It's a draw.";
const MATED = 'Checkmate.';
const stale = (who: string) => `Stalemate: ${who} had no move, but ${who === 'You' ? 'were' : 'was'} not in check.`;
const REPEATED = 'The same position came up three times.';
const QUIET = 'Fifty moves each went by with no capture and no pawn moved.';
const BARE = 'Neither side has enough pieces left to checkmate.';

/** The turns before the last, the last, who plays it, the heading and the detail. */
for (const [ending, before, last, how, title, detail] of [
  ['your checkmate', MATE, 'h5f7', 'you', YOU_WON, MATED],
  ["the bot's checkmate", FOOL, 'd8h4', 'bot', BOT_WON, MATED],
  ['your checkmate with the black pieces', FOOL, 'd8h4', 'you', YOU_WON, MATED],
  ['a checkmate by White, with two people', MATE, 'h5f7', 'people', 'White won!', MATED],
  ['a checkmate by Black, with two people', FOOL, 'd8h4', 'people', 'Black won!', MATED],
  ['a bot with no move', STALE_BLACK, 'c8e6', 'you', DRAW, stale('The bot')],
  ['your having no move', STALE_BLACK, 'c8e6', 'bot', DRAW, stale('You')],
  ['Black having no move, with two people', STALE_BLACK, 'c8e6', 'people', DRAW, stale('Black')],
  ['White having no move, with two people', STALE_WHITE, 'c1e3', 'people', DRAW, stale('White')],
  ['a repeated position', REPEAT, 'f6g8', 'you', DRAW, REPEATED],
  ['fifty quiet moves each', FIFTY.slice(0, -5), 'd6f5', 'you', DRAW, QUIET],
  ['too little left to mate', MATERIAL.slice(0, -5), 'a4b3', 'you', DRAW, BARE],
] as const) {
  test(`${ending} is told in words`, async ({ page }) => {
    const whiteMoves = before.split(' ').length % 2 === 0;
    // Which seat has White, so that the last turn is the person's or the bot's.
    const white = how === 'people' ? 0 : ((whiteMoves === (how === 'you') ? 0 : 1) as 0 | 1);
    await scripted(page, ...(how === 'bot' ? [last] : []));
    await open(page, played(before, { white, people: how === 'people' }));
    if (how !== 'bot') {
      await at(page, last.slice(0, 2)).click();
      await at(page, last.slice(2)).click();
    }
    await expect(heading(page, title)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.end p')).toContainText(detail);
    if (how === 'people') await expect(said(page)).toContainText(title);
    expect(await marked(page, 'can move')).toEqual([]);
  });
}

test('the end leaves the last position in view', async ({ page, isMobile }) => {
  await open(page, played(MATE));
  await at(page, 'h5').click();
  await at(page, 'f7').click();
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
  await page.goto('/chess');
  await expect(page).toHaveTitle('Chess: play free against the bot or a friend | Gaming Treasure');
  await expect(page.locator('meta[name=description]')).toHaveAttribute(
    'content',
    'Play Chess free in your browser, against a bot with three levels or with a friend on the same device. Undo any move as you play. No ads and no sign-up.',
  );
  const guide = page.locator('.guide');
  await expect(guide.locator('h2')).toHaveText(['How to play', "When it's a draw", 'Questions']);
  await expect(guide.locator('h3')).toHaveText(['Moving pieces', 'Is it free?', 'Can two of us play?', 'Is my game saved?']);
  await expect(guide.locator('li')).toHaveCount(7);
  await expect(guide).toContainText('Trap the other king so that it cannot escape, and you win. That is checkmate. White goes first.');
  await expect(guide).toContainText('A knight jumps two squares one way and one square to the side, over anything in between.');
  await expect(guide).toContainText('does not cross an attacked square and does not land on one, move the king two squares towards the rook.');
  await expect(guide).toContainText('can be captured as if it had moved one, but only on your very next turn.');
  await expect(guide).toContainText('fifty moves each go by with no capture and no pawn moved, or when neither side has enough pieces left to checkmate.');
  await expect(guide).toContainText('Choose two people in Settings, then start a new game and pass the device over after each turn.');
  await expect(guide.locator('svg use')).toHaveCount(2);
  await expect(guide.locator('svg use').first()).toHaveAttribute('href', '#chess-white-king');
  await expect(guide.locator('svg use').last()).toHaveAttribute('href', '#chess-black-king');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

for (const [width, height] of [[1024, 768], [1112, 700]] as const) {
  test(`on a ${width} by ${height} screen the end is in view beside the board`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'a desktop or tablet size');
    await page.setViewportSize({ width, height });
    await open(page, played(MATE));
    await at(page, 'h5').click();
    await at(page, 'f7').click();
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
    await open(page, played(MATE));
    expect((await at(page, 'a1').boundingBox())!.width).toBeGreaterThanOrEqual(42);
    await tap(page, 'h5', isMobile);
    await grid(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await tap(page, 'f7', isMobile);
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
