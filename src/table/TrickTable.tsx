/**
 * The table of a trick-taking game for four: the three others along the top, the trick in the middle
 * and the person's hand below. It draws what it is given and knows no rules. Seats run clockwise:
 * 0 is the person at the bottom, 1 left, 2 across, 3 right.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import Card, { cardName } from '../components/Card';
import type { DeckCard } from '../games/cards';
import type { Play } from '../games/tricks';
import { createFlight } from './flight';
import Seats from './Seats';
import './trick-table.css';

export interface TrickSeat {
  name: string;
  /** Anything, such as points. */
  line: ComponentChildren;
  /** How many cards are in this hand. Which they are is never needed, so a bot's stay unnamed. */
  held: number;
}

interface Props {
  seats: readonly TrickSeat[];
  /** Whose turn it is, or null when nobody is to play. */
  turn: number | null;
  /** The seat of a bot that is choosing. */
  thinking: number | null;
  trick: readonly Play[];
  /** The seat that takes the finished trick. Its card gets a ring. */
  winner: number | null;
  /** The person's cards, in the order they are to stand. */
  hand: readonly DeckCard[];
  playable: ReadonlySet<string>;
  picked: ReadonlySet<string>;
  /** Cards to point out, such as ones just received. */
  marked?: ReadonlySet<string>;
  /** Goes up with each fresh deal, whose cards then fly in. */
  dealing?: number;
  onCard: (card: DeckCard) => void;
  onTrick: () => void;
  /** Stands in the middle of the trick while no card does. */
  middle?: ComponentChildren;
  /** Words and buttons in the middle, below the trick. */
  panel: ComponentChildren;
  /** Put in place of the trick and the hand. An element with data-focus gets the focus if it was lost. */
  children?: ComponentChildren;
}

/** Cards of a bot that show in its small fan. Any more lie under the last of them. */
const FAN = 7;
/**
 * The places in the order they are drawn, each over the ones before. In this order no card covers
 * the rank and suit along the top of another.
 */
const SPOTS = [2, 1, 3, 0];
const NONE: ReadonlySet<string> = new Set();
const BACK = { id: '', suit: 'S', rank: 1, up: false } as const;

