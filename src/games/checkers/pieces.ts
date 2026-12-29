/** Which piece stands where. The board in the position has no names, so the moves are followed from the start. */
import { checkers, type CheckersState, type Side } from './engine';
import { captured } from './rules';

export interface Piece {
  /** 'd1' to 'd12' and 'l1' to 'l12', the same for as long as the piece is on the board. */
  id: string;
  square: number;
  king: boolean;
  side: Side;
}

/** The pieces at the start, numbered from the top left. */
function start(): Piece[] {
  const counts = { d: 0, l: 0 };
  return [...checkers.create(0, {}).board].flatMap((letter, square) => {
    if (letter !== 'd' && letter !== 'l') return [];
    return [{ id: `${letter}${++counts[letter]}`, square, king: false, side: letter }];
  });
}

export function piecesOf(state: CheckersState): Piece[] {
  let pieces = start();
  for (const [from, ...path] of state.moves) {
    const taken = captured({ from: from!, path });
    const mover = pieces.find((piece) => piece.square === from)!;
    pieces = pieces.filter((piece) => !taken.includes(piece.square));
    mover.square = path.at(-1)!;
    // Dark crowns on the top row, light on the bottom one.
    if (mover.square >> 3 === (mover.side === 'd' ? 0 : 7)) mover.king = true;
  }
  return pieces;
}
