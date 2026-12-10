/** Paint an element's text, in white, into a mask canvas at its on-screen place. */
export function paintText(
  ctx: CanvasRenderingContext2D,
  el: HTMLElement,
  origin: DOMRect,
  dpr: number,
) {
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const ls = parseFloat(cs.letterSpacing);
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) c.letterSpacing = `${Number.isNaN(ls) ? 0 : ls}px`;
  const m = ctx.measureText('Hg');
  const ascent = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8;
  const descent = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.2;
  const pad = (r.height - (ascent + descent)) / 2;
  const raw = el.textContent ?? '';
  const txt = cs.textTransform === 'uppercase' ? raw.toUpperCase() : raw;
  ctx.fillText(txt, r.left - origin.left, r.top - origin.top + pad + ascent);
  ctx.restore();
}
