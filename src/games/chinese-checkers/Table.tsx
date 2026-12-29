import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useBots } from '../../table/bots';
import Choice, { readChoice, useChoice } from '../../table/Choice';
import End from '../../table/End';
import Frame from '../../table/Frame';
import { withPeople, type WithPeople } from '../../table/people';
import Seats from '../../table/Seats';
import { useGame, type Change } from '../../table/useGame';
import { chooseMove, viewFor, type ChineseCheckersView } from './bot';
import { COLOURS, pieceId } from './colours';
import { HOLES, POINTS, goalPoint, holeName, isGoalWon, startPoint, type Move, type Players } from './engine';
import { isRemembered, remembering, type Remembered } from './lastMove';
import StarBoard, { HOP, type Path, type StarPiece } from './StarBoard';
import './table.css';

const { engine, isState } = withPeople({ engine: remembering, isState: isRemembered });
type State = WithPeople<Remembered>;
const PLAYERS = ['chinese-checkers:players', ['bots', 'people'], 'bots'] as const;
const COUNT = ['chinese-checkers:count', [2, 3, 4, 6], 2] as const;
const LEVEL = ['chinese-checkers:level', ['easy', 'normal', 'hard'], 'normal'] as const;

const isBot = (seat: number, s: State) => !s.people && seat > 0;
/** Milliseconds that a word about the last tap, or a pass, stays. */
const SAY_FOR = 4000;
/** Long enough to read why, before a turn with no move passes. */
const PASS_AFTER = 1800;

const colourOf = (s: State, seat: number) => COLOURS[startPoint(s.players, seat)]!;
/** What a seat is called in a sentence. */
const nameOf = (s: State, seat: number) =>
  s.people ? colourOf(s, seat) : seat ? `Bot ${colourOf(s, seat)}` : 'You';
const home = (s: State, seat: number) =>
  s.pieces[seat]!.filter((h) => HOLES[h]!.point === goalPoint(s.players, seat)).length;
const mustPass = (s: State) => engine.legalMoves(s)[0]?.type === 'pass';

const list = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]!;

/** For a game that is over. */
function headingOf(s: State): string {
  const { winners } = engine.outcome(s)!;
  if (!s.people && winners.length === 1) {
    if (winners[0] === 0) return 'You won!';
    if (s.players === 2) return 'The bot won.';
  }
  const yours = s.people || winners.includes(0);
  return `${list(winners.map((seat) => nameOf(s, seat)))} won${yours ? '!' : '.'}`;
}

/** Why it ended, for a game that is over. */
function detailOf(s: State): string {
  const { winners } = engine.outcome(s)!;
  if (winners.some((seat) => home(s, seat) === 10)) return 'All ten pieces are home.';
  const filled = winners.some((seat) => {
    const goal = POINTS[goalPoint(s.players, seat)]!;
    const open = goal.filter((h) => !s.pieces.some((holes) => holes.includes(h))).length;
    return isGoalWon(s.players, s.turns, home(s, seat), open);
  });
  return filled
    ? 'Every hole in the goal is taken, so it counts.'
    : 'After 300 rounds, the closest to home wins.';
}

/** A single hole next to the first one is a step; anything else is hops. */
const isStep = ({ from, path }: Path) => path.length === 1 && (HOLES[from]!.neighbours as (number | null)[]).includes(path[0]!);

const passed = (s: State) => `${nameOf(s, s.turn)} had no move and passed.`;

function describe(before: State, move: Move, after: State): string {
  // How a counted game ended is said after this. One between people is not counted, so say it here.
  const ending = after.people && engine.result(after) !== 'playing' ? ` ${headingOf(after)}` : '';
  if (move.type === 'pass') return `${passed(before)}${ending}`;
  const to = holeName(move.path.at(-1)!);
  const did = isStep(move)
    ? `moved from ${holeName(move.from)} to ${to}`
    : `hopped from ${holeName(move.from)} to ${to}, ${move.path.length} ${move.path.length === 1 ? 'hop' : 'hops'}`;
  return `${nameOf(before, before.turn)} ${did}.${ending}`;
}

