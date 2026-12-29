import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useBots } from '../../table/bots';
import Choice, { readChoice, useChoice } from '../../table/Choice';
import End from '../../table/End';
import Frame from '../../table/Frame';
import { withPeople, type WithPeople } from '../../table/people';
import Seats from '../../table/Seats';
import SquareBoard from '../../table/SquareBoard';
import { useGame } from '../../table/useGame';
import { chooseMove } from './bot';
import {
  checkers,
  endReason, isCheckersState,
  squareName,
  takeBack as takeBackCheckers,
  viewFor,
  type CheckersMove,
  type CheckersState,
  type CheckersView,
  type Side,
} from './engine';
import { piecesOf } from './pieces';
import { captured } from './rules';
import './table.css';

const { engine, isState, takeBack } = withPeople({ engine: checkers, isState: isCheckersState, takeBack: takeBackCheckers });
type State = WithPeople<CheckersState>;
const PLAYERS = ['checkers:players', ['bots', 'people'], 'bots'] as const;
const LEVEL = ['checkers:level', ['easy', 'normal', 'hard'], 'normal'] as const;
/** The person's colour against the bot. Dark starts, so with 'light' the bot does. */
const SIDE = ['checkers:side', ['dark', 'light'], 'dark'] as const;
const NAMES = { d: 'Dark', l: 'Coral' };

const isBot = (seat: number, s: State) => !s.people && seat > 0;
/** Milliseconds that a word about the last tap stays. */
const SAY_FOR = 4000;
const RESULTS = { won: 'You won!', lost: 'The bot won.', draw: "It's a draw." };

/** The piece that has been picked, and the landings chosen so far of a jump that can go several ways. */
interface Pick {
  from: number;
  steps: number[];
}

const sideOf = (s: State, seat: number): Side => (seat === s.dark ? 'd' : 'l');
const drawingOf = (side: Side, king = false) => `#checker-${side === 'd' ? 'night' : 'coral'}${king ? '-king' : ''}`;

/** For a game that is over. */
function headingOf(s: State): string {
  const [winner] = engine.outcome(s)!.winners;
  if (winner === undefined) return RESULTS.draw;
  return s.people ? `${NAMES[sideOf(s, winner)]} won!` : RESULTS[winner === 0 ? 'won' : 'lost'];
}

/** Why it ended, for a game that is over. */
function detailOf(s: State): string {
  switch (endReason(s)) {
    case 'captured':
      return 'Every piece was captured.';
    case 'blocked': {
      // The side to move is the one that lost.
      const who = s.people ? NAMES[s.toMove] : isBot(engine.turn(s), s) ? 'The bot' : 'You';
      return `${who} had no move left.`;
    }
    case 'repetition':
      return 'The same position came up three times.';
    default:
      return 'Eighty turns went by with no capture and no plain piece moved.';
  }
}

/** What the person can do in this position, with this much picked. */
function choices(s: State, pick: Pick | null) {
  const mine = engine.result(s) === 'playing' && !isBot(engine.turn(s), s);
  const legal = mine ? engine.legalMoves(s) : [];
  const movable = new Set(legal.map((m) => m.from));
  const at = pick ? (pick.steps.at(-1) ?? pick.from) : null;
  // Halfway through a jump the piece stands on its landing square.
  if (pick?.steps.length) {
    movable.delete(pick.from);
    movable.add(at!);
  }
  const matching = legal.filter((m) => m.from === pick?.from && pick.steps.every((to, i) => m.path[i] === to));
  const next = matching.map((m) => m.path[pick!.steps.length]!);
  // A square that only one of the jumps ends on can be taken at once.
  const ends = matching.map((m) => m.path.at(-1)!);
  const targets = new Set([...next, ...ends.filter((end) => ends.indexOf(end) === ends.lastIndexOf(end))]);
  return { legal, movable, at, matching, targets };
}

function describe(before: State, move: CheckersMove, after: State): string {
  const over = engine.result(after) !== 'playing';
  // How a game against the bot ended is said for it. One between people is not counted, so say it here.
  if (over && !after.people) return '';
  const who = before.people ? NAMES[before.toMove] : isBot(engine.turn(before), before) ? 'Bot' : 'You';
  const from = squareName(move.from);
  const to = move.path.at(-1)!;
  const taken = captured(move).length;
  const did = taken
    ? `captured ${taken} ${taken === 1 ? 'piece' : 'pieces'}, ${from} to ${squareName(to)}`
    : `moved ${from} to ${squareName(to)}`;
  const crowned = before.board[move.from] === before.toMove && after.board[to] !== before.toMove;
  const crown = crowned ? ` and ${who === 'You' ? 'were' : 'was'} crowned` : '';
  return `${who} ${did}${crown}.${over ? ` ${headingOf(after)}` : ''}`;
}

/** Made afresh each time the dialog opens. */
function Settings() {
  const [players, setPlayers] = useChoice(...PLAYERS);
  const [level, setLevel] = useChoice(...LEVEL);
  const [side, setSide] = useChoice(...SIDE);
  return (
    <>
      <Choice
        legend="Who plays"
        value={players}
        onChange={setPlayers}
        options={[
          { value: 'bots', label: 'Against the bot', note: '' },
          { value: 'people', label: 'Two people on this device', note: 'Take turns and pass the device over' },
        ]}
      />
      {players === 'bots' && (
        <>
          <Choice
            legend="The bot plays"
            value={level}
            onChange={setLevel}
            options={[
              { value: 'easy', label: 'Easy', note: 'Makes mistakes' },
              { value: 'normal', label: 'Normal', note: 'A fair match' },
              { value: 'hard', label: 'Hard', note: 'Thinks further ahead' },
            ]}
          />
          <p>This counts from the bot's next turn.</p>
          <Choice
            legend="You play"
            value={side}
            onChange={setSide}
            options={[
              { value: 'dark', label: 'Dark, and you start', note: '' },
              { value: 'light', label: 'Coral, and the bot starts', note: '' },
            ]}
          />
        </>
      )}
      <p>Who plays, and your colour, start with your next game.</p>
    </>
  );
}

