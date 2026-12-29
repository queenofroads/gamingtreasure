/**
 * The six chess pieces, in the style of the cover's king and knight. Each is told apart by its
 * outline alone: a ball for the pawn, battlements, a horse's head, a split pointed hat, a spread of
 * five points and, tallest, a cap with a cross. They stand on y = 6 in a box from -109 to 14.
 */
import { INK, SEAGLASS } from './shapes';

/** A foot, rounded on top, as wide as twice `half`. */
const foot = (half: number) => `<path d="M${-half} 6V1Q${-half}-7 ${8 - half}-7H${half - 8}Q${half}-7 ${half} 1V6Z"/>`;
/** The ring between a body and what it carries. */
const collar = (y: number, half: number) => `<rect x="${-half}" y="${y - 4.5}" width="${2 * half}" height="9" rx="4.5"/>`;
const STEP = '<path d="M-24-6V-12Q-24-16-20-16H20Q24-16 24-12V-6Z"/>';

/** The head of the cover's knight, brought down to stand on our foot. */
const HORSE =
  'M-22-20C-24-42-6-50-5-66C-13-61-19-62-24-57C-29-51-40-55-41-63C-42-70-33-76-28-88C-25-97-16-105-5-108L-3-121L7-109C27-103 34-82 32-60C31-42 24-32 23-20Z';
const HORSE_PLACE = 'translate(3 9.4) scale(.77)';

interface Shape {
  /** The outline, in parts that may overlap. */
  parts: string;
  /** Lines and dots drawn on it, in the colour of the edge. */
  detail: (edge: string) => string;
  /** Drawn over all in gold. */
  crest?: string;
}

const line = (d: string, edge: string, width = 3) =>
  `<path d="${d}" fill="none" stroke="${edge}" stroke-width="${width}" stroke-linecap="round" opacity=".75"/>`;

const SHAPES: Record<string, Shape> = {
  pawn: {
    parts:
      foot(25) +
      '<path d="M-19-6C-11-13-8-22-8-33H8C8-22 11-13 19-6Z"/>' +
      collar(-35, 16) +
      '<circle cy="-52" r="15"/>',
    detail: (edge) => line('M-18-6H18', edge) + line('M-12-35H12', edge),
  },
  rook: {
    parts:
      foot(31) +
      STEP +
      '<path d="M-19-15L-17-54H17L19-15Z"/>' +
      '<path d="M-29-52V-81H-16V-70H-6.5V-81H6.5V-70H16V-81H29V-52Z"/>',
    detail: (edge) => line('M-23-6H23', edge) + line('M-19-16H19', edge) + line('M-26-55H26', edge),
  },
  knight: {
    parts: foot(30) + `<path transform="${HORSE_PLACE}" d="${HORSE}"/>`,
    detail: (edge) =>
      line('M-19-6H19', edge) +
      `<g transform="${HORSE_PLACE}"><circle cx="-13" cy="-86" r="5" fill="${edge}"/>` +
      `<path d="M-36-64L-27-67M10-99C24-84 24-52 14-28" fill="none" stroke="${edge}" stroke-width="4.5" stroke-linecap="round" opacity=".75"/></g>`,
  },
  bishop: {
    parts:
      foot(29) +
      '<path d="M-21-6C-11-14-8-26-8-39H8C8-26 11-14 21-6Z"/>' +
      collar(-41, 18) +
      // The split in the hat is part of the outline.
      '<path d="M0-86C5-83 9-80 12-76L-1-61L6-55L18-69C21-64 21-58 19-53C16-46 9-43 0-43S-16-46-19-53C-23-65-13-77 0-86Z"/>' +
      '<circle cy="-89" r="7"/>',
    detail: (edge) => line('M-19-6H19', edge) + line('M-14-41H14', edge),
  },
  queen: {
    parts:
      foot(31) +
      STEP +
      '<path d="M-19-15C-9-28-9-40-11-52H11C9-40 9-28 19-15Z"/>' +
      collar(-53, 19) +
      '<path d="M-17-55L-34-83L-17-70L-15-91L-5-71L0-95L5-71L15-91L17-70L34-83L17-55Z"/>' +
      [[-34, -84], [-15, -92], [0, -96], [15, -92], [34, -84]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5"/>`).join(''),
    detail: (edge) => line('M-23-6H23', edge) + line('M-19-16H19', edge) + line('M-15-53H15', edge),
  },
  king: {
    parts:
      foot(31) +
      STEP +
      '<path d="M-19-15C-9-30-10-44-13-57H13C10-44 9-30 19-15Z"/>' +
      collar(-57, 19) +
      '<path d="M-14-60C-16-68-21-71-25-78C-17-85 17-85 25-78C21-71 16-68 14-60Z"/>' +
      '<path d="M-5-81V-87H-13V-97H-5V-104H5V-97H13V-87H5V-81Z"/>',
    detail: (edge) => line('M-23-6H23', edge) + line('M-19-16H19', edge) + line('M-15-57H15', edge) + line('M-22-77Q0-72 22-77', edge),
    crest: '<path d="M-5-81V-87H-13V-97H-5V-104H5V-97H13V-87H5V-81Z" fill="url(#g-gold)"/>',
  },
};

function symbol(colour: 'white' | 'black', kind: string): string {
  const { parts, detail, crest = '' } = SHAPES[kind]!;
  const edge = colour === 'white' ? INK : SEAGLASS;
  const face = `url(#g-${colour === 'white' ? 'ivory' : 'night'})`;
  return (
    `<symbol id="chess-${colour}-${kind}" viewBox="-59 -109 118 123" overflow="visible">` +
    '<ellipse cx="4" cy="4" rx="36" ry="8" fill="#06222A" opacity=".32"/>' +
    // The outline is drawn first and thick, and the face over it, so that only the outer edge shows.
    `<g fill="${edge}" stroke="${edge}" stroke-width="7" stroke-linejoin="round">${parts}</g>` +
    `<g fill="${face}">${parts}</g>${crest}${detail(edge)}</symbol>`
  );
}

export const CHESS_PIECES = (['white', 'black'] as const)
  .flatMap((colour) => Object.keys(SHAPES).map((kind) => symbol(colour, kind)))
  .join('');
