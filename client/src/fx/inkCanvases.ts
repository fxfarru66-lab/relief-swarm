import type { MutableRefObject } from 'react';
import { INK_FRAG, LOADER_FRAG, makeGl, paintText, uploadTex } from './ink';
import type { InkRefs, InkTile } from './useMoltenInk';

/** Prepare the ink canvases and repaint their masks whenever the page layout changes. */
export function prepareInkCanvases(
  refs: InkRefs,
  hero: HTMLElement,
  skip: boolean,
  tilesRef: MutableRefObject<readonly InkTile[]>,
) {
  const loaderEl = refs.loader.current;
  const lc = refs.loaderCanvas.current;
  const lg = !skip && lc ? makeGl(lc, LOADER_FRAG) : null;
  if ((skip || !lg) && loaderEl) loaderEl.style.display = 'none';

  const inkGl = refs.ink.current
    ? makeGl(refs.ink.current, '#define CURSOR_INK\n' + INK_FRAG)
    : null;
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
    x.fillStyle = '#f6d400';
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

  const boxes = {
    hero: { w: 1, h: 1 },
    name: { top: 1, h: 1 },
    works: { w: 1, h: 1 },
    foot: { w: 1, h: 1 },
  };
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
    boxes.hero = sizeCanvas(refs.ink.current, hero);
    if (refs.name.current) {
      const nr = refs.name.current.getBoundingClientRect();
      boxes.name = { top: nr.top - hero.getBoundingClientRect().top, h: Math.max(1, nr.height) };
    }
    sizeCanvas(lc, hero);
    boxes.works = sizeCanvas(refs.worksCanvas.current, refs.works.current);
    boxes.foot = sizeCanvas(refs.footCanvas.current, refs.foot.current);
    paintHeroMask();
    paintSignMask();
    paintTiles();
  };
  return { loaderEl, lg, inkGl, worksGl, footGl, dpr, boxes, layout };
}

export type InkCanvases = ReturnType<typeof prepareInkCanvases>;