/** What the person can do in this position, with this piece picked. */
function choices(s: State, from: number | null) {
  const mine = engine.result(s) === 'playing' && !isBot(s.turn, s);
  const moves = mine ? engine.legalMoves(s).flatMap((m) => (m.type === 'move' ? [m] : [])) : [];
  return {
    movable: new Set(moves.map((m) => m.from)),
    moves: moves.filter((m) => m.from === from),
    targets: new Set(moves.filter((m) => m.from === from).map((m) => m.path.at(-1)!)),
  };
}

/** Made afresh each time the dialog opens. */
function Settings() {
  const [players, setPlayers] = useChoice(...PLAYERS);
  const [count, setCount] = useChoice<number>(...COUNT);
  const [level, setLevel] = useChoice(...LEVEL);
  return (
    <>
      <Choice
        legend="Who plays"
        value={players}
        onChange={setPlayers}
        options={[
          { value: 'bots', label: 'Against bots', note: '' },
          { value: 'people', label: 'People on this device', note: 'Take turns and pass the device round' },
        ]}
      />
      <Choice
        legend="Players"
        value={count}
        onChange={setCount}
        options={COUNT[1].map((n) => ({ value: n, label: `${n} players`, note: '' }))}
      />
      {players === 'bots' && (
        <>
          <Choice
            legend="The bots play"
            value={level}
            onChange={setLevel}
            options={[
              { value: 'easy', label: 'Easy', note: 'Makes mistakes' },
              { value: 'normal', label: 'Normal', note: 'A fair match' },
              { value: 'hard', label: 'Hard', note: 'Thinks further ahead' },
            ]}
          />
          <p>This counts from the bots' next turn.</p>
        </>
      )}
      <p>Who plays, and how many, start with your next game. You always start.</p>
    </>
  );
}

