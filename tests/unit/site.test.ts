import { describe, expect, it } from 'vitest';
import { COFFEE_URL, coffeeLink } from '../../src/lib/site';

const PAGE = 'https://buymeacoffee.com/test-only-not-a-real-page';

describe('the coffee address', () => {
  it('accepts a page on buymeacoffee.com, with or without www', () => {
    expect(coffeeLink(PAGE)).toBe(PAGE);
    const www = 'https://www.buymeacoffee.com/test_only.page';
    expect(coffeeLink(www)).toBe(www);
    expect(coffeeLink(`  ${PAGE}/ `)).toBe(`${PAGE}/`);
  });

  it.each([
    ['nothing', ''],
    ['only spaces', '   '],
    ['not an address', 'test-only'],
    ['no https://', 'buymeacoffee.com/test-only'],
    ['http', 'http://buymeacoffee.com/test-only'],
    ['a script', 'javascript:alert(1)'],
    ['another site', 'https://example.com/test-only'],
    ['a look-alike site', 'https://buymeacoffee.com.example.com/test-only'],
    ['another look-alike', 'https://notbuymeacoffee.com/test-only'],
    ['another subdomain', 'https://app.buymeacoffee.com/test-only'],
    ['the site in front of an @', 'https://buymeacoffee.com@example.com/test-only'],
    ['a user name', 'https://someone@buymeacoffee.com/test-only'],
    ['a port', 'https://buymeacoffee.com:8080/test-only'],
    ['no page name', 'https://buymeacoffee.com'],
    ['only a slash', 'https://www.buymeacoffee.com/'],
    ['a gap still to fill in', 'https://buymeacoffee.com/<your-page>'],
    ['more than a page name', 'https://buymeacoffee.com/test-only/more'],
  ])('refuses %s', (_, address) => {
    expect(coffeeLink(address)).toBeNull();
  });

  it('is either still empty or one that will be shown', () => {
    if (COFFEE_URL !== '') expect(coffeeLink(COFFEE_URL)).not.toBeNull();
  });
});
