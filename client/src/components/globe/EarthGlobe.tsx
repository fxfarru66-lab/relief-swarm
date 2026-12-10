import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  describeMarkers,
  markerColor,
  markerRadius,
  toVector,
  type GlobeFocus,
  type GlobeMarker,
} from './markers';
import { addEarthToScene, EARTH_RADIUS } from './scene';
import './globe.css';

const FAR = 330;
const NEAR = 215;
const FLY_MS = 1700;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Props {
  markers: readonly GlobeMarker[];
  /** When set, the camera flies there and moves closer; null returns to a slow spin. */
  focus: GlobeFocus | null;
  /** Where the camera starts looking (the worst live disaster), before any flight. */
  home?: { lat: number; lng: number } | null;
  className?: string;
}

/** Photographic Earth (NASA Blue Marble) with live disaster markers. Mount only where WebGL works. */
export default function EarthGlobe({ markers, focus, home = null, className = '' }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    markers: THREE.Group;
    fly: (to: GlobeFocus | null) => void;
    face: (at: { lat: number; lng: number }) => void;
  } | null>(null);
  const homeRef = useRef(home);
  homeRef.current = home;
  const flown = useRef(false);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      canvas.hidden = true;
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 1, 2000);
    const start = homeRef.current ?? { lat: 20, lng: 40 };
    camera.position.set(...toVector(start.lat, start.lng, FAR));

    const { night, markerGroup, sun } = addEarthToScene(scene, camera, renderer, box);
    const sunDir = new THREE.Vector3();

    const controls = new OrbitControls(camera, canvas);
    controls.enableZoom = false; // the wheel scrolls the page
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.rotateSpeed = 0.45;
    controls.autoRotate = !still;
    controls.autoRotateSpeed = 0.35;
    if (coarse) {
      controls.enabled = false;
      canvas.style.touchAction = 'pan-y';
    }

    let flight: { from: THREE.Vector3; to: THREE.Vector3; t0: number } | null = null;
    const fly = (to: GlobeFocus | null) => {
      const target = to
        ? new THREE.Vector3(...toVector(to.lat, to.lng, NEAR))
        : camera.position.clone().setLength(FAR);
      controls.autoRotate = !to && !still;
      if (still) {
        camera.position.copy(target);
        return;
      }
      flight = { from: camera.position.clone(), to: target, t0: performance.now() };
    };
    // Before the first flight, turn to face the newest worst event as soon as it is known.
    const face = (at: { lat: number; lng: number }) => {
      if (flown.current || flight) return;
      camera.position.copy(new THREE.Vector3(...toVector(at.lat, at.lng, FAR)));
    };
    sceneRef.current = { camera, controls, markers: markerGroup, fly, face };

    const resize = () => {
      const { width, height } = box.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    ro?.observe(box);

    let raf = 0;
    let onScreen = true;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (flight) {
        const k = Math.min(1, (now - flight.t0) / FLY_MS);
        const e = easeInOut(k);
        // Arc over the surface: slerp the direction, ease the distance.
        const dir = flight.from
          .clone()
          .normalize()
          .lerp(flight.to.clone().normalize(), e)
          .normalize();
        camera.position.copy(
          dir.setLength(THREE.MathUtils.lerp(flight.from.length(), flight.to.length(), e)),
        );
        if (k >= 1) flight = null;
      }
      const pulse = 1 + 0.35 * Math.sin(now / 380);
      for (const ring of markerGroup.children) {
        if (ring.userData.ring) ring.scale.setScalar(still ? 1 : pulse);
      }
      controls.update();
      sun.getWorldPosition(sunDir).normalize();
      (night.material as THREE.ShaderMaterial).uniforms.uSun.value.copy(sunDir);
      renderer.render(scene, camera);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      raf = onScreen && !document.hidden ? requestAnimationFrame(frame) : 0;
    };
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            run();
          });
    io?.observe(box);
    document.addEventListener('visibilitychange', run);
    run();

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', run);
      io?.disconnect();
      ro?.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m: THREE.Material & { map?: THREE.Texture | null }) => {
            m.map?.dispose();
            m.dispose();
          });
        }
      });
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Rebuild markers when the data changes.
  useEffect(() => {
    const group = sceneRef.current?.markers;
    if (!group) return;
    group.children.forEach((c) => {
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    });
    group.clear();
    for (const m of markers) {
      const color = new THREE.Color(markerColor(m));
      const r = markerRadius(m);
      const at = new THREE.Vector3(...toVector(m.lat, m.lng, EARTH_RADIUS + 0.4));
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.55, 16, 12),
        new THREE.MeshBasicMaterial({ color }),
      );
      dot.position.copy(at);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.9, r * 1.25, 40),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.position.copy(at);
      ring.lookAt(at.clone().multiplyScalar(2));
      ring.userData.ring = m.kind !== 'warehouse';
      group.add(dot, ring);
    }
  }, [markers]);

  useEffect(() => {
    if (home) sceneRef.current?.face(home);
  }, [home]);

  useEffect(() => {
    if (focus) flown.current = true;
    if (focus || flown.current) sceneRef.current?.fly(focus);
  }, [focus]);

  const label = focus
    ? `Photographic globe of Earth, focused on ${focus.label}. ${describeMarkers(markers)}.`
    : `Photographic globe of Earth, slowly turning. ${describeMarkers(markers)}.`;

  return (
    <div ref={boxRef} className={`earth-globe ${className}`}>
      <canvas ref={canvasRef} role="img" aria-label={label} />
    </div>
  );
}
