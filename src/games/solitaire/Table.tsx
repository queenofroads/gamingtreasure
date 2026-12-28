import type { CSSProperties, TargetedPointerEvent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import Card, { cardName } from '../../components/Card';
import Dialog from '../../components/Dialog';
import {
  clearGame,
  getSetting,
  loadGame,
  recordResult,
  saveGame,
  setSetting,
  watchSave,
  type LoadResult,
} from '../../lib/storage';
import { beginDrag, type Drag, type Offset } from './drag';
import {
  canAutoFinish,
  foundationMove,
  isSolitaireState,
  solitaire,
  type Move,
  type Pile,
  type PlayingCard,
  type SolitaireState,
} from './engine';
import { createFlight, reducedMotion } from './flight';
import './table.css';

const SLUG = 'solitaire';
const DRAW_SETTING = 'solitaire:draw';
/** Two taps on one card within this many milliseconds send it to a foundation. */
const DOUBLE_TAP = 400;
const FINISH_STEP = 75;

/** Shown when a save was found but this page cannot play it. */
const NOTICES: Partial<Record<LoadResult<unknown>['status'], string>> = {
  discarded: "Your old game couldn't be opened, so here's a fresh deal.",
  newer:
    "This page is out of date and can't open your saved game. Reload to try again. Games played here won't be saved.",
};

type Selection = { from: Pile; count: number };
type DrawCount = 1 | 3;

interface View {
  state: SolitaireState;
  /** Every earlier position, for Undo. */
  past: SolitaireState[];
  selection: Selection | null;
  finishing: boolean;
  /** The save could not be used, and this says why. Gone after the first move. */
  notice: string | null;
  /** Set once the game is won. */
  stats: { played: number; won: number } | null;
}

const pileId = (pile: Pile) => (pile.kind === 'waste' ? 'waste' : `${pile.kind}-${pile.index}`);
const samePile = (a: Pile, b: Pile) => pileId(a) === pileId(b);
const pileName = (pile: Pile) =>
  pile.kind === 'waste'
    ? 'waste'
    : `${pile.kind === 'foundation' ? 'foundation' : 'column'} ${pile.index + 1}`;
const pileCards = (state: SolitaireState, pile: Pile): PlayingCard[] =>
  pile.kind === 'waste'
    ? state.waste
    : (pile.kind === 'foundation' ? state.foundations : state.tableau)[pile.index]!;
const cardCount = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`;

const savedDrawCount = (): DrawCount => (getSetting<unknown>(DRAW_SETTING, 1) === 3 ? 3 : 1);

/** The `?seed=` in the address, or null when there is none or it is not a whole number. */
function seedInAddress(): number | null {
  const text = new URLSearchParams(location.search).get('seed') ?? '';
  return /^\d{1,10}$/.test(text) && Number(text) < 2 ** 32 ? Number(text) : null;
}
/** Once a deal is being played its save brings it back, which a seed in the address would prevent. */
function forgetSeed() {
  const url = new URL(location.href);
  if (!url.searchParams.has('seed')) return;
  url.searchParams.delete('seed');
  history.replaceState(history.state, '', url);
}
const anySeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

const fresh = (seed: number): View => ({
  state: solitaire.create(seed, { drawCount: savedDrawCount() }),
  past: [],
  selection: null,
  finishing: false,
  notice: null,
  stats: null,
});

function firstView(): { view: View; dealt: boolean } {
  const seed = seedInAddress();
  if (seed !== null) return { view: fresh(seed), dealt: true };
  const saved = loadGame(SLUG, solitaire.version, isSolitaireState);
  if (saved.status === 'ok' && solitaire.result(saved.data) === 'playing') {
    return { view: { ...fresh(0), state: saved.data }, dealt: false };
  }
  return { view: { ...fresh(anySeed()), notice: NOTICES[saved.status] ?? null }, dealt: true };
}

/** Where the selected cards may go. */
function destinations(state: SolitaireState, { from, count }: Selection): Pile[] {
  return solitaire
    .legalMoves(state)
    .flatMap((m) => (m.type === 'move' && m.count === count && samePile(m.from, from) ? [m.to] : []));
}

function describe(before: SolitaireState, move: Move, after: SolitaireState): string {
  if (move.type === 'recycle') return 'Stock turned over.';
  if (move.type === 'draw') {
    const drawn = after.waste.length - before.waste.length;
    const top = cardName(after.waste.at(-1)!);
    return drawn === 1 ? `Drew the ${top}.` : `Drew ${cardCount(drawn)}, ${top} on top.`;
  }
  const lead = pileCards(before, move.from).at(-move.count)!;
  const uncovered = pileCards(after, move.from).at(-1);
  const turned = uncovered && !pileCards(before, move.from).at(-move.count - 1)?.up;
  return (
    `${cardName(lead)}${move.count > 1 ? ` and ${move.count - 1} more` : ''} moved to ${pileName(move.to)}.` +
    (turned ? ` ${cardName(uncovered)} turned up.` : '')
  );
}

export default function Table() {
  // `live` is the truth. Two taps can arrive before the page is drawn again, and each must count.
  const live = useRef<View | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [spoken, setSpoken] = useState('');
  const [dialog, setDialog] = useState<{ kind: 'new' | 'settings'; opener: HTMLElement } | null>(null);

  const board = useRef<HTMLDivElement>(null);
  const [flight] = useState(createFlight);
  const drag = useRef<Drag | null>(null);
  const ignoreClick = useRef(false);
  const lastTap = useRef({ id: '', at: 0 });
  const timer = useRef(0);
  /** What the next drawing of the table should show moving. */
  const motion = useRef<{ deal?: boolean; still?: boolean; held?: { ids: string[]; offset: Offset } }>({});
  const drawnState = useRef<SolitaireState | null>(null);
  /** What to focus once the table is drawn, as a selector. */
  const focusNext = useRef<string | null>(null);

  function show(patch: Partial<View>) {
    live.current = { ...live.current!, ...patch };
    setView(live.current);
  }
  /** A repeated sentence is only read out again when the text differs. */
  const say = (text: string) => setSpoken((old) => (old === text ? `${text}\u00a0` : text));

  useLayoutEffect(() => {
    const { view: first, dealt } = firstView();
    motion.current = dealt ? { deal: true } : { still: true };
    live.current = first;
    setView(first);

    const resized = new ResizeObserver(() => live.current && flight.note(board.current!));
    resized.observe(board.current!);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (drag.current?.lifted) drag.current.cancel();
      else if (live.current?.selection) show({ selection: null });
    };
    document.addEventListener('keydown', onKey);
    const unwatch = watchSave(SLUG, solitaire.version, pickUp);
    return () => {
      unwatch();
      resized.disconnect();
      document.removeEventListener('keydown', onKey);
      drag.current?.cancel();
      clearTimeout(timer.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!view || drawnState.current === view.state) return;
    const { deal, still, held } = motion.current;
    motion.current = {};
    if (still) flight.note(board.current!);
    else {
      const fromStock = new Set(drawnState.current?.stock.map((c) => c.id));
      flight.fly(board.current!, { deal, held, fromStock });
    }
    drawnState.current = view.state;
    if (focusNext.current) {
      board.current!.querySelector<HTMLElement>(focusNext.current)?.focus({ preventScroll: true });
      focusNext.current = null;
    }
  }, [view]);

  /** Another page has saved, finished or dropped this game, so what is on the table is out of date. */
  function pickUp() {
    const saved = loadGame(SLUG, solitaire.version, isSolitaireState);
    const newer = saved.status === 'ok' && solitaire.result(saved.data) === 'playing' ? saved.data : null;
    const { state, stats } = live.current!;
    // A finished game or an untouched deal is not in anyone's way.
    if (!newer && (stats || state.moves === 0)) return;

    drag.current?.cancel();
    clearTimeout(timer.current);
    focusNext.current = null;
    lastTap.current = { id: '', at: 0 };
    motion.current = newer ? { still: true } : { deal: true };
    forgetSeed();
    live.current = newer
      ? { ...fresh(0), state: newer }
      : { ...fresh(anySeed()), notice: NOTICES[saved.status] ?? null };
    setView(live.current);
    // It asks about the game that has just gone.
    setDialog((open) => (open?.kind === 'new' ? null : open));
    say(newer ? 'Your latest game is on the table.' : 'That game has ended. New game dealt.');
  }

  /** No input reaches the game while cards are dragged, while it finishes, or after the win. */
  const locked = () =>
    !live.current || live.current.finishing || live.current.stats !== null || !!drag.current?.lifted;

  /** Makes a move, saves it and says it. False when the rules forbid it. */
  function play(move: Move, held?: Offset): boolean {
    const { state, past } = live.current!;
    const next = solitaire.apply(state, move);
    if (next === state) return false;
    drag.current?.cancel();
    forgetSeed();

    if (move.type === 'move') {
      const moved = pileCards(state, move.from).slice(-move.count);
      if (held) motion.current.held = { ids: moved.map((c) => c.id), offset: held };
      if (board.current!.contains(document.activeElement)) {
        focusNext.current = `[data-card="${moved[0]!.id}"] button`;
      }
    }
    const won = solitaire.result(next) === 'won';
    if (won) clearGame(SLUG, solitaire.version);
    else saveGame(SLUG, solitaire.version, next);
    show({
      state: next,
      past: won ? [] : [...past, state],
      selection: null,
      notice: null,
      ...(won && { finishing: false, stats: recordResult(SLUG, true) }),
    });
    say(won ? 'You won.' : describe(state, move, next));
    return true;
  }

  function undo() {
    if (locked()) return;
    const { past } = live.current!;
    const state = past.at(-1);
    if (!state) return;
    drag.current?.cancel();
    // An untouched deal is not a game to come back to.
    if (state.moves === 0) clearGame(SLUG, solitaire.version);
    else saveGame(SLUG, solitaire.version, state);
    show({ state, past: past.slice(0, -1), selection: null });
    say('Move undone.');
  }

  function deal() {
    const { state, stats } = live.current!;
    drag.current?.cancel();
    if (state.moves > 0) {
      if (!stats) recordResult(SLUG, false);
      clearGame(SLUG, solitaire.version);
    }
    forgetSeed();
    motion.current = { deal: true };
    live.current = fresh(anySeed());
    setView(live.current);
    say('New game dealt.');
  }

  /** The button pressed goes away with the result, so the stock takes the focus. */
  function playAgain() {
    focusNext.current = '[data-stock]';
    deal();
  }

  function askForNewGame(opener: HTMLElement) {
    const now = live.current;
    if (!now || now.finishing || drag.current?.lifted) return;
    if (now.state.moves > 0 && !now.stats) setDialog({ kind: 'new', opener });
    else deal();
  }

  function finish() {
    if (locked()) return;
    show({ finishing: true, selection: null });
    const step = () => {
      const { state } = live.current!;
      const next = state.tableau
        .flatMap((_, index) => foundationMove(state, { kind: 'tableau', index }) ?? [])
        .sort((a, b) => lowest(state, a) - lowest(state, b))[0];
      // Nothing fits, which only an odd save can cause: hand the game back.
      if (!next || !play(next)) show({ finishing: false });
      else if (live.current!.finishing) {
        if (reducedMotion()) step();
        else timer.current = window.setTimeout(step, FINISH_STEP);
      }
    };
    step();
  }
  const lowest = (state: SolitaireState, move: Move) =>
    move.type === 'move' ? pileCards(state, move.from).at(-1)!.rank : 0;

  /** False when the click only marks the end of a drag, or the table is not taking input. */
  function accepts(): boolean {
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return false;
    }
    return !locked();
  }

  function tapStock() {
    if (!accepts()) return;
    play(live.current!.state.stock.length ? { type: 'draw' } : { type: 'recycle' });
  }

  /** `count` is how many cards a tap picks up; 0 for a face-down card or the bare table. */
  function tapPile(pile: Pile, count: number) {
    if (!accepts()) return;
    const { state, selection } = live.current!;
    const id = count ? pileCards(state, pile).at(-count)!.id : '';
    const twice = id !== '' && lastTap.current.id === id && Date.now() - lastTap.current.at < DOUBLE_TAP;
    lastTap.current = { id: '', at: 0 };

    if (twice && count === 1 && pile.kind !== 'foundation') {
      const up = foundationMove(state, pile);
      if (up && play(up)) return;
    }
    if (selection) {
      if (samePile(selection.from, pile) && selection.count === count) {
        show({ selection: null });
        say('Selection cleared.');
        return;
      }
      if (play({ type: 'move', ...selection, to: pile })) return;
    }
    if (!count) {
      if (selection) show({ selection: null });
      return;
    }
    lastTap.current = { id, at: Date.now() };
    const next: Selection = { from: pile, count };
    show({ selection: next });
    const places = destinations(state, next).map(pileName);
    say(
      `${cardName(pileCards(state, pile).at(-count)!)}${count > 1 ? ` and ${count - 1} more` : ''} selected. ` +
        (places.length ? `Can move to ${places.join(', ')}.` : 'It has nowhere to go yet.'),
    );
  }

  function tapNowhere() {
    if (accepts() && live.current!.selection) show({ selection: null });
  }

  function press(event: TargetedPointerEvent<HTMLElement>, pile: Pile, count: number) {
    // A second finger is left out until the first lets go.
    // On a Mac, Ctrl and a click open a menu.
    if (event.button !== 0 || event.ctrlKey || drag.current || locked()) return;
    const source = event.currentTarget.parentElement!;
    const places = [...source.children]
      .filter((el): el is HTMLElement => el instanceof HTMLElement && 'card' in el.dataset)
      .slice(-count);
    const selection: Selection = { from: pile, count };

    drag.current = beginDrag(event, places, source, {
      onLift: () => {
        show({ selection });
        const legal = new Set(destinations(live.current!.state, selection).map(pileId));
        const piles = [...board.current!.querySelectorAll<HTMLElement>('[data-pile], [data-stock]')];
        const takes = (el: HTMLElement) => legal.has(el.dataset.pile ?? '');
        return {
          open: piles.filter(takes),
          shut: piles.filter((el) => !takes(el) && el !== source),
        };
      },
      onEnd: ({ lifted, held, pile: target, offset }) => {
        drag.current = null;
        if (!lifted) return;
        // The browser may send a click when the button comes up.
        ignoreClick.current = true;
        const forget = () => setTimeout(() => (ignoreClick.current = false));
        if (held) window.addEventListener('pointerup', forget, { once: true });
        else forget();
        const to =
          target &&
          destinations(live.current!.state, selection).find((p) => pileId(p) === target.dataset.pile);
        if (to && play({ type: 'move', ...selection, to }, offset)) return;
        show({ selection: null });
        flight.goHome(places, offset);
      },
    });
  }

  const state = view?.state;
  const selection = view?.selection ?? null;
  const targets = new Set(state && selection ? destinations(state, selection).map(pileId) : []);
  const playing = !!view && !view.finishing && !view.stats;

  /** One card in its place on a pile, able to be tapped and dragged. */
  function placed(pile: Pile, card: PlayingCard, count: number, position: string, style?: CSSProperties) {
    const id = pileId(pile);
    const picked =
      !!selection && samePile(selection.from, pile) && count <= selection.count && count > 0;
    const target = count === 1 && targets.has(id);
    return (
      <div
        key={card.id}
        class="place"
        data-card={card.id}
        data-up={card.up}
        data-lead={(picked && count === selection.count) || undefined}
        style={{ ...style, '--run': count }}
        onPointerDown={count ? (event) => press(event, pile, count) : undefined}
      >
        <Card
          card={card}
          selected={picked}
          label={`${cardName(card)}, ${position}${target ? ', can move here' : ''}`}
          onActivate={count ? () => tapPile(pile, count) : undefined}
        />
      </div>
    );
  }

  const onPile = (act: () => void) => (event: Event) => {
    event.stopPropagation();
    act();
  };

  function waste(cards: PlayingCard[], fan: number) {
    const pile: Pile = { kind: 'waste' };
    // The last few are enough: the fan, and the card that shows when one is dragged away.
    const shown = cards.slice(-fan - 1);
    const fanned = Math.min(fan, cards.length);
    return (
      <div
        class="pile waste"
        role="group"
        aria-label={`Waste, ${cardCount(cards.length)}`}
        data-pile="waste"
        onClick={onPile(() => tapPile(pile, Math.min(cards.length, 1)))}
      >
        {shown.map((card, i) => {
          const fromTop = shown.length - 1 - i;
          const step = Math.max(0, fanned - 1 - fromTop);
          return placed(pile, card, fromTop === 0 ? 1 : 0, 'top of the waste', {
            left: `calc(var(--card-width) * ${step * 0.42})`,
          });
        })}
      </div>
    );
  }

  function foundation(cards: PlayingCard[], index: number) {
    const pile: Pile = { kind: 'foundation', index };
    const id = pileId(pile);
    const target = targets.has(id);
    const name = `Foundation ${index + 1}`;
    return (
      <div
        key={id}
        class="pile"
        role="group"
        aria-label={name}
        data-pile={id}
        data-target={target}
        onClick={onPile(() => tapPile(pile, 0))}
      >
        {!cards.length && (
          <button type="button" class="slot" aria-label={`${name}, empty${target ? ', can move here' : ''}`}>
            <svg viewBox="-50 -70 100 140" aria-hidden="true">
              <use href="#mark-foundation" />
            </svg>
          </button>
        )}
        {cards.slice(-2).map((card) => placed(pile, card, card === cards.at(-1) ? 1 : 0, `on foundation ${index + 1}`))}
      </div>
    );
  }

  function column(cards: PlayingCard[], index: number) {
    const pile: Pile = { kind: 'tableau', index };
    const id = pileId(pile);
    const down = cards.filter((c) => !c.up).length;
    const target = targets.has(id);
    const name = `Column ${index + 1}`;
    return (
      <div
        key={id}
        class="pile column"
        role="group"
        aria-label={cards.length ? `${name}, ${cardCount(cards.length)}, ${down} face down` : name}
        data-pile={id}
        data-target={target}
        style={{ '--down': down, '--up': Math.max(cards.length - down, 1) }}
        onClick={onPile(() => tapPile(pile, 0))}
      >
        {!cards.length && (
          <button type="button" class="slot" aria-label={`${name}, empty${target ? ', can move here' : ''}`}>
            <svg viewBox="-50 -70 100 140" aria-hidden="true">
              <use href="#mark-column" />
            </svg>
          </button>
        )}
        {cards.map((card, i) =>
          placed(pile, card, card.up ? cards.length - i : 0, `column ${index + 1}, card ${i + 1} of ${cards.length}`, {
            top: `calc(var(--down-step) * ${Math.min(i, down)} + var(--up-step) * ${Math.max(i - down, 0)})`,
          }),
        )}
      </div>
    );
  }

  return (
    <section class="solitaire" aria-label="Solitaire">
      <div class="bar">
        <a class="tool back" href="/#games" aria-label="Back to games">
          <Icon d="M15 5L8 12L15 19" />
          <span>
            <span class="wide">Back to </span>
            <span class="narrow-cap">games</span>
          </span>
        </a>
        <h1>Solitaire</h1>
        <button type="button" class="tool" onClick={(e) => askForNewGame(e.currentTarget)}>
          <Icon d="M4 8H14V20H4ZM8 8V4H18V16H14" />
          <span>New game</span>
        </button>
        <button type="button" class="tool" aria-disabled={!playing || !view.past.length} onClick={undo}>
          <Icon d="M9 5L4 10L9 15M4 10H14A5 5 0 0 1 14 20H10" />
          <span>Undo</span>
        </button>
        <a class="tool" href="#rules">
          <Icon d="M12 6C9 4 6 4 3 5V19C6 18 9 18 12 20C15 18 18 18 21 19V5C18 4 15 4 12 6ZM12 6V20" />
          <span>Rules</span>
        </a>
        <button
          type="button"
          class="tool"
          onClick={(e) => !drag.current?.lifted && setDialog({ kind: 'settings', opener: e.currentTarget })}
        >
          <Icon d="M4 7H11M17 7H20M14 4V10M4 17H7M13 17H20M10 14V20" />
          <span>Settings</span>
        </button>
      </div>

      <div
        ref={board}
        class="board"
        data-won={!!view?.stats}
        onPointerDownCapture={() => (ignoreClick.current = false)}
        onClick={tapNowhere}
        // A held key would play on by itself.
        onKeyDown={(event) => event.repeat && (event.key === 'Enter' || event.key === ' ') && event.preventDefault()}
      >
        <button
          type="button"
          class="pile stock"
          data-stock={state?.stock.length ?? 0}
          aria-label={
            !state?.stock.length
              ? `Stock, empty.${state?.waste.length ? ' Turn the waste over' : ''}`
              : `Stock, ${cardCount(state.stock.length)}. Draw ${state.drawCount === 3 ? 'three' : 'one'}`
          }
          onClick={onPile(tapStock)}
        >
          <svg viewBox="-50 -70 100 140" aria-hidden="true">
            <use href={state?.stock.length ? '#card-back' : state?.waste.length ? '#mark-recycle' : '#mark-column'} />
          </svg>
        </button>
        {waste(state?.waste ?? [], state?.drawCount ?? 1)}
        {(state?.foundations ?? [[], [], [], []]).map(foundation)}

        {state && playing && canAutoFinish(state) && (
          <button type="button" class="button gold finish" onClick={onPile(finish)}>
            Finish
          </button>
        )}

        {view?.stats ? (
          <Win moves={view.state.moves} stats={view.stats} onAgain={playAgain} />
        ) : (
          (state?.tableau ?? [[], [], [], [], [], [], []]).map(column)
        )}

        {view?.notice && (
          <p class="notice" role="alert">
            {view.notice}
          </p>
        )}
      </div>

      <p class="visually-hidden" role="status">
        {spoken}
      </p>

      {dialog?.kind === 'new' && (
        <Dialog title="Bury this game and deal a new one?" opener={dialog.opener} onClose={() => setDialog(null)}>
          <div class="dialog-actions">
            <button
              type="button"
              class="button gold"
              onClick={() => {
                setDialog(null);
                deal();
              }}
            >
              Deal a new one
            </button>
            <button type="button" class="button plain" autofocus onClick={() => setDialog(null)}>
              Keep playing
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'settings' && <Settings opener={dialog.opener} onClose={() => setDialog(null)} />}
    </section>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);

function Settings({ opener, onClose }: { opener: HTMLElement; onClose: () => void }) {
  const [draw, setDraw] = useState(savedDrawCount);
  const choose = (count: DrawCount) => {
    setSetting(DRAW_SETTING, count);
    setDraw(count);
  };
  return (
    <Dialog title="Settings" opener={opener} onClose={onClose}>
      <fieldset class="draw-choice">
        <legend>Cards drawn from the stock</legend>
        <label>
          <input type="radio" name="draw" checked={draw === 1} onChange={() => choose(1)} />
          <span>
            <strong>Draw one</strong>
            The easier game
          </span>
        </label>
        <label>
          <input type="radio" name="draw" checked={draw === 3} onChange={() => choose(3)} />
          <span>
            <strong>Draw three</strong>
            Only the top card can be played
          </span>
        </label>
      </fieldset>
      <p>This starts with your next deal.</p>
      <div class="dialog-actions">
        <button type="button" class="button gold" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

function Win({ moves, stats, onAgain }: { moves: number; stats: { played: number; won: number }; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Not the button, so a tap or key meant for the last card cannot start a new game.
  useEffect(() => heading.current!.focus({ preventScroll: true }), []);
  return (
    <div class="win" onClick={(event) => event.stopPropagation()}>
      <svg class="chest" viewBox="-60 -110 460 400" aria-hidden="true">
        <use class="chest-glow" href="#chest-glow" />
        <use class="chest-lid" href="#chest-lid" />
        <use href="#chest-inside" />
        <use class="chest-treasure" href="#chest-treasure" />
        <use href="#chest-body" />
      </svg>
      <div>
        <h2 ref={heading} tabIndex={-1}>
          You found the treasure!
        </h2>
        <p>
          Solved in {moves} moves. {stats.won} {stats.won === 1 ? 'win' : 'wins'} from {stats.played}{' '}
          {stats.played === 1 ? 'game' : 'games'} on this device.
        </p>
        <div class="win-actions">
          <button type="button" class="button gold" onClick={onAgain}>
            Play again
          </button>
          <a class="button plain" href="/#games">
            Try another
          </a>
        </div>
      </div>
    </div>
  );
}
