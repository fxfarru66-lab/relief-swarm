import type { DotShape } from './types';

/**
 * Dot shapes — one unit-space definition (±1) drives the WebGL sprite atlas,
 * the SVG export (`d`) and the 3D export (`poly` / `hole`, triangulated).
 * Glyph sets draw characters into the atlas instead; each dot picks one.
 */

type Pt = [number, number];

export interface VectorShape {
  label: string;
  /** SVG path in unit space. */
  d: string;
  rule?: 'evenodd';
  /** Outline for the 3D export. */
  poly: Pt[];
  hole?: Pt[];
}

export interface GlyphSet {
  label: string;
  chars: string;
}

const circlePts = (r: number, n: number): Pt[] =>
  Array.from({ length: n }, (_, i) => [
    r * Math.cos((i / n) * Math.PI * 2),
    r * Math.sin((i / n) * Math.PI * 2),
  ]);
const polyD = (pts: Pt[]) =>
  'M' + pts.map((p) => p.map((v) => +v.toFixed(4)).join(' ')).join('L') + 'Z';
const circD = (r: number) => `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0Z`;
const T = 0.27;
const PLUS: Pt[] = [
  [-T, -1],
  [T, -1],
  [T, -T],
  [1, -T],
  [1, T],
  [T, T],
  [T, 1],
  [-T, 1],
  [-T, T],
  [-1, T],
  [-1, -T],
  [-T, -T],
];
const rot = (pts: Pt[], a: number): Pt[] =>
  pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
const withD = (label: string, poly: Pt[]): VectorShape => ({ label, poly, d: polyD(poly) });

export const VECTOR_SHAPES = {
  circle: { label: 'Circle', d: circD(1), poly: circlePts(1, 20) },
  ring: {
    label: 'Ring',
    d: circD(1) + circD(0.56),
    rule: 'evenodd',
    poly: circlePts(1, 20),
    hole: circlePts(0.56, 20),
  },
  square: withD('Square', [
    [-0.82, -0.82],
    [0.82, -0.82],
    [0.82, 0.82],
    [-0.82, 0.82],
  ]),
  diamond: withD('Diamond', [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]),
  triangle: withD('Triangle', [
    [0, -0.95],
    [0.95, 0.7],
    [-0.95, 0.7],
  ]),
  hex: withD(
    'Hexagon',
    circlePts(1, 6).map(([x, y]): Pt => [y, x]),
  ),
  plus: withD('Plus', PLUS),
  cross: withD(
    'Cross',
    rot(
      PLUS.map(([x, y]): Pt => [x * 1.05, y * 1.05]),
      Math.PI / 4,
    ),
  ),
  line: withD('Dash', [
    [-1, -0.2],
    [1, -0.2],
    [1, 0.2],
    [-1, 0.2],
  ]),
} satisfies Record<string, VectorShape>;

export const GLYPH_SETS = {
  binary: { label: '01', chars: '01' },
  matrix: { label: 'Matrix', chars: 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜ0123456789' },
  cyr: { label: 'Cyrillic', chars: 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ' },
} satisfies Record<string, GlyphSet>;

export type VectorShapeId = keyof typeof VECTOR_SHAPES;
export type GlyphSetId = keyof typeof GLYPH_SETS;

/** Every shape in picker order: the vectors, then the glyph sets. */
export const SHAPE_IDS = [
  ...(Object.keys(VECTOR_SHAPES) as VectorShapeId[]),
  ...(Object.keys(GLYPH_SETS) as GlyphSetId[]),
] as const satisfies readonly DotShape[];

export const isGlyphSet = (s: DotShape): s is GlyphSetId => s in GLYPH_SETS;

export const vectorShape = (s: DotShape): VectorShape =>
  isGlyphSet(s) ? VECTOR_SHAPES.circle : VECTOR_SHAPES[s];

export const shapeLabel = (s: DotShape): string =>
  isGlyphSet(s) ? GLYPH_SETS[s].label : VECTOR_SHAPES[s].label;

/** The glyph font — the site's monospace stack, semibold. */
export const GLYPH_FAMILY = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const GLYPH_FONT = (px: number) => `600 ${px}px ${GLYPH_FAMILY}`;

export interface Atlas {
  canvas: HTMLCanvasElement;
  cols: number;
  rows: number;
  n: number;
}

/** Draw the sprite atlas: one 256 px cell for a vector shape, a 96 px grid of glyphs for a set. */
export async function buildAtlas(shape: DotShape): Promise<Atlas> {
  const cs = isGlyphSet(shape) ? GLYPH_SETS[shape] : null;
  if (cs) {
    try {
      await document.fonts.load(GLYPH_FONT(64), cs.chars);
    } catch {
      // Draw with whatever face is there.
    }
  }
  const n = cs ? [...cs.chars].length : 1;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const cell = n > 1 ? 96 : 256;
  const cv = document.createElement('canvas');
  cv.width = cols * cell;
  cv.height = rows * cell;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  g.fillStyle = '#fff';
  if (cs) {
    g.font = GLYPH_FONT(Math.round(cell * 0.78));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...cs.chars].forEach((ch, i) =>
      g.fillText(ch, ((i % cols) + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell + cell * 0.04),
    );
  } else {
    const s = vectorShape(shape);
    g.translate(cell / 2, cell / 2);
    g.scale((cell / 2) * 0.9, (cell / 2) * 0.9);
    g.fill(new Path2D(s.d), s.rule ?? 'nonzero');
  }
  return { canvas: cv, cols, rows, n };
}
