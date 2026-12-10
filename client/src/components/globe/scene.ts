import * as THREE from 'three';

export const EARTH_RADIUS = 100;
const TEXTURES = {
  day: '/earth/earth-blue-marble.webp',
  bump: '/earth/earth-topology.webp',
  water: '/earth/earth-water.webp',
  night: '/earth/earth-night.webp',
};

/** City lights, shown only on the side facing away from the sun. */
const NIGHT_VERT = `
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const NIGHT_FRAG = `
uniform sampler2D uNight;
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  float dark = smoothstep(0.15, -0.25, dot(vNormalW, uSun));
  vec3 lights = texture2D(uNight, vUv).rgb;
  gl_FragColor = vec4(lights * vec3(1.0, 0.85, 0.6) * 1.6, dark);
}`;

/** Fresnel rim: a warm glow at the planet's edge, tuned to the page's red. */
const ATMOS_VERT = `
varying vec3 vNormalV;
void main() {
  vNormalV = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const ATMOS_FRAG = `
varying vec3 vNormalV;
void main() {
  float rim = pow(0.72 - dot(vNormalV, vec3(0.0, 0.0, 1.0)), 3.0);
  gl_FragColor = vec4(1.0, 0.58, 0.48, 1.0) * rim;
}`;

/** Add the textured Earth, marker group and camera-mounted sun to the scene. */
export function addEarthToScene(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  box: HTMLDivElement,
) {
  // Show the planet only once every texture is in, so it never pops in grey.
  const manager = new THREE.LoadingManager(() => box.classList.add('is-ready'));
  const loader = new THREE.TextureLoader(manager);
  const load = (url: string, srgb = false) => {
    const t = loader.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };

  const sphere = new THREE.SphereGeometry(EARTH_RADIUS, 96, 96);
  const earth = new THREE.Mesh(
    sphere,
    new THREE.MeshPhongMaterial({
      map: load(TEXTURES.day, true),
      bumpMap: load(TEXTURES.bump),
      bumpScale: 1.4,
      specularMap: load(TEXTURES.water),
      specular: new THREE.Color('#4a6a8a'),
      shininess: 18,
    }),
  );
  const night = new THREE.Mesh(
    sphere,
    new THREE.ShaderMaterial({
      uniforms: {
        uNight: { value: load(TEXTURES.night, true) },
        uSun: { value: new THREE.Vector3() },
      },
      vertexShader: NIGHT_VERT,
      fragmentShader: NIGHT_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_RADIUS * 1.12, 64, 64),
    new THREE.ShaderMaterial({
      vertexShader: ATMOS_VERT,
      fragmentShader: ATMOS_FRAG,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  const markerGroup = new THREE.Group();
  scene.add(earth, night, atmosphere, markerGroup);

  // The sun rides with the camera, up and to the left, so whatever we look at is lit
  // and the terminator (with its city lights) shows along the right-hand limb.
  scene.add(new THREE.AmbientLight('#ffffff', 0.25));
  const sun = new THREE.DirectionalLight('#fff6e8', 2.6);
  sun.position.set(-260, 140, 40);
  camera.add(sun);
  scene.add(camera);
  return { night, markerGroup, sun };
}
