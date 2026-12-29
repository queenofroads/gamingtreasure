import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useBots } from '../../table/bots';
import CardBackChoice, { showCardBack } from '../../table/cardBack';
import Choice, { readChoice, useChoice } from '../../table/Choice';
import End from '../../table/End';
import Frame from '../../table/Frame';
import TrickTable, { spokenCard, useTrickTimer } from '../../table/TrickTable';
import { useGame, type Change } from '../../table/useGame';
import type { DeckCard, Suit } from '../cards';
import { chooseMove } from './bot';
import {
  cardPoints,
  hearts,
  isHeartsState,
  legalCards,
  PASS,
  passDirection,
  passOffset,
  viewFor,
  type HeartsMove,
  type HeartsState,
  type HeartsView,
  type PassDirection,
} from './engine';
import './table.css';

const NAMES = ['You', 'Pearl', 'Finn', 'Marlow'];
const SUIT_NAMES: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const SEATS = 4;
const TOO_MANY = 'Three is enough. Put one back first.';
/** The setting for how well the bots play. */
const LEVEL = ['hearts:level', ['easy', 'normal', 'hard'], 'normal'] as const;

const isBot = (seat: number) => seat > 0;
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const trickPoints = (trick: HeartsState['trick']) => trick.reduce((sum, p) => sum + cardPoints(p.card), 0);
const receiver = (hand: number) => `${passDirection(hand)} to ${NAMES[passOffset(hand)]}`;
const giver = (hand: number) => NAMES[(SEATS - passOffset(hand)) % SEATS]!;
const list = (words: string[]) => [words.slice(0, -1).join(', '), words.at(-1)].filter(Boolean).join(' and ');

/** The person has a card to choose. */
const myPlay = (s: HeartsState) => s.phase === 'playing' && s.trick.length < SEATS && hearts.turn(s) === 0;
const myPass = (s: HeartsState) => s.phase === 'passing' && hearts.turn(s) === 0;
/** "Seat 0's turn" also stands for a finished trick and hand, where there is nothing to choose. */
const undoStop = (s: HeartsState) => hearts.turn(s) === 0 && s.trick.length < SEATS && s.phase !== 'finished';
const started = (s: HeartsState) => s.hand > 0 || s.passed[0] !== null;

/** Why the card cannot be played, for one that legalCards leaves out. */
function refusal(s: HeartsState, card: DeckCard): string {
  const led = s.trick[0]?.card.suit;
  if (!led) return s.tricks.length ? "Hearts can't be led yet." : 'The two of clubs starts the hand.';
  if (card.suit !== led && s.hands[0]!.some((c) => c.suit === led)) return `You have to follow ${SUIT_NAMES[led]}.`;
  return 'No points on the first trick.';
}

function describe(before: HeartsState, move: HeartsMove, after: HeartsState): string {
  const seat = hearts.turn(before);
  const yours = myPlay(after) && !myPlay(before) ? ' Your turn.' : '';
  if (move.type === 'pass') {
    if (after.phase === 'passing') return seat === 0 ? 'Waiting for the others to pass.' : '';
    const got = viewFor(after, 0).received!.map((c) => `the ${spokenCard(c)}`);
    return `You passed three cards ${receiver(after.hand)}. You got ${list(got)}.${yours}`;
  }
  if (move.type === 'play') {
    return `${NAMES[seat]} played the ${spokenCard(after.trick.at(-1)!.card)}.${yours}`;
  }
  if (move.type === 'collect') {
    const view = viewFor(before, 0);
    const winner = view.winner!;
    const points = trickPoints(before.trick);
    const took = `${NAMES[winner]} ${winner ? 'takes' : 'take'} the trick${points ? `, ${count(points, 'point')}` : ''}.`;
    if (after.phase !== 'finished') return `${took}${yours}`;
    const { moon, scores } = viewFor(after, 0);
    const shot = moon === null ? '' : ` ${moonLine(moon)}`;
    return `${took} The hand is over.${shot} Totals: ${totalsLine(scores)}.`;
  }
  if (!passOffset(after.hand)) return `A new hand. No passing this time.${yours}`;
  return `A new hand. Pick three cards to pass ${receiver(after.hand)}.`;
}

const moonLine = (seat: number) => `${NAMES[seat]} shot the moon! 26 points for everyone else.`;
/** A line never breaks between a name and its total. */
const totalsLine = (scores: number[]) => scores.map((n, seat) => `${NAMES[seat]}\u00a0${n}`).join(', ');