export default function Table() {
  const wrap = useRef<HTMLDivElement>(null);
  // `picked` is the truth, for two taps that come before a drawing.
  const picked = useRef<Pick | null>(null);
  const [drawnPick, setDrawnPick] = useState<Pick | null>(null);
  const [word, setWord] = useState('');
  const timer = useRef(0);
  const focusBoard = useRef(false);

  const game = useGame<State, CheckersMove>({
    slug: 'checkers',
    engine,
    isState,
    takeBack,
    options: () => {
      const people = readChoice(...PLAYERS) === 'people';
      // `first` is the seat with the dark pieces.
      return { first: !people && readChoice(...SIDE) === 'light' ? 1 : 0, people };
    },
    started: (s) => s.moves.length > (s.people ? 0 : s.dark),
    describe,
    counts: (s) => !s.people,
    undoStop: (s) => !isBot(engine.turn(s), s),
    onChange: () => {
      pick(null);
      hush();
    },
  });
  const thinking = useBots<State, CheckersMove, CheckersView>({
    game,
    engine,
    isBot,
    viewFor,
    chooseMove,
    level: () => readChoice(...LEVEL),
    worker: () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' }),
  });
  const { state, result } = game;

  function pick(next: Pick | null) {
    picked.current = next;
    setDrawnPick(next);
  }

  function hush() {
    clearTimeout(timer.current);
    setWord('');
  }

  function tell(text: string) {
    hush();
    setWord(text);
    game.say(text);
    timer.current = window.setTimeout(() => setWord(''), SAY_FOR);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && picked.current && !document.querySelector('dialog[open]')) pick(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useLayoutEffect(() => {
    if (!focusBoard.current) return;
    focusBoard.current = false;
    wrap.current!.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')!.focus({ preventScroll: true });
  }, [state]);

  function tap(square: number) {
    const now = game.live();
    if (!now || engine.result(now) !== 'playing' || isBot(engine.turn(now), now)) return;
    const chosen = picked.current;
    const { legal, movable, at, matching, targets } = choices(now, chosen);
    hush();
    if (chosen && targets.has(square)) {
      const onward = matching.filter((m) => m.path[chosen.steps.length] === square);
      const move = onward.length ? onward.length === 1 && onward[0] : matching.find((m) => m.path.at(-1) === square);
      if (move) game.play(move);
      else pick({ from: chosen.from, steps: [...chosen.steps, square] });
    } else if (square === at) pick(null);
    else if (movable.has(square)) pick({ from: square, steps: [] });
    else if (now.board[square]!.toLowerCase() === now.toMove && !(chosen?.steps.length && square === chosen.from)) {
      const mustCapture = legal.some((m) => captured(m).length);
      const who = now.people ? `${NAMES[now.toMove]} has` : 'You have';
      tell(mustCapture ? `${who} to capture. The marked pieces can.` : "That piece can't move now.");
    }
  }

  const { movable, at, targets } = state ? choices(state, drawnPick) : { movable: new Set<number>(), at: null, targets: new Set<number>() };
  const men = useMemo(() => (state ? piecesOf(state) : []), [state]);
  const mine = state ? sideOf(state, 0) : 'd';
  const owner = (side: Side) =>
    state!.people ? NAMES[side].toLowerCase() : side === mine ? 'your' : "bot's";
  const pieces = men.map(({ id, square, king, side }) => ({
    id,
    square: square === drawnPick?.from ? at! : square,
    name: `${owner(side)} ${king ? 'king' : 'piece'}`,
    drawing: (
      <svg>
        <use href={drawingOf(side, king)} />
      </svg>
    ),
  }));

  return (
    <Frame title="Checkers" class="checkers" game={game} settings={<Settings />}>
      <div class="board" ref={wrap}>
        <div class="players">
          {state && (
            <Seats
              seats={[0, 1].map((seat) => ({
                name: (
                  <>
                    <svg class="man" aria-hidden="true">
                      <use href={drawingOf(sideOf(state, seat))} />
                    </svg>
                    {state.people ? NAMES[sideOf(state, seat)] : seat ? 'Bot' : 'You'}
                  </>
                ),
                line: `${men.filter((m) => m.side === sideOf(state, seat)).length} left`,
              }))}
              turn={result === 'playing' ? engine.turn(state) : null}
              thinking={thinking}
            />
          )}
        </div>

        <div class="stage">
          <SquareBoard
            label="Checkers board"
            // Two people share the screen, so it never turns for them.
            flipped={!!state && !state.people && state.dark === 1}
            pieces={pieces}
            selected={at}
            targets={targets}
            movable={movable}
            last={state?.moves.at(-1) ?? []}
            squareName={squareName}
            onSquare={tap}
            onDrop={(_, to) => tap(to)}
          />
          {state && result !== 'playing' && (
            <div class="over">
              <End
                result={state.people && result === 'lost' ? 'won' : result}
                heading={headingOf(state)}
                stats={game.stats}
                onAgain={() => {
                  focusBoard.current = true;
                  game.deal();
                }}
              >
                {detailOf(state)}
              </End>
            </div>
          )}
        </div>

        {/* Kept free, so that nothing moves when there is something to say. */}
        <p class="say" aria-hidden="true">
          {word}
        </p>
      </div>
    </Frame>
  );
}
