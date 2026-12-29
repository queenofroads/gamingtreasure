/**
 * The rules keep no record of moves, so the table adds the last one to the position. It is then
 * saved, undone and picked up by other pages along with the game, and stays marked on the board.
 */
import type { TurnEngine } from '../types';
import { HOLES, chineseCheckers, isChineseCheckersState, type ChineseCheckersState, type Move } from './engine';

export interface LastMove {
  seat: number;
  from: number;
  /** Every landing in order, the last one where the piece stopped. */
  path: number[];
}

/** `last` is missing before the first move, and null after a pass. */
export type Remembered = ChineseCheckersState & { last?: LastMove | null };

export const remembering: TurnEngine<Remembered, Move> = {
  ...chineseCheckers,
  create: chineseCheckers.create,
  apply(s, move) {
    const next = chineseCheckers.apply(s, move);
    if (next === s) return s;
    const last = move.type === 'move' ? { seat: s.turn, from: move.from, path: [...move.path] } : null;
    return { ...next, last };
  },
};

const isHole = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < HOLES.length;

export function isRemembered(d: unknown): d is Remembered {
  if (!isChineseCheckersState(d)) return false;
  const { last } = d as Remembered;
  if (last === undefined || last === null) return true;
  return (
    typeof last === 'object' &&
    Number.isInteger(last.seat) &&
    last.seat >= 0 &&
    last.seat < d.players &&
    isHole(last.from) &&
    Array.isArray(last.path) &&
    last.path.length > 0 &&
    last.path.every(isHole)
  );
}
