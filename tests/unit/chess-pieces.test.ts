import { describe, expect, it } from 'vitest';
import { chess, type ChessState } from '../../src/games/chess/engine';
import { piecesOf, takenOf, type Piece } from '../../src/games/chess/pieces';
import { createRandom } from '../../src/lib/random';

const LETTER = { king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p' } as const;
const at = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]!);
const letterOf = (p: Piece) => (p.side === 'w' ? LETTER[p.kind].toUpperCase() : LETTER[p.kind]);
const boardOf = (pieces: Piece[]) => {
  const board = Array<string>(64).fill('.');
  for (const p of pieces) board[p.square] = letterOf(p);
  return board.join('');
};

function play(turns: string): ChessState {
  let s = chess.create(0, {});
  for (const t of turns.split(' ')) {
    const next = chess.apply(s, {
      from: at(t),
      to: at(t.slice(2)),
      ...(t.length > 4 && { promotion: t.slice(4) as 'q' }),
    });
    if (next === s) throw new Error(`Not legal: ${t}`);
    s = next;
  }
  return s;
}
const on = (s: ChessState, name: string) => piecesOf(s).find((p) => p.square === at(name));

describe('piecesOf', () => {
  it('starts with 32 pieces on the board of the engine, each with an id of its own', () => {
    const s = chess.create(0, {});
    const pieces = piecesOf(s);
    expect(pieces).toHaveLength(32);
    expect(new Set(pieces.map((p) => p.id)).size).toBe(32);
    expect(boardOf(pieces)).toBe(s.board);
    expect(on(s, 'b1')).toMatchObject({ kind: 'knight', side: 'w' });
    expect(on(s, 'd8')).toMatchObject({ kind: 'queen', side: 'b' });
  });

  it('moves the rook as well when the king castles, to either side', () => {
    const before = play('e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 d2d3 c8g4 b1c3 d8d7 c1e3');
    const after = play('e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 d2d3 c8g4 b1c3 d8d7 c1e3 e8c8 e1g1');
    expect(on(after, 'g1')!.id).toBe(on(before, 'e1')!.id);
    expect(on(after, 'f1')!.id).toBe(on(before, 'h1')!.id);
    expect(on(after, 'c8')!.id).toBe(on(before, 'e8')!.id);
    expect(on(after, 'd8')!.id).toBe(on(before, 'a8')!.id);
    expect(boardOf(piecesOf(after))).toBe(after.board);
  });

  it('takes the pawn that was passed by', () => {
    const s = play('e2e4 a7a6 e4e5 d7d5 e5d6');
    expect(boardOf(piecesOf(s))).toBe(s.board);
    expect(on(s, 'd5')).toBeUndefined();
    expect(takenOf(s).map((p) => [p.side, p.kind])).toEqual([['b', 'pawn']]);
  });

  it('keeps the id of a promoted pawn and changes its kind', () => {
    const start = 'a2a4 b7b5 a4b5 g8f6 b5b6 f6g8 b6b7 g8f6';
    const pawn = on(play(start), 'b7')!;
    for (const [letter, kind] of [['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']]) {
      const s = play(`${start} b7a8${letter}`);
      expect(on(s, 'a8')).toEqual({ id: pawn.id, square: at('a8'), kind, side: 'w' });
      expect(takenOf(s).map((p) => p.kind).sort()).toEqual(['pawn', 'rook']);
    }
  });

  it('agrees with the board through 200 random games, and no id changes hands', () => {
    const random = createRandom(7);
    const seen = { castling: 0, passing: 0, promotion: 0 };
    for (let game = 0; game < 200; game++) {
      let s = chess.create(0, {});
      const first = new Map(piecesOf(s).map((p) => [p.id, p]));
      let before = piecesOf(s);
      for (;;) {
        const moves = chess.legalMoves(s);
        if (!moves.length) break;
        // Promotions, castling and taking in passing are rare by chance, so they are favoured.
        const rare = moves.filter(
          (m) => m.promotion || m.to === s.enPassant || (s.board[m.from]!.toLowerCase() === 'k' && Math.abs(m.to - m.from) === 2),
        );
        const move = rare.length && random() < 0.7 ? rare[Math.floor(random() * rare.length)]! : moves[Math.floor(random() * moves.length)]!;
        const castles = s.board[move.from]!.toLowerCase() === 'k' && Math.abs(move.to - move.from) === 2;
        if (castles) seen.castling++;
        if (move.to === s.enPassant && s.board[move.from]!.toLowerCase() === 'p') seen.passing++;
        if (move.promotion) seen.promotion++;
        s = chess.apply(s, move);
        const now = piecesOf(s);
        expect(boardOf(now)).toBe(s.board);
        const moved: Piece[] = [];
        for (const piece of now) {
          const was = before.find((p) => p.id === piece.id)!;
          expect(piece.side).toBe(was.side);
          if (piece.kind !== was.kind) expect([was.kind, piece.square]).toEqual(['pawn', move.to]);
          if (piece.square !== was.square) moved.push(was);
          else expect(piece.kind).toBe(was.kind);
        }
        expect(moved.map((p) => p.square)).toContain(move.from);
        expect(moved).toHaveLength(castles ? 2 : 1);
        expect(takenOf(s).length + now.length).toBe(first.size);
        before = now;
      }
    }
    expect(seen.castling).toBeGreaterThan(20);
    expect(seen.passing).toBeGreaterThan(20);
    expect(seen.promotion).toBeGreaterThan(100);
  }, 120_000);

});
