/**
 * The rig drawn as a wireframe: the mesh's own quads as glowing lines in the figure's accent
 * colour (each corner carries its place in its quad, so the diagonal isn't drawn), a glow where
 * the surface turns away, over a dark fill that hides what is behind; the far side seen faintly
 * through the near one.
 *
 * Ported from CHIMERA's src/rig/view.ts (https://github.com/jamesondh/chimera-vocal-synth, commit 1061b98, MIT,
 * Copyright (c) 2026 Jameson Hodge; notice in orchestra/tools/chimera-heads/CHIMERA-LICENSE),
 * without its heat and weights views. Ours: the accent, the translucent region (`thin`, see
 * wear.js), and how it's fed: the figures share one static geometry, and each uploads only its
 * vertices (a small float texture, read in the vertex shader), not every quad's corners.
 *
 * The colours are worked in linear light and encoded for the screen in the shader, whatever the
 * renderer's output colour space or tone mapping.
 */
import { vertexNormals } from "./body.js";

/** texels per row of the vertex texture (the clothes read it too) */
export const ROW = 256;

const VERT = /* glsl */ `
attribute vec3 q;
attribute float vid;
uniform highp sampler2D uVerts;
uniform float uRows;
uniform float uHead;
varying vec2 vQ;
varying vec3 vN;
varying vec3 vV;
varying float vTone;
varying float vThin;
void main() {
  int i = int(vid + 0.5), col = i % ${ROW}, row = i / ${ROW};
  vec4 p = texelFetch(uVerts, ivec2(col, row), 0);
  vec4 n = texelFetch(uVerts, ivec2(col, row + int(uRows)), 0);
  vec4 mv = modelViewMatrix * vec4(p.xyz, 1.0);
  vN = normalMatrix * n.xyz;
  vV = -mv.xyz;
  vQ = q.xy;
  vTone = p.w;
  vThin = n.w;
  gl_Position = q.z > 0.5 && uHead < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;

// uPass: 0 the far side, 1 the near side where it's solid, 2 the near side where it's thin
const FRAG = /* glsl */ `
uniform vec3 uFill;
uniform vec3 uLine;
uniform vec3 uEdge;
uniform float uPass;
uniform float uAlpha;
uniform float uThinAlpha;
uniform float uGain;
varying vec2 vQ;
varying vec3 vN;
varying vec3 vV;
varying float vTone;
varying float vThin;
void main() {
  if (uPass > 0.5 && (vThin > 0.02) != (uPass > 1.5)) discard;
  vec3 n = normalize(vN), v = normalize(vV);
  float facing = abs(dot(n, v));
  float rim = pow(1.0 - facing, 2.5);
  vec2 fw = max(fwidth(vQ), vec2(1e-6));
  vec2 dq = min(vQ, 1.0 - vQ) / fw;
  float wire = 1.0 - smoothstep(0.35, 1.15, min(dq.x, dq.y));
  // quads too small on the screen to draw: their lines' mean light instead, so a figure far off
  // is an even mass (and its dense parts, the head and hands, don't go dark or bleach)
  float mean = 1.0 - (1.0 - min(1.0, 1.5 * fw.x)) * (1.0 - min(1.0, 1.5 * fw.y));
  wire = mix(wire, 0.16 * min(mean, 0.7), smoothstep(0.2, 0.55, max(fw.x, fw.y)));
  // where the skin is thin its fill goes, and its lines and edge stay, fainter
  float thin = clamp(vThin, 0.0, 1.0);
  vec3 col = uFill + (uEdge * 1.3 * mix(1.0, 0.75, thin) * rim + uLine * wire * (0.55 + 0.45 * facing) * 1.4 * vTone) * uGain;
  float a = mix(uAlpha, max(uThinAlpha, 0.3 * wire), thin);
  a *= uPass < 0.5 ? 0.25 : 1.0;
  col = max(col, 0.0);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  gl_FragColor = vec4(col, a);
}`;

/** the static geometry, shared by the figures of one mesh: by three, then by the rig's quads */
const STATIC = new WeakMap();

function staticGeometry(THREE, rig) {
  let byQuads = STATIC.get(THREE.BufferGeometry);
  if (!byQuads) STATIC.set(THREE.BufferGeometry, (byQuads = new WeakMap()));
  let g = byQuads.get(rig.quads);
  if (!g) {
    const nq = rig.nq, q = new Float32Array(12 * nq), vid = new Float32Array(4 * nq), index = new Uint32Array(6 * nq);
    for (let f = 0; f < nq; f++) {
      for (let c = 0; c < 4; c++) {
        vid[4 * f + c] = rig.quads[4 * f + c];
        q[3 * (4 * f + c)] = c === 1 || c === 2 ? 1 : 0;
        q[3 * (4 * f + c) + 1] = c > 1 ? 1 : 0;
        q[3 * (4 * f + c) + 2] = f >= rig.bodyQuads ? 1 : 0;
      }
      index.set([4 * f, 4 * f + 1, 4 * f + 2, 4 * f, 4 * f + 2, 4 * f + 3], 6 * f);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("q", new THREE.BufferAttribute(q, 3));
    geo.setAttribute("vid", new THREE.BufferAttribute(vid, 1));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    byQuads.set(rig.quads, (g = { geo, users: 0 }));
  }
  g.users++;
  return g;
}

export class RigView {
  /**
   * @param THREE three's module (the page's own)
   * @param rig a Rig (with its head: attach before making the view)
   * @param {{accent?: string | number}} opts the lines' colour
   */
  constructor(THREE, rig, { accent = "#4fb6f2" } = {}) {
    this.THREE = THREE;
    this.rig = rig;
    this.group = new THREE.Group();
    /** the posed mesh (n × 3): skin into it, then update() */
    this.posed = rig.rest.slice();
    this.normals = new Float32Array(3 * rig.n);
    /** how translucent the skin is at each vertex (0: not; wear.js sets it, then thinChanged()) */
    this.thin = new Float32Array(rig.n);
    this.rows = Math.ceil(rig.n / ROW);
    this.data = new Float32Array(4 * ROW * 2 * this.rows);
    this.texture = new THREE.DataTexture(this.data, ROW, 2 * this.rows, THREE.RGBAFormat, THREE.FloatType);
    this.static = staticGeometry(THREE, rig);
    const shared = {
      uVerts: { value: this.texture },
      uRows: { value: this.rows },
      uHead: { value: 1 },
      uFill: { value: new THREE.Vector3() },
      uLine: { value: new THREE.Vector3() },
      uEdge: { value: new THREE.Vector3() },
      uAlpha: { value: 0.92 },
      uThinAlpha: { value: 0.1 },
      uGain: { value: 1 },
    };
    this.uniforms = shared;
    const pass = (n, order, opts) => {
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, uPass: { value: n } }, transparent: true, toneMapped: false, ...opts });
      const mesh = new THREE.Mesh(this.static.geo, mat);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      // the geometry's places are in the texture: nothing here for a ray to hit
      mesh.raycast = () => {};
      this.group.add(mesh);
      return mesh;
    };
    this.back = pass(0, -4, { side: THREE.BackSide, depthWrite: false });
    this.front = pass(1, -3, { side: THREE.FrontSide });
    // after the solid skin of every figure, before what it's worn over; without depth, so that shows through
    this.sheer = pass(2, -2, { side: THREE.FrontSide, depthWrite: false });
    this.sheer.visible = false;
    this.accent = new THREE.Color(accent);
    this.setLook({});
    this.thinChanged();
    this.toneChanged();
    this.update();
  }

  /**
   * The look: each of `line`, `edge` (the silhouette's glow) and `fill` a brightness (1: the
   * accent's own) or a colour ("#hex", or linear [r, g, b]); `accent` another colour for all of
   * them; `alpha` how solid the skin is (0.92), `thinAlpha` where it's translucent; `gain` all the
   * light of it at once; `back` whether the far side shows; `head` whether the blank head does.
   */
  setLook(look = {}) {
    const { THREE, uniforms: u } = this;
    if (look.accent !== undefined) this.accent.set(look.accent);
    this.look ??= { line: 1, edge: 1, fill: 1 };
    for (const k of ["line", "edge", "fill"]) if (look[k] !== undefined) this.look[k] = look[k];
    const a = this.accent;
    // in the proportions of CHIMERA's blue: the lines most of the accent, a deeper one at the edge, a trace in the fill
    const own = { line: [0.77 * a.r, 0.77 * a.g, 0.77 * a.b], edge: [0.42 * a.r, 0.42 * a.g, 0.42 * a.b], fill: [0.003 + 0.016 * a.r, 0.004 + 0.016 * a.g, 0.006 + 0.016 * a.b] };
    const put = (name, v) => {
      const to = u[`u${name[0].toUpperCase()}${name.slice(1)}`].value;
      if (typeof v === "number") to.fromArray(own[name]).multiplyScalar(v);
      else if (Array.isArray(v)) to.fromArray(v);
      else {
        const c = new THREE.Color(v);
        to.set(c.r, c.g, c.b);
      }
    };
    for (const k of ["line", "edge", "fill"]) put(k, this.look[k]);
    if (look.alpha !== undefined) u.uAlpha.value = look.alpha;
    if (look.thinAlpha !== undefined) u.uThinAlpha.value = look.thinAlpha;
    if (look.gain !== undefined) u.uGain.value = look.gain;
    if (look.back !== undefined) this.back.visible = look.back;
    if (look.head !== undefined) u.uHead.value = look.head ? 1 : 0;
  }

  /** the lines' brightness again from the rig's tone (after it changed) */
  toneChanged() {
    for (let i = 0; i < this.rig.n; i++) this.data[4 * i + 3] = this.rig.tone[i];
    this.texture.needsUpdate = true;
  }

  /** the skin's translucency again from `thin` */
  thinChanged() {
    const o = 4 * ROW * this.rows;
    let any = false;
    for (let i = 0; i < this.rig.n; i++) {
      this.data[o + 4 * i + 3] = this.thin[i];
      any ||= this.thin[i] > 0;
    }
    this.sheer.visible = any;
    this.texture.needsUpdate = true;
  }

  /** draw the mesh at `posed` (call after rig.skin into it) */
  update() {
    const { rig, posed: P, normals: N, data: D } = this;
    vertexNormals(rig, P, N);
    for (let i = 0, v = 0, a = 0, b = 4 * ROW * this.rows; i < rig.n; i++, v += 3, a += 4, b += 4) {
      D[a] = P[v];
      D[a + 1] = P[v + 1];
      D[a + 2] = P[v + 2];
      D[b] = N[v];
      D[b + 1] = N[v + 1];
      D[b + 2] = N[v + 2];
    }
    this.texture.needsUpdate = true;
  }

  /** free the GPU's copies (take `group` out of the scene too) */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.texture.dispose();
    for (const m of [this.back, this.front, this.sheer]) m.material.dispose();
    if (--this.static.users === 0) this.static.geo.dispose();
  }
}
