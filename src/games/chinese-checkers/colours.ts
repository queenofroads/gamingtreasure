/** The six colours, by the point of the star whose pieces they are: clockwise from the bottom one. */
export const COLOURS = ['Gold', 'Plum', 'Teal', 'Coral', 'Night', 'Pearl'] as const;

/** The drawing of a piece of this point's colour, which the page holds. */
export const pieceId = (point: number) => `#cc-${COLOURS[point]!.toLowerCase()}`;
