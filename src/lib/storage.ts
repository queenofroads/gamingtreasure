/**
 * Saved games, statistics and settings, kept on this device.
 * Nothing here throws: storage may be blocked, full, missing (server build) or damaged.
 */

export type LoadResult<T> = { status: 'ok'; data: T } | { status: 'none' } | { status: 'discarded' };

type Stats = { played: number; won: number };

const GAME_PREFIX = 'gt:game:';
const gameKey = (slug: string) => `${GAME_PREFIX}${slug}`;
const statsKey = (slug: string) => `gt:stats:${slug}`;
const settingKey = (key: string) => `gt:setting:${key}`;

/** The stored text, or null when there is none or storage cannot be read. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False when the value could not be stored. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is unavailable, so there is nothing we can remove.
  }
}

/** The parsed value, or undefined when the text is not JSON. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function saveGame<T>(slug: string, version: number, data: T): boolean {
  return write(gameKey(slug), { version, savedAt: Date.now(), data });
}

export function loadGame<T>(
  slug: string,
  version: number,
  isValid: (d: unknown) => d is T,
): LoadResult<T> {
  const text = read(gameKey(slug));
  if (text === null) return { status: 'none' };

  const saved = parse(text);
  try {
    if (isObject(saved) && saved.version === version && isValid(saved.data)) {
      return { status: 'ok', data: saved.data };
    }
  } catch {
    // A validator that throws counts as failed validation.
  }
  remove(gameKey(slug));
  return { status: 'discarded' };
}

export function clearGame(slug: string): void {
  remove(gameKey(slug));
}

/** Slugs with a saved game, newest first. Damaged entries are skipped, not removed. */
export function savedSlugs(): string[] {
  const found: { slug: string; savedAt: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(GAME_PREFIX)) continue;
      const saved = parse(read(key) ?? '');
      if (
        isObject(saved) &&
        typeof saved.version === 'number' &&
        typeof saved.savedAt === 'number' &&
        'data' in saved
      ) {
        found.push({ slug: key.slice(GAME_PREFIX.length), savedAt: saved.savedAt });
      }
    }
  } catch {
    return [];
  }
  return found.sort((a, b) => b.savedAt - a.savedAt).map((entry) => entry.slug);
}

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

export function getStats(slug: string): Stats {
  const stats = parse(read(statsKey(slug)) ?? '');
  if (isObject(stats) && isCount(stats.played) && isCount(stats.won)) {
    return { played: stats.played, won: stats.won };
  }
  return { played: 0, won: 0 };
}

export function recordResult(slug: string, won: boolean): Stats {
  const before = getStats(slug);
  const after = { played: before.played + 1, won: before.won + (won ? 1 : 0) };
  write(statsKey(slug), after);
  return after;
}

export function getSetting<T>(key: string, fallback: T): T {
  const text = read(settingKey(key));
  if (text === null) return fallback;
  const value = parse(text);
  return value === undefined ? fallback : (value as T);
}

export function setSetting<T>(key: string, value: T): void {
  write(settingKey(key), value);
}
