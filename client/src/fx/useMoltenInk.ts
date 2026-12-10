import { useEffect, useRef } from 'react';
import type { Gl } from './ink';
import {
  LOADER_END,
  LOADER_REAL_SECONDS,
  T,
  clamp01,
  easeInOut3,
  easeOut3,
  span,
  timeline,
} from './inkMotion';
import { createInkBrush, now } from './inkBrush';
import { prepareInkCanvases } from './inkCanvases';
import { createInkScenes } from './inkScenes';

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

    let t0 = now();
    const clock = () => (skip ? 99 : timeline(now() - t0));
    // Any key or click skips the rest of the loader.
    const skipIntro = () => {
      if (now() - t0 < LOADER_REAL_SECONDS) t0 = now() - LOADER_REAL_SECONDS;
    };
    window.addEventListener('keydown', skipIntro);
    window.addEventListener('pointerdown', skipIntro);

    const canvases = prepareInkCanvases(refs, hero, skip, tilesRef);
    const { loaderEl, lg, inkGl, worksGl, footGl, dpr, layout } = canvases;
    layout();
    void document.fonts?.ready.then(() => alive && layout());
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(layout);
    ro?.observe(root);

    const brush = createInkBrush();
    window.addEventListener('pointermove', brush.onMove, { passive: true });
    const { heroInk, drawWorks, drawFooter } = createInkScenes(refs, hero, canvases, brush, still);

    let raf = 0;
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

      heroInk?.draw(t, tn);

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

      drawWorks(tn, vh);
      drawFooter(tn, vh);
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
      heroInk?.dispose();
      window.removeEventListener('pointermove', brush.onMove);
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

export type InkRefs = ReturnType<typeof useMoltenInk>;
