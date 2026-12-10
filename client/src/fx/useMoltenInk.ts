import { useEffect, useRef } from 'react';
import {
  LOADER_END,
  LOADER_FRAG,
  LOADER_REAL_SECONDS,
  INK_FRAG,
  T,
  clamp01,
  drawBlobs,
  easeInOut3,
  easeOut3,
  inkLife,
  makeGl,
  paintText,
  span,
  swooshAt,
  timeline,
  uploadTex,
  type Blob,
  type Gl,
} from './ink';

export interface InkTile {
  /** Short word painted on the colour tile the blob uncovers. */
  label: string;
  tile: string;
}

interface Options {
  skipLoader: boolean;
  tiles: readonly InkTile[];
  /** Showreel growth, 0 (inset card) → 1 (full bleed). */
  onReel?: (k: number) => void;
}

interface Trail extends Blob {
  born: number;
  hold: number;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Every liquid effect of the page in one requestAnimationFrame loop: the loader,
 * the hero ink (chrome where it crosses the wordmark), the showreel growth, the
 * manifesto edge, the tile-reveal blob and the footer ink. Purely decorative —
 * all canvases are aria-hidden, and with reduced motion or no WebGL the page
 * renders in its final, static state.
 */
export function useMoltenInk({ skipLoader, tiles, onReel }: Options) {
  const refs = {
    root: useRef<HTMLDivElement>(null),
    hero: useRef<HTMLElement>(null),
    loader: useRef<HTMLDivElement>(null),
    loaderCanvas: useRef<HTMLCanvasElement>(null),
    ink: useRef<HTMLCanvasElement>(null),
    name: useRef<HTMLSpanElement>(null),
    script: useRef<HTMLSpanElement>(null),
    gadget: useRef<HTMLDivElement>(null),
    reel: useRef<HTMLElement>(null),
    reelCard: useRef<HTMLDivElement>(null),
    about: useRef<HTMLElement>(null),
    edge: useRef<SVGPathElement>(null),
    works: useRef<HTMLElement>(null),
    worksCanvas: useRef<HTMLCanvasElement>(null),
    foot: useRef<HTMLElement>(null),
    footCanvas: useRef<HTMLCanvasElement>(null),
    sign: useRef<HTMLElement>(null),
  };
  const onReelRef = useRef(onReel);
  onReelRef.current = onReel;
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;

  useEffect(() => {
    const root = refs.root.current;
    const hero = refs.hero.current;
    if (!root || !hero) return;
    const still = prefersReducedMotion();
    const skip = skipLoader || still;
    let alive = true;

    const now = () => performance.now() / 1000;
    let t0 = now();
    const clock = () => (skip ? 99 : timeline(now() - t0));
    // Any key or click skips the rest of the loader.
    const skipIntro = () => {
      if (now() - t0 < LOADER_REAL_SECONDS) t0 = now() - LOADER_REAL_SECONDS;
    };
    window.addEventListener('keydown', skipIntro);
    window.addEventListener('pointerdown', skipIntro);

    const loaderEl = refs.loader.current;
    const lc = refs.loaderCanvas.current;
    const lg = !skip && lc ? makeGl(lc, LOADER_FRAG) : null;
    if ((skip || !lg) && loaderEl) loaderEl.style.display = 'none';

    const inkGl = refs.ink.current ? makeGl(refs.ink.current, INK_FRAG) : null;
    const worksGl = refs.worksCanvas.current ? makeGl(refs.worksCanvas.current, INK_FRAG) : null;
    const footGl = refs.footCanvas.current ? makeGl(refs.footCanvas.current, INK_FRAG) : null;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const sizeCanvas = (c: HTMLCanvasElement | null, box: HTMLElement | null) => {
      if (!c || !box) return { w: 1, h: 1 };
      const r = box.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      return { w, h };
    };
    const maskCanvas = (like: HTMLCanvasElement) => {
      const c = document.createElement('canvas');
      c.width = like.width;
      c.height = like.height;
      return { c, x: c.getContext('2d') };
    };

    const paintHeroMask = () => {
      if (!inkGl || !refs.ink.current) return;
      const { c, x } = maskCanvas(refs.ink.current);
      if (!x) return;
      const o = hero.getBoundingClientRect();
      for (const el of [refs.name.current, refs.script.current]) if (el) paintText(x, el, o, dpr);
      uploadTex(inkGl, c);
    };
    const paintSignMask = () => {
      const fc = refs.footCanvas.current;
      if (!footGl || !fc || !refs.foot.current || !refs.sign.current) return;
      const { c, x } = maskCanvas(fc);
      if (!x) return;
      paintText(x, refs.sign.current, refs.foot.current.getBoundingClientRect(), dpr);
      uploadTex(footGl, c);
    };
    const paintTiles = () => {
      const sec = refs.works.current;
      const cv = refs.worksCanvas.current;
      if (!worksGl || !sec || !cv) return;
      const { c, x } = maskCanvas(cv);
      if (!x) return;
      const o = sec.getBoundingClientRect();
      const list = tilesRef.current;
      x.scale(dpr, dpr);
      x.fillStyle = '#f05a46';
      x.fillRect(0, 0, c.width, c.height);
      sec.querySelectorAll<HTMLElement>('[data-card]').forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const tile = list[i % list.length];
        const ink = list[(i + 4) % list.length].tile;
        // Same rounded corners as the card, so no square tile peeks out.
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        x.save();
        x.beginPath();
        x.roundRect(r.left - o.left, r.top - o.top, r.width, r.height, radius);
        x.clip();
        x.fillStyle = tile.tile;
        x.fillRect(r.left - o.left, r.top - o.top, r.width, r.height);
        x.fillStyle = ink.toLowerCase() === tile.tile.toLowerCase() ? '#0d0d0d' : ink;
        x.font = `900 ${Math.round(r.width * 0.2)}px 'Inter Tight', system-ui, sans-serif`;
        x.textBaseline = 'middle';
        x.fillText(tile.label, r.left - o.left - r.width * 0.04, r.top - o.top + r.height * 0.5);
        x.restore();
      });
      uploadTex(worksGl, c);
    };

    let heroBox = { w: 1, h: 1 };
    let nameBox = { top: 1, h: 1 };
    let worksBox = { w: 1, h: 1 };
    let footBox = { w: 1, h: 1 };
    // The sign floats over the wordmark on purpose, never over the tagline.
    const placeGadget = () => {
      const gd = refs.gadget.current;
      const tag = hero.querySelector<HTMLElement>('.ink-tag');
      const cue = hero.querySelector<HTMLElement>('.ink-cue');
      if (!gd || !tag) return;
      gd.style.top = '';
      gd.style.width = '';
      const hr = hero.getBoundingClientRect();
      const cs = getComputedStyle(gd);
      let w = parseFloat(cs.width);
      const cy = parseFloat(cs.top);
      // The tagline and the call-to-action under it are both kept clear.
      const boxes = [tag, hero.querySelector<HTMLElement>('.ink-cta')]
        .filter((el): el is HTMLElement => Boolean(el))
        .map((el) => el.getBoundingClientRect());
      const tr = {
        right: Math.max(...boxes.map((b) => b.right)),
        bottom: Math.max(...boxes.map((b) => b.bottom)),
      };
      const tagBottom = tr.bottom - hr.top;
      if (tr.right - hr.left + 12 <= parseFloat(cs.left) - w / 2) return;
      const floor = (cue ? cue.getBoundingClientRect().top - hr.top : hr.height) - 12;
      let top = Math.max(cy, tagBottom + 16 + w / 2);
      if (top + w / 2 > floor) {
        w = Math.max(70, floor - tagBottom - 16);
        top = tagBottom + 16 + w / 2;
      }
      gd.style.width = `${w.toFixed(1)}px`;
      gd.style.top = `${top.toFixed(1)}px`;
    };
    const layout = () => {
      placeGadget();
      heroBox = sizeCanvas(refs.ink.current, hero);
      if (refs.name.current) {
        const nr = refs.name.current.getBoundingClientRect();
        nameBox = { top: nr.top - hero.getBoundingClientRect().top, h: Math.max(1, nr.height) };
      }
      sizeCanvas(lc, hero);
      worksBox = sizeCanvas(refs.worksCanvas.current, refs.works.current);
      footBox = sizeCanvas(refs.footCanvas.current, refs.foot.current);
      paintHeroMask();
      paintSignMask();
      paintTiles();
    };
    layout();
    void document.fonts?.ready.then(() => alive && layout());
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(layout);
    ro?.observe(root);

    let px = -1e4;
    let py = -1e4;
    let lastPx = -1e4;
    let lastPy = -1e4;
    const onMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const heroTrail: Trail[] = [];
    const footTrail: Trail[] = [];
    const pushTrail = (
      trail: Trail[],
      x: number,
      y: number,
      r: number,
      hold: number,
      born = now(),
    ) => {
      trail.push({ x, y, r, born, hold });
      if (trail.length > 64) trail.shift();
    };
    /**
     * Lay drops along the pointer's path, spaced under one radius apart so the
     * metaball shader melts them into one continuous stroke. A jump longer than
     * MAX_GAP (the pointer re-entering) starts a fresh stroke instead.
     */
    const MAX_GAP = 320;
    const stroke = (trail: Trail[], lx: number, ly: number, r: number, hold: number) => {
      const dx = px - lastPx;
      const dy = py - lastPy;
      const d = Math.hypot(dx, dy);
      const fresh = lastPx < -1e3 || d > MAX_GAP;
      const steps = fresh ? 1 : Math.min(16, Math.ceil(d / (r * 0.55)));
      for (let s = 1; s <= steps; s++) {
        const back = fresh ? 0 : 1 - s / steps;
        pushTrail(trail, lx - dx * back, ly - dy * back, r, hold);
      }
      lastPx = px;
      lastPy = py;
    };
    const chain = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }));
    let chainInit = false;
    const inView = (el: Element | null) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > -50 && r.top < window.innerHeight + 50;
    };

    let raf = 0;
    let wander = 0;
    let swooshU = 0;
    let lastReel = -1;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = clock();
      const tn = now();
      const vh = window.innerHeight;

      if (lg && loaderEl) {
        if (t < LOADER_END + 0.05) {
          const g = lg.gl;
          g.viewport(0, 0, g.canvas.width, g.canvas.height);
          g.uniform2f(lg.u('uRes'), g.canvas.width, g.canvas.height);
          g.uniform1f(lg.u('uDpr'), dpr);
          g.uniform1f(lg.u('uT'), t);
          g.drawArrays(g.TRIANGLES, 0, 3);
          loaderEl.style.opacity = String(1 - easeOut3(span(t, T.loaderOut)));
        } else if (loaderEl.style.display !== 'none') loaderEl.style.display = 'none';
      }

      const sk = refs.script.current;
      if (sk)
        sk.style.setProperty(
          '--w',
          `${(still ? 100 : easeInOut3(span(t, T.scriptWrite)) * 100).toFixed(1)}%`,
        );
      const gd = refs.gadget.current;
      if (gd) {
        const k = still ? 1 : easeOut3(span(t, T.gadgetIn));
        const bob = still ? 0 : Math.sin(tn * 1.3) * 6;
        const tilt = still ? 0 : Math.sin(tn * 0.7) * 2.5;
        gd.style.opacity = k.toFixed(3);
        gd.style.transform = `translate(-50%,calc(-50% + ${((1 - k) * 40 + bob).toFixed(1)}px)) rotate(${tilt.toFixed(2)}deg)`;
      }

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
        const lx = px - hr.left;
        const ly = py - hr.top;
        if (!still && t > T.heroIn + 0.4 && lx > 0 && ly > 0 && lx < heroBox.w && ly < heroBox.h) {
          const d = Math.hypot(px - lastPx, py - lastPy);
          if (d > 8) stroke(heroTrail, lx, ly, (20 + 12 * Math.min(1, d / 60)) * unit, 0.35);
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

      const reel = refs.reel.current;
      const card = refs.reelCard.current;
      if (reel && card) {
        const r = reel.getBoundingClientRect();
        const progress = clamp01(-r.top / (vh * 0.7));
        const k = still ? 1 : easeInOut3(progress);
        const ix = (1 - k) * 12;
        const iy = (1 - k) * 34;
        card.style.clipPath = `inset(${iy.toFixed(2)}% ${ix.toFixed(2)}% 0% ${ix.toFixed(2)}%)`;
        card.style.setProperty('--ix', `${ix.toFixed(2)}%`);
        if (Math.abs(progress - lastReel) > 0.01) {
          lastReel = progress;
          onReelRef.current?.(progress);
        }
      }

      const about = refs.about.current;
      if (about) {
        const r = about.getBoundingClientRect();
        const k = clamp01((vh - r.top) / (vh * 0.9));
        const edge = refs.edge.current;
        if (edge) {
          const bulge = (1 - k) * 100;
          edge.setAttribute(
            'd',
            `M0,${bulge.toFixed(1)} C25,${(bulge * 0.15).toFixed(1)} 75,${(bulge * 0.15).toFixed(1)} 100,${bulge.toFixed(1)} L100,101 L0,101 Z`,
          );
        }
        about.querySelectorAll<HTMLElement>('[data-line]').forEach((el, i) => {
          const p = still
            ? 1
            : easeOut3(
                clamp01((vh * 0.92 - el.getBoundingClientRect().top) / (vh * 0.25) - i * 0.05),
              );
          el.style.transform = `translateY(${((1 - p) * 105).toFixed(1)}%)`;
        });
      }

      const sec = refs.works.current;
      if (worksGl && sec && inView(sec)) {
        const r = sec.getBoundingClientRect();
        const inside = px > r.left && px < r.right && py > r.top && py < r.bottom;
        if (!still) wander += 0.004;
        const tw = still ? 0 : tn;
        const tx = inside ? px - r.left : worksBox.w * (0.5 + 0.36 * Math.sin(wander * 2.1));
        const ty = inside
          ? py - r.top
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

      const foot = refs.foot.current;
      if (footGl && foot && inView(foot)) {
        const r = foot.getBoundingClientRect();
        const lx = px - r.left;
        const ly = py - r.top;
        if (!still && lx > 0 && ly > 0 && lx < footBox.w && ly < footBox.h) {
          const d = Math.hypot(px - lastPx, py - lastPy);
          if (d > 8) stroke(footTrail, lx, ly, 26 + Math.min(1, d / 60) * 16, 0.6);
        }
        const blobs: Blob[] = [];
        const tw = still ? 0 : tn;
        const enter = still
          ? 1
          : clamp01((vh - r.top) / Math.max(1, Math.min(footBox.h, vh * 0.6)));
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
        drawBlobs(footGl, dpr, blobs.slice(0, 64), 0, [0.94, 0.353, 0.275], tn);
      }
    };
    // Run only while the tab is visible.
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      raf = document.hidden ? 0 : requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(frame);

    const gls: (Gl | null)[] = [lg, inkGl, worksGl, footGl];
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', skipIntro);
      window.removeEventListener('pointerdown', skipIntro);
      document.removeEventListener('visibilitychange', onVisibility);
      // Contexts stay alive on purpose: a StrictMode remount gets the same canvas back.
      for (const g of gls) if (g?.tex) g.gl.deleteTexture(g.tex);
    };
    // Refs are stable; the copy is read once per mount.
  }, [skipLoader]);

  return refs;
}
