import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
  ['About', '/about', 'About Gaming Treasure'],
  ['Help', '/help', 'Help'],
  ['Privacy', '/privacy', 'Privacy'],
] as const;

for (const [link, path, heading] of PAGES) {
  test(`${link} is reached from the footer, fits the screen and has no serious problems`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}/?$`));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    // With no contact address set, nothing offers to write one.
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
}
