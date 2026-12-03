// Procedural stonework, storm and debris. All animated values are sampled from song time.
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function angelHit(t, hits, before, after) {
  let strength = 0;
  for (const hit of hits) {
    const dt = t - hit, u = clamp01(1 - Math.abs(dt) / (dt < 0 ? before : after));
    strength = Math.max(strength, u * u * (3 - 2 * u));
  }
  return strength;
}

const random = (i) => {
  const n = Math.sin((i + 13) * 127.1) * 43758.5453;
  return n - Math.floor(n);
};
const NOISE = `
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
  vec3 a = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(a), hash(a+vec3(1,0,0)), f.x), mix(hash(a+vec3(0,1,0)), hash(a+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(a+vec3(0,0,1)), hash(a+vec3(1,0,1)), f.x), mix(hash(a+vec3(0,1,1)), hash(a+vec3(1,1,1)), f.x), f.y), f.z);
}
float cloud(vec3 p) { return 0.58*noise(p) + 0.28*noise(p*2.1) + 0.14*noise(p*4.3); }
`;
const VERTEX = `
varying vec3 vPoint;
void main() { vPoint = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`;

export function createAngelStage(THREE, scene, { phone, hits, floorMat, riserMats, trimMats, hemi, keyLight, rimLight, flareLights }) {
  const group = new THREE.Group();
  scene.add(group);
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a222d, roughness: 0.98 });
  const bevel = new THREE.MeshStandardMaterial({ color: 0x49333a, roughness: 0.84 });
  const ember = new THREE.MeshBasicMaterial({ color: 0xc46b51 });
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m;
  };
  const box = (mat, x, y, z, w, h, d) => {
    const m = add(unit, mat, x, y, z); m.scale.set(w, h, d); return m;
  };
  floorMat.color.setHex(0x1d151f);
  for (const m of riserMats) m.color.setHex(0x35252d);
  for (const m of trimMats) m.color.setHex(0xdd845a);
  hemi.color.setHex(0xd4a9b7);
  hemi.groundColor.setHex(0x4c2022);
  keyLight.color.setHex(0xffddd1);
  rimLight.color.setHex(0xff5331);
  rimLight.intensity = 1.9;
  for (const light of flareLights) light.color.setHex(0xff8847);

  const weather = { value: 0 }, flash = { value: 0 };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTime: weather, uFlash: flash },
    side: THREE.BackSide, depthWrite: false, vertexShader: VERTEX,
    fragmentShader: `
      varying vec3 vPoint;
      uniform float uTime, uFlash;
      ${NOISE}
      void main() {
        vec3 d = normalize(vPoint);
        vec3 p = d * vec3(7.0, 20.0, 8.0) + vec3(uTime*0.018, 1.0, 4.0);
        float n = cloud(p + vec3(noise(p*0.7), 0.0, 0.0));
        float horizon = exp(-2.9*abs(d.y-0.09));
        float fire = pow(max(0.0, dot(d, normalize(vec3(0.17,0.32,-1.0)))), 14.0);
        float edge = smoothstep(0.37,0.73,n);
        vec3 col = vec3(0.009,0.004,0.011) + vec3(0.145,0.017,0.022)*horizon*edge;
        col += (fire + 0.24*horizon) * vec3(0.51,0.06,0.032) * (1.0-edge);
        col += uFlash * fire * vec3(0.75,0.16,0.055) * (0.25+0.75*edge);
        gl_FragColor = vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  add(new THREE.SphereGeometry(77, 24, 16), skyMat, 0, 0, 0).renderOrder = -10;

  const meteorGeo = new THREE.IcosahedronGeometry(1, 3);
  const points = meteorGeo.attributes.position;
  for (let k = 0; k < points.count; k++) {
    const x = points.getX(k), y = points.getY(k), z = points.getZ(k);
    const bump = 1 + 0.09 * Math.sin(x * 11 + y * 7) * Math.cos(z * 7 - y * 6);
    points.setXYZ(k, x * bump, y * bump, z * bump);
  }
  const meteorMat = new THREE.ShaderMaterial({
    uniforms: { uFlash: flash }, vertexShader: VERTEX,
    fragmentShader: `
      varying vec3 vPoint;
      uniform float uFlash;
      ${NOISE}
      void main() {
        vec3 p = vPoint, n = normalize(p);
        float rough = cloud(p*11.0);
        float seam = sin(26.0*p.y + 11.0*p.x + 12.0*cloud(p*5.0));
        float lava = smoothstep(0.90,1.0,seam)*smoothstep(0.6,0.9,rough+0.25);
        float edge = pow(1.0-max(0.0,n.z),3.0);
        float lit = max(0.0,dot(n,normalize(vec3(-0.6,-0.4,0.45))));
        vec3 col = vec3(0.021,0.009,0.016) + vec3(0.16,0.054,0.034)*lit*rough;
        col += vec3(1.0,0.19,0.046)*lava*(0.6+0.65*lit+uFlash);
        col += vec3(0.58,0.078,0.022)*edge*(0.4+rough+uFlash);
        gl_FragColor = vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const meteor = add(meteorGeo, meteorMat, 4.0, 14.0, -34);
  meteor.scale.set(5.6, 4.55, 4.8);
  meteor.rotation.z = -0.45;
  const corona = add(new THREE.PlaneGeometry(39, 22), new THREE.ShaderMaterial({
    uniforms: { uFlash: flash }, vertexShader: VERTEX,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `
      varying vec3 vPoint;
      uniform float uFlash;
      void main() {
        vec2 p = vPoint.xy + vec2(2.9,1.15);
        p.y -= max(p.x,0.0)*0.42;
        float d = length(p*vec2(p.x>0.0?0.105:0.19,0.255));
        float fade = exp(-2.25*d*d)*(1.0-smoothstep(11.0,19.0,abs(vPoint.x)))*(1.0-smoothstep(7.0,11.0,abs(vPoint.y)));
        gl_FragColor = vec4(0.83,0.20,0.085,fade*(0.55+0.38*uFlash));
      }
    `,
  }), 6.9, 15, -40);
  corona.renderOrder = -9;

  // Open lancets are cut from paired pointed profiles. Layered mouldings leave the clouds visible through the bays.
  const arch = (w, shoulder, tip, thickness, depth) => {
    const s = new THREE.Shape();
    s.moveTo(-w, 0); s.lineTo(-w, shoulder);
    s.quadraticCurveTo(-w, tip * 0.73 + shoulder * 0.27, 0, tip);
    s.quadraticCurveTo(w, tip * 0.73 + shoulder * 0.27, w, shoulder);
    s.lineTo(w, 0); s.lineTo(w - thickness, 0); s.lineTo(w - thickness, shoulder);
    s.quadraticCurveTo(w - thickness, tip * 0.73 + shoulder * 0.27 - thickness, 0, tip - thickness * 1.4);
    s.quadraticCurveTo(thickness - w, tip * 0.73 + shoulder * 0.27 - thickness, thickness - w, shoulder);
    s.lineTo(thickness - w, 0); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  };
  const largeArch = arch(2.85, 3.0, 8.6, 0.44, 0.78), narrowArch = arch(2.35, 2.95, 7.72, 0.17, 0.33);
  for (let i = -2; i <= 2; i++) {
    const x = i * 5.15, z = -13.4 + Math.abs(i) * 0.95, y = i === 0 ? 0.7 : 0;
    add(largeArch, stone, x, y + 2.05, z);
    add(narrowArch, bevel, x, y + 2.12, z + 0.31);
    for (const side of [-1, 1]) {
      box(stone, x + side * 2.54, 1, z + 0.32, 0.93, 2.3, 1.35);
      box(bevel, x + side * 2.53, y + 5.06, z + 0.46, 0.63, 0.19, 0.83);
      box(ember, x + side * 2.43, y + 3.08, z + 0.91, 0.034, 1.8, 0.036);
    }
  }
  const spire = new THREE.ConeGeometry(0.76, 3.0, 4);
  for (const side of [-1, 1]) for (let j = 0; j < 3; j++) {
    const x = side * (8.1 + 3.3 * j), z = -10.3 + 3.4 * j, h = 8.4 - 1.1 * j;
    box(stone, x, h / 2, z, 0.96, h, 1.16);
    box(bevel, x, h - 0.3, z, 1.46, 0.3, 1.46);
    add(spire, stone, x, h + 1.48, z).rotation.y = Math.PI / 4;
  }
  const rose = add(new THREE.TorusGeometry(1.1, 0.063, 5, 26), bevel, 0, 7.72, -12.72);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    box(bevel, Math.sin(a) * 0.45, rose.position.y + Math.cos(a) * 0.45, rose.position.z, 0.055, 1.15, 0.14).rotation.z = -a;
  }

  const dummy = new THREE.Object3D();
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), stone, 41);
  for (let i = 0; i < rocks.count; i++) {
    const a = 2 * Math.PI * i / rocks.count, r = 22 + 6 * random(i);
    dummy.position.set(Math.cos(a) * r, -1.75, Math.sin(a) * r - 2);
    dummy.rotation.set(0, i * 1.7, 0.32 * Math.sin(i));
    dummy.scale.set(2.8 + 3 * random(i + 31), 2 + 4.2 * random(i + 59), 2.8 + 2 * random(i + 71));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  group.add(rocks);

  const vane = new THREE.BufferGeometry();
  vane.setAttribute("position", new THREE.Float32BufferAttribute([
    0, -0.55, 0, -0.105, -0.1, -0.018, -0.15, 0.12, -0.04, -0.1, 0.36, -0.055,
    0.05, 0.55, 0, 0.14, 0.26, -0.035, 0.095, -0.04, -0.025, 0.012, 0.07, 0.024,
  ], 3));
  vane.setIndex([0,1,7, 1,2,7, 2,3,7, 3,4,7, 4,5,7, 5,6,7, 6,0,7]);
  vane.computeVertexNormals();
  const feathers = new THREE.InstancedMesh(vane, new THREE.MeshStandardMaterial({
    color: 0x110d18, roughness: 0.56, side: THREE.DoubleSide,
  }), phone ? 35 : 82);
  feathers.frustumCulled = false;
  feathers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(feathers);
  const drift = Array.from({ length: feathers.count }, (_, i) => [
    34 * random(i) - 17, 16 * random(i + 193), 25 * random(i + 347) - 15,
    0.32 + 0.58 * random(i + 487), 0.17 + 0.36 * random(i + 471), 6.28 * random(i + 529),
  ]);

  const haze = new THREE.Color(0x21101e), flareFog = new THREE.Color(0x672b35);
  return {
    update(t, reduced, gas) {
      const a = reduced ? 0 : angelHit(t, hits, 0.08, 0.78);
      flash.value = a;
      weather.value = reduced ? 0 : t;
      keyLight.intensity = 1.15 + 1.55 * a;
      rimLight.intensity = 1.9 + 2.2 * a;
      for (const light of flareLights) light.intensity = 17 * a;
      scene.fog.color.copy(haze).lerp(flareFog, 0.8 * a + 0.15 * (gas?.amount ?? 0));
      scene.fog.density = 0.027 + 0.017 * (gas?.amount ?? 0);
      const time = reduced ? 0 : t;
      meteor.rotation.y = -0.35 + time * 0.012;
      meteor.position.y = 14 - 1.8 * clamp01(time / 431);
      drift.forEach(([x, y, z, speed, scale, phase], i) => {
        const wave = time * speed + phase;
        dummy.position.set(x + 1.1 * Math.sin(0.71 * wave), 16 - ((y + time * speed) % 16), z + 0.7 * Math.cos(0.43 * wave));
        dummy.rotation.set(wave, phase + 0.43 * wave, 0.48 * Math.sin(wave * 0.83));
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        feathers.setMatrixAt(i, dummy.matrix);
      });
      feathers.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      const geos = new Set(), mats = new Set();
      group.traverse((m) => {
        if (m.geometry) geos.add(m.geometry);
        if (m.material) mats.add(m.material);
        if (m.isInstancedMesh) m.dispose();
      });
      for (const geo of geos) geo.dispose();
      for (const mat of mats) mat.dispose();
      group.removeFromParent();
    },
  };
}