export default function Table() {
  useLayoutEffect(showCardBack, []);
  /** The truth about the picked cards between two drawings. */
  const chosen = useRef<readonly string[]>([]);
  const [picked, setPicked] = useState<readonly string[]>([]);
  /** Why the last tap did nothing. */
  const [hint, setHint] = useState<string | null>(null);
  const dealing = useRef(0);
  const stopTimer = useRef(() => {});

  const game = useGame<HeartsState, HeartsMove>({
    slug: 'hearts',
    engine: hearts,
    isState: isHeartsState,
    cards: true,
    options: () => null,
    started,
    describe,
    undoStop,
    onChange,
  });
  const { state } = game;

  const thinking = useBots<HeartsState, HeartsMove, HeartsView>({
    game,
    engine: hearts,
    isBot,
    viewFor,
    chooseMove,
    level: () => readChoice(...LEVEL),
    worker: () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' }),
  });

  const full = state && state.phase === 'playing' && state.trick.length === SEATS ? state : null;
  stopTimer.current = useTrickTimer(full, game.live, collect);

  function onChange({ kind, before, after }: Change<HeartsState>) {
    chosen.current = [];
    setPicked([]);
    setHint(null);
    if (kind === 'undo' || kind === 'deal') stopTimer.current();
    if (kind === 'deal' || (kind === 'move' && after.hand !== before!.hand)) dealing.current++;
  }

  function collect() {
    const now = game.live();
    if (now && now.phase === 'playing' && now.trick.length === SEATS) game.play({ type: 'collect' });
  }

  function choose(cards: readonly string[]) {
    chosen.current = cards;
    setPicked(cards);
  }

  function refuse(why: string) {
    setHint(why);
    game.say(why);
  }

  function tapCard(card: DeckCard) {
    const now = game.live();
    // Two taps can come before a drawing, so the turn and the card are asked of the game.
    if (!now || !now.hands[0]!.some((c) => c.id === card.id)) return;
    if (myPass(now)) {
      setHint(null);
      if (chosen.current.includes(card.id)) choose(chosen.current.filter((id) => id !== card.id));
      else if (chosen.current.length < PASS) choose([...chosen.current, card.id]);
      else refuse(TOO_MANY);
    } else if (myPlay(now)) {
      if (legalCards(now.hands[0]!, now.trick, now.tricks).some((c) => c.id === card.id)) {
        game.play({ type: 'play', card: card.id });
      } else refuse(refusal(now, card));
    }
  }

  function pass() {
    const now = game.live();
    if (now && myPass(now) && chosen.current.length === PASS) game.play({ type: 'pass', cards: [...chosen.current] });
  }

  function nextHand() {
    const now = game.live();
    if (now?.phase === 'finished') game.play({ type: 'nextHand' });
  }

  const view = state && viewFor(state, 0);
  const over = game.result !== 'playing';
  const finished = view?.phase === 'finished';
  const playable = new Set(state && myPlay(state) ? legalCards(state.hands[0]!, state.trick, state.tricks).map((c) => c.id) : []);
  const firstTrick = view?.phase === 'playing' && !view.tricks.length;
  // What this hand has brought each seat so far. Once it is over, only the totals stand.
  const gained = finished ? [0, 0, 0, 0] : view?.taken;

  return (
    <Frame title="Hearts" class="hearts" game={game} settings={<Settings />}>
      <TrickTable
        seats={NAMES.map((name, seat) => ({
          name,
          held: view?.counts[seat] ?? 0,
          line: view && <Score total={view.scores[seat]!} hand={gained![seat]!} />,
        }))}
        turn={!view || over || finished || view.winner !== null ? null : view.turn}
        thinking={thinking}
        trick={view?.trick ?? []}
        winner={view?.winner ?? null}
        hand={view?.hand ?? []}
        playable={playable}
        picked={new Set(picked)}
        marked={new Set(firstTrick ? view.received?.map((c) => c.id) : [])}
        dealing={dealing.current}
        onCard={tapCard}
        onTrick={collect}
        middle={view?.phase === 'passing' && <PassArrow direction={view.direction} />}
        panel={view && <Panel view={view} picked={picked.length} hint={hint} onPass={pass} onGoOn={collect} />}
      >
        {view && over ? (
          <End
            result={game.result as 'won' | 'lost'}
            heading={
              view.winners![0] === 0
                ? 'You won with the fewest points!'
                : `${NAMES[view.winners![0]!]} won with the fewest points.`
            }
            stats={game.stats}
            onAgain={game.deal}
          >
            {view.moon !== null && <span class="moon">{moonLine(view.moon)}</span>}
            <span class="totals">{totalsLine(view.scores)}.</span>
          </End>
        ) : (
          finished && <Scores view={view} onNext={nextHand} />
        )}
      </TrickTable>
    </Frame>
  );
}

