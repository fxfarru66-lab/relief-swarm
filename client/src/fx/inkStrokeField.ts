import { inkProgram, type Gl } from './ink';
import type { StrokeSegment } from './inkStroke';

const VERT = `
  attribute vec2 p;
  attribute vec4 a, b;
  uniform vec2 uSize;
  varying highp vec2 local;
  varying highp float len;
  varying highp vec4 ends;
  void main() {
    vec2 delta = b.xy - a.xy;
    len = length(delta);
    vec2 axis = delta / max(len, .0001);
    float pad = max(1., 1.65 * max(a.z, b.z));
    local = vec2(mix(-pad, len + pad, p.x), pad * p.y);
    vec2 xy = a.xy + axis * local.x + vec2(-axis.y, axis.x) * local.y;
    gl_Position = vec4((xy / uSize * 2. - 1.) * vec2(1., -1.), 0., 1.);
    ends = vec4(a.zw, b.zw);
  }`;

// Integrate a soft brush continuously along each chord. On a straight run the
// two smoothsteps telescope at shared endpoints, independent of sample spacing.
const FRAG = `
  precision highp float;
  varying vec2 local;
  varying float len;
  varying vec4 ends;
  void main() {
    vec2 ink = mix(ends.xy, ends.zw, clamp(local.x / max(len, .0001), 0., 1.));
    float r = max(1., 1.65 * ink.x);
    float across = max(0., 1. - (local.y * local.y) / (r * r));
    float along = smoothstep(-r, r, local.x) - smoothstep(-r, r, local.x - len);
    float density = .55 * along * across * across;
    gl_FragColor = vec4(density, density * ink.y * min(1., ink.x * 1.65), 0., 0.);
  }`;

const BATCH = 256;
const CORNERS = [0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1];

/** Accumulate density and wetness in a texture on the hero's existing context. */
export function createStrokeField(hero: Gl) {
  const { gl } = hero;
  const program = inkProgram(gl, VERT, FRAG);
  if (!program) return null;
  const target = gl.createFramebuffer();
  const texture = gl.createTexture();
  const buffer = gl.createBuffer();
  const dispose = () => {
    gl.deleteFramebuffer(target);
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
  if (!target || !texture || !buffer) {
    dispose();
    return null;
  }
  const a = gl.getAttribLocation(program, 'a');
  const b = gl.getAttribLocation(program, 'b');
  const size = gl.getUniformLocation(program, 'uSize');
  const wet = hero.u('uWet');
  gl.uniform1i(hero.u('uStroke'), 1);
  const vertices = new Float32Array(BATCH * 6 * 10);
  for (let v = 0; v < BATCH * 6; v++) {
    vertices[v * 10] = CORNERS[(v % 6) * 2];
    vertices[v * 10 + 1] = CORNERS[(v % 6) * 2 + 1];
  }
  let width = 0;
  let height = 0;
  let count = 0;
  let active = false;
  let dpr = 1;
  function begin() {
    active = true;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    if (width !== gl.canvas.width || height !== gl.canvas.height) {
      width = gl.canvas.width;
      height = gl.canvas.height;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform2f(size, width / dpr, height / dpr);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(a);
    gl.enableVertexAttribArray(b);
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 40, 8);
    gl.vertexAttribPointer(b, 4, gl.FLOAT, false, 40, 24);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
  }
  function flush() {
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, count * 6);
    count = 0;
  }
  const add: StrokeSegment = (from, to) => {
    if ((from.x === to.x && from.y === to.y) || Math.max(from.alpha, to.alpha) < 0.001) return;
    if (!active) begin();
    for (let i = count * 60 + 2, end = i + 60; i < end; i += 10) {
      vertices[i] = from.x;
      vertices[i + 1] = from.y;
      vertices[i + 2] = from.radius;
      vertices[i + 3] = from.alpha;
      vertices[i + 4] = to.x;
      vertices[i + 5] = to.y;
      vertices[i + 6] = to.radius;
      vertices[i + 7] = to.alpha;
    }
    if (++count === BATCH) flush();
  };

  function start(pixelRatio: number) {
    dpr = pixelRatio;
    active = false;
  }
  function finish() {
    if (active) {
      if (count) flush();
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(a);
      gl.disableVertexAttribArray(b);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0);
      hero.bind();
    }
    gl.uniform1i(wet, active ? 1 : 0);
  }
  return { start, add, finish, dispose };
}
