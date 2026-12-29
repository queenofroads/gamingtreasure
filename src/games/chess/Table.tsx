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
  chess,
  endReason,
  inCheck,
  isChessState,
  movesFrom,
  squareName,
  takeBack as takeBackChess,
  toPosition,
  viewFor,
  type ChessMove,
  type ChessState,
  type ChessView,
  type Promotion,
  type Side,
} from './engine';
import { KINDS, piecesOf, takenOf, type Kind, type Piece } from './pieces';
import { fromOf } from './position';
import './table.css';

const { engine, isState, takeBack } = withPeople({ engine: chess, isState: isChessState, takeBack: takeBackChess });
type State = WithPeople<ChessState>;
const PLAYERS = ['chess:players', ['bots', 'people'], 'bots'] as const;
const LEVEL = ['chess:level', ['easy', 'normal', 'hard'], 'normal'] as const;
/** The person's colour against the bot. White starts, so with 'black' the bot does. */
const SIDE = ['chess:side', ['white', 'black'], 'white'] as const;
const NAMES = { w: 'White', b: 'Black' };
/** From the least worth to the most, the order in which taken pieces stand. */
const BY_VALUE: readonly Kind[] = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
const PROMOTIONS: readonly [Promotion, Kind, string][] = [
  ['q', 'queen', 'Queen'],
  ['r', 'rook', 'Rook'],
  ['b', 'bishop', 'Bishop'],
  ['n', 'knight', 'Knight'],
];

const isBot = (seat: number, s: State) => !s.people && seat > 0;
/** Milliseconds that a word about the last tap stays. */
const SAY_FOR = 4000;
const RESULTS = { won: 'You won!', lost: 'The bot won.', draw: "It's a draw." };

/** The piece that has been picked, and for a pawn on its way to the last row, where to. */
interface Pick {
  from: number;
  promote?: number;
}

const sideOf = (s: State, seat: number): Side => (seat === s.white ? 'w' : 'b');
const drawingOf = (side: Side, kind: Kind) => `#chess-${side === 'w' ? 'white' : 'black'}-${kind}`;
const Drawing = ({ side, kind }: { side: Side; kind: Kind }) => (
  <svg aria-hidden="true">
    <use href={drawingOf(side, kind)} />
  </svg>
);

/** For a game that is over. */
function headingOf(s: State): string {
  const [winner] = engine.outcome(s)!.winners;
  if (winner === undefined) return RESULTS.draw;
  return s.people ? `${NAMES[sideOf(s, winner)]} won!` : RESULTS[winner === 0 ? 'won' : 'lost'];
}

/** Why it ended, for a game that is over. */
function detailOf(s: State): string {
  switch (endReason(s)) {
    case 'checkmate':
      return 'Checkmate.';
    case 'stalemate': {
      // The side to move is the one that has no move.
      const who = s.people ? NAMES[s.toMove] : isBot(engine.turn(s), s) ? 'The bot' : 'You';
      return `Stalemate: ${who} had no move, but ${who === 'You' ? 'were' : 'was'} not in check.`;
    }
    case 'repetition':
      return 'The same position came up three times.';
    case 'fifty-moves':
      return 'Fifty moves each went by with no capture and no pawn moved.';
    default:
      return 'Neither side has enough pieces left to checkmate.';
  }
}

/** What the person can do in this position, with this much picked. */
function choices(s: State, pick: Pick | null) {
  const mine = engine.result(s) === 'playing' && !isBot(engine.turn(s), s);
  // While a pawn waits to be promoted, only that choice is open.
  const open = mine && pick?.promote === undefined;
  const movable = new Set(open ? engine.legalMoves(s).map((m) => m.from) : []);
  const targets = new Set(open && pick ? movesFrom(s, pick.from).map((m) => m.to) : []);
  return { movable, targets };
}

/** Why a piece of the side to move has no move to make. */
function whyStuck(s: State, square: number): string {
  if (inCheck(s)) {
    return `${s.people ? `${NAMES[s.toMove]} is` : "You're"} in check. The marked pieces can help.`;
  }
  // By the way it goes it could move, so every such move would leave the king open.
  if (toPosition(s).moves().some((move) => fromOf(move) === square)) {
    return `That would leave ${s.people ? `${NAMES[s.toMove]}'s` : 'your'} king in check.`;
  }
  return "That piece can't move now.";
}

