/** Saved positions of Hearts, every one reached by real moves from a deal. */
import type { Page } from '@playwright/test';
import type { DeckCard } from '../../src/games/cards';
import { chooseMove } from '../../src/games/hearts/bot';
import {
  cardPoints,
  hearts,
  isHeartsState,
  legalCards,
  viewFor,
  type HeartsMove,
  type HeartsState,
  type HeartsView,
} from '../../src/games/hearts/engine';
import { power } from '../../src/games/tricks';
import { createRandom } from '../../src/lib/random';

export const SAVE = 'gt:game:hearts';

export const turn = (s: HeartsState) => hearts.turn(s);

type Policy = (s: HeartsState) => HeartsMove;

const random = createRandom(1);
/** What the bots would do in every seat, the person's too. */
export const sensible: Policy = (s) => {
  if (s.phase === 'finished') return { type: 'nextHand' };
  if (s.trick.length === 4) return { type: 'collect' };
  return chooseMove(viewFor(s, turn(s)), 'normal', random);
};

/** The first position from the deal of `seed` that is wanted, or null when the game ends first. */
function first(seed: number, wanted: (s: HeartsState) => boolean, policy: Policy): HeartsState | null {
  let s = hearts.create(seed, null);
  for (let i = 0; i < 5000; i++) {
    if (wanted(s)) {
      if (!isHeartsState(s)) throw new Error('Not a position of Hearts');
      return s;
    }
    if (hearts.outcome(s)) return null;
    const next = hearts.apply(s, policy(s));
    if (next === s) throw new Error('A move was refused');
    s = next;
  }
  return null;
}

/** The first such position of the first deal that has one. */
export function reach(wanted: (s: HeartsState) => boolean, policy = sensible): HeartsState {
  for (let seed = 1; seed < 3000; seed++) {
    const s = first(seed, wanted, policy);
    if (s) return s;
  }
  throw new Error('No deal reaches such a position');
}

export const then = (s: HeartsState, policy = sensible) => hearts.apply(s, policy(s));
export const legal = (s: HeartsState) => legalCards(s.hands[turn(s)]!, s.trick, s.tricks).map((c) => c.id);

/** Passing in the hand of this number; the fourth hand has none and starts with the play. */
export const atHand = (hand: number) =>
  reach((s) => s.hand === hand && (hand === 3 ? turn(s) === 0 : s.passed[0] === null));

const mine = (s: HeartsState) => s.phase === 'playing' && s.trick.length < 4 && turn(s) === 0;
const has = (cards: DeckCard[], test: (c: DeckCard) => boolean) => cards.some(test);

export const refusals = {
  follow: () =>
    reach(
      (s) =>
        mine(s) &&
        s.trick.length > 0 &&
        has(s.hands[0]!, (c) => c.suit === s.trick[0]!.card.suit) &&
        has(s.hands[0]!, (c) => c.suit !== s.trick[0]!.card.suit),
    ),
  twoOfClubs: () => reach((s) => mine(s) && !s.tricks.length && !s.trick.length),
  unbroken: () =>
    reach(
      (s) =>
        mine(s) &&
        !s.trick.length &&
        s.tricks.length > 0 &&
        has(s.hands[0]!, (c) => c.suit === 'H') &&
        !legal(s).some((id) => id.startsWith('H')),
    ),
  firstTrick: () =>
    reach(
      (s) =>
        mine(s) &&
        !s.tricks.length &&
        s.trick.length > 0 &&
        !has(s.hands[0]!, (c) => c.suit === 'C') &&
        has(s.hands[0]!, (c) => cardPoints(c) > 0),
    ),
};

/** The person plays the last card of the first trick. */
export const thirdCard = () => reach((s) => mine(s) && s.trick.length === 3 && s.tricks.length === 0);

/** A finished trick on the table that holds points, taken by another seat. */
export const fullTrick = () =>
  reach(
    (s) =>
      s.phase === 'playing' &&
      s.trick.length === 4 &&
      s.tricks.length > 2 &&
      viewFor(s, 0).winner !== 0 &&
      s.trick.some((p) => cardPoints(p.card) > 0),
  );

/** The score sheet after this many hands. */
export const scoreSheet = (hands: number) => reach((s) => s.phase === 'finished' && s.hand === hands - 1 && !hearts.outcome(s));

/** Seat 1 takes every trick it can and the others give it their points. */
const moon: Policy = (s) => {
  if (s.phase === 'finished') return { type: 'nextHand' };
  if (s.trick.length === 4) return { type: 'collect' };
  const seat = turn(s);
  const byPower = (cards: DeckCard[]) => [...cards].sort((a, b) => power(a) - power(b));
  if (s.phase === 'passing') {
    const sorted = byPower(s.hands[seat]!);
    return { type: 'pass', cards: (seat === 1 ? sorted.slice(0, 3) : sorted.slice(-3)).map((c) => c.id) };
  }
  const cards = byPower(legalCards(s.hands[seat]!, s.trick, s.tricks));
  if (seat === 1) return { type: 'play', card: cards.at(-1)!.id };
  const led = s.trick[0]?.card.suit;
  const card = led && cards[0]!.suit !== led ? (cards.findLast((c) => cardPoints(c) > 0) ?? cards[0]!) : cards[0]!;
  return { type: 'play', card: card.id };
};

/** The last trick of the first hand lies finished, and Pearl has every point. */
export const beforeMoon = () =>
  reach(
    (s) =>
      s.hand === 0 &&
      s.tricks.length === 12 &&
      s.trick.length === 4 &&
      viewFor(hearts.apply(s, { type: 'collect' }), 0).moon === 1,
    moon,
  );

/** One collection from the end of the game, and the last hand a moon of Pearl's. */
export const lastMoon = () =>
  reach((s) => {
    if (s.tricks.length !== 12 || s.trick.length !== 4) return false;
    const after = hearts.apply(s, { type: 'collect' });
    return viewFor(after, 0).moon === 1 && !!hearts.outcome(after);
  }, moon);

/** One collection from the end of the game, which the person wins or loses. */
export const lastTrick = (won: boolean) =>
  reach((s) => {
    if (s.tricks.length !== 12 || s.trick.length !== 4) return false;
    const over = hearts.outcome(hearts.apply(s, { type: 'collect' }));
    return !!over && over.winners.includes(0) === won;
  });

const toPlay = (more: (v: HeartsView) => boolean) => reach((s) => mine(s) && more(viewFor(s, 0)));

/** The person's turn, one bot with points from this hand and another without. */
export const gains = () => toPlay((v) => v.taken.slice(1).some((n) => n > 0) && v.taken.slice(1).includes(0));

/** A seat has a total of exactly one. */
export const onePoint = () => toPlay((v) => v.scores.includes(1));

/** The longest lines there are: every total in two figures, and much taken in this hand, by the person too. */
export const crowded = () => toPlay((v) => v.scores.every((n) => n >= 10) && v.taken[0]! > 0 && v.taken.some((n) => n >= 13));

/** Stored before the first visit only, so a reload meets whatever the game left. */
export const seed = (page: Page, data: HeartsState) =>
  page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key!, value!);
    },
    [SAVE, JSON.stringify({ version: 1, savedAt: Date.now(), data })],
  );
