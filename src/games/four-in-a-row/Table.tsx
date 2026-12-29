import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useBots } from '../../table/bots';
import Choice, { readChoice, useChoice } from '../../table/Choice';
import End from '../../table/End';
import Frame from '../../table/Frame';
import { withPeople, type WithPeople } from '../../table/people';
import Seats from '../../table/Seats';
import { useGame } from '../../table/useGame';
import { chooseMove } from './bot';
import {
  COLUMNS,
  LINES,
  ROWS,
  columnName,
  fourInARow,
  isFourInARowState,
  landingCell,
  lastCell,
  takeBack as takeBackFour,
  viewFor,
  winningCells,
  type FourMove,
  type FourState,
  type FourView,
  type Seat,
} from './engine';
import './table.css';

const { engine, isState, takeBack } = withPeople({
  engine: fourInARow,
  isState: isFourInARowState,
  takeBack: takeBackFour,
});
type State = WithPeople<FourState>;
const PLAYERS = ['four-in-a-row:players', ['bots', 'people'], 'bots'] as const;
const LEVEL = ['four-in-a-row:level', ['easy', 'normal', 'hard'], 'normal'] as const;
/** The person's colour against the bot. Gold starts, so with 'coral' the bot does. */
const SIDE = ['four-in-a-row:side', ['gold', 'coral'], 'gold'] as const;

type Colour = 'gold' | 'coral';
const NAMES: Record<Colour, string> = { gold: 'Gold', coral: 'Coral' };
const EACH = (COLUMNS * ROWS) / 2;
const ACROSS = Array.from({ length: COLUMNS }, (_, column) => column);
/** The rows from the top, as the engine numbers its cells. */
const DOWN = Array.from({ length: ROWS }, (_, row) => row);

const isBot = (seat: number, s: State) => !s.people && seat > 0;
/** Milliseconds that a word about the last tap stays. */
const SAY_FOR = 4000;
const RESULTS = { won: 'You won!', lost: 'The bot won.', draw: "It's a draw." };

/** Whoever opens plays gold. */
const colourOf = (s: State, seat: number): Colour => (seat === s.first ? 'gold' : 'coral');

/** A square the size of one hole, placed by its cell. */
const at = (cell: number) => ({ '--column': cell % COLUMNS, '--row': Math.floor(cell / COLUMNS) });

const Drawing = ({ colour }: { colour: Colour }) => (
  <svg aria-hidden="true">
    <use href={`#four-${colour}`} />
  </svg>
);

/** For a game that is over. */
function headingOf(s: State): string {
  const [winner] = engine.outcome(s)!.winners;
  if (winner === undefined) return RESULTS.draw;
  return s.people ? `${NAMES[colourOf(s, winner)]} won!` : RESULTS[winner === 0 ? 'won' : 'lost'];
}

function describe(before: State, move: FourMove, after: State): string {
  const seat = engine.turn(before);
  const who = before.people ? NAMES[colourOf(before, seat)] : isBot(seat, before) ? 'Bot' : 'You';
  // How a counted game ended is said after this. One between people is not counted, so say it here.
  const ending = after.people && engine.result(after) !== 'playing' ? ` ${headingOf(after)}` : '';
  return `${who} dropped a disc in ${columnName(move.column)}.${ending}`;
}