function Settings() {
  const [level, setLevel] = useChoice(...LEVEL);
  return (
    <>
      <Choice
        legend="The bots play"
        options={[
          { value: 'easy', label: 'Easy', note: 'Make mistakes' },
          { value: 'normal', label: 'Normal', note: 'A fair match' },
          { value: 'hard', label: 'Hard', note: 'Think further ahead' },
        ]}
        value={level}
        onChange={setLevel}
      />
      <p>This counts from the bots' next turn.</p>
      <CardBackChoice />
    </>
  );
}

/** The total, and under or beside it what this hand has brought. Both keep their places. */
const Score = ({ total, hand }: { total: number; hand: number }) => (
  <>
    <span class="total">{count(total, 'point')}</span>
    <span class="gain">{hand > 0 && `+${hand} this hand`}</span>
  </>
);

const TURNS = { left: -90, across: 0, right: 90, none: 0 };

/** An arrow toward the seat that gets the cards. The words below say the same. */
const PassArrow = ({ direction }: { direction: PassDirection }) => (
  <svg class="pass-arrow" viewBox="0 0 48 48" aria-hidden="true">
    <path transform={`rotate(${TURNS[direction]} 24 24)`} data-tip="24 3" d="M24 3L43 24H32V45H16V24H5Z" />
  </svg>
);

interface PanelProps {
  view: HeartsView;
  picked: number;
  hint: string | null;
  onPass: () => void;
  onGoOn: () => void;
}

function Panel({ view, picked, hint, onPass, onGoOn }: PanelProps) {
  if (view.phase === 'passing') {
    if (view.hasPassed[0]) return <p>Waiting for the others to pass.</p>;
    return (
      <>
        <p>{hint ?? `Pick three cards to pass ${receiver(view.handNumber)}.`}</p>
        <button type="button" class="button gold" disabled={picked !== PASS} onClick={onPass}>
          Pass 3 cards
        </button>
      </>
    );
  }
  if (view.winner !== null) {
    const points = trickPoints(view.trick);
    return (
      <>
        <p>
          {view.winner ? `${NAMES[view.winner]} takes it` : 'You take it'}
          {points ? `, ${count(points, 'point')}` : ''}.
        </p>
        <button type="button" class="button gold" onClick={onGoOn}>
          Go on
        </button>
      </>
    );
  }
  return (
    <>
      <p>{hint ?? (view.turn === 0 ? 'Your turn.' : `${NAMES[view.turn]}'s turn.`)}</p>
      {!view.tricks.length && (
        <p>
          <small>
            {view.received ? `${giver(view.handNumber)} gave you the marked cards.` : 'No passing this time.'}
          </small>
        </p>
      )}
    </>
  );
}

/** Between two hands: what each has scored, hand by hand. */
function Scores({ view, onNext }: { view: HeartsView; onNext: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  // The newest hand is at the foot.
  useLayoutEffect(() => {
    scroller.current!.scrollTop = scroller.current!.scrollHeight;
  }, []);
  return (
    <div class="sheet">
      <h2 data-focus tabIndex={-1}>
        Hand {view.history.length} is over
      </h2>
      {view.moon !== null && <p class="moon">{moonLine(view.moon)}</p>}
      <div ref={scroller} class="scroller" role="region" aria-label="Scores" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Hand</th>
              {NAMES.map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.history.map((row, i) => (
              <tr key={i} data-newest={i === view.history.length - 1 || undefined}>
                <th scope="row">{i + 1}</th>
                {row.map((points, seat) => (
                  <td key={seat}>{points}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {view.scores.map((points, seat) => (
                <td key={seat}>{points}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <button type="button" class="button gold" onClick={onNext}>
        Next hand
      </button>
    </div>
  );
}
