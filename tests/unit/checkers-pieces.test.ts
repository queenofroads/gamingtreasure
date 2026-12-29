import { describe, expect, it } from 'vitest';
import { checkers, type CheckersState } from '../../src/games/checkers/engine';
import { piecesOf, type Piece } from '../../src/games/checkers/pieces';
import { createRandom } from '../../src/lib/random';

/** The board that the pieces stand for, in the engine's letters. */
function boardOf(pieces: readonly Piece[]): string {
  const board = Array<string>(64).fill('.');
  for (const { square, side, king } of pieces) {
    expect(board[square], `two pieces on ${square}`).toBe('.');
    board[square] = king ? side.toUpperCase() : side;
  }
  return board.join('');
}

describe('piecesOf', () => {
  it('names twelve pieces a side', () => {
    const pieces = piecesOf(checkers.create(0, {}));
    const names = (side: string) => Array.from({ length: 12 }, (_, i) => `${side}${i + 1}`);
    expect(pieces.map((p) => p.id).sort()).toEqual([...names('d'), ...names('l')].sort());
    expect(pieces.every((p) => p.id[0] === p.side && !p.king)).toBe(true);
  });

  it('keeps each piece its id through 30 random games', () => {
    const random = createRandom(2024);
    let jumps = 0;
    let crownings = 0;
    for (let game = 0; game < 30; game++) {
      let state: CheckersState = checkers.create(0, {});
      let before = piecesOf(state);
      while (checkers.result(state) === 'playing') {
        const moves = checkers.legalMoves(state);
        const move = moves[Math.floor(random() * moves.length)]!;
        const mover = before.find((p) => p.square === move.from)!;
        state = checkers.apply(state, move);
        const after = piecesOf(state);

        expect(boardOf(after)).toBe(state.board);
        const moved = after.find((p) => p.id === mover.id)!;
        expect(moved.square).toBe(move.path.at(-1));
        if (moved.king && !mover.king) crownings++;
        for (const piece of after) {
          const was = before.find((p) => p.id === piece.id)!;
          // No piece comes back, changes sides or loses its crown, and only the mover moves.
          expect(was).toBeDefined();
          expect(piece.side).toBe(was.side);
          expect(piece.king || !was.king).toBe(true);
          if (piece.id !== mover.id) expect(piece).toEqual(was);
        }
        if (before.length - after.length > 1) jumps++;
        before = after;
      }
    }
    // The games must have tried what is hard to follow.
    expect(jumps).toBeGreaterThan(0);
    expect(crownings).toBeGreaterThan(0);
  });
});
