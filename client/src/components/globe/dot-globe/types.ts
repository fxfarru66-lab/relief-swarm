/**
 * Dot Globe settings — every knob of the tool, one flat record (the
 * shape its `state` had), so a saved look, a share link and the embed export
 * all carry the same object.
 */

/** `dots` draws point sprites on the land; the rest shade one sphere. */
export type GlobeStyle = 'dots' | 'real' | 'flat' | 'contour' | 'holo';

/** Vector sprite shapes, then the three glyph sets. */
export type DotShape =
  | 'circle'
  | 'ring'
  | 'square'
  | 'diamond'
  | 'triangle'
  | 'hex'
  | 'plus'
  | 'cross'
  | 'line'
  | 'binary'
  | 'matrix'
  | 'cyr';

/** How points are laid on the sphere before the land mask culls them. */
export type DotLayout = 'fib' | 'rows' | 'rand';

export type DotColorMode = 'solid' | 'gradient' | 'random';

export interface DotGlobeSettings {
  style: GlobeStyle;
  // Realistic — sun (camera-relative, degrees), clouds, city lights.
  sunAz: number;
  sunEl: number;
  clouds: number;
  cloudSpeed: number;
  nightLights: boolean;
  stars: boolean;
  // Flat map.
  landCol: string;
  oceanCol: string;
  outline: boolean;
  outlineCol: string;
  shade: number;
  // Flat / contour / hologram coast line, contour land tone, hologram scan.
  lineW: number;
  landFill: number;
  scan: number;
  rim: number;
  // Dots.
  shape: DotShape;
  density: number;
  dist: DotLayout;
  size: number;
  variation: number;
  opacity: number;
  back: number;
  twinkle: number;
  colorMode: DotColorMode;
  colA: string;
  colB: string;
  mix: number;
  // Graticule.
  grid: boolean;
  meridians: boolean;
  parallels: boolean;
  gridStep: number;
  gridOp: number;
  gridBack: number;
  gridCol: string;
  // Sphere + scene.
  fill: boolean;
  fillCol: string;
  fillOp: number;
  glow: number;
  glowCol: string;
  bg: string;
  autorotate: boolean;
  speed: number;
  /** PNG / SVG export without the background. */
  transparentExport: boolean;
}

/** What the scene itself reads (everything but the layout + export knobs). */
export type SceneSettings = Omit<
  DotGlobeSettings,
  'shape' | 'density' | 'dist' | 'gridStep' | 'transparentExport'
>;
