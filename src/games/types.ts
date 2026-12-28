export type Category = 'cards' | 'board' | 'puzzles';

export interface GameInfo {
  slug: string;
  name: string;
  category: Category;
  players: string;
  aliases: string[];
  blurb: string;
  ready: boolean;
}

export interface Engine<S, M> {
  version: number;
  create(seed: number, options: unknown): S;
  legalMoves(s: S): M[];
  apply(s: S, m: M): S;
  result(s: S): 'playing' | 'won' | 'lost' | 'draw';
}
