/**
 * Liquid ink — ported from the Molten Ink template (MIT, Kedhareswer Naidu).
 * One small WebGL metaball renderer used in two modes (ink / tile reveal) plus
 * the loader shader. Framework-free; driven by `useMoltenInk`.
 */

/** Seconds of the original timeline. The loader is replayed ~2.3× faster (≤ 1.2 s). */
export const T = {
  loaderOut: [2.35, 2.75],
  heroIn: 2.4,
  scriptWrite: [2.75, 3.6],
  swoosh: [2.7, 3.9],
  gadgetIn: [2.9, 3.5],
} as const;
export const LOADER_END = T.loaderOut[1];
/** The intro plays at the template's own pace; a click or key press skips it. */
export const LOADER_REAL_SECONDS = LOADER_END;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const span = (t: number, ab: readonly number[]) => clamp01((t - ab[0]) / (ab[1] - ab[0]));
export const easeOut3 = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeInOut3 = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

/** Map real seconds since start to timeline seconds: the loader runs fast, the rest at normal speed. */
export function timeline(elapsed: number): number {
  const fast = LOADER_END / LOADER_REAL_SECONDS;
  return elapsed < LOADER_REAL_SECONDS
    ? elapsed * fast
    : LOADER_END + (elapsed - LOADER_REAL_SECONDS);
}

/** Point on the intro ink swoosh (0..1): x as a fraction of hero width, y in name heights. */
export function swooshAt(u: number): [number, number] {
  const P = [
    [0.3, 0.08],
    [0.55, 0.42],
    [0.86, 0.58],
    [0.76, 0.96],
    [0.46, 0.69],
    [0.2, 0.58],
    [0.03, 0.85],
  ];
  const s = clamp01(u) * (P.length - 1);
  const i = Math.min(P.length - 2, Math.floor(s));
  const f = s - i;
  const p0 = P[Math.max(0, i - 1)];
  const p1 = P[i];
  const p2 = P[i + 1];
  const p3 = P[Math.min(P.length - 1, i + 2)];
  const cr = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f +
      (-a + 3 * b - 3 * c + d) * f * f * f);
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
}

/** Trail radius multiplier after `age` seconds: ink holds, then retracts. */
export function inkLife(age: number, hold: number): number {
  if (age < hold) return 1;
  const k = (age - hold) / 0.3;
  return k >= 1 ? 0 : 1 - k * k;
}

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

export const INK_FRAG = [
  'precision highp float;',
  'uniform vec2 uRes;uniform float uDpr;uniform vec3 uPts[64];uniform int uCount;uniform float uTime;',
  'uniform vec3 uInk;uniform int uMode;uniform sampler2D uTex;uniform float uHasTex;',
  'float field(vec2 q){float f=0.;for(int i=0;i<64;i++){if(i>=uCount)break;vec3 b=uPts[i];vec2 d=q-b.xy;float k=clamp(1.-dot(d,d)/(4.*b.z*b.z+.001),0.,1.);f+=2.37*k*k*k;}return f;}',
  'void main(){',
  ' vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr;',
  ' float f=field(q);',
  ' float w=fwidth(f)*1.2+0.02;',
  ' float a=smoothstep(1.-w,1.+w,f);',
  ' vec2 uv=gl_FragCoord.xy/uRes;',
  ' vec4 tex=uHasTex>0.5?texture2D(uTex,uv):vec4(0.);',
  ' vec3 col;',
  ' if(uMode==1){',
  '  float fs=field(q+vec2(26.,-30.));',
  '  float rim=1.-smoothstep(1.,1.6,fs);',
  '  col=mix(tex.rgb,vec3(0.05),rim*0.92);',
  ' }else{',
  '  vec3 irid=0.55+0.45*cos(6.2832*(f*0.22+q.x*0.0016-q.y*0.001+uTime*0.12+vec3(0.,0.33,0.67)));',
  '  float edge=1.-smoothstep(1.,2.4,f);',
  '  vec3 chrome=mix(vec3(.97,.97,.95),irid,.18+.82*edge);',
  '  col=mix(uInk,chrome,tex.r);',
  ' }',
  ' gl_FragColor=vec4(col*a,a);',
  '}',
].join('\n');

