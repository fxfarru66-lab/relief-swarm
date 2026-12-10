import { drawBlobs, type Blob, type Gl } from './ink';
import type { InkCanvases } from './inkCanvases';
import { clamp01, easeOut3, inkLife, swooshAt, T } from './inkMotion';
import { createInkStroke } from './inkStroke';
import { createStrokeField } from './inkStrokeField';

const BLACK = [0.05, 0.05, 0.05] as const;
const EMPTY: Blob[] = [];

/** The plume, intro flourish and cursor share a liquid surface and the wordmark mask. */
export function createHeroInk(hero: HTMLElement, gl: Gl, { boxes, dpr }: InkCanvases) {
  const field = createStrokeField(gl);
  const stroke = createInkStroke();
  const pair = Array.from({ length: 2 }, () => ({ x: 0, y: 0, radius: 0, alpha: 1 }));
  const flourish = Array.from({ length: 129 }, (_, i) => {
    const u = i / 128;
    const [x, y] = swooshAt(u);
    const t = u < 0.5 ? Math.cbrt(u / 4) : 1 - Math.cbrt((1 - u) / 4);
    return { x, y, radius: 31 * (0.88 + 0.2 * Math.sin(u * 9)), born: T.swoosh[0] + 1.2 * t };
  });
  let interactive = false;
  function onMove(e: PointerEvent) {
    if (!interactive || !e.isPrimary) return;
    const rect = hero.getBoundingClientRect();
    const scale = Math.max(0.5, boxes.name.h / 180);
    const samples = e.getCoalescedEvents?.();
    if (samples) {
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i];
        stroke.sample(p.clientX - rect.left, p.clientY - rect.top, p.timeStamp / 1000, scale);
      }
    }
    stroke.sample(e.clientX - rect.left, e.clientY - rect.top, e.timeStamp / 1000, scale);
  }
  hero.addEventListener('pointermove', onMove, { passive: true });
  hero.addEventListener('pointerleave', stroke.lift);
  hero.addEventListener('pointercancel', stroke.lift);
  window.addEventListener('blur', stroke.lift);

  function draw(t: number, tn: number) {
    interactive = t > T.heroIn + 0.4;
    if (!field || hero.getBoundingClientRect().bottom < -50) return;
    const name = boxes.name;
    const unit = name.h / 180;
    field.start(dpr);
    if (t >= T.heroIn) {
      const grow = easeOut3(clamp01((t - T.heroIn) / 0.5));
      for (let j = 0; j < 14; j++) {
        const u = j / 13;
        const p = pair[j % 2];
        p.x = boxes.hero.w * (0.3 + 0.14 * u) + Math.sin(tn * 1.7 - u * 4) * 6 * (1 - u);
        p.y =
          name.top + name.h * (0.04 - 0.38 * u + 0.11 * u * u) + Math.sin(tn * 2.1 - u * 3) * 3 * u;
        p.radius = (1 - u) * 48 * unit * grow;
        p.alpha = grow;
        if (j) field.add(pair[(j - 1) % 2], p);
      }
    }
    if (t >= T.swoosh[0] && t < T.swoosh[1] + 1.5) {
      for (let i = 0; i < flourish.length; i++) {
        const f = flourish[i];
        if (f.born > t) break;
        const k = inkLife(t - f.born, 1.2);
        const p = pair[i % 2];
        p.x = f.x * boxes.hero.w;
        p.y = name.top + f.y * name.h + (1 - k) * 18 * unit;
        p.radius = f.radius * unit * Math.sqrt(k);
        p.alpha = k;
        if (i) field.add(pair[(i - 1) % 2], p);
      }
    }
    stroke.visit(tn, field.add);
    field.finish();
    drawBlobs(gl, dpr, EMPTY, 0, BLACK, tn);
  }

  function dispose() {
    hero.removeEventListener('pointermove', onMove);
    hero.removeEventListener('pointerleave', stroke.lift);
    hero.removeEventListener('pointercancel', stroke.lift);
    window.removeEventListener('blur', stroke.lift);
    field?.dispose();
  }
  return { draw, dispose };
}
