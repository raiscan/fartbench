import { batch, random } from "../flames/geometry.js";
const { sin, cos, PI } = Math;
const tau = 2 * PI;

// A fixed, seamless sky. The lower edge of each curtain folds in and out,
// with fine vertical streaks above it. Stars and moon stay put as it moves.
function firmament(T, world) {
  const uniforms = { time: { value: 0 }, bloom: { value: 0 }, gold: { value: 0 } };
  const sky = new T.Mesh(
    new T.SphereGeometry(70, 48, 32),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
      fragmentShader: `
      uniform float time, bloom, gold;
      varying vec3 ray;
      float hash(vec2 uv) {
        vec3 p=fract(vec3(uv.xyx)*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float stars(vec2 uv,float z) {
        vec2 cell=floor(uv);
        float n=hash(cell+z);
        vec2 d=fract(uv)-.2-.6*vec2(hash(cell+7.),hash(cell+19.));
        return step(.853,n)*(.66+.28*sin(time*1.4+n*3642.))*exp(-dot(d,d)*(245.-110.*n));
      }
      vec3 aurora(float a,float y,float offset) {
        float t=time*.14+offset;
        float fold=a+.15*sin(4.*a+t)+.055*cos(11.*a-t);
        float edge=.21+.105*sin(3.*fold+t)+.075*sin(5.*fold-t*.28);
        float h=y-edge;
        float light=.57+.28*sin(25.*fold+t)+.1*sin(68.*fold+t)+.065*sin(285.*fold+t);
        vec3 tint=mix(vec3(.04,.98,.81),vec3(.27,.18,1.),smoothstep(.0,.39,h));
        tint=mix(tint,vec3(1.,.4,.14),gold*.54);
        return tint*light*smoothstep(-.072,.015,h)*exp(-max(0.,h)*6.)*(.34+.09*bloom);
      }
      void main(){
        vec3 rd=normalize(ray);
        float y=rd.y, a=atan(rd.x,-rd.z);
        vec3 col=mix(vec3(.225,.38,.58),vec3(.015,.048,.155),smoothstep(-.17,.27,y));
        col=mix(col,vec3(.009,.014,.075),smoothstep(.22,.9,y));
        col+=aurora(a,y,0.)+.58*aurora(a+.8,y-.09,2.8);
        vec2 sky=vec2(a,asin(y));
        col+=stars(39.*sky,53.)*.81+stars(82.*sky,91.)*.43;
        vec3 moon=normalize(vec3(-.58,.375,-1.));
        float d=length(rd-moon);
        col+=vec3(.59,.93,1.)*(.5*exp(-6.*d)+.22*exp(-22.*abs(d-.097)));
        float crater=.95+.035*sin(sky.x*94.)*sin(sky.y*109.);
        col=mix(col,vec3(.97,1.,.96)*crater,1.-smoothstep(.094,.097,d));
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -20;
  sky.name = "Aurora borealis";
  world.add(sky);
  return (show) => {
    uniforms.time.value = show.clock;
    uniforms.bloom.value = show.chorus + show.yodel;
    uniforms.gold.value = show.finale;
  };
}

function mountains(T, world, rng) {
  const p = [],
    c = [];
  function face(a, b, d, colour) {
    p.push(...a, ...b, ...d);
    const col = new T.Color(colour);
    for (let i = 0; i < 3; i++) c.push(col.r, col.g, col.b);
  }
  // Split each side at a different snow line and give each peak a
  // notched, asymmetric silhouette. Leave a saddle under the moon.
  for (let layer = 0; layer < 2; layer++) {
    for (let n = 0; n < 32; n++) {
      const a = (tau * n) / 32,
        r = layer ? 29 : 43,
        h = (layer ? 2 : 5) + rng() * (layer ? 9 : 15);
      const base = [r * sin(a), -7, -r * cos(a)],
        top = [base[0] + 3 * rng() - 1.5, h, base[2] + 1.8 * rng()];
      const ridge = [];
      for (let i = 0; i < 11; i++) {
        const b = (i * tau) / 11,
          width = (layer ? 7 : 10) + rng() * 4;
        const foot = [base[0] + width * sin(b), -7, base[2] + width * cos(b)];
        const cut = 0.29 + rng() * 0.22;
        const snow = top.map((v, j) => v + (foot[j] - v) * cut);
        ridge.push({ foot, snow });
      }
      for (let i = 0; i < 11; i++) {
        const a = ridge[i],
          b = ridge[(i + 1) % 11],
          left = i > 5;
        const stone = left ? (layer ? 0x234260 : 0x466a94) : layer ? 0x12253f : 0x34486b;
        face(a.foot, b.foot, b.snow, stone);
        face(b.snow, a.snow, a.foot, i % 3 ? stone : 0x385579);
        face(a.snow, b.snow, top, left ? (i % 2 ? 0x9bd1ee : 0xc3e4fb) : i % 2 ? 0x6688b6 : 0x4e6a9b);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  const peaks = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }));
  peaks.name = "Snow line";
  world.add(peaks);
}

function village(T, world, rng) {
  const b = batch(T, world, "Fir forest and snowdrifts", { lit: false });
  const houses = batch(T, world, "Chalets", { lit: false });
  b.rod([0, -12, 0], [0, -3.1, 0], 44, 42, 0x698fb3, 48);
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      r = 13 + rng() * 8;
    b.oval([sin(a) * r, -3.5, -cos(a) * r], [4.8, 1.7 + rng() * 2.4, 5.3], i % 2 ? 0x82aacc : 0x668daf, undefined, 1);
  }
  for (let i = 0; i < 235; i++) {
    const a = rng() * tau,
      r = 11.4 + rng() * 13,
      h = 1.4 + rng() * 6;
    const x = r * sin(a),
      z = -r * cos(a),
      base = -2.23 + 0.9 * rng();
    // Leave the flying camera's runway clear.
    if (z > 1.3 && (r < 16 || Math.abs(x) < 11)) continue;
    for (let j = 0; j < 3; j++) {
      const y = base + h * j * 0.27,
        w = (0.215 - j * 0.029) * h;
      b.rod([x, y, z], [x, y + h * 0.56, z], w, 0.01, 0x123550, 6);
      b.rod([x, y + 0.082 * h, z], [x, y + h * 0.58, z], w * 0.9, 0.004, j === 2 ? 0xaacfeb : 0x689abd, 6);
    }
  }
  for (let i = 0; i < 34; i++) {
    const a = (i * tau) / 34,
      r = 14 + rng() * 6,
      x = sin(a) * r,
      z = -cos(a) * r;
    if (z > 1 && (r < 16 || Math.abs(x) < 11)) continue;
    const y = -0.36 + rng() * 2;
    houses.box([x, y - 0.87, z], [1.9, 2.58, 1.95], i % 2 ? 0x603548 : 0x472b43);
    houses.box([x + 0.67, y + 1.02, z - 0.4], [0.21, 1.32, 0.28], 0x56283a);
    for (const s of [-1, 1]) {
      houses.box([x + s * 0.58, y + 0.82, z], [1.59, 0.24, 2.44], 0xbedcf4, [0, 0, -s * 0.65]);
      for (let j = 0; j < 2; j++) {
        const l = y + 0.03 - j * 0.69;
        houses.box([x + s * 0.48, l, z + 0.99], [0.36, 0.48, 0.04], 0xffd974);
        houses.box([x + 0.96, l, z + s * 0.47], [0.04, 0.48, 0.32], 0xffb25b);
      }
    }
  }
  b.build();
  houses.build();
}

// Projected sprites in a single draw. Snow is sampled at absolute time
// in the vertex shader, so reversing or skipping a few bars is harmless.
export function lights(T, parent, name, buds, snow = false) {
  const geo = new T.BufferGeometry(),
    p = [],
    c = [],
    size = [],
    phase = [];
  for (const [point, colour, radius, seed] of buds) {
    p.push(...point);
    c.push(...new T.Color(colour).toArray());
    size.push(radius);
    phase.push(seed);
  }
  for (const [id, values, width] of [
    ["position", p, 3],
    ["tint", c, 3],
    ["radius", size, 1],
    ["seed", phase, 1],
  ])
    geo.setAttribute(id, new T.Float32BufferAttribute(values, width));
  const uniforms = { time: { value: 0 }, resolution: { value: 800 }, gain: { value: 1 } };
  const mat = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time,resolution,gain;
      attribute vec3 tint;
      attribute float radius,seed;
      varying vec3 shade;
      void main() {
        vec3 p=position;
        ${
          snow
            ? `
          p.x+=sin(seed+time*.69)*.43+sin(time*.25);
          p.y=mod(p.y-time*(.62+.42*sin(seed)),18.)-3.;
          p.z+=.31*sin(seed+time*.4);
        `
            : ""
        }
        vec4 mv=modelViewMatrix*vec4(p,1.);
        shade=tint*gain*(.87+.13*sin(2.2*time+seed));
        ${snow ? "shade*=smoothstep(1.6,4.8,-mv.z);" : ""}
        gl_PointSize=clamp(radius*resolution*projectionMatrix[1][1]/max(.1,-mv.z),1.,280.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 shade;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float r=length(uv)*2.;
        float a=${snow ? "(1.-smoothstep(.18,.93,r))*.44" : "exp(-9.*r*r)*.38+(1.-smoothstep(.04,.14,r))*1.7"};
        gl_FragColor=vec4(shade*a,1.);
      }`,
  });
  const field = new T.Points(geo, mat);
  field.frustumCulled = false;
  field.renderOrder = 3;
  field.name = name;
  parent.add(field);
  return (clock, resolution, gain = 1) => {
    uniforms.time.value = clock;
    uniforms.resolution.value = resolution;
    uniforms.gain.value = gain;
  };
}

export function night(T, world, phone) {
  const rng = random(25122026);
  const sky = firmament(T, world);
  mountains(T, world, rng);
  village(T, world, rng);
  const flakes = Array.from({ length: phone ? 760 : 1850 }, () => [
    [rng() * 41 - 20.5, rng() * 18, rng() * 29 - 21],
    0xc9e6ff,
    0.01 + rng() * 0.044,
    99 * rng(),
  ]);
  const snow = lights(T, world, "Falling snow", flakes, true);
  return (show, res) => {
    sky(show);
    snow(show.clock, res, 0.66 + show.quiet * 0.5);
  };
}
