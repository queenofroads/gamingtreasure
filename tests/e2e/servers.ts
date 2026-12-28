/**
 * The browser tests look at two copies of the site, one without a coffee address and one with a
 * made-up one, and at the test-only site in tests/harness.
 */
// Set E2E_PORT if something else is already on the usual ports.
declare const process: { env: Record<string, string | undefined> };
const PORT = Number(process.env.E2E_PORT ?? 4387);
export const PLAIN = `http://localhost:${PORT}`;
export const WITH_COFFEE = `http://localhost:${PORT + 1}`;
export const HARNESS = `http://localhost:${PORT + 2}`;
export const FAKE_COFFEE_ADDRESS = 'https://www.buymeacoffee.com/test-only-not-a-real-page';
