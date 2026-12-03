import { FLUSH_DANCERS, flushDanceAt } from "./rig/flush-dance.js";
import { ramp } from "./rig/performer.js";

const TILE = 0.72;
const PI = Math.PI;

/** A small studio environment with diffuse panels and sharp strip lights for the glazed tile and chrome. */
function studioMap(THREE, renderer) {
  const width = 128, height = 64, data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const ceiling = Math.max(0, 1 - y / 44), strip = (y > 14 && y < 18) || (y > 27 && y < 30 && x % 42 < 33);
    const c = strip ? 255 : 55 + Math.round(93 * ceiling);
    data.set([c, Math.min(255, c + 10), Math.min(255, c + 21), 255], (y * width + x) * 4);
  }
  const tex = new THREE.DataTexture(data, width, height);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const result = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return result;
}

export function createFlushStage(THREE, scene, { renderer, phone, score, hemi, keyLight, rimLight, flareLights }) {
  const room = new THREE.Group();
  scene.add(room);
  const environment = studioMap(THREE, renderer);
  // Use the same light budget as the other band stages, without their two flare lights.
  for (const light of flareLights) light.removeFromParent();
  scene.background.set("#91b9c9");
  scene.fog.color.copy(scene.background);
  hemi.color.set("#f0fbff"); hemi.groundColor.set("#4c638d"); hemi.intensity = 1.35;
  keyLight.position.set(-4, 8, 6); keyLight.color.set("#fff4df"); keyLight.intensity = 1.9;
  rimLight.position.set(5, 4, 1); rimLight.color.set("#79cdfb"); rimLight.intensity = 0.85;

  const mats = [], geometries = [], batches = new Map();
  const glaze = (color, roughness = 0.34, metalness = 0.03) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: environment.texture, envMapIntensity: 0.85 });
    mats.push(mat);
    return mat;
  };
  const lit = (color) => {
    const mat = new THREE.MeshBasicMaterial({ color });
    mats.push(mat);
    return mat;
  };
  const geo = (value) => { geometries.push(value); return value; };
  const tile = glaze("#ffffff", 0.28);
  const grout = glaze("#274759", 0.57);
  const porcelain = glaze("#fffbeb", 0.22);
  const chrome = glaze("#cbd7e5", 0.16, 0.94);
  const water = glaze("#4eb9c5", 0.16, 0.38);
  const rubber = glaze("#a82757", 0.48);
  const stripe = lit("#ff90c8"), aqua = lit("#9cffff"), white = lit("#fff1cd");
  const boxGeo = geo(new THREE.BoxGeometry(1, 1, 1));
  const ringGeo = geo(new THREE.TorusGeometry(1, 0.075, 8, phone ? 24 : 40));
  const cylinder = geo(new THREE.CylinderGeometry(1, 1, 1, 16));
  const sphere = geo(new THREE.SphereGeometry(1, 12, 8));
  const lathe = (points) => geo(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), phone ? 16 : 24));
  const bowl = lathe([[0, 0.18], [0.22, 0.18], [0.29, 0.27], [0.36, 0.37], [0.37, 0.46], [0.355, 0.49],
    [0.31, 0.49], [0.29, 0.43], [0.22, 0.32], [0.14, 0.27], [0, 0.27]]);
  const base = lathe([[0, 0], [0.24, 0], [0.25, 0.04], [0.20, 0.08], [0.15, 0.19], [0.16, 0.26], [0, 0.26]]);
  const cup = lathe([[0, 0.008], [0.23, 0.008], [0.23, 0.043], [0.19, 0.06], [0.15, 0.145], [0.06, 0.19], [0, 0.19]]);
  const scratch = new THREE.Object3D();
  function put(g, mat, pos, scale, rotation = [0, 0, 0], color) {
    const key = g.id + "/" + mat.id;
    if (!batches.has(key)) batches.set(key, { g, mat, parts: [] });
    scratch.position.set(...pos); scratch.scale.set(...scale); scratch.rotation.set(...rotation); scratch.updateMatrix();
    batches.get(key).parts.push({ matrix: scratch.matrix.clone(), color });
  }
  const box = (mat, x, y, z, w, h, d, color) => put(boxGeo, mat, [x, y, z], [w, h, d], undefined, color);
  const floorColors = ["#aecbd1", "#d3e3dd", "#c7dcae", "#789dac"];
  const wallColors = ["#b1e1df", "#c8e6dc", "#91c6c9", "#bde2e1"];
  const grid = (i, j) => ((i * 13 + j * 7 + i * j) % 4 + 4) % 4;

  box(grout, 0, -0.125, 0.3, 18.72, 0.2, 12.96);
  box(grout, 0, 3.55, -6.18, 18.72, 7.2, 0.24);
  for (let i = -12; i <= 12; i++) {
    for (let j = -8; j <= 9; j++) {
      const color = j === 3 || j === 6 ? (i % 2 ? "#d0a1b6" : "#e6b5c8") : floorColors[grid(i, j)];
      box(tile, i * TILE, -0.02, j * TILE, TILE - 0.015, 0.034, TILE - 0.015, color);
    }
    for (let j = 0; j < 10; j++) {
      const color = j === 1 || j === 5 ? "#2a5979" : j === 2 ? "#ecabcd" : wallColors[grid(i, j)];
      box(tile, i * TILE, (j + 0.5) * TILE, -6.018, TILE - 0.018, TILE - 0.018, 0.07, color);
    }
  }
  for (const side of [-1, 1]) {
    box(grout, side * 9.24, 2, -2.15, 0.25, 4, 8);
    for (let j = -8; j <= 2; j++) for (let i = 0; i < 5; i++) {
      box(tile, side * 9.08, (i + 0.5) * TILE, j * TILE, 0.06, TILE - 0.018, TILE - 0.018, i === 2 ? "#f098b8" : wallColors[grid(i, j)]);
    }
  }

  function riser(x, z, width, depth, top, height = top) {
    box(grout, x, top - height / 2, z, width, height, depth);
    box(tile, x, top - 0.024, z, width, 0.043, depth, "#98c4c8");
    box(aqua, x, top - 0.064, z + depth / 2, width - 0.06, 0.024, 0.016);
  }
  riser(0, -2.6, 12.9, 6.45, 0.34);
  riser(-0.2, -3.68, 10.8, 4, 0.76, 0.42);
  riser(0, -4.63, 2.08, 2.18, 1.43, 0.67);
  riser(0, -3.36, 1.75, 0.37, 1.095, 0.335);

  // White porcelain bowls, blue water, chrome buttons and tiled stalls behind the band.
  for (const x of [-7.7, -5.49, -3.28, 3.28, 5.49, 7.7]) {
    const z = -5.03, y = Math.abs(x) < 5 ? 0.76 : Math.abs(x) < 6 ? 0.34 : 0;
    put(base, porcelain, [x, y, z + 0.02], [1, 1, 1.15]);
    put(bowl, porcelain, [x, y, z + 0.27], [1.04, 1, 1.28]);
    put(ringGeo, porcelain, [x, y + 0.487, z + 0.27], [0.36, 0.44, 0.34], [PI / 2, 0, 0]);
    put(cylinder, water, [x, y + 0.324, z + 0.27], [0.22, 0.008, 0.29]);
    box(porcelain, x, y + 0.63, z - 0.28, 0.73, 0.51, 0.36);
    box(porcelain, x, y + 0.906, z - 0.28, 0.77, 0.055, 0.4);
    put(cylinder, chrome, [x, y + 0.944, z - 0.27], [0.043, 0.024, 0.043]);
  }
  for (const x of [-6.6, -4.39, 4.39, 6.6]) {
    box(tile, x, 1.54, -5.22, 0.11, 2.36, 1.35, "#3c969d");
    box(chrome, x, 1.54, -4.544, 0.13, 2.42, 0.04);
    box(chrome, x, 2.737, -5.22, 0.13, 0.045, 1.36);
  }

  // Plunger stands mark the edges of the dance floor and the choir position.
  for (const [x, y, z, top = 1.39] of [[-3.33, 0, 2.15], [3.33, 0, 2.15], [2.02, 0.76, -2.17], [0, 1.43, -3.89, 1.67]]) {
    put(cup, rubber, [x, y, z], [1, 1, 1]);
    put(cylinder, chrome, [x, y + 0.13 + (top - 0.17) / 2, z], [0.025, top - 0.17, 0.025]);
    put(sphere, grout, [x, y + top, z - 0.04], [0.064, 0.058, 0.112]);
    put(sphere, chrome, [x, y + top + 0.003, z - 0.114], [0.053, 0.052, 0.06]);
  }

  // Vanity-light strips and an oval backlit mirror around the bridge singer.
  for (const x of [-8.42, -2.38, 2.38, 8.42]) {
    box(chrome, x, 3.08, -5.9, 0.19, 4.05, 0.11);
    box(aqua, x, 3.08, -5.83, 0.075, 3.94, 0.06);
  }
  for (const x of [-5.45, 5.45]) {
    box(grout, x, 4.65, -5.9, 5.55, 0.63, 0.13);
    box(stripe, x, 4.65, -5.81, 5.4, 0.047, 0.06);
    box(white, x, 4.79, -5.81, 5.4, 0.055, 0.06);
    box(aqua, x, 4.51, -5.81, 5.4, 0.045, 0.06);
  }
  put(cylinder, chrome, [0, 2.91, -5.84], [1.42, 0.08, 1.74], [PI / 2, 0, 0]);
  put(cylinder, glaze("#6a96a5", 0.22, 0.45), [0, 2.91, -5.785], [1.35, 0.036, 1.66], [PI / 2, 0, 0]);
  put(ringGeo, white, [0, 2.91, -5.75], [1.41, 1.73, 0.43]);

  const tint = new THREE.Color();
  for (const { g, mat, parts } of batches.values()) {
    const mesh = new THREE.InstancedMesh(g, mat, parts.length);
    parts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      if (color) mesh.setColorAt(i, tint.set(color));
    });
    room.add(mesh);
  }

  const glowMat = new THREE.ShaderMaterial({
    uniforms: { gain: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float gain;
      varying vec2 st;
      void main() {
        float glow = 1.0 - smoothstep(0.05, 1.0, length(st));
        gl_FragColor = vec4(0.78, 0.64, 1.0, glow * gain * 0.64);
      }`,
  });
  mats.push(glowMat);
  const glow = new THREE.Mesh(geo(new THREE.PlaneGeometry(6, 6.7)), glowMat);
  glow.position.set(0, 2.95, -5.69);
  room.add(glow);

  const dancerIds = Object.keys(FLUSH_DANCERS);
  const shadowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 st;
      void main() {
        gl_FragColor = vec4(0.12, 0.14, 0.24, 0.31 * (1.0 - smoothstep(0.05, 1.0, length(st))));
      }`,
  });
  mats.push(shadowMat);
  const shadows = new THREE.InstancedMesh(geo(new THREE.PlaneGeometry(1.4, 0.7).rotateX(-PI / 2)), shadowMat, dancerIds.length);
  shadows.frustumCulled = false;
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  room.add(shadows);
  const shadowMatrix = new THREE.Matrix4();

  const bubbles = createBridgeBubbles(THREE, room, phone);
  const normalFog = new THREE.Color("#91b9c9"), bridgeFog = new THREE.Color("#e4d8f3");
  const normalKey = new THREE.Color("#fff4df"), bridgeKey = new THREE.Color("#fff2ca");
  return {
    update(t, reduced, haze) {
      const a = score.bridge;
      const bridge = a ? ramp(a.start - 0.65, a.start + 0.4, t) * (1 - ramp(a.end - 0.5, a.end + 0.4, t)) : 0;
      const cue = score.breaks.at(-1);
      const stop = cue ? ramp(cue.start - 0.22, cue.start + 0.1, t) * (1 - ramp(cue.cut, cue.cut + 0.4, t)) : 0;
      const burst = !reduced && cue ? ramp(cue.cut, cue.cut + 0.15, t) * (1 - ramp(cue.cut + 0.3, cue.cut + 1.35, t)) : 0;
      keyLight.color.copy(normalKey).lerp(bridgeKey, bridge);
      keyLight.intensity = 1.9 - 0.48 * stop + 0.95 * burst + 0.42 * bridge;
      rimLight.color.setRGB(0.2 + 0.38 * bridge + 0.63 * burst, 0.6 - 0.23 * burst, 1);
      rimLight.intensity = 0.85 + 0.9 * bridge + 1.15 * burst;
      scene.fog.color.copy(normalFog).lerp(bridgeFog, bridge);
      scene.fog.density = 0.013 + 0.021 * bridge + 0.011 * (haze?.amount ?? 0);
      scene.background.copy(scene.fog.color);
      glow.visible = bridge > 0;
      glowMat.uniforms.gain.value = bridge;
      dancerIds.forEach((id, i) => {
        const { x, z } = flushDanceAt(id, t, score, reduced);
        shadows.setMatrixAt(i, shadowMatrix.makeTranslation(x, 0.006, z));
      });
      shadows.instanceMatrix.needsUpdate = true;
      bubbles.update(t - (a?.start ?? 0), bridge, reduced);
    },
    dispose() {
      bubbles.dispose();
      room.removeFromParent();
      for (const mesh of room.children) mesh.dispose?.();
      mats.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
      environment.dispose();
    },
  };
}

