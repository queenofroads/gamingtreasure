/** Which piece stands where. The board in the position has no names, so the moves are followed from the start. */
import { chess, type ChessState, type Side } from './engine';

export type Kind = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export interface Piece {
  /**
   * Its side, letter and number among its like at the start, such as 'wp1' or 'bn2': the same for as
   * long as it is on the board, even once a pawn has been promoted.
   */
  id: string;
  square: number;
  kind: Kind;
  side: Side;
}

export const KINDS: Record<string, Kind> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

/** The pieces at the start, numbered from the top left. */
function start(): Piece[] {
  const counts: Record<string, number> = {};
  return [...chess.create(0, {}).board].flatMap((letter, square) => {
    if (letter === '.') return [];
    const side: Side = letter === letter.toUpperCase() ? 'w' : 'b';
    const name = side + letter.toLowerCase();
    counts[name] = (counts[name] ?? 0) + 1;
    return [{ id: `${name}${counts[name]}`, square, kind: KINDS[letter.toLowerCase()]!, side }];
  });
}

const squareAt = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);

/** Every move from the start: what is left standing, and what has been taken. */
function follow(state: ChessState): { pieces: Piece[]; taken: Piece[] } {
  const pieces = new Map(start().map((piece) => [piece.square, piece]));
  const taken: Piece[] = [];
  const shift = (from: number, to: number) => {
    const piece = pieces.get(from)!;
    pieces.delete(from);
    piece.square = to;
    pieces.set(to, piece);
  };
  for (const turn of state.moves) {
    const from = squareAt(turn);
    const to = squareAt(turn.slice(2));
    const mover = pieces.get(from)!;
    // A pawn that changes column onto an empty square takes the pawn it passes.
    const passed = mover.kind === 'pawn' && from % 8 !== to % 8 && !pieces.has(to);
    const victim = passed ? (from & 56) + (to % 8) : to;
    const gone = pieces.get(victim);
    if (gone) {
      pieces.delete(victim);
      taken.push(gone);
    }
    shift(from, to);
    // Castling: the king goes two squares and the rook jumps over it.
    if (mover.kind === 'king' && Math.abs(to - from) === 2) {
      shift(to > from ? to + 1 : to - 2, to > from ? to - 1 : to + 1);
    }
    const promotion = turn[4];
    if (promotion) mover.kind = KINDS[promotion]!;
  }
  return { pieces: [...pieces.values()], taken };
}

/** The pieces on the board, in an order that never changes. */
export const piecesOf = (state: ChessState): Piece[] => follow(state).pieces.sort((a, b) => (a.id < b.id ? -1 : 1));

/** The pieces taken, each as it was when it was taken, the first first. */
export const takenOf = (state: ChessState): Piece[] => follow(state).taken;