/** What a column holds, for its button's name. */
function columnLabel(s: State | null, column: number): string {
  const owners = DOWN.map((row) => s?.board[row * COLUMNS + column] ?? null).filter((owner): owner is Seat => owner !== null);
  const holds =
    owners.length === 0 ? 'empty'
    : owners.length === ROWS ? 'full'
    : `${owners.length} ${owners.length === 1 ? 'disc' : 'discs'}, top is ${colourOf(s!, owners[0]!)}`;
  return `Column ${column + 1}, ${holds}`;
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
              { value: 'gold', label: 'Gold, and you start', note: '' },
              { value: 'coral', label: 'Coral, and the bot starts', note: '' },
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
  const [word, setWord] = useState('');
  const timer = useRef(0);
  const focusBoard = useRef(false);
  /** The one column in the Tab order. */
  const [stop, setStop] = useState(3);
  /** The column under the pointer or the keyboard, over which a disc hangs. */
  const [aim, setAim] = useState<number | null>(null);
  /** The cell whose disc has just been dropped, so that it falls. */
  const [fall, setFall] = useState<number | null>(null);

  const game = useGame<State, FourMove>({
    slug: 'four-in-a-row',
    engine,
    isState,
    takeBack,
    options: () => {
      const people = readChoice(...PLAYERS) === 'people';
      // `first` is the seat with the gold discs.
      return { first: !people && readChoice(...SIDE) === 'coral' ? 1 : 0, people };
    },
    started: (s) => s.moves.length > (s.people ? 0 : s.first),
    describe,
    counts: (s) => !s.people,
    undoStop: (s) => !isBot(engine.turn(s), s),
    onChange: ({ kind, after }) => {
      hush();
      setFall(kind === 'move' ? lastCell(after) : null);
    },
  });
  const thinking = useBots<State, FourMove, FourView>({
    game,
    engine,
    isBot,
    viewFor,
    chooseMove,
    level: () => readChoice(...LEVEL),
    worker: () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' }),
  });
  const { state, result } = game;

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

  const button = (column: number) => wrap.current!.querySelectorAll<HTMLButtonElement>('.columns button')[column]!;

  useLayoutEffect(() => {
    if (!focusBoard.current) return;
    focusBoard.current = false;
    button(stop).focus({ preventScroll: true });
  }, [state]);

  function tap(column: number) {
    setStop(column);
    const now = game.live();
    if (!now || engine.result(now) !== 'playing' || isBot(engine.turn(now), now)) return;
    hush();
    if (landingCell(now, column) === null) tell('That column is full.');
    else game.play({ column });
  }

  function focus(column: number) {
    setStop(column);
    button(column).focus({ preventScroll: true });
    setAim(column);
  }

  function key(event: KeyboardEvent, column: number) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // A key that is held down drops one disc, not a column of them.
    if (event.repeat && (event.key === 'Enter' || event.key === ' ' || /^[1-7]$/.test(event.key))) {
      event.preventDefault();
      return;
    }
    if (/^[1-7]$/.test(event.key)) {
      event.preventDefault();
      focus(Number(event.key) - 1);
      tap(Number(event.key) - 1);
      return;
    }
    const to =
      event.key === 'ArrowLeft' ? Math.max(0, column - 1)
      : event.key === 'ArrowRight' ? Math.min(COLUMNS - 1, column + 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? COLUMNS - 1
      : null;
    if (to === null) return;
    event.preventDefault();
    focus(to);
  }

  /** Where the focus is, if it came by the keyboard. */
  const focused = () => {
    const buttons = [...wrap.current!.querySelectorAll('.columns button')];
    const column = buttons.findIndex((b) => b.matches(':focus-visible'));
    return column < 0 ? null : column;
  };

  const mine = !!state && result === 'playing' && !isBot(engine.turn(state), state);
  const hanging = mine && aim !== null && landingCell(state, aim) !== null ? aim : null;
  const last = state ? lastCell(state) : null;
  const winning = state ? winningCells(state) : [];
  const lines = state
    ? LINES.filter(([a, ...rest]) => winning.includes(a!) && rest.every((cell) => state.board[cell] === state.board[a!]))
    : [];
  const cells = state ? state.board.flatMap((owner, cell) => (owner === null ? [] : [{ cell, colour: colourOf(state, owner) }])) : [];
  const read = (cell: number) => {
    const owner = state?.board[cell] ?? null;
    if (owner === null) return 'empty';
    return [
      colourOf(state!, owner),
      cell === last && 'last disc',
      winning.includes(cell) && 'in the winning four',
    ].filter(Boolean).join(', ');
  };

  return (
    <Frame title="Four in a Row" class="four" game={game} settings={<Settings />}>
      <div class="board" ref={wrap}>
        <div class="players">
          {state && (
            <Seats
              seats={[0, 1].map((seat) => {
                const colour = colourOf(state, seat);
                const left = EACH - cells.filter((c) => c.colour === colour).length;
                return {
                  name: (
                    <>
                      <Drawing colour={colour} />
                      {state.people ? NAMES[colour] : seat ? 'Bot' : 'You'}
                    </>
                  ),
                  line: `${left} ${left === 1 ? 'disc' : 'discs'} left`,
                };
              })}
              turn={result === 'playing' ? engine.turn(state) : null}
              thinking={thinking}
            />
          )}
        </div>

        <div class="stage">
          <div class="rack">
            <div class="sky">
              {hanging !== null && (
                <span class="aim" style={{ '--column': hanging }}>
                  <Drawing colour={colourOf(state!, engine.turn(state!))} />
                </span>
              )}
            </div>
            <div
              class="holes"
              aria-hidden="true"
              // The marks on a falling disc wait until it has landed.
              data-falling={fall !== null || undefined}
              style={fall !== null ? { '--fall-row': Math.floor(fall / COLUMNS) } : undefined}
            >
              {cells.map(({ cell, colour }) => (
                <span key={cell} class="disc" style={at(cell)} data-fall={cell === fall || undefined}>
                  <Drawing colour={colour} />
                </span>
              ))}
              <Face />
              {mark(last, 'data-last')}
              {winning.map((cell) => mark(cell, 'data-win'))}
              {lines.length > 0 && (
                <svg class="line" viewBox={`0 0 ${COLUMNS} ${ROWS}`}>
                  {['edge', 'core'].map((layer) =>
                    lines.map(([a, , , d]) => (
                      <line
                        key={`${layer}${a}-${d}`}
                        class={layer}
                        x1={(a! % COLUMNS) + 0.5}
                        y1={Math.floor(a! / COLUMNS) + 0.5}
                        x2={(d! % COLUMNS) + 0.5}
                        y2={Math.floor(d! / COLUMNS) + 0.5}
                      />
                    )),
                  )}
                </svg>
              )}
            </div>
            <div class="columns" role="group" aria-label="Four in a Row board">
              {ACROSS.map((column) => (
                <button
                  key={column}
                  type="button"
                  tabIndex={column === stop ? 0 : -1}
                  aria-label={columnLabel(state, column)}
                  aria-disabled={(!!state && landingCell(state, column) === null) || undefined}
                  // The second click of a double-click would otherwise drop the next player's disc.
                  onClick={(event) => event.detail < 2 && tap(column)}
                  onKeyDown={(event) => key(event, column)}
                  onFocus={(event) => {
                    setStop(column);
                    if (event.currentTarget.matches(':focus-visible')) setAim(column);
                  }}
                  onBlur={() => setAim((now) => (now === column ? null : now))}
                  // A finger has no place to hang over.
                  onPointerEnter={(event) => event.pointerType !== 'touch' && setAim(column)}
                  onPointerLeave={(event) => event.pointerType !== 'touch' && setAim(focused())}
                />
              ))}
            </div>
          </div>

          {/* The same position, to be read cell by cell. */}
          <div class="visually-hidden">
            <table>
              <caption>The board, from the top row down</caption>
              <thead>
                <tr>
                  <th />
                  {ACROSS.map((column) => (
                    <th key={column} scope="col">
                      Column {column + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DOWN.map((row) => (
                  <tr key={row}>
                    <th scope="row">Row {ROWS - row}</th>
                    {ACROSS.map((column) => (
                      <td key={column}>{read(row * COLUMNS + column)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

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
                {winning.length ? 'Four in a row.' : 'The board is full.'}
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

/** A mark over one hole, or nothing for no cell. */
const mark = (cell: number | null, kind: 'data-last' | 'data-win') =>
  cell !== null && <span key={`${kind}${cell}`} class="mark" style={at(cell)} {...{ [kind]: true }} />;

/** A round hole of radius 40 in a square of 100. */
const HOLES = Array.from({ length: COLUMNS * ROWS }, (_, i) => ({
  x: (i % COLUMNS) * 100 + 50,
  y: Math.floor(i / COLUMNS) * 100 + 50,
}));
// It reaches a little past the holes, so that no pale hairline shows where it meets the rim.
const PANEL =
  `M-2-2H${COLUMNS * 100 + 2}V${ROWS * 100 + 2}H-2Z` +
  HOLES.map(({ x, y }) => `M${x - 40} ${y}a40 40 0 1 0 80 0a40 40 0 1 0-80 0Z`).join('');

/** The front of the board. The discs stand behind it and show through its holes. */
function Face() {
  return (
    <>
      <svg class="face" viewBox={`0 0 ${COLUMNS * 100} ${ROWS * 100}`}>
        <path class="panel" d={PANEL} fill-rule="evenodd" />
        {/* Round each hole, a dark edge and the shade that its top casts inside. */}
        {HOLES.map(({ x, y }) => (
          <g key={`${x} ${y}`}>
            <circle class="edge-of-hole" cx={x} cy={y} r="41.5" />
            <path class="shade" d={`M${x - 40} ${y}a40 40 0 0 1 80 0a40 33 0 0 0-80 0Z`} />
          </g>
        ))}
      </svg>
      <span class="rim" />
    </>
  );
}