export const LOADER_FRAG = [
  'precision highp float;',
  'uniform vec2 uRes;uniform float uDpr;uniform float uT;',
  'float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}',
  'float cl(float x){return clamp(x,0.,1.);}',
  'float sp(float t,float a,float b){return cl((t-a)/(b-a));}',
  'float eo(float x){return 1.-pow(1.-x,3.);}',
  'float markSdf(vec2 q,float t){',
  ' float grow=eo(sp(t,0.,.28));float sp2=eo(sp(t,.3,.8));',
  ' float r=7.*grow+2.*sp2;float d=length(q)-r*(1.-sp2*.25);',
  ' float s=14.*sp2;',
  ' for(int i=0;i<4;i++){float a=.7854+1.5708*float(i);vec2 c=vec2(cos(a),sin(a))*s;d=smin(d,length(q-c)-r*.8,8.*sp2+.01);}',
  ' return d;}',
  'float fieldSdf(vec2 q,float t,float maxD){',
  ' float g=34.;mat2 R=mat2(.7071,-.7071,.7071,.7071);vec2 p=R*q;',
  ' vec2 cell=floor(p/g);float d=1e5;',
  ' float front=eo(sp(t,1.2,2.25))*maxD*1.15;float flood=sp(t,1.95,2.45);',
  ' for(int j=-1;j<=1;j++){float dr=1e5;float kr=.01;',
  '  for(int i=-1;i<=1;i++){',
  '   vec2 c=(cell+vec2(float(i),float(j))+.5)*g;vec2 cw=c*R;float D=length(cw);',
  '   float on=cl((front-D)/(maxD*.12));',
  '   float core=cl(1.-D/(maxD*.6))*cl((t-1.4)/.55);',
  '   float r=g*(.13*on+.27*core*on)+g*1.2*flood*flood;',
  '   if(on<=0.)continue;',
  '   kr=max(kr,g*.55*core+g*.9*flood);',
  '   dr=smin(dr,length(p-c)-r,g*.55*core+g*.9*flood+.01);',
  '  }',
  '  d=smin(d,dr,g*.9*flood+.01);',
  ' }',
  ' return d;}',
  'void main(){',
  ' vec2 q=(vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr)-(uRes/uDpr)*vec2(.5,.5);',
  ' float maxD=length(uRes/uDpr)*.5;',
  ' vec3 navy=mix(vec3(.02,.05,.15),vec3(.09,.2,.48),cl(.5-q.y/(uRes.y/uDpr)+.2));',
  ' vec3 yel=vec3(.94,.353,.275);',
  ' float t=uT;vec3 col=navy;',
  ' float md=markSdf(q,t);float mA=(1.-smoothstep(-.8,.8,md))*(1.-sp(t,1.05,1.35));',
  ' vec3 mCol=mix(vec3(1.),yel,sp(t,.82,1.));col=mix(col,mCol,mA);',
  ' float fa=1.-smoothstep(-.8,.8,fieldSdf(q,t,maxD));',
  ' float fr=1.-smoothstep(-.8,.8,fieldSdf(q+vec2(1.6,0.),t,maxD));',
  ' float fb=1.-smoothstep(-.8,.8,fieldSdf(q-vec2(1.6,0.),t,maxD));',
  ' float toY=sp(t,1.8,2.3);',
  ' vec3 dotCol=mix(vec3(1.),yel,toY);',
  ' col=vec3(mix(col.r,dotCol.r,fr),mix(col.g,dotCol.g,fa),mix(col.b,dotCol.b,fb));',
  ' gl_FragColor=vec4(col,1.);',
  '}',
].join('\n');

export interface Gl {
  gl: WebGLRenderingContext;
  u: (name: string) => WebGLUniformLocation | null;
  tex: WebGLTexture | null;
}

/** Compile a full-screen-triangle program; a canvas without working WebGL hides itself. */
export function makeGl(canvas: HTMLCanvasElement, frag: string): Gl | null {
  const off = () => {
    canvas.style.display = 'none';
    return null;
  };
  canvas.addEventListener('webglcontextlost', off);
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  } catch {
    gl = null;
  }
  if (!gl || gl.isContextLost()) return off();
  gl.getExtension('OES_standard_derivatives');
  const ctx = gl;
  const shader = (type: number, src: string) => {
    const s = ctx.createShader(type);
    if (!s) return null;
    ctx.shaderSource(s, src);
    ctx.compileShader(s);
    return ctx.getShaderParameter(s, ctx.COMPILE_STATUS) ? s : null;
  };
  const vs = shader(gl.VERTEX_SHADER, VERT);
  const fs = shader(gl.FRAGMENT_SHADER, '#extension GL_OES_standard_derivatives : enable\n' + frag);
  if (!vs || !fs) return off();
  const prog = gl.createProgram();
  if (!prog) return off();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return off();
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const cache = new Map<string, WebGLUniformLocation | null>();
  const u = (n: string) => {
    if (!cache.has(n)) cache.set(n, ctx.getUniformLocation(prog, n));
    return cache.get(n) ?? null;
  };
  return { gl, u, tex: null };
}

export function uploadTex(g: Gl, src: HTMLCanvasElement) {
  const { gl } = g;
  g.tex ??= gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, g.tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

export interface Blob {
  x: number;
  y: number;
  r: number;
}

const pts = new Float32Array(64 * 3);

/** Draw up to 64 metaballs. Mode 0 = ink (chrome over the text mask), 1 = tile reveal. */
export function drawBlobs(
  g: Gl | null,
  dpr: number,
  blobs: readonly Blob[],
  mode: 0 | 1,
  ink: readonly [number, number, number],
  time: number,
) {
  if (!g) return;
  const { gl } = g;
  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const n = Math.min(64, blobs.length);
  pts.fill(0);
  for (let i = 0; i < n; i++) pts.set([blobs[i].x, blobs[i].y, blobs[i].r], i * 3);
  gl.uniform2f(g.u('uRes'), gl.canvas.width, gl.canvas.height);
  gl.uniform1f(g.u('uDpr'), dpr);
  gl.uniform3fv(g.u('uPts'), pts);
  gl.uniform1i(g.u('uCount'), n);
  gl.uniform1f(g.u('uTime'), time);
  gl.uniform3f(g.u('uInk'), ink[0], ink[1], ink[2]);
  gl.uniform1i(g.u('uMode'), mode);
  gl.uniform1f(g.u('uHasTex'), g.tex ? 1 : 0);
  if (g.tex) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, g.tex);
    gl.uniform1i(g.u('uTex'), 0);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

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
