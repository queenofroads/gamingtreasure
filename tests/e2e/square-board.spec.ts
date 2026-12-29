import { expect, test, type Page } from '@playwright/test';
import { HARNESS } from './servers';

test.use({ baseURL: HARNESS });

const at = (page: Page, name: string) => page.getByRole('gridcell', { name: new RegExp(`^${name},`) });
const style = (page: Page, name: string, pseudo: string) =>
  at(page, name).evaluate((el, p) => {
    const s = getComputedStyle(el, p);
    return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, image: s.backgroundImage, width: s.width };
  }, pseudo);

test.beforeEach(async ({ page }) => {
  await page.goto('/squares');
  await expect(page.locator('[data-card]')).toHaveCount(3);
});

test('a square that raises the alarm says so and has a frame and a mark of its own', async ({ page }) => {
  await expect(at(page, 'e8')).toHaveAccessibleName('e8, king, in check');
  const alarm = at(page, 'e8').locator('.alert');
  await expect(alarm).toBeVisible();
  const frame = await alarm.evaluate((el) => {
    const mark = getComputedStyle(el, '::after');
    return { colour: getComputedStyle(el).borderTopColor, width: parseFloat(getComputedStyle(el).borderTopWidth), mark: mark.content };
  });
  expect(frame.colour).toBe('rgb(232, 96, 76)');
  expect(frame.width).toBeGreaterThanOrEqual(3);
  expect(frame.mark).toBe('"!"');
  await expect(page.locator('.alert')).toHaveCount(1);
});

test('a piece that can be taken has four corner brackets, unlike the picked one and the last move', async ({ page }) => {
  const taken = await style(page, 'd5', '::after');
  expect(taken.radius).toBe('0px');
  expect(taken.border).toBe('0px');
  expect(taken.image).toContain('svg');
  // The picked piece keeps its full ring, and an empty target its coin.
  expect((await style(page, 'e4', '::after')).radius).toBe('50%');
  expect(parseFloat((await style(page, 'e4', '::after')).border)).toBeGreaterThanOrEqual(3);
  expect((await style(page, 'e5', '::after')).radius).toBe('50%');
  // The last move's corners are drawn another way, under the piece.
  expect((await style(page, 'd5', '::before')).image).toContain('linear-gradient');
});
