/**
 * The star of 121 holes and the pieces on it. It knows no rules: it is told which pieces can move
 * and where the picked one may go. Holes are numbered as in HOLES.
 */
import type { TargetedKeyboardEvent, TargetedMouseEvent, TargetedPointerEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { beginDrag, type Drag, type Offset } from '../../table/drag';
import { reducedMotion } from '../../table/flight';
import { pieceId } from './colours';
import { HOLES, POINTS, holeName } from './engine';

export interface StarPiece {
  /** The same for as long as it is the same piece, so that it can be seen to move. */
  id: string;
  hole: number;
  /** The point its colour belongs to. */
  colour: number;
  name: string;
}

export interface Path {
  from: number;
  path: readonly number[];
}

interface Props {
  pieces: readonly StarPiece[];
  selected: number | null;
  targets: ReadonlySet<number>;
  movable: ReadonlySet<number>;
  /** The last move, which stays marked. */
  trail: Path | null;
  /** Words added to a hole's name, such as whose goal it is. */
  note: (hole: number) => string | null;
  /** How the pieces got to where they are now, if they are to be seen moving. */
  moved: { path: Path | null } | null;
  onHole: (hole: number) => void;
  onDrop: (from: number, to: number) => void;
}

/** Milliseconds for each hop, or for a step. */
export const HOP = 220;

/** The size of the drawing, in hole spacings: from HALF to the left of the centre and TOP above it. */
const HALF = 6.65;
const TOP = 7.9;
const TALL = 16.2;
const VIEW = `${-HALF} ${-TOP} ${HALF * 2} ${TALL}`;

/** The rows of the board from the top, each from the left. */
const ROWS = Array.from({ length: 17 }, (_, i) => HOLES.filter((h) => h.row === i + 1).map((h) => h.index));

/** A corner of the outline: every second one is the tip of a point, clockwise from the bottom. */
const corner = (i: number) => {
  const angle = ((90 + 30 * i) * Math.PI) / 180;
  const radius = i % 2 ? 4.55 : 7.7;
  return `${(radius * Math.cos(angle)).toFixed(3)} ${(radius * Math.sin(angle)).toFixed(3)}`;
};
const OUTLINE = `M${Array.from({ length: 12 }, (_, i) => corner(i)).join('L')}Z`;
/** Each point's own colour, strong enough to tell on ivory. */
const TINTS = ['#F2B632', '#8D5CA2', '#35A795', '#E0574A', '#3B5284', '#93AAB6'];

const slab = (dy: number, fill: string, opacity = 1) => (
  <path d={OUTLINE} transform={`translate(0 ${dy})`} fill={fill} stroke={fill} stroke-width=".3" stroke-linejoin="round" opacity={opacity} />
);

/** The wood: the star, its tinted points and its holes. The same in every game. */
function Wood() {
  return (
    <svg class="wood" viewBox={VIEW} aria-hidden="true">
      {slab(0.55, '#06222A', 0.25)}
      {slab(0.3, '#C98412')}
      {slab(0, '#F6E7C8')}
      {TINTS.map((tint, p) => (
        <path key={p} d={`M${corner(2 * p - 1 + (p ? 0 : 12))}L${corner(2 * p)}L${corner(2 * p + 1)}Z`} fill={tint} opacity=".62" />
      ))}
      {HOLES.map(({ index, x, y }) => (
        <g key={index}>
          <circle cx={x} cy={y} r=".29" fill="#8A5716" />
          <ellipse cx={x} cy={y + 0.06} rx=".23" ry=".19" fill="#C58A3A" />
        </g>
      ))}
    </svg>
  );
}

/** The last move: a dashed line from where the piece stood, through every landing. */
function Trail({ trail }: { trail: Path | null }) {
  const steps = trail ? [trail.from, ...trail.path].map((h) => HOLES[h]!) : [];
  const line = steps.map(({ x, y }) => `${x},${y}`).join(' ');
  return (
    <svg class="trail" viewBox={VIEW} aria-hidden="true">
      {trail && (
        <>
          <polyline points={line} stroke="#FFF6DF" stroke-width=".24" />
          <polyline points={line} stroke="#7A1712" stroke-width=".13" stroke-dasharray=".01 .24" />
          {steps.map(({ x, y }, i) => {
            const end = i === 0 || i === steps.length - 1;
            return (
              <g key={i} data-step={i}>
                <circle cx={x} cy={y} r={end ? 0.49 : 0.17} stroke="#FFF6DF" stroke-width=".15" />
                <circle cx={x} cy={y} r={end ? 0.49 : 0.17} stroke="#7A1712" stroke-width=".08" stroke-dasharray={i === 0 ? '.18 .13' : undefined} />
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}

const place = (hole: number) => ({ '--x': HOLES[hole]!.x, '--y': HOLES[hole]!.y });

/** The hole an arrow key leads to, or null off the board. `column` is where up and down try to stay. */
function toward(hole: number, key: string, column: number): number | null {
  const { neighbours, row } = HOLES[hole]!;
  const holes = ROWS[row - 1]!;
  if (key === 'Home') return holes[0]!;
  if (key === 'End') return holes.at(-1)!;
  if (key === 'ArrowLeft') return neighbours[3]!;
  if (key === 'ArrowRight') return neighbours[0]!;
  const ways = (key === 'ArrowUp' ? [neighbours[4], neighbours[5]] : [neighbours[2], neighbours[1]]).filter(
    (n): n is number => typeof n === 'number',
  );
  const off = (h: number) => Math.abs(HOLES[h]!.x - column);
  // Of two equally near, the one towards the middle.
  return ways.sort((a, b) => off(a) - off(b) || Math.abs(HOLES[a]!.x) - Math.abs(HOLES[b]!.x))[0] ?? null;
}

export default function StarBoard(props: Props) {
  const { pieces, selected, targets, movable, trail, note, moved } = props;
  const board = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [cursor, setCursor] = useState<number | null>(null);
  const column = useRef(0);
  const drag = useRef<{ drag: Drag; from: number; id: string; piles: Piles } | null>(null);
  /** How far from its hole the piece was let go, so that it can glide from there. */
  const held = useRef<{ id: string; offset: Offset } | null>(null);
  const ignoreClick = useRef(false);
  const shown = useRef(new Map<string, number>());

  const stop = cursor ?? selected ?? HOLES.find((h) => movable.has(h.index))?.index ?? POINTS[0]![0]!;
  const cellOf = (hole: number) => board.current!.querySelector<HTMLElement>(`[data-hole="${hole}"]`)!;

  /** The holes a dragged piece may be dropped on, and all the others. */
  function aim(from: number, piles: Piles) {
    const cells = [...board.current!.querySelectorAll<HTMLElement>('[data-hole]')];
    const open = (cell: HTMLElement) => latest.current.targets.has(Number(cell.dataset.hole));
    // Written into the same two lists, which the drag goes on reading.
    piles.open.splice(0, Infinity, ...cells.filter(open));
    piles.shut.splice(0, Infinity, ...cells.filter((cell) => !open(cell) && Number(cell.dataset.hole) !== from));
    for (const cell of cells) cell.toggleAttribute('data-open', open(cell));
  }

  useLayoutEffect(() => () => drag.current?.drag.cancel(), []);

  useLayoutEffect(() => {
    const now = drag.current;
    if (now?.drag.lifted) {
      // The piece has gone from under the finger, or has been let go by the game.
      const there = pieces.some((piece) => piece.id === now.id && piece.hole === now.from);
      if (!there || selected !== now.from) now.drag.cancel();
      else aim(now.from, now.piles);
    }
  });

  // Pieces that have changed holes are seen to get there.
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = new Map(pieces.map((p) => [p.id, p.hole]));
    const dropped = held.current;
    held.current = null;
    if (!moved || reducedMotion()) return;
    const unit = board.current!.clientWidth / (HALF * 2);
    for (const { id, hole } of pieces) {
      const from = before.get(id);
      if (from === undefined || from === hole) continue;
      const element = board.current!.querySelector<HTMLElement>(`[data-card="${id}"]`)!;
      const at = (x: number, y: number, size = 1) =>
        `translate(${(x - HOLES[hole]!.x) * unit}px, ${(y - HOLES[hole]!.y) * unit}px) scale(${size})`;
      const frame = (transform: string) => ({ transform, zIndex: 20 });
      if (dropped?.id === id) {
        const { x, y } = HOLES[from]!;
        const start = at(x + dropped.offset.x / unit, y + dropped.offset.y / unit);
        element.animate([frame(start), frame('none')], { duration: 160, easing: 'ease-out' });
        continue;
      }
      // Hop by hop along the path it took, or straight back when a move is undone.
      const path = moved.path?.path.at(-1) === hole && moved.path.from === from ? moved.path.path : null;
      const frames = [frame(at(HOLES[from]!.x, HOLES[from]!.y))];
      let last = HOLES[from]!;
      for (const next of path ?? []) {
        const to = HOLES[next]!;
        const hop = !(last.neighbours as (number | null)[]).includes(next);
        frames.push(frame(at((last.x + to.x) / 2, (last.y + to.y) / 2, hop ? 1.35 : 1)), frame(at(to.x, to.y)));
        last = to;
      }
      if (!path) frames.push(frame('none'));
      element.animate(frames, { duration: HOP * (path?.length ?? 1), easing: 'linear' });
    }
  }, [pieces]);

  function press(event: TargetedPointerEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-hole]');
    if (!cell || drag.current || event.button !== 0 || event.ctrlKey) return;
    const from = Number(cell.dataset.hole);
    const piece = latest.current.pieces.find((p) => p.hole === from);
    if (!piece || !latest.current.movable.has(from)) return;
    // Picked at once, so that its targets are marked by the time the finger has moved.
    if (latest.current.selected !== from) {
      latest.current.onHole(from);
      ignoreClick.current = true;
    }
    const element = board.current!.querySelector<HTMLElement>(`[data-card="${piece.id}"]`)!;
    const piles: Piles = { open: [], shut: [] };
    const started = beginDrag(event, [element], element.parentElement!, {
      onLift: () => {
        aim(from, piles);
        return piles;
      },
      onEnd: ({ lifted, held: down, pile, offset }) => {
        drag.current = null;
        if (!lifted) return;
        board.current!.querySelectorAll('[data-open]').forEach((c) => c.removeAttribute('data-open'));
        // The browser may send a click when the button comes up.
        ignoreClick.current = true;
        const forget = () => setTimeout(() => (ignoreClick.current = false));
        if (down) window.addEventListener('pointerup', forget, { once: true });
        else forget();
        if (pile) {
          held.current = { id: piece.id, offset };
          latest.current.onDrop(from, Number(pile.dataset.hole));
        } else if (!reducedMotion()) {
          element.animate(
            [{ transform: `translate(${offset.x}px, ${offset.y}px)`, zIndex: 20 }, { transform: 'none', zIndex: 20 }],
            { duration: 220, easing: 'ease-out' },
          );
        }
      },
    });
    drag.current = { drag: started, from, id: piece.id, piles };
  }

  function click(event: TargetedMouseEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-hole]');
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return;
    }
    if (!cell) return;
    // Safari does not always do this for a tap.
    cell.focus({ preventScroll: true });
    latest.current.onHole(Number(cell.dataset.hole));
  }

  function key(event: TargetedKeyboardEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>('[data-hole]');
    if (!cell || event.altKey || event.ctrlKey || event.metaKey) return;
    const hole = Number(cell.dataset.hole);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) latest.current.onHole(hole);
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = toward(hole, event.key, column.current);
    if (next === null) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') column.current = HOLES[next]!.x;
    setCursor(next);
    cellOf(next).focus({ preventScroll: true });
  }

  function focus(hole: number) {
    // Kept while going up and down, as long as this hole is beside that column.
    if (Math.abs(HOLES[hole]!.x - column.current) > 0.5) column.current = HOLES[hole]!.x;
    setCursor(hole);
  }

  function cell(hole: number) {
    const piece = pieces.find((p) => p.hole === hole);
    const isSelected = selected === hole;
    const canMove = movable.has(hole);
    const isTarget = targets.has(hole);
    const name = [
      holeName(hole),
      piece?.name ?? 'empty',
      note(hole),
      isSelected && 'selected',
      canMove && 'can move',
      isTarget && 'can go here',
    ];
    return (
      <div
        key={hole}
        class="hole"
        style={place(hole)}
        role="gridcell"
        tabIndex={hole === stop ? 0 : -1}
        aria-label={name.filter(Boolean).join(', ')}
        aria-selected={isSelected}
        data-hole={hole}
        data-selected={isSelected || undefined}
        data-movable={canMove || undefined}
        // Not "true", which is what the card tables' rules for a target look for.
        data-target={isTarget ? '' : undefined}
        onFocus={() => focus(hole)}
      />
    );
  }

  return (
    <div ref={board} class="star">
      <Wood />
      <Trail trail={trail} />
      {pieces.map((piece) => (
        <div key={piece.id} class="spot" style={place(piece.hole)}>
          <div class="piece" data-card={piece.id} aria-hidden="true">
            <svg>
              <use href={pieceId(piece.colour)} />
            </svg>
          </div>
        </div>
      ))}
      <div
        role="grid"
        aria-label="Chinese Checkers board"
        onClick={click}
        onPointerDownCapture={() => (ignoreClick.current = false)}
        onPointerDown={press}
        onKeyDown={key}
      >
        {ROWS.map((holes, row) => (
          <div role="row" key={row}>
            {holes.map(cell)}
          </div>
        ))}
      </div>
    </div>
  );
}

interface Piles {
  open: HTMLElement[];
  shut: HTMLElement[];
}
