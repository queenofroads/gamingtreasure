/**
 * Moves cards on screen from where they were to where the page has just drawn them.
 * Only looks change: the game never waits for a card to land.
 */
import type { Offset } from './drag';

interface Seen extends Offset {
  up: boolean;
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const EASE = 'cubic-bezier(.2, .8, .3, 1)';

export function createFlight() {
  let seen = new Map<string, Seen>();
  let stock: Offset = { x: 0, y: 0 };

  /** Notes where every card rests, whatever flight it may be on. */
  function look(board: HTMLElement) {
    const now = new Map<string, Seen>();
    const places = [...board.querySelectorAll<HTMLElement>('[data-card]')];
    for (const place of places) {
      const pile = place.offsetParent as HTMLElement;
      now.set(place.dataset.card!, {
        x: pile.offsetLeft + place.offsetLeft,
        y: pile.offsetTop + place.offsetTop,
        up: place.dataset.up === 'true',
      });
    }
    const pack = board.querySelector<HTMLElement>('[data-stock]')!;
    stock = { x: pack.offsetLeft, y: pack.offsetTop };
    return { now, places };
  }

  return {
    /** Takes note without moving anything, as after a resize. */
    note(board: HTMLElement) {
      seen = look(board).now;
    },

    /**
     * `fromStock` are the cards that were in the stock a moment ago. `held` are cards let
     * go by hand, which start from where they were dropped.
     */
    fly(
      board: HTMLElement,
      options: { deal?: boolean; fromStock: Set<string>; held?: { ids: string[]; offset: Offset } },
    ) {
      const before = seen;
      const { now, places } = look(board);
      seen = now;
      if (reducedMotion()) return;

      let drawn = 0;
      for (const place of places) {
        const id = place.dataset.card!;
        const to = now.get(id)!;
        const known = options.deal ? undefined : before.get(id);
        // A pile shows only its last few cards, so one can come into view without moving.
        if (!known && !options.deal && !options.fromStock.has(id)) continue;
        const held = options.held?.ids.includes(id) ? options.held.offset : { x: 0, y: 0 };
        const from = known ?? stock;
        const x = from.x + held.x - to.x;
        const y = from.y + held.y - to.y;

        // A dealt card waits its turn, row by row, as from a hand.
        const row = [...place.parentElement!.children].indexOf(place);
        const column = Number(place.parentElement!.dataset.pile!.split('-')[1] ?? 0);
        const delay = options.deal ? (row * 5 + column) * 18 : known ? 0 : drawn++ * 45;

        if (Math.abs(x) > 1 || Math.abs(y) > 1) {
          const flight = place.animate(
            [
              { transform: `translate(${x}px, ${y}px)`, zIndex: 20 },
              { transform: 'none', zIndex: 20 },
            ],
            { duration: held.x || held.y ? 160 : 230, delay, easing: EASE, fill: 'backwards' },
          );
          // A card leaving the stock must not catch the next tap meant for the stock.
          if (!known && !options.deal) {
            place.style.pointerEvents = 'none';
            flight.finished.catch(() => {}).finally(() => (place.style.pointerEvents = ''));
          }
        }
        if (to.up && known?.up === false) {
          place.firstElementChild!.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], {
            duration: 200,
            easing: 'ease-out',
          });
        }
      }
    },

    /** Cards let go over nothing glide home. */
    goHome(places: HTMLElement[], offset: Offset) {
      if (reducedMotion()) return;
      for (const place of places) {
        place.animate(
          [
            { transform: `translate(${offset.x}px, ${offset.y}px)`, zIndex: 20 },
            { transform: 'none', zIndex: 20 },
          ],
          { duration: 220, easing: EASE },
        );
      }
    },
  };
}
