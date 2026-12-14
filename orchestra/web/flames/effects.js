import { random } from "./geometry.js";

const noise = `
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx)*.1031);
    p3 += dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float value(vec2 p) {
    vec2 i=floor(p), u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  float fbm(vec2 p) {
    float f=0.;
    mat2 m=mat2(1.71,1.08,-1.08,1.71);
    f+=.52*value(p); p=m*p+2.7;
    f+=.26*value(p); p=m*p-8.3;
    f+=.14*value(p); p=m*p+1.9;
    f+=.08*value(p);
    return f;
  }
`;

function field(T, parent, geo, uniforms, fragment, opts = {}) {
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      toneMapped: false,
      vertexShader: `
      varying vec2 coord;
      varying vec3 world;
      void main() {
        coord=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      varying vec3 world;
      uniform float time, cold, eclipse, power;
      ${noise}
      void main() {
        ${fragment}
      }`,
      ...opts,
    }),
  );
  parent.add(m);
  return m;
}

// A full sky, so the fly-by and side views don't expose the edge of a backdrop.
// These shaders paint directly in display colours. Scenery and rigs use the
// stage's ACES lighting, the sky and the hot cores retain their palette.
export function atmosphere(T, scene) {
  const u = { time: { value: 0 }, cold: { value: 0 }, eclipse: { value: 0 }, power: { value: 0 } };
  const sky = field(
    T,
    scene,
    new T.SphereGeometry(59, 40, 20),
    u,
    `
    vec3 d=normalize(world-cameraPosition);
    float y=max(0.,d.y);
    vec2 p=d.xz/(.22+y);
    float w=time*.015;
    float bend=fbm(p*1.6+vec2(w,-w));
    float cloud=fbm(2.6*p+vec2(3.*bend-w,bend+w));
    float rift=smoothstep(.47,.88,cloud);
    vec3 horizon=mix(vec3(.99,.245,.062),vec3(.085,.62,.93),cold);
    vec3 upper=mix(vec3(.045,.027,.132),vec3(.012,.03,.127),cold);
    vec3 mist=mix(vec3(.42,.088,.257),vec3(.075,.298,.57),cold);
    horizon=mix(horizon,vec3(.32,.055,.61),.74*eclipse);
    upper=mix(upper,vec3(.023,.01,.067),eclipse);
    vec3 col=mix(horizon,upper,smoothstep(-.035,.36,y+.14*(bend-.5)));
    col=mix(col,mist,rift*.7);
    col*=.37+.82*cloud;
    col+=horizon*pow(max(0.,1.-abs(d.y-.13)*2.8),5.)*.55;
    float trail=sin(d.x*6.+d.z*5.+bend*3.+w)+.4*cloud;
    col+=vec3(.022,.30,.33)*smoothstep(.5,1.27,trail)*smoothstep(.05,.4,y)*(.35+.85*cold);
    float aurora=sin(9.*d.x+d.z*3.+4.*bend-.18*time)+.31*cloud;
    col+=vec3(.085,.35,.38)*smoothstep(.2,1.29,aurora)*smoothstep(.09,.31,y)*(cold+eclipse*.6);
    vec2 star=vec2(atan(d.z,d.x),asin(d.y))*198.;
    float l=hash(floor(star));
    vec2 disc=(fract(star)-.5)*vec2(length(d.xz),1.);
    float sz=.15+.11*hash(floor(star)+2.);
    float spark=(1.-smoothstep(.01,sz,length(disc)))*step(.963,l);
    col+=spark*vec3(.86,.91,1.)*smoothstep(.025,.185,y)*(.76+.24*cos(l*730.+time));
    gl_FragColor=vec4(col,1.);
  `,
    { side: T.BackSide, depthWrite: false },
  );
  sky.renderOrder = -20;

  const lake = field(
    T,
    scene,
    new T.PlaneGeometry(111, 111),
    u,
    `
    vec2 p=world.xz*vec2(.32,.48)-vec2(.014,.081)*time;
    float n=fbm(p*.69+time*.05);
    float crack=fbm(p*1.7-3.*vec2(n,fbm(.4*p-time*.046)));
    float vein=1.-smoothstep(.01,.19,abs(crack-.47));
    vec3 hot=mix(vec3(1.,.152,.01),vec3(.02,.38,.85),cold);
    vec3 gold=mix(vec3(1.,.8,.09),vec3(.14,1.,1.),cold);
    vec3 colour=vec3(.068,.034,.098)+hot*(pow(vein,3.)*.47+n*n*.69)+gold*pow(vein,16.)*.34;
    float dist=length(world.xz-cameraPosition.xz);
    gl_FragColor=vec4(mix(colour,vec3(.115,.043,.127)+hot*.27,smoothstep(8.,36.,dist)),1.);
  `,
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = -6.9;

  const sun = field(
    T,
    scene,
    new T.PlaneGeometry(13, 13),
    u,
    `
    vec2 p=(coord-.5)*2.;
    float r=length(p);
    vec2 v=p/(r+.001);
    float corona=fbm(6.*v+vec2(time*.25,-r*7.));
    float a=r-.446;
    float radius=.064+.12*corona;
    float edge=exp(-abs(a)*43.);
    float rays=exp(-max(0.,a)*12.)*smoothstep(.14,.84,corona)*smoothstep(-.098,.025,a);
    vec3 tint=mix(vec3(1.,.34,.035),vec3(.055,.72,1.),cold);
    float swirl=fbm(p*6.+fbm(p*8.-time*.12)*1.36+time*.08);
    vec3 disc=mix(vec3(.11,.023,.067),vec3(.013,.008,.052),eclipse);
    vec3 inside=disc+tint*(.045+.66*swirl*swirl)*(.95-.91*eclipse);
    inside+=tint*pow(min(1.,r/.446),4.)*(.15+swirl*.46+power*.12);
    vec3 col=mix(inside,tint,smoothstep(-.021,.017,a));
    col+=vec3(1.,.89,.68)*edge*(1.86+.47*power)+tint*1.6*rays;
    float alpha=1.-smoothstep(.0,radius+.22,a);
    alpha=max(alpha,clamp(rays*1.6,0.,1.));
    gl_FragColor=vec4(col,alpha);
  `,
    { transparent: true, depthWrite: false },
  );
  sun.position.set(0, 5.95, -11.75);
  sun.renderOrder = -9;
  return (show) => {
    u.time.value = show.reduced ? 0 : show.t;
    u.cold.value = show.cold;
    u.eclipse.value = show.eclipse;
    u.power.value = show.chorus + show.impact + 0.22 * show.kick;
  };
}

// Each jet is a tapered ribbon in the plane of its axis and the screen's
// transverse direction. That avoids a seam through the fire on side views.
// Curl the gas in world space and carry turbulence from mouth to tip.
export function plume(T, parent, icy = false) {
  const u = {
    time: { value: 0 },
    cold: { value: icy ? 1 : 0 },
    power: { value: 0 },
    start: { value: new T.Vector3() },
    end: { value: new T.Vector3() },
    breadth: { value: 1 },
  };
  const jet = field(
    T,
    parent,
    new T.PlaneGeometry(1, 1, 1, 16),
    u,
    `
    float h=coord.y;
    float x=2.*coord.x-1.;
    float drift=time*3.82;
    float w=fbm(vec2(x*2.3,h*7.-drift));
    float turbulence=fbm(vec2(x*5.-w*1.73,h*10.+w*1.35-drift*1.33));
    float bend=.42*(w-.5)+.38*(turbulence-.5);
    float d=abs(x+bend*(.28+h));
    float width=.12+.48*sin(h*2.2)+.45*(turbulence-.45);
    float burn=1.-smoothstep(width-.17,width+.18,d);
    burn*=smoothstep(0.,.025,h)*(1.-smoothstep(.55+.33*turbulence,1.,h));
    float energy=burn*(.54+.87*w+.36*(1.-h));
    vec3 outer=mix(vec3(.91,.04,.008),vec3(.045,.19,.99),cold);
    vec3 middle=mix(vec3(1.,.45,.007),vec3(.008,.75,1.),cold);
    vec3 hot=mix(vec3(1.,.92,.30),vec3(.54,1.,1.),cold);
    vec3 col=mix(outer,middle,smoothstep(.22,.95,energy));
    col=mix(col,hot,smoothstep(.92,1.34,energy));
    float core=(1.-smoothstep(.01,.22,d))*smoothstep(.6,1.14,energy);
    col=mix(col,vec3(1.,1.,.9),core*.79);
    float smoke=burn*(1.-smoothstep(.8,1.,abs(x)));
    gl_FragColor=vec4(col,smoothstep(.01,.81,smoke)*power);
  `,
    {
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 coord;
      varying vec3 world;
      uniform vec3 start, end;
      uniform float time, breadth;
      void main(){
        coord=uv;
        vec3 centre=mix(start,end,uv.y);
        vec3 axis=end-start;
        vec3 right=normalize(cross(axis,cameraPosition-centre)+vec3(0.00001));
        float curl=sin(time*6.-uv.y*8.)*.086*sin(3.14159*uv.y);
        world=centre+right*breadth*(uv.x-.5+curl);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    },
  );
  jet.frustumCulled = false;
  jet.renderOrder = 4;
  return (from, to, width, heat, t) => {
    jet.visible = heat > 0.01;
    if (!jet.visible) return;
    u.start.value.copy(from);
    u.end.value.copy(to);
    u.breadth.value = width;
    u.time.value = t;
    u.power.value = heat;
  };
}

// A single GPU draw for cinders and snow. Initial positions and lifetimes are
// fixed by seed; the trajectory is evaluated analytically at the audio time.
export function cinders(T, scene, phone) {
  const rand = random(4321),
    xyz = [],
    data = [];
  for (let i = 0; i < (phone ? 700 : 1650); i++) {
    xyz.push(38 * (rand() - 0.5), rand() * 18, rand() * 23 - 17);
    data.push(rand(), rand(), rand());
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("seed", new T.Float32BufferAttribute(data, 3));
  const uniforms = { time: { value: 0 }, cold: { value: 0 }, burst: { value: 0 }, px: { value: 1 } };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec3 seed;
      varying float light, kind;
      uniform float time, cold, burst, px;
      void main(){
        vec3 p=position;
        float age=fract((p.y+time*(.54+seed.x*1.66))/18.);
        float phase=age*6.2831853;
        float ice=step(seed.z,cold);
        p.y=mix(age,1.-age,ice)*18.-5.;
        p.x+=sin(phase*2.+seed.z*30.)*1.25;
        p.z+=cos(phase+seed.z*20.)*1.7;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(px*(.034+.17*seed.y*seed.y)/max(1.,-mv.z),1.,9.);
        light=(.26+seed.y*.6+.2*burst)*sin(phase*.5)*smoothstep(1.,6.,-mv.z);
        kind=ice;
      }`,
    fragmentShader: `
      varying float light, kind;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        vec3 col=mix(vec3(1.,.52,.13),vec3(.37,.85,1.),kind);
        gl_FragColor=vec4(col,light*(1.-smoothstep(.05,1.,d)));
      }`,
  });
  const points = new T.Points(geometry, mat);
  points.renderOrder = 5;
  points.frustumCulled = false;
  scene.add(points);
  return (show, px) => {
    uniforms.time.value = show.reduced ? 0 : show.t;
    uniforms.cold.value = show.cold;
    uniforms.burst.value = show.impact + show.chorus;
    uniforms.px.value = px;
  };
}

// A bank of six moving heads behind each side of the kit, rendered in one
// transparent pass. Their sweep follows the downbeats, even at 170 BPM.
export function footlights(T, world) {
  const positions = [],
    indices = [];
  for (const s of [-1, 1])
    for (let j = 0; j < 6; j++) {
      const n = positions.length / 3;
      for (const h of [0, 1]) for (const x of [-1, 1]) positions.push(x, h, s * (j + 1));
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const u = { beat: { value: 0 }, strength: { value: 0 }, cold: { value: 0 }, gold: { value: 0 } };
  const rig = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      side: T.DoubleSide,
      toneMapped: false,

      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      varying vec2 coord;
      varying vec3 world;
      uniform float beat;
      void main(){
        float s=sign(position.z), k=abs(position.z)-1.;
        float v=position.y, phase=beat*.392699;
        vec3 start=vec3(s*(2.15+.51*k),2.+.125*k,-6.06+.13*k);
        vec3 dir=vec3(s*((k-2.)*.42+.74*sin(phase+.17*k)),1.,-.15+.29*cos(.5*phase+.4*k));
        vec3 centre=start+normalize(dir)*v*15.;
        vec3 right=normalize(cross(dir,cameraPosition-centre));
        coord=position.xy;
        world=centre+right*position.x*(.055+.65*v);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      varying vec3 world;
      uniform float cold, gold, strength;
      void main(){
        float d=abs(coord.x);
        float falloff=pow(1.-coord.y,1.33);
        float lobe=.41*(1.-smoothstep(.09,1.,d))+.59*exp(-d*d*44.);
        vec3 colour=mix(vec3(1.,.21,.017),vec3(.014,.56,1.),step(.0,world.x));
        colour=mix(colour,vec3(.42,.93,1.),cold*.35);
        colour=mix(colour,vec3(1.,.76,.33),gold*.45);
        gl_FragColor=vec4(colour,strength*falloff*lobe);
      }`,
    }),
  );
  world.add(rig);
  rig.frustumCulled = false;
  rig.renderOrder = 1;
  return (s) => {
    u.beat.value = s.reduced ? 2.4 : s.beat;
    u.strength.value = 0.12 + s.chorus * 0.42 + s.solo * 0.28 + s.snare * 0.094 + s.finale * 0.42;
    u.cold.value = s.cold;
    u.gold.value = s.finale;
  };
}