export default function Table() {
  const wrap = useRef<HTMLDivElement>(null);
  // `picked` is the truth, for two taps that come before a drawing.
  const picked = useRef<number | null>(null);
  const [drawnPick, setDrawnPick] = useState<number | null>(null);
  /** About the last tap, or else about a turn that passed. */
  const [word, setWord] = useState('');
  const [passWord, setPassWord] = useState('');
  const timer = useRef(0);
  const passTimer = useRef(0);
  const focusBoard = useRef(false);
  const moved = useRef<{ path: Path | null } | null>(null);

  const game = useGame<State, Move>({
    slug: 'chinese-checkers',
    engine,
    isState,
    options: () => ({
      players: readChoice(...COUNT) as Players,
      first: 0,
      people: readChoice(...PLAYERS) === 'people',
    }),
    started: (s) => s.turns > (s.people ? 0 : (s.players - s.first) % s.players),
    describe,
    counts: (s) => !s.people,
    // Not a turn that can only pass, which would pass again at once.
    undoStop: (s) => !isBot(s.turn, s) && !mustPass(s),
    onChange,
  });
  const thinking = useBots<State, Move, ChineseCheckersView>({
    game,
    engine,
    isBot,
    viewFor,
    chooseMove,
    level: () => readChoice(...LEVEL),
    // The piece that has just moved gets there first.
    pause: (s) => 700 + HOP * (s.last?.path.length ?? 0),
    worker: () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' }),
  });
  const { state, result } = game;

  function pick(next: number | null) {
    picked.current = next;
    setDrawnPick(next);
  }

  function hush() {
    clearTimeout(timer.current);
    setWord('');
  }

  function showPass(text: string) {
    clearTimeout(passTimer.current);
    setPassWord(text);
    if (text) passTimer.current = window.setTimeout(() => setPassWord(''), SAY_FOR);
  }

  function onChange({ kind, before, after }: Change<State>) {
    pick(null);
    hush();
    moved.current = kind === 'load' || kind === 'deal' ? null : { path: kind === 'move' ? (after.last ?? null) : null };
    // Word of a pass outlasts the moves that follow it.
    if (kind !== 'move') showPass('');
    else if (before && after.last === null) showPass(passed(before));
  }

  function tell(text: string) {
    hush();
    setWord(text);
    game.say(text);
    timer.current = window.setTimeout(() => setWord(''), SAY_FOR);
  }

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(passTimer.current);
    },
    [],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && picked.current !== null && !document.querySelector('dialog[open]')) pick(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // A person with no move passes by itself. A bot's pass is its own move.
  useEffect(() => {
    if (!state || result !== 'playing' || isBot(state.turn, state) || !mustPass(state)) return;
    showPass(state.people ? `${colourOf(state, state.turn)} has no move. The turn passes.` : 'You have no move. Your turn passes.');
    const wait = setTimeout(() => game.live() === state && game.play({ type: 'pass' }), PASS_AFTER);
    return () => clearTimeout(wait);
  }, [state]);

  useLayoutEffect(() => {
    if (!focusBoard.current) return;
    focusBoard.current = false;
    wrap.current!.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')!.focus({ preventScroll: true });
  }, [state]);

  // Below the board the end can hang off a phone: scroll just enough, which keeps the star in view.
  useEffect(() => {
    if (result !== 'playing') wrap.current!.querySelector('.over')!.scrollIntoView({ block: 'nearest' });
  }, [result]);

  function tap(hole: number) {
    const now = game.live();
    if (!now || engine.result(now) !== 'playing' || isBot(now.turn, now)) return;
    const from = picked.current;
    const { movable, moves } = choices(now, from);
    hush();
    const move = moves.find((m) => m.path.at(-1) === hole);
    if (move) game.play(move);
    else if (hole === from) pick(null);
    else if (movable.has(hole)) pick(hole);
    else if (!mustPass(now) && now.pieces[now.turn]!.includes(hole)) tell("That piece can't move now.");
  }

  const pieces = useMemo(
    (): StarPiece[] =>
      state?.pieces.flatMap((holes, seat) =>
        holes.map((hole, i) => ({
          id: `${seat}-${i}`,
          hole,
          colour: startPoint(state.players, seat),
          name: `${!state.people && !seat ? 'your ' : ''}${colourOf(state, seat).toLowerCase()} piece`,
        })),
      ) ?? [],
    [state],
  );
  const { movable, targets } = state
    ? choices(state, drawnPick)
    : { movable: new Set<number>(), targets: new Set<number>() };
  // Whose goal to name: yours against bots, or that of the person to move.
  const seeking = state ? (state.people ? state.turn : 0) : 0;
  const goal = state ? goalPoint(state.players, seeking) : null;
  const goalName = state?.people ? `${colourOf(state, seeking)} goal` : 'your goal';

  return (
    <Frame title="Chinese Checkers" class="chinese-checkers" game={game} settings={<Settings />}>
      <div class="board" ref={wrap}>
        <div class="players" data-many={(state && state.players > 3) || undefined}>
          {state && (
            <Seats
              seats={state.pieces.map((_, seat) => ({
                name: (
                  <>
                    <svg class="man" aria-hidden="true">
                      <use href={pieceId(startPoint(state.players, seat))} />
                    </svg>
                    {nameOf(state, seat)}
                    {!state.people && !seat && <span class="visually-hidden">, {colourOf(state, seat)}</span>}
                  </>
                ),
                line: (
                  <>
                    {home(state, seat)}
                    <span class="of"> of 10</span> home
                  </>
                ),
              }))}
              turn={result === 'playing' ? state.turn : null}
              thinking={thinking}
            />
          )}
        </div>

        <div class="stage">
          <StarBoard
            pieces={pieces}
            selected={drawnPick}
            targets={targets}
            movable={movable}
            trail={state?.last ?? null}
            note={(hole) => (HOLES[hole]!.point === goal ? goalName : null)}
            moved={moved.current}
            onHole={tap}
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
          {word || passWord}
        </p>
      </div>
    </Frame>
  );
}
