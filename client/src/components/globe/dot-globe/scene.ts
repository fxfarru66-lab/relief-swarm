import type * as ThreeNs from 'three';
import type { OrbitControls as OrbitControlsClass } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SceneSettings } from './types';

/**
 * The Dot Globe three.js scene — `createScene`, on three r158.
 *
 * **Self-contained on purpose**: it touches nothing outside its own body —
 * `three` and `OrbitControls` come in as arguments — so the "Live embed"
 * export serialises it with `createScene.toString()` and the downloaded page
 * runs the very same scene. Keep it that way: no imports used at runtime,
 * no module-level helpers, no TS-only runtime constructs (enums, decorators).
 *
 * Layers (renderOrder): stars −1 · rim glow 0 · core fill / surface 1 ·
 * graticule 2 · dots 3 · clouds 4. Styles: `dots` draws the point sprites;
 * `real` / `flat` / `contour` / `holo` draw one sphere shader over the land
 * mask texture.
 */

export interface EarthMapSources {
  day: TexImageSource;
  normal: TexImageSource;
  lights: TexImageSource;
  clouds: TexImageSource;
}

export type ThreeModule = typeof ThreeNs;
export type OrbitControlsCtor = typeof OrbitControlsClass;

export interface GlobeScene {
  renderer: ThreeNs.WebGLRenderer;
  scene: ThreeNs.Scene;
  camera: ThreeNs.PerspectiveCamera;
  controls: OrbitControlsClass;
  /** The land mask (a blurred 2048×1024 canvas or image) for the surface styles. */
  setMask: (src: TexImageSource) => void;
  /**
   * The realistic style's maps — equirectangular day (sRGB), normal (east /
   * north / up) and city lights, plus the tileable cloud sheet. Until they
   * are in, the realistic surface does not draw.
   */
  setEarth: (maps: EarthMapSources) => void;
  setPoints: (pos: Float32Array, scale: Float32Array, rand: Float32Array) => void;
  /** The dot sprite atlas: `n` cells laid out `cols × rows`. */
  setAtlas: (src: TexImageSource, cols: number, rows: number, n: number) => void;
  setGrid: (segments: Float32Array) => void;
  set: (s: SceneSettings, transparent?: boolean) => void;
  resize: (w: number, h: number) => void;
  /** Turn the camera to look at `dir` (a unit vector) over 1.2 s. */
  tweenTo: (dir: readonly [number, number, number]) => void;
  frame: (now: number) => void;
  renderOnce: () => void;
  /** Run the rAF loop (the embed's; the workbench drives `frame` itself). */
  start: (onFrame?: (now: number) => void) => void;
  dispose: () => void;
}

