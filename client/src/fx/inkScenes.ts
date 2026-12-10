import { drawBlobs, type Blob } from './ink';
import { T, clamp01, easeInOut3, easeOut3, inkLife, span, swooshAt } from './inkMotion';
import { pushTrail, type InkBrush, type Trail } from './inkBrush';
import type { InkCanvases } from './inkCanvases';
import type { InkRefs } from './useMoltenInk';

const inView = (el: Element | null) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.bottom > -50 && r.top < window.innerHeight + 50;
};

/** Keep the hero trail, tile reveal and footer pool in sync across animation frames. */
export function createInkScenes(
  refs: InkRefs,
  hero: HTMLElement,
  canvases: InkCanvases,
  brush: InkBrush,
  still: boolean,
) {
  const { inkGl, worksGl, footGl, dpr, boxes } = canvases;
  const heroTrail: Trail[] = [];
  const footTrail: Trail[] = [];
  const chain = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }));
  let chainInit = false;
  let wander = 0;
  let swooshU = 0;

  function drawHero(t: number, tn: number) {
    const { hero: heroBox, name: nameBox } = boxes;
    if (inkGl && inView(hero)) {
      const hr = hero.getBoundingClientRect();
      const blobs: Blob[] = [];
      const unit = nameBox.h / 180;
      if (!still && t >= T.heroIn) {
        const dropK = easeOut3(span(t, [T.heroIn, T.heroIn + 0.5]));
        for (let j = 0; j < 14; j++) {
          const u = j / 13;
          const wob = Math.sin(tn * 1.7 - u * 4) * 6 * (1 - u);
          blobs.push({
            x: heroBox.w * (0.3 + 0.14 * u) + wob,
            y:
              nameBox.top +
              nameBox.h * (0.04 - 0.38 * u + 0.11 * u * u) +
              Math.sin(tn * 2.1 - u * 3) * 3 * u,
            r: Math.max(14, 42 * (1 - u)) * unit * dropK,
          });
        }
        if (t < T.swoosh[1] + 0.05) {
          const u = easeInOut3(span(t, T.swoosh));
          const step = 38 * unit;
          while (swooshU < u) {
            const p = swooshAt(swooshU);
            const hx = p[0] * heroBox.w;
            const hy = nameBox.top + p[1] * nameBox.h;
            const last = heroTrail[heroTrail.length - 1];
            if (!last || Math.hypot(last.x - hx, last.y - hy) >= step)
              pushTrail(
                heroTrail,
                hx,
                hy,
                31 * unit * (0.88 + 0.2 * Math.sin(swooshU * 9)),
                1.2,
                tn - (t - T.swoosh[0]) + swooshU * 1.6,
              );
            swooshU += 0.004;
          }
        }
      }
      const lx = brush.x - hr.left;
      const ly = brush.y - hr.top;
      if (!still && t > T.heroIn + 0.4 && lx > 0 && ly > 0 && lx < heroBox.w && ly < heroBox.h) {
        const d = brush.distance;
        if (d > 8) brush.stroke(heroTrail, lx, ly, (20 + 12 * Math.min(1, d / 60)) * unit, 0.35);
      }
      for (let i = heroTrail.length - 1; i >= 0; i--) {
        const b = heroTrail[i];
        const k = inkLife(tn - b.born, b.hold);
        if (k <= 0) {
          heroTrail.splice(i, 1);
          continue;
        }
        blobs.push({ x: b.x, y: b.y + (1 - k) * 18 * unit, r: b.r * Math.sqrt(k) });
      }
      drawBlobs(inkGl, dpr, blobs.slice(-64), 0, [0.05, 0.05, 0.05], tn);
    }
  }

  function drawWorks(tn: number, vh: number) {
    const worksBox = boxes.works;
    const sec = refs.works.current;
    if (worksGl && sec && inView(sec)) {
      const r = sec.getBoundingClientRect();
      const inside = brush.x > r.left && brush.x < r.right && brush.y > r.top && brush.y < r.bottom;
      if (!still) wander += 0.004;
      const tw = still ? 0 : tn;
      const tx = inside ? brush.x - r.left : worksBox.w * (0.5 + 0.36 * Math.sin(wander * 2.1));
      const ty = inside
        ? brush.y - r.top
        : clamp01((vh * 0.5 - r.top) / Math.max(1, worksBox.h)) * worksBox.h +
          Math.sin(wander * 3.3) * worksBox.h * 0.08;
      if (!chainInit) {
        chain.forEach((c) => {
          c.x = tx;
          c.y = ty;
        });
        chainInit = true;
      }
      chain.forEach((c, i) => {
        const lead = i === 0 ? { x: tx, y: ty } : chain[i - 1];
        const k = still ? 1 : i === 0 ? 0.06 : 0.2;
        c.x += (lead.x - c.x) * k;
        c.y += (lead.y - c.y) * k;
      });
      const base = Math.min(worksBox.w, 1400) * 0.155;
      const blobs: Blob[] = chain.map((c, i) => ({
        x: c.x,
        y: c.y,
        r: base * (1 - i * 0.08) * (1 + 0.12 * Math.sin(tw * 2.3 + i * 1.7)),
      }));
      const head = chain[0];
      for (let j = 0; j < 2; j++) {
        const a = tw * (0.9 + j * 0.5) + j * 2.4;
        blobs.push({
          x: head.x + Math.cos(a) * base * 0.75,
          y: head.y + Math.sin(a) * base * 0.6,
          r: base * (0.42 - j * 0.08),
        });
      }
      drawBlobs(worksGl, dpr, blobs, 1, [0, 0, 0], tn);
    }
  }

  function drawFooter(tn: number, vh: number) {
    const footBox = boxes.foot;
    const foot = refs.foot.current;
    if (footGl && foot && inView(foot)) {
      const r = foot.getBoundingClientRect();
      const lx = brush.x - r.left;
      const ly = brush.y - r.top;
      if (!still && lx > 0 && ly > 0 && lx < footBox.w && ly < footBox.h) {
        const d = brush.distance;
        if (d > 8) brush.stroke(footTrail, lx, ly, 26 + Math.min(1, d / 60) * 16, 0.6);
      }
      const blobs: Blob[] = [];
      const tw = still ? 0 : tn;
      const enter = still ? 1 : clamp01((vh - r.top) / Math.max(1, Math.min(footBox.h, vh * 0.6)));
      const sx = Math.min(
        footBox.w * 0.8,
        Math.max(footBox.w * 0.2, chainInit ? chain[0].x : footBox.w * 0.5),
      );
      const poolY = footBox.h * 0.36;
      const p1 = clamp01(enter / 0.45);
      const p2 = easeOut3(clamp01((enter - 0.3) / 0.7));
      if (p1 > 0 && p2 < 0.85) {
        const len = p1 * poolY;
        const sr = 14 + 12 * (1 - p2 / 0.85);
        for (let y = -20; y < len; y += sr * 1.2)
          blobs.push({ x: sx + Math.sin(y * 0.02 + tw * 2) * 4, y, r: sr });
      }
      if (p2 > 0) {
        const spread = 30 + p2 * footBox.w * 0.5;
        const n = Math.min(40, Math.max(2, Math.ceil((2 * spread) / 34)));
        for (let j = 0; j <= n; j++) {
          const u = j / n;
          const bx = sx - spread + u * 2 * spread + Math.sin(tw * 0.3) * 40;
          const taper = Math.sin(Math.PI * u);
          blobs.push({
            x: bx,
            y: poolY + Math.sin(bx * 0.008 + tw * 0.8) * 12 + (u - 0.5) * 30,
            r: (26 + 18 * taper) * (0.7 + 0.3 * p2),
          });
        }
      }
      const room = 64 - blobs.length;
      for (let i = footTrail.length - 1; i >= 0; i--) {
        const b = footTrail[i];
        const k = inkLife(tn - b.born, b.hold);
        if (k <= 0) {
          footTrail.splice(i, 1);
          continue;
        }
        if (footTrail.length - i <= room)
          blobs.push({ x: b.x, y: b.y + (1 - k) * 22, r: b.r * Math.sqrt(k) });
      }
      drawBlobs(footGl, dpr, blobs.slice(0, 64), 0, [0.965, 0.83, 0], tn);
    }
  }

  return { drawHero, drawWorks, drawFooter };
}
