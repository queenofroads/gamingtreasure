import SquareBoard from '../../src/table/SquareBoard';

/** A board with fixed marks: a picked piece, one it can take, an empty target, the last move and a check. */
const piece = (id: string, square: number) => ({
  id,
  square,
  name: id,
  drawing: (
    <svg viewBox="-10 -10 20 20">
      <circle r="6" />
    </svg>
  ),
});

export default function Squares() {
  return (
    <div class="table">
      <div class="board">
        <SquareBoard
          label="Test board"
          flipped={false}
          pieces={[piece('mine', 36), piece('theirs', 27), piece('king', 4)]}
          selected={36}
          targets={new Set([27, 28, 56])}
          movable={new Set([36])}
          last={[11, 27]}
          alert={4}
          squareName={(square) => `${'abcdefgh'[square % 8]}${8 - (square >> 3)}`}
          onSquare={() => {}}
          onDrop={() => {}}
        />
      </div>
    </div>
  );
}