function describe(before: State, move: ChessMove, after: State): string {
  const bot = isBot(engine.turn(before), before);
  const who = before.people ? NAMES[before.toMove] : bot ? 'Bot' : 'You';
  const kind = KINDS[before.board[move.from]!.toLowerCase()]!;
  let did: string;
  if (kind === 'king' && Math.abs(move.to - move.from) === 2) {
    did = `castled on the ${move.to > move.from ? "king's" : "queen's"} side`;
  } else {
    // A pawn that changes column onto an empty square takes the pawn it passes.
    const passed = kind === 'pawn' && move.from % 8 !== move.to % 8 && before.board[move.to] === '.';
    const at = passed ? (move.from & 56) + (move.to % 8) : move.to;
    const victim = before.board[at]!;
    if (victim === '.') did = `moved the ${kind} from ${squareName(move.from)} to ${squareName(move.to)}`;
    else {
      const owner = before.people ? `${NAMES[before.toMove === 'w' ? 'b' : 'w']}'s` : bot ? 'your' : "the bot's";
      did = `took ${owner} ${KINDS[victim.toLowerCase()]} on ${squareName(at)} with the ${kind}`;
    }
  }
  const became = move.promotion ? ` and became a ${KINDS[move.promotion]}` : '';
  const check = engine.result(after) === 'playing' && inCheck(after) ? ' Check.' : '';
  // How a counted game ended is said after this. One between people is not counted, so say it here.
  const ending = after.people && engine.result(after) !== 'playing' ? ` ${headingOf(after)}` : '';
  return `${who} ${did}${became}.${check}${ending}`;
}

/** The pieces one side has taken, standing small on its player's line, the least worth first. */
function Taken({ pieces }: { pieces: readonly Piece[] }) {
  const sorted = [...pieces].sort((a, b) => BY_VALUE.indexOf(a.kind) - BY_VALUE.indexOf(b.kind));
  const counts = BY_VALUE.flatMap((kind) => {
    const n = sorted.filter((piece) => piece.kind === kind).length;
    return n ? [`${n} ${kind}${n === 1 ? '' : 's'}`] : [];
  });
  return (
    <span class="taken">
      {sorted.map(({ id, side, kind }, i) => (
        // `ends` marks the last of its kind with another kind to follow.
        <span key={id} class={sorted[i + 1] && sorted[i + 1]!.kind !== kind ? 'ends' : undefined} aria-hidden="true">
          <Drawing side={side} kind={kind} />
        </span>
      ))}
      {counts.length > 0 && <span class="visually-hidden">took {counts.join(', ')}</span>}
    </span>
  );
}

/**
 * The four pieces a pawn can become, on the board beside its new square: below it in the upper half
 * of the screen, above it in the lower. `place` is where that square is on screen.
 */
