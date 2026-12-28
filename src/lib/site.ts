/**
 * Your page on buymeacoffee.com: paste its full address between the quotes, starting with
 * https://. While this is empty, nothing about coffee appears anywhere on the site.
 */
export const COFFEE_URL: string = '';

/** The address to link to, or null unless it is an https page on buymeacoffee.com. */
export function coffeeLink(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const ours =
    url.protocol === 'https:' &&
    (url.hostname === 'buymeacoffee.com' || url.hostname === 'www.buymeacoffee.com') &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    // One page name, with or without a slash after it.
    /^\/[\w.-]+\/?$/.test(url.pathname);
  return ours ? url.href : null;
}

// Only the browser tests build with --mode coffee-test. They bring their own made-up
// address, which a normal build never reads.
const address: string =
  import.meta.env.MODE === 'coffee-test' ? (import.meta.env.TEST_COFFEE_URL ?? '') : COFFEE_URL;

/** Where the coffee links lead, or null to leave them out. */
export const COFFEE_LINK = coffeeLink(address);
