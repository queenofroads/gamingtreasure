/**
 * The six pieces of Chinese Checkers. Each has its own mark as well as its own colour, and from
 * Pearl to Night no two are alike in lightness, so they can be told apart in greyscale.
 */
import { COLOURS } from '../games/chinese-checkers/colours';

interface Look {
  /** From the lit side to the far one. */
  face: [string, string, string];
  edge: string;
  ink: string;
  mark: string;
}

const DARK = '#2B1A05';
const LIGHT = '#FFF6DF';
const path = (d: string) => (ink: string) => `<path d="${d}" fill="${ink}"/>`;

const LOOKS: Record<(typeof COLOURS)[number], Omit<Look, 'mark'> & { draw: (ink: string) => string }> = {
  Gold: {
    face: ['#FFE691', '#F5BC2E', '#D48F0C'],
    edge: '#7A4B04',
    ink: DARK,
    draw: path('M0-8L2.1-2.7L7.8-2.4L3.4 1.2L4.9 6.7L0 3.6L-4.9 6.7L-3.4 1.2L-7.8-2.4L-2.1-2.7Z'),
  },
  Plum: {
    face: ['#A77BB8', '#744684', '#4E2760'],
    edge: '#2E1239',
    ink: LIGHT,
    draw: path('M-5-5H5V5H-5Z'),
  },
  Teal: {
    face: ['#8FE0D2', '#35A795', '#1B7568'],
    edge: '#0A463D',
    ink: '#052F29',
    draw: path('M0-7L6.8 4.8H-6.8Z'),
  },
  Coral: {
    face: ['#F5826A', '#D9483A', '#A92A22'],
    edge: '#6B1812',
    ink: LIGHT,
    draw: (ink) => `<circle r="5" fill="none" stroke="${ink}" stroke-width="3.2"/>`,
  },
  Night: {
    face: ['#4C6390', '#22345A', '#0E1A36'],
    edge: '#040A18',
    ink: LIGHT,
    draw: path('M-2.2-7H2.2V-2.2H7V2.2H2.2V7H-2.2V2.2H-7V-2.2H-2.2Z'),
  },
  Pearl: {
    face: ['#FFFFFF', '#F4F6F4', '#CFD8D8'],
    edge: '#48606A',
    ink: '#17343F',
    draw: (ink) => `<circle r="4.6" fill="${ink}"/>`,
  },
};

const piece = (name: (typeof COLOURS)[number]) => {
  const { face, edge, ink, draw } = LOOKS[name];
  const id = name.toLowerCase();
  return (
    `<radialGradient id="g-cc-${id}" cx=".36" cy=".3" r=".8"><stop stop-color="${face[0]}"/><stop offset=".55" stop-color="${face[1]}"/><stop offset="1" stop-color="${face[2]}"/></radialGradient>` +
    `<symbol id="cc-${id}" viewBox="-16 -16 32 32" overflow="visible">` +
    `<ellipse cx="3" cy="5" rx="14" ry="11" fill="#06222A" opacity=".35"/>` +
    `<circle cy="1" r="14.5" fill="${edge}"/><circle cy="-.6" r="13" fill="url(#g-cc-${id})"/>` +
    `<g transform="translate(0 -.4)">${draw(ink)}</g>` +
    `<ellipse cx="-6" cy="-8.4" rx="3.4" ry="1.9" transform="rotate(-36 -6 -8.4)" fill="#fff" opacity=".75"/></symbol>`
  );
};

export const CHINESE_PIECES = COLOURS.map(piece).join('');