/** One draw call for the bridge's bubbles. The shader draws the film, ring and glints on camera-facing quads. */
function createBridgeBubbles(THREE, room, phone) {
  const count = phone ? 24 : 54, geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  const seeds = [];
  for (let i = 0; i < count; i++) seeds.push((i * 0.6180339) % 1, (i * 0.4142136) % 1, (i * 0.7320508) % 1);
  geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 3));
  geometry.instanceCount = count;
  const shader = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, gain: { value: 0 } },
    vertexShader: `
      attribute vec3 seed;
      uniform float time;
      varying vec2 st;
      varying float alpha;
      void main() {
        float age = fract(time * (0.16 + 0.07 * seed.z) + seed.x);
        float x = (seed.y - 0.5) * 6.0 + 0.23 * sin(9.0 * age + 20.0 * seed.y);
        vec4 center = modelViewMatrix * vec4(x, 0.7 + 5.1 * age, -5.36 + seed.z * 6.3, 1.0);
        center.xy += position.xy * mix(0.044, 0.18, seed.z * seed.z);
        gl_Position = projectionMatrix * center;
        st = position.xy;
        alpha = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.8, 1.0, age));
      }
    `,
    fragmentShader: `
      uniform float gain;
      varying vec2 st;
      varying float alpha;
      void main() {
        float r = length(st);
        float ring = smoothstep(0.69, 0.92, r) * (1.0 - smoothstep(0.93, 1.0, r));
        float glint = exp(-45.0 * dot(st - vec2(-0.39, 0.42), st - vec2(-0.39, 0.42)));
        vec3 color = mix(vec3(0.57, 0.94, 1.0), vec3(1.0, 0.66, 0.9), 0.5 + 0.5 * st.y);
        gl_FragColor = vec4(mix(color, vec3(1.0), glint), alpha * gain * (0.68 * ring + 0.65 * glint + 0.11 * (1.0 - smoothstep(0.1, 0.91, r))));
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, shader);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  room.add(mesh);
  return {
    update(t, gain, reduced) { mesh.visible = gain > 0; shader.uniforms.gain.value = gain; shader.uniforms.time.value = reduced ? 0 : t; },
    dispose() { mesh.removeFromParent(); geometry.dispose(); shader.dispose(); },
  };
}
