import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { FAKE_COFFEE_ADDRESS as ADDRESS, PLAIN, WITH_COFFEE } from './servers';

const PAGES = { 'the homepage': '/', Solitaire: '/solitaire?seed=10', 'the not found page': '/nowhere' };
const NAME = 'Buy me a coffee';

const loaded = async (page: Page, path: string) => {
  await page.goto(path);
  if (path.startsWith('/solitaire')) await page.locator('[data-card="C6"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
};

test.describe('while there is no coffee address', () => {
  for (const [name, path] of Object.entries(PAGES)) {
    test(`${name} says nothing about coffee`, async ({ page }) => {
      await loaded(page, path);
      expect(await page.content()).not.toMatch(/coffee/i);
    });
  }
});

test.describe('with a coffee address', () => {
  test.use({ baseURL: WITH_COFFEE });

  for (const [name, path] of Object.entries(PAGES)) {
    test(`${name} has the link in the header and the footer`, async ({ page }) => {
      await loaded(page, path);
      await expect(page.getByRole('link', { name: NAME, exact: true })).toHaveCount(2);
      for (const place of [page.getByRole('banner'), page.getByRole('contentinfo')]) {
        const link = place.getByRole('link', { name: NAME, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', ADDRESS);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener');
        await expect(link).toHaveAccessibleDescription('Opens in a new tab');
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    });

    test(`the header button on ${name} sits at the right, beside the site's name`, async ({ page, isMobile }) => {
      await loaded(page, path);
      const banner = page.getByRole('banner');
      const button = banner.getByRole('link', { name: NAME });
      await expect(button).toHaveText(isMobile ? /Coffee$/ : /Buy me a coffee$/, { useInnerText: true });
      const home = (await banner.getByRole('link', { name: 'Gaming Treasure' }).boundingBox())!;
      const box = (await button.boundingBox())!;
      const width = page.viewportSize()!.width;
      expect(box.x).toBeGreaterThan(home.x + home.width + 8);
      expect(width - (box.x + box.width)).toBeLessThanOrEqual(isMobile ? 24 : 60);
      // On one line with the name, so the header is no taller than before.
      expect(Math.abs(box.y + box.height / 2 - (home.y + home.height / 2))).toBeLessThan(2);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });

    test(`${name} has no serious accessibility problems`, async ({ page }) => {
      await loaded(page, path);
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
      const { violations, passes } = await new AxeBuilder({ page }).analyze();
      expect(passes.length).toBeGreaterThan(0);
      expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
    });

    test(`${name} asks nothing of another website`, async ({ page }) => {
      const requested: string[] = [];
      page.on('request', (request) => requested.push(request.url()));
      await loaded(page, path);
      await page.waitForLoadState('networkidle');
      expect(requested.filter((url) => !url.startsWith('data:') && !url.startsWith(`${WITH_COFFEE}/`))).toEqual([]);
    });
  }

  test('the Solitaire table is the same size and place as without it', async ({ page }) => {
    const measure = async (site: string) => {
      await loaded(page, `${site}${PAGES.Solitaire}`);
      return page.locator('.solitaire').boundingBox();
    };
    expect(await measure(WITH_COFFEE)).toEqual(await measure(PLAIN));
  });
});
