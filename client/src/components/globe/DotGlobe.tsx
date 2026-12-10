import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './DotGlobe.css';
import { EARTH_BASE, loadEarthMaps } from './dot-globe/earth';
import { R, REF, buildMaskCanvas, flatSegs, generate, gridLines, ll } from './dot-globe/geo';
import { createScene, type GlobeScene } from './dot-globe/scene';
import { buildAtlas } from './dot-globe/shapes';
import { describeMarkers, markerRadius, type GlobeFocus, type GlobeMarker } from './markers';
import { FOCUS_DISTANCE, GLOBE, OPENING_VIEW } from './settings';

const COLORS = { hazard: '#ff3b30', warehouse: '#2dd4bf' } as const;
const ZOOM_MS = 1400;

interface Props {
  markers: readonly GlobeMarker[];
  /** When set, the camera turns to this place and zooms in; null returns to the slow spin. */
  focus: GlobeFocus | null;
  className?: string;
}

/** WebGL Earth (three r158) with flood-zone and warehouse markers. Mount only where WebGL is supported. */
export default function DotGlobe({ markers, focus, className = '' }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<GlobeScene | null>(null);
  const markerGroupRef = useRef<THREE.Group | null>(null);
  const zoomRef = useRef<{ from: number; to: number; t0: number } | null>(null);
  const stillRef = useRef(false);

  // Scene lifecycle: create once, run the loop only while on screen and the tab is visible.
  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stillRef.current = still;
    const settings = { ...GLOBE, autorotate: GLOBE.autorotate && !still };
    const api = createScene(THREE, OrbitControls, canvas, R, REF);
    apiRef.current = api;
    // The globe sits in a scrolling page: the mouse wheel must scroll the page,
    // never zoom (zoom is driven by `focus`). On touch screens the globe is not
    // draggable at all, so a swipe always scrolls.
    api.controls.enableZoom = false;
    if (window.matchMedia('(pointer: coarse)').matches) {
      api.controls.enabled = false;
      canvas.style.touchAction = 'pan-y';
      canvas.style.cursor = 'default';
    }
    api.camera.position.set(...ll(OPENING_VIEW.lng, OPENING_VIEW.lat, REF));
    const pts = generate(GLOBE.density, GLOBE.dist);
    api.setPoints(pts.pos, pts.scale, pts.rand);
    api.setGrid(flatSegs(gridLines(GLOBE.gridStep, GLOBE.meridians, GLOBE.parallels)));
    api.setMask(buildMaskCanvas());
    api.set(settings);
    const group = new THREE.Group();
    api.scene.add(group);
    markerGroupRef.current = group;

    let alive = true;
    void buildAtlas(GLOBE.shape).then((a) => alive && api.setAtlas(a.canvas, a.cols, a.rows, a.n));
    void loadEarthMaps(EARTH_BASE)
      .then((maps) => {
        if (!alive) return;
        api.setEarth(maps);
        api.set(settings);
      })
      .catch(() => undefined); // Maps missing: the starfield + glow still render; markers stay visible.

    const fit = () => api.resize(box.clientWidth, box.clientHeight);
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    fit();

    let raf = 0;
    const loop = (now: number) => {
      const zoom = zoomRef.current;
      if (zoom) {
        const k = Math.min(1, (now - zoom.t0) / ZOOM_MS);
        const eased = 1 - Math.pow(1 - k, 3);
        api.camera.position.setLength(zoom.from + (zoom.to - zoom.from) * eased);
        if (k >= 1) zoomRef.current = null;
      }
      if (!still) {
        const pulse = 1 + 0.25 * Math.sin(now / 320);
        group.children.forEach((m) => m.userData.kind === 'hazard' && m.scale.setScalar(pulse));
      }
      api.frame(still ? 0 : now);
      raf = requestAnimationFrame(loop);
    };
    const run = (on: boolean) => {
      if (on && !raf) raf = requestAnimationFrame(loop);
      if (!on && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    let onScreen = false;
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      run(onScreen && !document.hidden);
    });
    io.observe(box);
    const onVisibility = () => run(onScreen && !document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      alive = false;
      run(false);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      api.dispose();
      apiRef.current = null;
      markerGroupRef.current = null;
    };
  }, []);

  // Markers: rebuilt when the hazard/warehouse list changes.
  useEffect(() => {
    const group = markerGroupRef.current;
    if (!group) return;
    group.children.forEach((child) => {
      const mesh = child as THREE.Mesh;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    group.clear();
    for (const marker of markers) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(markerRadius(marker), 16, 12),
        new THREE.MeshBasicMaterial({ color: COLORS[marker.kind] }),
      );
      mesh.position.set(...ll(marker.lng, marker.lat, R * 1.004));
      mesh.userData.kind = marker.kind;
      mesh.renderOrder = 5;
      group.add(mesh);
    }
  }, [markers]);

  // Focus: turn to the place and zoom in, or zoom back out and resume the spin.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const now = performance.now();
    const from = api.camera.position.length();
    if (focus) {
      api.tweenTo(ll(focus.lng, focus.lat));
      api.controls.autoRotate = false;
      zoomRef.current = { from, to: FOCUS_DISTANCE, t0: now };
    } else {
      api.controls.autoRotate = GLOBE.autorotate && !stillRef.current;
      zoomRef.current = { from, to: REF, t0: now };
    }
  }, [focus]);

  const label = focus
    ? `Globe focused on ${focus.label}. ${describeMarkers(markers)}.`
    : `Rotating globe of Earth. ${describeMarkers(markers)}. Drag to rotate.`;

  return (
    <div ref={boxRef} className={`dot-globe ${className}`} style={{ background: GLOBE.bg }}>
      <canvas ref={canvasRef} className="dot-globe-canvas" role="img" aria-label={label} />
    </div>
  );
}