export function createScene(
  THREE: ThreeModule,
  OrbitControls: OrbitControlsCtor,
  canvas: HTMLCanvasElement,
  R: number,
  REF: number,
): GlobeScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  camera.position.set(0, 0, REF);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true,
    dampingFactor: 0.06,
    enablePan: false,
    minDistance: R * 1.5,
    maxDistance: R * 9,
    rotateSpeed: 0.55,
    zoomSpeed: 0.8,
  });

  const PVS = `
attribute float aScale; attribute float aRand;
uniform float uSize, uPR, uRef, uVar, uBack, uTime, uTwinkle, uMode, uMix, uR, uN;
uniform vec3 uColA, uColB;
varying float vA; varying float vC; varying vec3 vCol;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float s = mix(1.0, aScale, uVar);
  gl_PointSize = max(1.0, uSize * s * uPR * (uRef / -mv.z));
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  float d = dot(normalize(wp), normalize(cameraPosition - wp));
  float a = mix(uBack, 1.0, smoothstep(-0.12, 0.12, d));
  float tw = 0.5 + 0.5 * sin(uTime * 1.8 + aRand * 61.0);
  vA = a * mix(1.0, 0.15 + 0.85 * tw, uTwinkle);
  vC = floor(fract(aRand * 13.17) * uN);
  if (uMode < 0.5) vCol = uColA;
  else if (uMode < 1.5) vCol = mix(uColB, uColA, position.y / uR * 0.5 + 0.5);
  else vCol = fract(aRand * 7.31) < uMix ? uColB : uColA;
}`;
  const PFS = `
uniform sampler2D uMap; uniform float uCols, uRows, uOpacity;
varying float vA; varying float vC; varying vec3 vCol;
void main(){
  vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
  float col = mod(vC, uCols); float row = floor(vC / uCols);
  vec2 auv = (uv + vec2(col, uRows - 1.0 - row)) / vec2(uCols, uRows);
  float a = texture2D(uMap, auv).a * vA * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol, a);
  #include <colorspace_fragment>
}`;
  const pu = {
    uSize: { value: 3 },
    uPR: { value: renderer.getPixelRatio() },
    uRef: { value: REF },
    uVar: { value: 0 },
    uBack: { value: 0.1 },
    uOpacity: { value: 1 },
    uTime: { value: 0 },
    uTwinkle: { value: 0 },
    uColA: { value: new THREE.Color() },
    uColB: { value: new THREE.Color() },
    uMode: { value: 0 },
    uMix: { value: 0.3 },
    uR: { value: R },
    uMap: { value: null as ThreeNs.Texture | null },
    uCols: { value: 1 },
    uRows: { value: 1 },
    uN: { value: 1 },
  };
  const points = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({
      uniforms: pu,
      vertexShader: PVS,
      fragmentShader: PFS,
      transparent: true,
      depthWrite: false,
    }),
  );
  points.renderOrder = 3;
  points.frustumCulled = false;
  scene.add(points);

  const gu = { uCol: { value: new THREE.Color() }, uOp: { value: 0.1 }, uBack: { value: 0.03 } };
  const grid = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({
      uniforms: gu,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying float vD; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vD = dot(normalize(wp.xyz), normalize(cameraPosition - wp.xyz)); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uOp, uBack; varying float vD; void main(){ gl_FragColor = vec4(uCol, mix(uBack, uOp, smoothstep(-0.04, 0.04, vD))); \n#include <colorspace_fragment>\n }`,
    }),
  );
  grid.renderOrder = 2;
  grid.frustumCulled = false;
  scene.add(grid);

  const fillMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const fill = new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 96, 64), fillMat);
  fill.renderOrder = 1;
  scene.add(fill);

  const glowU = { uCol: { value: new THREE.Color() }, uGlow: { value: 0 }, uRs: { value: R } };
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 4.4, R * 4.4),
    new THREE.ShaderMaterial({
      uniforms: glowU,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uGlow, uRs; varying vec2 vP; void main(){ float r = length(vP) / uRs; float a = r < 1.0 ? 0.35 * pow(r, 8.0) : exp(-(r - 1.0) * 5.0); gl_FragColor = vec4(uCol, a * uGlow); \n#include <colorspace_fragment>\n }`,
    }),
  );
  glow.renderOrder = 0;
  scene.add(glow);

  /* Simplex 3D noise + fbm, used by the realistic style */
  const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

  /*
   * Realistic clouds: a tileable cloud sprite sheet repeated 5×5 over the
   * sphere, cut into drifting patches by simplex noise. One function, shared by the cloud shell and the surface
   * (which samples it again, offset toward the sun, for the cloud shadows).
   * `q` is the unit position in the cloud shell's drifting frame.
   */
  const CLOUD = `
uniform sampler2D uCloudMap; uniform float uCloudT, uCloudRot, uCloudAmt;
vec3 cloudFrame(vec3 p){ float c = cos(uCloudRot), s = sin(uCloudRot); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }
float cloudAt(vec3 q){
  vec2 uv = vec2(atan(q.x, q.z) * 0.15915494 + 0.5, asin(clamp(q.y, -1.0, 1.0)) * 0.31830989 + 0.5) * 5.0;
  float a = texture2D(uCloudMap, uv).r;
  float n = snoise(q * 3.2 + vec3(uCloudT, -2.0 * uCloudT, 2.0 * uCloudT));
  return clamp(a * 1.25 * clamp(n + (uCloudAmt - 0.55) * 0.9, 0.0, 1.0) * min(1.0, uCloudAmt * 1.8), 0.0, 1.0);
}`;

  /* Surface: one sphere shader, four looks (1 realistic, 2 flat map, 3 contour, 4 hologram), all driven by the land mask texture */
  const su = {
    uMask: { value: null as ThreeNs.Texture | null },
    uStyle: { value: 1 },
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector3(0, 0, 1) },
    uLand: { value: new THREE.Color() },
    uOcean: { value: new THREE.Color() },
    uLine: { value: new THREE.Color() },
    uCol: { value: new THREE.Color() },
    uGlowCol: { value: new THREE.Color() },
    uShade: { value: 0.6 },
    uLineW: { value: 1.4 },
    uBack: { value: 0.1 },
    uScan: { value: 0.7 },
    uRim: { value: 0.7 },
    uNight: { value: 1 },
    uOutline: { value: 1 },
    uLandFill: { value: 0.08 },
    uDay: { value: null as ThreeNs.Texture | null },
    uNormalMap: { value: null as ThreeNs.Texture | null },
    uLights: { value: null as ThreeNs.Texture | null },
    uCloudMap: { value: null as ThreeNs.Texture | null },
    uCloudT: { value: 0 },
    uCloudRot: { value: 0 },
    uCloudAmt: { value: 0 },
  };
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: su,
    transparent: true,
    // r158 ShaderMaterials compile as WebGL1-style GLSL, where `fwidth` needs the derivatives extension.
    extensions: { derivatives: true },
    vertexShader: `varying vec3 vPos; varying vec3 vWorld; varying vec2 vUv; void main(){ vPos = position; vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
uniform sampler2D uMask, uDay, uNormalMap, uLights; uniform float uStyle, uTime, uShade, uLineW, uBack, uScan, uRim, uNight, uOutline, uLandFill;
uniform vec3 uSun, uLand, uOcean, uLine, uCol, uGlowCol;
varying vec3 vPos; varying vec3 vWorld; varying vec2 vUv;
${NOISE}
${CLOUD}
void main(){
  vec3 p = normalize(vPos);
  float lat = asin(clamp(p.y, -1.0, 1.0)), lon = atan(p.x, p.z);
  float m = texture2D(uMask, vec2(lon * 0.15915494 + 0.5, lat * 0.31830989 + 0.5)).r;
  float land = smoothstep(0.46, 0.54, m);
  float fw = max(fwidth(m), 1e-4);
  float edge = 1.0 - smoothstep(0.0, fw * uLineW, abs(m - 0.5));
  vec3 V = normalize(cameraPosition - vWorld);
  float facing = dot(p, V), L = dot(p, uSun);
  float side = gl_FrontFacing ? 1.0 : uBack;
  vec3 col; float alpha = 1.0;
  if (uStyle < 1.5) {
    // Realistic — satellite day map + normal map, a soft wide
    // terminator with the night side held near a tenth, warm city lights, a thin cyan rim.
    // On top: an ocean sun glint, a sun-tinted scattering limb, cloud shadows, a bloom on the lights.
    vec2 euv = vec2(vUv.x + 0.25, vUv.y);
    vec3 alb = texture2D(uDay, euv).rgb;
    vec3 tn = texture2D(uNormalMap, euv).xyz * 2.0 - 1.0;
    vec3 E = vec3(p.z, 0.0, -p.x);
    E = dot(E, E) > 1e-6 ? normalize(E) : vec3(1.0, 0.0, 0.0);
    vec3 n = normalize(E * tn.x * 2.5 + cross(p, E) * tn.y * 2.5 + p * tn.z);
    float day = smoothstep(-0.2, 0.32, L);
    float water = smoothstep(0.004, 0.03, alb.b - max(alb.r, alb.g) * 0.9) * (1.0 - smoothstep(0.35, 0.6, alb.r));
    float sh = 0.0;
    if (uCloudAmt > 0.0) sh = cloudAt(cloudFrame(normalize(p + uSun * (0.014 / max(L, 0.25))))) * 0.28;
    float lam = mix(0.42, 1.0, max(dot(n, uSun), 0.0));
    vec3 sunlit = alb * vec3(1.0, 0.96, 0.9) * 1.5 * lam * (1.0 - sh);
    col = mix(alb * vec3(0.02, 0.028, 0.045), sunlit, day);
    vec3 H = normalize(uSun + V);
    float nh = max(dot(mix(p, n, 0.35), H), 0.0);
    float fr = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
    col += vec3(1.0, 0.88, 0.7) * (0.05 * pow(nh, 90.0) + 0.3 * pow(nh, 2400.0) + fr * 0.03) * water * day * (1.0 - sh);
    float lt = texture2D(uLights, euv).r;
    float halo = texture2D(uLights, euv, 2.0).r;
    float night = smoothstep(0.1, -0.25, L) * uNight;
    col += vec3(1.0, 0.66, 0.3) * (lt * 1.45 + halo * halo * 1.1) * night * max(0.0, 1.0 - sh * 1.5);
    float limb = 1.0 - max(facing, 0.0);
    float lit = smoothstep(-0.3, 0.45, L);
    vec3 sky = mix(vec3(1.0, 0.5, 0.25), vec3(0.76, 0.98, 1.0), smoothstep(-0.05, 0.35, L));
    col += vec3(0.22, 0.48, 0.85) * pow(limb, 2.5) * 0.1 * lit;
    col = mix(col, sky * (0.25 + 0.85 * lit), clamp(pow(limb, 6.0) * 0.75 * (0.08 + lit), 0.0, 1.0));
    col += uGlowCol * pow(limb, 3.0) * 0.12 * lit;
  } else if (uStyle < 2.5) {
    col = mix(uOcean, uLand, land);
    col *= mix(1.0, 0.45 + 0.7 * max(L, 0.0), uShade);
    col = mix(col, uLine, edge * uOutline);
  } else if (uStyle < 3.5) {
    col = uCol;
    alpha = clamp(edge + land * uLandFill, 0.0, 1.0) * side;
  } else {
    float scan = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(vWorld.y * uScan * 4.0 - uTime * 3.0));
    float rim = pow(1.0 - abs(facing), 2.5);
    float band = exp(-pow((p.y - sin(uTime * 0.45) * 0.95) * 7.0, 2.0));
    col = uCol;
    alpha = (land * (0.1 + 0.4 * scan) + edge * 0.9 + band * land * 0.45 + rim * uRim * 0.35) * side;
  }
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`,
  });
  const surface = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), surfaceMat);
  surface.renderOrder = 1;
  surface.visible = false;
  scene.add(surface);

  // The cloud shell shares the surface's cloud uniforms (`CLOUD`), so its shadows line up.
  const cu = {
    uSun: su.uSun,
    uCloudMap: su.uCloudMap,
    uCloudT: su.uCloudT,
    uCloudRot: su.uCloudRot,
    uCloudAmt: su.uCloudAmt,
  };
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.014, 128, 96),
    new THREE.ShaderMaterial({
      uniforms: cu,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uSun; varying vec3 vPos; ${NOISE} ${CLOUD}
void main(){
  vec3 p = normalize(vPos);
  float c = cloudAt(cloudFrame(p));
  if (c < 0.002) discard;
  float L = dot(p, uSun);
  vec3 tint = mix(vec3(1.0, 0.62, 0.42), vec3(1.0), smoothstep(-0.02, 0.35, L));
  gl_FragColor = vec4(tint * (0.04 + 0.96 * smoothstep(-0.22, 0.3, L)), c);
  #include <colorspace_fragment>
}`,
    }),
  );
  clouds.renderOrder = 4;
  clouds.visible = false;
  scene.add(clouds);

  const starN = 2600,
    sp = new Float32Array(starN * 3),
    sa = new Float32Array(starN);
  for (let i = 0; i < starN; i++) {
    const y = Math.random() * 2 - 1,
      t = Math.random() * Math.PI * 2,
      r = Math.sqrt(1 - y * y);
    sp.set([Math.cos(t) * r * 3000, y * 3000, Math.sin(t) * r * 3000], i * 3);
    sa[i] = Math.pow(Math.random(), 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aB', new THREE.BufferAttribute(sa, 1));
  const stars = new THREE.Points(
    sg,
    new THREE.ShaderMaterial({
      uniforms: { uPR: pu.uPR },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float aB; uniform float uPR; varying float vB; void main(){ vB = aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_PointSize = (1.0 + aB * 2.2) * uPR; }`,
      fragmentShader: `varying float vB; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(1.0), (0.25 + 0.75 * vB) * smoothstep(0.5, 0.1, d)); }`,
    }),
  );
  stars.renderOrder = -1;
  stars.frustumCulled = false;
  stars.visible = false;
  scene.add(stars);

  let tw: { from: ThreeNs.Vector3; q: ThreeNs.Quaternion; t0: number; dur: number } | null = null;
  let autoWanted = false,
    sunAz = -35,
    sunEl = 18,
    raf = 0,
    cloudSpeed = 0.6;
  let earthQueue: ThreeNs.Texture[] = [],
    lastSet: { s: SceneSettings; t: boolean } | null = null;
  const earthTex = (src: TexImageSource, srgb: boolean, mips: boolean) => {
    const t = new THREE.Texture(src);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = mips;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  };
  const STYLE_IDS: Record<string, number> = { real: 1, flat: 2, contour: 3, holo: 4 };
  const MODE_IDS: Record<string, number> = { solid: 0, gradient: 1, random: 2 };
  const api: GlobeScene = {
    renderer,
    scene,
    camera,
    controls,
    setMask(src) {
      const t = new THREE.Texture(src);
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = THREE.RepeatWrapping;
      t.needsUpdate = true;
      if (su.uMask.value) su.uMask.value.dispose();
      su.uMask.value = t;
    },
    setEarth(maps) {
      for (const u of [su.uDay, su.uNormalMap, su.uLights, su.uCloudMap])
        if (u.value) u.value.dispose();
      su.uDay.value = earthTex(maps.day, true, true);
      su.uNormalMap.value = earthTex(maps.normal, false, true);
      su.uLights.value = earthTex(maps.lights, false, true);
      // No mips: the clouds are looked up by an atan() longitude, whose seam would pick the smallest mip.
      const c = earthTex(maps.clouds, false, false);
      c.wrapT = THREE.RepeatWrapping;
      su.uCloudMap.value = c;
      // Uploaded one per frame by `frame` (a 4K map is a long task of its own); the surface shows once all are in.
      earthQueue = [su.uDay.value, su.uNormalMap.value, su.uLights.value, c];
      if (lastSet) api.set(lastSet.s, lastSet.t);
    },
    setPoints(pos, scale, rand) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
      g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
      points.geometry.dispose();
      points.geometry = g;
    },
    setAtlas(src, cols, rows, n) {
      const t = new THREE.Texture(src);
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      if (pu.uMap.value) pu.uMap.value.dispose();
      pu.uMap.value = t;
      pu.uCols.value = cols;
      pu.uRows.value = rows;
      pu.uN.value = n;
    },
    setGrid(arr) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      grid.geometry.dispose();
      grid.geometry = g;
    },
    set(s, transparent = false) {
      pu.uSize.value = s.size;
      pu.uVar.value = s.variation;
      pu.uBack.value = s.back;
      pu.uOpacity.value = s.opacity;
      pu.uTwinkle.value = s.twinkle;
      pu.uColA.value.set(s.colA);
      pu.uColB.value.set(s.colB);
      pu.uMode.value = MODE_IDS[s.colorMode] ?? 0;
      pu.uMix.value = s.mix;
      grid.visible = !!s.grid && (s.meridians || s.parallels);
      gu.uCol.value.set(s.gridCol);
      gu.uOp.value = s.gridOp;
      gu.uBack.value = s.gridBack;
      const st = s.style || 'dots',
        dots = st === 'dots',
        see = st === 'contour' || st === 'holo';
      lastSet = { s, t: transparent };
      points.visible = dots;
      surface.visible =
        !dots && !!(st === 'real' ? su.uDay.value && !earthQueue.length : su.uMask.value);
      su.uStyle.value = STYLE_IDS[st] || 1;
      surfaceMat.side = see ? THREE.DoubleSide : THREE.FrontSide;
      surfaceMat.depthWrite = !see;
      surfaceMat.blending = st === 'holo' ? THREE.AdditiveBlending : THREE.NormalBlending;
      su.uLand.value.set(s.landCol);
      su.uOcean.value.set(s.oceanCol);
      su.uLine.value.set(s.outlineCol);
      su.uCol.value.set(s.colA);
      su.uGlowCol.value.set(s.glowCol);
      su.uShade.value = s.shade;
      su.uLineW.value = s.lineW;
      su.uBack.value = s.back;
      su.uScan.value = s.scan;
      su.uRim.value = s.rim;
      su.uNight.value = s.nightLights ? 1 : 0;
      su.uOutline.value = s.outline ? 1 : 0;
      su.uLandFill.value = s.landFill;
      clouds.visible = st === 'real' && s.clouds > 0 && surface.visible;
      su.uCloudAmt.value = clouds.visible ? s.clouds : 0;
      cloudSpeed = s.cloudSpeed;
      stars.visible = !!s.stars;
      sunAz = s.sunAz;
      sunEl = s.sunEl;
      fill.visible = dots && !!s.fill && s.fillOp > 0;
      fillMat.color.set(s.fillCol);
      fillMat.opacity = s.fillOp;
      fillMat.depthWrite = s.fillOp > 0.98;
      glow.visible = s.glow > 0;
      glowU.uCol.value.set(s.glowCol);
      glowU.uGlow.value = s.glow;
      renderer.setClearColor(s.bg, transparent ? 0 : 1);
      autoWanted = !!s.autorotate;
      controls.autoRotate = autoWanted && !tw;
      controls.autoRotateSpeed = s.speed;
    },
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      pu.uPR.value = renderer.getPixelRatio();
    },
    tweenTo(dir) {
      const from = camera.position.clone().normalize(),
        to = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
      tw = {
        from,
        q: new THREE.Quaternion().setFromUnitVectors(from, to),
        t0: performance.now(),
        dur: 1200,
      };
      controls.autoRotate = false;
    },
    frame(now) {
      if (tw) {
        const k = Math.min(1, (now - tw.t0) / tw.dur),
          e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const q = new THREE.Quaternion().slerp(tw.q, e);
        // Read the distance before `copy` overwrites it with the unit `from` (else every tween dived to minDistance).
        const dist = camera.position.length();
        camera.position.copy(tw.from).applyQuaternion(q).multiplyScalar(dist);
        if (k >= 1) {
          tw = null;
          controls.autoRotate = autoWanted;
        }
      }
      pu.uTime.value = su.uTime.value = now / 1000;
      su.uCloudT.value = (now / 1000) * cloudSpeed * 0.05;
      su.uCloudRot.value = ((now / 1000) * cloudSpeed * 0.02) % (Math.PI * 2);
      controls.update();
      const az = (sunAz * Math.PI) / 180,
        el = (sunEl * Math.PI) / 180;
      su.uSun.value
        .set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
        .applyQuaternion(camera.quaternion)
        .normalize();
      const d = camera.position.length();
      glowU.uRs.value = (R * d) / Math.sqrt(Math.max(1, d * d - R * R));
      glow.quaternion.copy(camera.quaternion);
      const up = earthQueue.shift();
      if (up) {
        renderer.initTexture(up);
        if (!earthQueue.length && lastSet) api.set(lastSet.s, lastSet.t);
      }
      renderer.render(scene, camera);
    },
    renderOnce() {
      api.frame(performance.now());
    },
    start(onFrame) {
      const loop = (now: number) => {
        api.frame(now);
        if (onFrame) onFrame(now);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    },
    dispose() {
      cancelAnimationFrame(raf);
      controls.dispose();
      scene.traverse((o) => {
        const m = o as ThreeNs.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as ThreeNs.Material | ThreeNs.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      if (pu.uMap.value) pu.uMap.value.dispose();
      for (const u of [su.uMask, su.uDay, su.uNormalMap, su.uLights, su.uCloudMap])
        if (u.value) u.value.dispose();
      renderer.dispose();
    },
  };
  return api;
}