function Promote({ side, place, onChoose }: { side: Side; place: number; onChoose: (p: Promotion) => void }) {
  const group = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => group.current!.querySelector('button')!.focus({ preventScroll: true }), []);
  function key(event: KeyboardEvent) {
    const buttons = [...group.current!.querySelectorAll('button')];
    const now = buttons.indexOf(event.target as HTMLButtonElement);
    const to =
      event.key === 'ArrowRight' || event.key === 'ArrowDown' ? now + 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? now + 3
      : event.key === 'Home' ? 0
      : event.key === 'End' ? 3
      : null;
    if (to === null) return;
    event.preventDefault();
    buttons[to % 4]!.focus({ preventScroll: true });
  }
  return (
    <div
      ref={group}
      class="promote"
      role="group"
      aria-label="Promote the pawn"
      data-below={place < 32 || undefined}
      style={{ '--column': place % 8, '--row': place >> 3 }}
      onKeyDown={key}
    >
      {PROMOTIONS.map(([letter, kind, name]) => (
        <button key={letter} type="button" onClick={() => onChoose(letter)}>
          <Drawing side={side} kind={kind} />
          {name}
        </button>
      ))}
    </div>
  );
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
              { value: 'white', label: 'White, and you start', note: '' },
              { value: 'black', label: 'Black, and the bot starts', note: '' },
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
  /** A square to give the focus to once the board is drawn again, or 'board' for its Tab stop. */
  const focusNext = useRef<number | 'board' | null>(null);

  const game = useGame<State, ChessMove>({
    slug: 'chess',
    engine,
    isState,
    takeBack,
    options: () => {
      const people = readChoice(...PLAYERS) === 'people';
      // `first` is the seat with the white pieces.
      return { first: !people && readChoice(...SIDE) === 'black' ? 1 : 0, people };
    },
    started: (s) => s.moves.length > (s.people ? 0 : s.white),
    describe,
    counts: (s) => !s.people,
    undoStop: (s) => !isBot(engine.turn(s), s),
    onChange: () => {
      pick(null);
      hush();
    },
  });
  const thinking = useBots<State, ChessMove, ChessView>({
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

  /** The pawn goes back, with nothing played. */
  function takeBackPawn() {
    focusNext.current = picked.current!.from;
    pick(null);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !picked.current || document.querySelector('dialog[open]')) return;
      if (picked.current.promote === undefined) pick(null);
      else takeBackPawn();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useLayoutEffect(() => {
    const to = focusNext.current;
    if (to === null) return;
    focusNext.current = null;
    const cell = to === 'board' ? '[role="gridcell"][tabindex="0"]' : `[data-square="${to}"]`;
    wrap.current!.querySelector<HTMLElement>(cell)!.focus({ preventScroll: true });
  }, [state, drawnPick]);

  function tap(square: number) {
    const now = game.live();
    if (!now || engine.result(now) !== 'playing' || isBot(engine.turn(now), now)) return;
    const chosen = picked.current;
    if (chosen?.promote !== undefined) {
      // A second tap on the pawn leaves the choice open.
      if (square !== chosen.promote) takeBackPawn();
      return;
    }
    const { movable, targets } = choices(now, chosen);
    hush();
    if (chosen && targets.has(square)) {
      const moves = movesFrom(now, chosen.from).filter((m) => m.to === square);
      if (moves[0]!.promotion) pick({ from: chosen.from, promote: square });
      else game.play(moves[0]!);
    } else if (square === chosen?.from) pick(null);
    else if (movable.has(square)) pick({ from: square });
    else {
      const piece = now.board[square]!;
      const own = piece !== '.' && (piece === piece.toUpperCase()) === (now.toMove === 'w');
      if (own) tell(whyStuck(now, square));
    }
  }

  function promote(promotion: Promotion) {
    const chosen = picked.current;
    if (chosen?.promote === undefined) return;
    focusNext.current = chosen.promote;
    game.play({ from: chosen.from, to: chosen.promote, promotion });
  }

  const promoting = drawnPick?.promote;
  const { movable, targets } = state
    ? choices(state, drawnPick)
    : { movable: new Set<number>(), targets: new Set<number>() };
  const [men, taken] = useMemo(() => (state ? [piecesOf(state), takenOf(state)] : [[], []]), [state]);
  // Two people share the screen, so it never turns for them.
  const flipped = !!state && !state.people && state.white === 1;
  // A pawn waiting to be promoted stands on its new square, in place of any piece there.
  const pieces = men
    .filter((piece) => promoting === undefined || piece.square !== promoting)
    .map(({ id, square, kind, side }) => ({
      id,
      square: promoting !== undefined && square === drawnPick!.from ? promoting : square,
      name: `${NAMES[side].toLowerCase()} ${kind}`,
      drawing: <Drawing side={side} kind={kind} />,
    }));
  const last = state?.moves.at(-1);
  const lastSquares = last
    ? [last.slice(0, 2), last.slice(2, 4)].map((name) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!))
    : [];
  const king = state && inCheck(state) ? state.board.indexOf(state.toMove === 'w' ? 'K' : 'k') : null;

  return (
    <Frame title="Chess" class="chess" game={game} settings={<Settings />}>
      <div class="board" ref={wrap}>
        <div class="players">
          {state && (
            <Seats
              seats={[0, 1].map((seat) => ({
                name: (
                  <>
                    <Drawing side={sideOf(state, seat)} kind="king" />
                    {state.people ? NAMES[sideOf(state, seat)] : seat ? 'Bot' : 'You'}
                  </>
                ),
                line: <Taken pieces={taken.filter((piece) => piece.side !== sideOf(state, seat))} />,
              }))}
              turn={result === 'playing' ? engine.turn(state) : null}
              thinking={thinking}
            />
          )}
        </div>

        <div class="stage">
          <SquareBoard
            label="Chess board"
            flipped={flipped}
            pieces={pieces}
            selected={promoting === undefined ? (drawnPick?.from ?? null) : null}
            targets={targets}
            movable={movable}
            last={lastSquares}
            alert={king}
            squareName={squareName}
            onSquare={tap}
            onDrop={(_, to) => tap(to)}
          >
            {state && promoting !== undefined && (
              <Promote side={state.toMove} place={flipped ? 63 - promoting : promoting} onChoose={promote} />
            )}
          </SquareBoard>
          {state && result !== 'playing' && (
            <div class="over">
              <End
                result={state.people && result === 'lost' ? 'won' : result}
                heading={headingOf(state)}
                stats={game.stats}
                onAgain={() => {
                  focusNext.current = 'board';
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
