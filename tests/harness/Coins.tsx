import { useState } from 'preact/hooks';
import { useBots } from '../../src/table/bots';
import End from '../../src/table/End';
import Frame from '../../src/table/Frame';
import Seats from '../../src/table/Seats';
import { useGame } from '../../src/table/useGame';
import { chooseMove, coins, coinsLeft, isCoinsState, type CoinsState, type Trick } from './coins';

/** The address says how the game is set up, as in /?seats=3&trick=throws&undo=state. */
const setting = (name: string, fallback: string) =>
  typeof location === 'undefined' ? fallback : (new URLSearchParams(location.search).get(name) ?? fallback);

const WORKERS: Record<string, () => Worker> = {
  good: () => new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' }),
  missing: () => new Worker('/no-such-file.js', { type: 'module' }),
  silent: () => new Worker(URL.createObjectURL(new Blob(['// says nothing']))),
  refused: () => {
    throw new DOMException('No workers here.', 'SecurityError');
  },
};
const HEADINGS = { won: 'You found the treasure!', lost: 'The bot got there first.', draw: 'A fair share each.' };

export default function Coins() {
  // Leaving the table without leaving the page, as nothing but a test can.
  const [gone, setGone] = useState(false);
  return (
    <>
      {!gone && <Table />}
      <button type="button" onClick={() => setGone(true)}>
        Leave
      </button>
    </>
  );
}

function Table() {
  const day = Number(setting('day', '1'));
  const people = setting('people', '') !== '';
  const undo = setting('undo', 'memory');
  const [changes, setChanges] = useState<string[]>([]);
  const game = useGame<CoinsState, number>({
    slug: 'coins',
    engine: coins,
    isState: isCoinsState,
    options: () => ({ seats: Number(setting('seats', '2')), day }),
    started: (s) => s.taken.length > 0,
    describe: (before, n) => `Seat ${coins.turn(before)} took ${n}.`,
    undoStop: undo === 'none' ? undefined : (s) => people || coins.turn(s) === 0,
    takeBack: undo === 'state' ? (s) => ({ ...s, taken: s.taken.slice(0, -1) }) : undefined,
    counts: () => !people,
    keepFinished: setting('keep', '') !== '',
    outOfDate: (s) => s.day !== day && coins.result(s) !== 'playing',
    onChange: ({ kind }) => setChanges((old) => [...old, kind]),
  });
  const { state } = game;
  const thinking = useBots({
    game,
    engine: coins,
    isBot: (seat) => !people && seat > 0,
    viewFor: (s) => ({ left: coinsLeft(s), trick: setting('trick', 'none') as Trick }),
    chooseMove,
    worker: WORKERS[setting('worker', 'good')]!,
  });

  return (
    <Frame title="Coins" class="coins" game={game}>
      <div class="board">
        {state && (
          <>
            <Seats
              seats={Array.from({ length: state.seats }, (_, seat) => ({
                name: seat ? `Pip ${seat}` : 'You',
                line: `${state.taken.filter((_, i) => i % state.seats === seat).reduce((a, b) => a + b, 0)} coins`,
              }))}
              turn={game.result === 'playing' ? coins.turn(state) : null}
              thinking={thinking}
            />
            <p data-changes={changes.join(' ')} data-taken={state.taken.join(' ')}>
              {coinsLeft(state)} left on day {state.day}
            </p>
            {game.result === 'playing' ? (
              [1, 2, 3, 0].map((n) => (
                <button key={n} type="button" onClick={() => thinking === null && game.play(n)}>
                  {n ? `Take ${n}` : 'Call it a draw'}
                </button>
              ))
            ) : (
              <End
                result={game.result}
                heading={HEADINGS[game.result]}
                stats={game.stats}
                onAgain={setting('keep', '') ? undefined : game.deal}
              >
                It took {state.taken.length} turns.
              </End>
            )}
          </>
        )}
      </div>
    </Frame>
  );
}
