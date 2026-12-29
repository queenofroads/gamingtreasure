/**
 * A board of 64 squares and the pieces it is given. It knows no rules. Squares are numbered 0 to 63
 * from the top left, as seen with `flipped` off; turned round, a square keeps its number.
 */
import type { ComponentChildren, TargetedKeyboardEvent, TargetedMouseEvent, TargetedPointerEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { beginDrag, type Drag, type Offset } from './drag';
import { createFlight } from './flight';
import './square-board.css';

export interface BoardPiece {
  /** The same for as long as it is the same piece, so that it can be seen to move. */
  id: string;
  square: number;
  name: string;
  drawing: ComponentChildren;
}

interface Props {
  /** The name of the grid. */
  label: string;
  /** Seat 0 plays from the far side, so the board is drawn turned round. */
  flipped: boolean;
  pieces: readonly BoardPiece[];
  selected: number | null;
  /** Where the picked piece may go. */
  targets: ReadonlySet<number>;
  /** Squares whose piece can be picked up now. */
  movable: ReadonlySet<number>;
  /** The squares of the last move. */
  last: readonly number[];
  /** A square in danger, such as that of a king in check: framed, marked and named. */
  alert?: number | null;
  squareName: (square: number) => string;
  /** A square was tapped, or Enter or Space was pressed on it. A press on a movable piece that is not selected picks it at once. */
  onSquare: (square: number) => void;
  /** A piece was dragged to one of the targets. */
  onDrop: (from: number, to: number) => void;
  /** A notice over the board. */
  children?: ComponentChildren;
}

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const FILES = 'abcdefgh';

export default function SquareBoard(props: Props) {
  const { label, flipped, pieces, selected, targets, movable, last, alert, squareName, children } = props;
  const board = useRef<HTMLDivElement>(null);
  const [flight] = useState(createFlight);
  const latest = useRef(props);
  latest.current = props;
  const drag = useRef<{ drag: Drag; from: number; id: string; piles: { open: HTMLElement[]; shut: HTMLElement[] } } | null>(null);
  const held = useRef<{ ids: string[]; offset: Offset } | null>(null);
  const ignoreClick = useRef(false);
  const drawnFlipped = useRef(flipped);
  /** The square the arrow keys are on, once one has had the focus. */
  const [cursor, setCursor] = useState<number | null>(null);

  /** Places on screen and squares are the same, but for a board turned round. */
  const turned = (n: number) => (flipped ? 63 - n : n);
  const places = EIGHT.flatMap((row) => EIGHT.map((column) => turned(row * 8 + column)));
  // Until then Tab goes to the picked piece, or else to the first one that can move.
  const stop = cursor ?? selected ?? places.find((square) => movable.has(square)) ?? turned(56);

  const cellOf = (square: number) => board.current!.querySelector<HTMLElement>(`[data-square="${square}"]`)!;

  /** The squares a dragged piece may be dropped on, and all the others. */
  function aim(from: number, piles: { open: HTMLElement[]; shut: HTMLElement[] }) {
    const cells = [...board.current!.querySelectorAll<HTMLElement>('[data-square]')];
    const open = (cell: HTMLElement) => latest.current.targets.has(Number(cell.dataset.square));
    // Written into the same two lists, which the drag goes on reading.
    piles.open.splice(0, Infinity, ...cells.filter(open));
    piles.shut.splice(0, Infinity, ...cells.filter((cell) => !open(cell) && Number(cell.dataset.square) !== from));
    for (const cell of cells) cell.toggleAttribute('data-open', open(cell));
  }
  const stopAiming = () => board.current!.querySelectorAll('[data-open]').forEach((cell) => cell.removeAttribute('data-open'));

  useLayoutEffect(() => {
    const resized = new ResizeObserver(() => flight.note(board.current!));
    resized.observe(board.current!);
    return () => {
      resized.disconnect();
      drag.current?.drag.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    const now = drag.current;
    if (now?.drag.lifted) {
      // The piece has gone from under the finger, or has been let go by the game.
      const there = pieces.some((piece) => piece.id === now.id && piece.square === now.from);
      if (!there || selected !== now.from) now.drag.cancel();
      else aim(now.from, now.piles);
    }
    if (drawnFlipped.current !== flipped) flight.note(board.current!);
    else flight.fly(board.current!, { held: held.current ?? undefined });
    drawnFlipped.current = flipped;
    held.current = null;
  });

  function press(event: TargetedPointerEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-square]');
    if (!cell || drag.current || event.button !== 0 || event.ctrlKey) return;
    const from = Number(cell.dataset.square);
    const piece = latest.current.pieces.find((p) => p.square === from);
    if (!piece || !latest.current.movable.has(from)) return;
    // Picked at once, so that its targets are marked by the time the finger has moved.
    if (latest.current.selected !== from) {
      latest.current.onSquare(from);
      ignoreClick.current = true;
    }
    const element = cell.querySelector<HTMLElement>('[data-card]')!;
    const piles = { open: [] as HTMLElement[], shut: [] as HTMLElement[] };
    const started = beginDrag(event, [element], cell, {
      onLift: () => {
        aim(from, piles);
        return piles;
      },
      onEnd: ({ lifted, held: down, pile, offset }) => {
        drag.current = null;
        if (!lifted) return;
        stopAiming();
        // The browser may send a click when the button comes up.
        ignoreClick.current = true;
        const forget = () => setTimeout(() => (ignoreClick.current = false));
        if (down) window.addEventListener('pointerup', forget, { once: true });
        else forget();
        if (pile) {
          held.current = { ids: [piece.id], offset };
          latest.current.onDrop(from, Number(pile.dataset.square));
        } else flight.goHome([element], offset);
      },
    });
    drag.current = { drag: started, from, id: piece.id, piles };
  }

  function click(event: TargetedMouseEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-square]');
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return;
    }
    if (!cell) return;
    // Safari does not always do this for a tap.
    cell.focus({ preventScroll: true });
    latest.current.onSquare(Number(cell.dataset.square));
  }

  function key(event: TargetedKeyboardEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-square]');
    if (!cell || event.altKey || event.ctrlKey || event.metaKey) return;
    const square = Number(cell.dataset.square);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) latest.current.onSquare(square);
      return;
    }
    const place = turned(square);
    let row = place >> 3;
    let column = place % 8;
    if (event.key === 'ArrowUp') row = Math.max(row - 1, 0);
    else if (event.key === 'ArrowDown') row = Math.min(row + 1, 7);
    else if (event.key === 'ArrowLeft') column = Math.max(column - 1, 0);
    else if (event.key === 'ArrowRight') column = Math.min(column + 1, 7);
    else if (event.key === 'Home') column = 0;
    else if (event.key === 'End') column = 7;
    else return;
    event.preventDefault();
    const next = turned(row * 8 + column);
    setCursor(next);
    cellOf(next).focus({ preventScroll: true });
  }

  function squareAt(square: number, place: number) {
    const piece = pieces.find((p) => p.square === square);
    const isSelected = selected === square;
    const canMove = movable.has(square);
    const isTarget = targets.has(square);
    const inDanger = alert === square;
    const name = [
      squareName(square),
      piece?.name ?? 'empty',
      inDanger && 'in check',
      isSelected && 'selected',
      canMove && 'can move',
      isTarget && 'can go here',
    ];
    return (
      <div
        key={square}
        class="square"
        role="gridcell"
        tabIndex={square === stop ? 0 : -1}
        aria-label={name.filter(Boolean).join(', ')}
        aria-selected={isSelected}
        data-square={square}
        data-dark={((square >> 3) + square) % 2 === 1 || undefined}
        data-piece={!!piece || undefined}
        data-selected={isSelected || undefined}
        data-movable={canMove || undefined}
        // Not "true", which is what the card tables' rules for a target look for.
        data-target={isTarget ? '' : undefined}
        data-last={last.includes(square) || undefined}
        onFocus={() => setCursor(square)}
      >
        {/* The letters and numbers stand in the edge squares, wherever the board is turned. */}
        {/* Written by the stylesheet, as they are no part of what the square holds. */}
        {place % 8 === 0 && <span class="rank" aria-hidden="true" data-mark={8 - (square >> 3)} />}
        {place >= 56 && <span class="file" aria-hidden="true" data-mark={FILES[square % 8]} />}
        {piece && (
          <div key={piece.id} class="piece" data-card={piece.id} aria-hidden="true">
            {piece.drawing}
          </div>
        )}
        {inDanger && <span class="alert" aria-hidden="true" />}
      </div>
    );
  }

  return (
    <div ref={board} class="squares" data-flipped={flipped || undefined}>
      <div
        role="grid"
        aria-label={label}
        onClick={click}
        onPointerDownCapture={() => (ignoreClick.current = false)}
        onPointerDown={press}
        onKeyDown={key}
      >
        {EIGHT.map((row) => (
          <div class="rows" role="row" key={row}>
            {places.slice(row * 8, row * 8 + 8).map((square, column) => squareAt(square, row * 8 + column))}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}
