import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { GAMES, searchGames } from '../games/catalog';
import type { Category, GameInfo } from '../games/types';
import { savedSlugs } from '../lib/storage';
import './game-browser.css';

type Filter = Category | 'all';

const FILTERS: { value: Filter; label: string; heading: string }[] = [
  { value: 'all', label: 'All', heading: 'All games' },
  { value: 'cards', label: 'Cards', heading: 'Card games' },
  { value: 'board', label: 'Board', heading: 'Board games' },
  { value: 'puzzles', label: 'Puzzles', heading: 'Puzzles' },
];

const savedGames = (): GameInfo[] =>
  savedSlugs().flatMap((slug) => GAMES.filter((game) => game.slug === slug && game.ready));

/** The tiles arrive as children, already in the page, so their drawings never ship as script. */
export default function GameBrowser({ children }: { children?: ComponentChildren }) {
  const [live, setLive] = useState(false);
  const [saved, setSaved] = useState<GameInfo[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const searchBox = useRef<HTMLInputElement>(null);
  const tiles = useRef<HTMLDivElement>(null);

  const found = searchGames(query, filter);

  useLayoutEffect(() => {
    const refresh = () => setSaved(savedGames());
    refresh();
    setLive(true);
    // Coming back with the browser's Back button can restore the page as it was left.
    window.addEventListener('pageshow', refresh);
    return () => window.removeEventListener('pageshow', refresh);
  }, []);

  // The section itself now holds the space that the hint in the page reserved for it.
  useEffect(() => {
    if (live) delete document.documentElement.dataset.saved;
  }, [live]);

  useLayoutEffect(() => {
    const slugs = new Set(found.map((game) => game.slug));
    tiles.current?.querySelectorAll<HTMLElement>('[data-slug]').forEach((tile) => {
      tile.hidden = !slugs.has(tile.dataset.slug!);
    });
  }, [query, filter]);

  function showAll() {
    setQuery('');
    setFilter('all');
    searchBox.current?.focus();
  }

  return (
    <>
      <div class="finder" role="search">
        <input
          ref={searchBox}
          type="search"
          aria-label="Search games"
          placeholder="Search games"
          autocomplete="off"
          disabled={!live}
          value={query}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        <div class="filters" role="group" aria-label="Kind of game">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              disabled={!live}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div class="continue-slot">
        {saved.length > 0 && (
          <section aria-labelledby="continue-heading">
            <h2 id="continue-heading">Continue playing</h2>
            <ul role="list" class="continue">
              {saved.map((game) => (
                <li key={game.slug}>
                  <a href={`/${game.slug}`}>
                    <svg viewBox="0 0 320 240" aria-hidden="true">
                      <use href={`#art-${game.slug}`} />
                    </svg>
                    <span>
                      <strong>{game.name}</strong>
                      Pick up where you left off
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {found.length > 0 && <h2>{FILTERS.find(({ value }) => value === filter)!.heading}</h2>}
      <p class="visually-hidden" role="status">
        {query || filter !== 'all' ? `${found.length} of ${GAMES.length} games shown` : ''}
      </p>
      <div ref={tiles}>{children}</div>
      {found.length === 0 && (
        <div class="empty">
          <p>No treasure under that name.</p>
          <button type="button" class="button gold" onClick={showAll}>
            Show all games
          </button>
        </div>
      )}
    </>
  );
}