/** A card's name within a sentence. */
export const spokenCard = (card: DeckCard) => cardName(card).toLowerCase();
const cardCount = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`;

export default function TrickTable(props: Props) {
  const { seats, turn, thinking, trick, winner, hand, playable, picked, marked = NONE, dealing = 0, children } = props;
  const board = useRef<HTMLDivElement>(null);
  const [flight] = useState(createFlight);
  const drawn = useRef({ cards: '', dealing: 0 });
  /** The place in the hand that was used last, which keeps the Tab stop. */
  const cursor = useRef<number | null>(null);
  /** True from when the board loses the focused button until something can take it over. */
  const lost = useRef(false);
  const hadFocus = !!board.current?.contains(document.activeElement);

  const handButtons = () => [...board.current!.querySelectorAll<HTMLButtonElement>('.hand .place > button')];

  /** The hand is one Tab stop. */
  function stopAt() {
    const buttons = handButtons();
    const first = Math.max(0, hand.findIndex((c) => playable.has(c.id)));
    const at = Math.min(cursor.current ?? first, buttons.length - 1);
    buttons.forEach((button, i) => (button.tabIndex = i === at ? 0 : -1));
    return buttons[at];
  }

  useLayoutEffect(() => {
    const resized = new ResizeObserver(() => flight.note(board.current!));
    resized.observe(board.current!);
    return () => resized.disconnect();
  }, []);

  useLayoutEffect(() => {
    const cards = JSON.stringify([hand.map((c) => c.id), trick.map((p) => p.card.id), seats.map((s) => s.held), !!children]);
    const fresh = drawn.current.dealing !== dealing;
    if (fresh) cursor.current = null;
    if (fresh || drawn.current.cards !== cards) flight.fly(board.current!, { deal: fresh });
    drawn.current = { cards, dealing };

    const stop = stopAt();
    const held = document.activeElement;
    if (held && held !== document.body) {
      lost.current = false;
      return;
    }
    lost.current ||= hadFocus;
    if (!lost.current) return;
    const next = children ? board.current!.querySelector<HTMLElement>('[data-focus]') : stop;
    if (next) {
      next.focus({ preventScroll: true });
      lost.current = false;
    }
  });

  function walk(event: KeyboardEvent) {
    // A held key would play on by itself.
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const buttons = handButtons();
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (!step || at < 0) return;
    event.preventDefault();
    buttons[(at + step + buttons.length) % buttons.length]!.focus();
  }

  const me = seats[0];
  const rows = Math.ceil(hand.length / 7) || 1;

  return (
    <div ref={board} class="board trick-board" data-over={!!children} onKeyDown={walk}>
      <Seats
        seats={[1, 2, 3].map((seat) => ({
          name: seats[seat]?.name ?? '',
          line: seats[seat] && <BotLine seat={seat} held={seats[seat].held} line={seats[seat].line} />,
        }))}
        turn={turn ? turn - 1 : null}
        thinking={thinking ? thinking - 1 : null}
      />

      <div class="play">
        {children || (
          <>
            <div class="trick" role="group" aria-label="The trick" data-pile="trick" onClick={props.onTrick}>
              {!trick.length && props.middle && <div class="middle">{props.middle}</div>}
              {SPOTS.map((seat) => {
                const card = trick.find((p) => p.seat === seat)?.card;
                const won = !!card && winner === seat;
                return (
                  <div
                    key={seat}
                    class="spot"
                    data-seat={seat}
                    data-winner={won || undefined}
                    role={card ? 'img' : undefined}
                    aria-label={card && `${seats[seat]!.name}: ${spokenCard(card)}${won ? ', takes the trick' : ''}`}
                  >
                    {card && (
                      // A bot's card is named for the place it left in the fan, so that it flies from there.
                      <div
                        key={card.id}
                        class="place"
                        data-card={seat ? `seat${seat}-${seats[seat]!.held}` : card.id}
                        data-up="true"
                      >
                        <Card card={card} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div class="panel">{props.panel}</div>

            <p class="own" data-turn={turn === 0}>
              {me && (
                <>
                  <strong>{me.name}</strong>
                  <span>{me.line}</span>
                  <em>{turn === 0 ? 'To play' : ''}</em>
                </>
              )}
            </p>

            <div
              class="hand"
              role="group"
              aria-label={`Your hand, ${cardCount(hand.length)}`}
              data-pile="seat-0"
              data-turn={playable.size > 0}
              style={{ '--count': Math.max(2, hand.length), '--per': Math.ceil(hand.length / rows) || 1 }}
              onFocusIn={(event) => {
                const at = handButtons().indexOf(event.target as HTMLButtonElement);
                if (at < 0) return;
                cursor.current = at;
                stopAt();
              }}
            >
              {hand.map((card) => {
                const can = playable.has(card.id);
                const chosen = picked.has(card.id);
                const pointed = marked.has(card.id);
                return (
                  <div
                    key={card.id}
                    class="place"
                    data-card={card.id}
                    data-up="true"
                    data-playable={can || undefined}
                    data-picked={chosen || undefined}
                    data-marked={pointed || undefined}
                  >
                    <Card
                      card={card}
                      selected={chosen}
                      label={`${spokenCard(card)}${can ? ', can be played' : ''}${chosen ? ', picked' : ''}${pointed ? ', marked' : ''}`}
                      onActivate={() => props.onCard(card)}
                    />
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** A small fan of card backs, how many there are, and the seat's line. */
function BotLine({ seat, held, line }: { seat: number; held: number; line: ComponentChildren }) {
  return (
    <>
      <span class="held">
        <span class="pile fan" data-pile={`seat-${seat}`} aria-hidden="true">
          {Array.from({ length: held }, (_, i) => (
            <span
              key={i}
              class="place"
              data-card={`seat${seat}-${i}`}
              data-up="false"
              style={{ left: `${Math.min(i, FAN - 1) * 3}px` }}
            >
              <Card card={BACK} />
            </span>
          ))}
        </span>
        <b>
          {held}
          <span class="visually-hidden">{held === 1 ? ' card' : ' cards'}</span>
        </b>
      </span>
      <span class="line">{line}</span>
    </>
  );
}

/** How long a finished trick lies on the table before it is collected. */
const TRICK_STAYS = 1400;

/**
 * Collects a finished trick after a moment, in a page that is looked at. `position` is the one
 * with the finished trick, or null when there is none; `live` tells whether it still stands.
 * Returns a function that stops the wait, for Undo and New game.
 */
export function useTrickTimer<S>(position: S | null, live: () => S | null, collect: () => void): () => void {
  const latest = useRef({ live, collect });
  latest.current = { live, collect };
  const timer = useRef(0);
  const [shown, setShown] = useState(true);
  const stop = () => clearTimeout(timer.current);

  useEffect(() => {
    const look = () => {
      const seen = document.visibilityState === 'visible';
      if (!seen) stop();
      setShown(seen);
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  useEffect(() => {
    if (position === null || !shown) return;
    timer.current = window.setTimeout(() => {
      if (latest.current.live() === position && document.visibilityState === 'visible') latest.current.collect();
    }, TRICK_STAYS);
    return stop;
  }, [position, shown]);

  return stop;
}
