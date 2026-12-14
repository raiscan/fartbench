// Three.js r160 3D orchestral stage + scripted battle camera for Shrillfarttonic Orchasstra: One-Winged Angel.
// Pinned CDN import per brief; manages 24 live Fig. 2 member cards with frustum-culled ~20 fps updates.

import * as THREE from "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js";
import { ARC_Z, GUEST_SEATS, getLayout } from "./layout.js";
import { CHIMERA_WASM_URL } from "./chimera-wasm.js";

const SECTION_COLORS = {
  choir: "#ff8fc8",
  strings: "#ffb35c",
  brass: "#ffd36b",
  woodwinds: "#9be35a",
  keys: "#b9a3ff",
  percussion: "#5fd0ff",
};

// Standard orchestral layout (x left-to-right, y riser elevation, z front-to-back where audience is at +z)
// seats come from layout.js (generated on the riser arcs; see the clipping check described there)


const SECTION_ANCHORS = {
  choir:      new THREE.Vector3(0.0,  3.75, -7.4),
  strings:    new THREE.Vector3(-0.3, 0.95,  2.3),
  brass:      new THREE.Vector3(4.6,  2.35, -3.2),
  woodwinds:  new THREE.Vector3(0.0,  1.55, -0.9),
  keys:       new THREE.Vector3(-6.2, 1.15,  1.1),
  percussion: new THREE.Vector3(-3.2, 2.35, -3.7),
  center:     new THREE.Vector3(0.0,  2.0,  -2.2),
};

const CARD_W = 1.76;
const CARD_H = 0.99; // exact 16:9
const RTS = (typeof window !== "undefined" && window.ORCH_RENDER) || { on: false, ts: 1 };
// card textures: 1.5× the tile scale in render mode, since the camera pushes in close at 4K
const CTS = RTS.on ? RTS.ts * 1.5 : 1;
const TEX_W = 256 * CTS;
const TEX_H = 144 * CTS;

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

// The scaffolding ringing a rock stage (layout.scaffold): for each walkway, a steel-mesh deck on an arc about the
// stage's centre, truss posts at its inner and outer edges down to the floor, a hand rail, and cross-braces between
// the posts. Three draw calls a walkway at most: the deck, one instanced mesh for all posts, one line set.
function makeScaffold(levels) {
  const group = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x55636e, roughness: 0.35, metalness: 0.75 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x18232c, roughness: 0.6, metalness: 0.55, emissive: 0x0b1820, emissiveIntensity: 0.6 });
  const lines = [], posts = [], STEP = 12, RAIL = 1.05, deg = Math.PI / 180;
  const p = (r, a, y) => new THREE.Vector3(r * Math.sin(a * deg), y, ARC_Z - r * Math.cos(a * deg));
  for (const L of levels) {
    const ri = L.r - L.w / 2, ro = L.r + L.w / 2, shape = new THREE.Shape();
    shape.absarc(0, 0, ro, (90 - L.a1) * deg, (90 - L.a0) * deg, false);
    shape.absarc(0, 0, ri, (90 - L.a0) * deg, (90 - L.a1) * deg, true);
    const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2), deckMat);
    deck.position.set(0, L.y - 0.1, ARC_Z);
    group.add(deck);
    const n = Math.round((L.a1 - L.a0) / STEP);
    for (let k = 0; k <= n; k++) {
      const a = L.a0 + ((L.a1 - L.a0) * k) / n;
      for (const r of [ri, ro]) {
        posts.push([p(r, a, 0), L.y + RAIL]);
        if (k < n) {
          const b = L.a0 + ((L.a1 - L.a0) * (k + 1)) / n;
          lines.push(p(r, a, L.y + RAIL), p(r, b, L.y + RAIL), p(r, a, L.y + RAIL / 2), p(r, b, L.y + RAIL / 2));           // rails
          if (r === ro || L.y > 3) lines.push(p(r, a, 0), p(r, b, L.y - 0.1), p(r, b, 0), p(r, a, L.y - 0.1));              // cross-braces
        }
      }
      lines.push(p(ri, a, L.y - 0.1), p(ro, a, L.y - 0.1));                                                                    // deck joists
    }
  }
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1, 0.07), steel, posts.length), m = new THREE.Matrix4();
  posts.forEach(([at, h], i) => post.setMatrixAt(i, m.compose(new THREE.Vector3(at.x, h / 2, at.z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1))));
  group.add(post);
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: 0x7d8f9c, transparent: true, opacity: 0.55 })));
  return group;
}

function makeRiserArc(innerR, outerR, height, yBase, segments = 48) {
  const shape = new THREE.Shape();
  const a0 = Math.PI * 0.08;
  const a1 = Math.PI * 0.92;
  shape.absarc(0, 0, outerR, a0, a1, false);
  if (innerR > 0.1) {
    shape.absarc(0, 0, innerR, a1, a0, true);
  } else {
    shape.lineTo(0, 0);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: segments,
  });
  // ExtrudeGeometry builds in XY extruded along +Z; rotate to lie flat in XZ with arc opening toward +Z
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBase, 4.6);
  return geo;
}

export function createStage({ container, roster, sections, sephirothHits, getReducedMotion, guests = [], layout = getLayout(), cameraScore, performance = null }) {
  const { seating, bath, camera: cameraStyle, guestSeats = GUEST_SEATS } = layout;
  const phone = matchMedia("(max-width: 700px)").matches;
  const bandCamera = cameraStyle === "band";
  const fixedRender = bandCamera && RTS.on;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05090d);
  scene.fog = new THREE.FogExp2(0x05090d, 0.019);

  const camera = new THREE.PerspectiveCamera(46, 16 / 10, 0.2, 90);
  camera.position.set(0, 4.4, 13.5);
  camera.lookAt(0, 2.0, -2.0);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.setPixelRatio(RTS.on ? window.devicePixelRatio || 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  container.appendChild(renderer.domElement);

  // ---------- Stage Architecture ----------
  const stageGroup = new THREE.Group();
  scene.add(stageGroup);
  stageGroup.visible = !layout.replaceArchitecture;

  // Main concert floor
  const floorGeo = new THREE.CircleGeometry(18, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x091016,
    roughness: 0.78,
    metalness: 0.22,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(0, -0.02, -1.5);
  stageGroup.add(floor);

  // Subtle architectural floor rings (orchestra seating arcs)
  const ringMat = new THREE.LineBasicMaterial({ color: 0x1d3442, transparent: true, opacity: 0.55 });
  for (const r of [3.5, 6.2, 9.4, 12.6]) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = Math.PI * (0.08 + 0.84 * (i / 64));
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.01, 4.6 - Math.sin(a) * r));
    }
    stageGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }

  // Tiered dark slate risers
  const riserMat1 = new THREE.MeshStandardMaterial({ color: 0x0d161d, roughness: 0.72, metalness: 0.25 });
  const riserMat2 = new THREE.MeshStandardMaterial({ color: 0x101b24, roughness: 0.68, metalness: 0.28 });
  const riserMat3 = new THREE.MeshStandardMaterial({ color: 0x13202b, roughness: 0.62, metalness: 0.32 });

  const tier1 = new THREE.Mesh(makeRiserArc(4.2, 7.2, 0.7, 0.0), riserMat1);
  const tier2 = new THREE.Mesh(makeRiserArc(7.2, 10.6, 1.6, 0.0), riserMat2);
  const tier3 = new THREE.Mesh(makeRiserArc(10.8, 13.6, 2.82, 0.0), riserMat3);
  stageGroup.add(tier1, tier2, tier3);
  // a song staged with scaffolding keeps only the floor and the drum riser
  tier2.visible = tier3.visible = !layout.scaffold;

  // Subtle glowing brass/cyan architectural riser lip trims
  const trimSpecs = [
    { r: 4.22, y: 0.73, color: 0x9be35a, opacity: 0.35 },
    { r: 7.22, y: 1.63, color: 0xffd36b, opacity: 0.38 },
    { r: 10.82, y: 2.85, color: 0xff8fc8, opacity: 0.48 },
  ];
  const trimMats = [];
  for (const ts of trimSpecs) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = Math.PI * (0.09 + 0.82 * (i / 64));
      pts.push(new THREE.Vector3(Math.cos(a) * ts.r, ts.y, 4.6 - Math.sin(a) * ts.r));
    }
    const mat = new THREE.LineBasicMaterial({ color: ts.color, transparent: true, opacity: ts.opacity });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
    trimMats.push(mat);
    line.visible = !layout.scaffold || ts.r < 5;
    stageGroup.add(line);
  }
  if (layout.scaffold) stageGroup.add(makeScaffold(layout.scaffold));

  // Backdrop vertical organ-pipe / acoustic baffle fins behind the choir loft
  const finGeo = new THREE.BoxGeometry(0.16, 7.2, 0.22);
  const finMat = new THREE.MeshStandardMaterial({ color: 0x14222c, roughness: 0.4, metalness: 0.65 });
  for (let i = -8; i <= 8; i++) {
    const a = Math.PI * 0.5 + i * 0.075;
    const fin = new THREE.Mesh(finGeo, finMat);
    const hScale = 1.05 - Math.abs(i) * 0.055;
    fin.scale.y = Math.max(0.45, hScale);
    fin.position.set(Math.cos(a) * 14.4, 2.2 + fin.scale.y * 2.2, 4.6 - Math.sin(a) * 14.4);
    fin.lookAt(0, fin.position.y, 4.6);
    if (!layout.scenery) stageGroup.add(fin);
  }

  // Subtle ambient harmonic motes drifting above the hall
  const moteCount = 96;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = (i / moteCount) * Math.PI * 2;
    const r = 3.5 + ((i * 73) % 100) / 100 * 11;
    motePos[i * 3 + 0] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 1.0 + ((i * 37) % 100) / 100 * 7.5;
    motePos[i * 3 + 2] = -2.0 + Math.sin(a) * r * 0.8;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0x7fd6ff,
    size: 0.07,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  if (!layout.scenery) scene.add(motes);

  // ---------- Lighting ----------
  const hemi = new THREE.HemisphereLight(0x9bd6f5, 0x141d24, 0.9);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xdff2ff, 1.15);
  keyLight.position.set(4, 14, 9);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffb86c, 0.75);
  rimLight.position.set(-7, 9, -12);
  scene.add(rimLight);

  // Dynamic hero / Sephiroth flare lights
  const sephLightL = new THREE.PointLight(0xff5238, 0.0, 26, 1.5);
  sephLightL.position.set(-5.5, 4.6, -6.5);
  const sephLightR = new THREE.PointLight(0xffc04d, 0.0, 26, 1.5);
  sephLightR.position.set(5.5, 4.6, -6.5);
  scene.add(sephLightL, sephLightR);
  const scenery = layout.scenery?.(THREE, scene, {
    phone, renderer, score: cameraScore, hits: sephirothHits ?? [], floorMat, riserMats: [riserMat1, riserMat2, riserMat3],
    trimMats, hemi, keyLight, rimLight, flareLights: [sephLightL, sephLightR],
  });

  // ---------- 24 Member Cards (Live Fig. 2 Textures) ----------
  const cards = [];
  const cardById = new Map();
  const conductorOrigin = new THREE.Vector3(0, 1.2, 6.2);

  // Shared geometries
  const standGeo = new THREE.CylinderGeometry(0.035, 0.06, 0.55, 8);
  const poolGeo = new THREE.CircleGeometry(0.68, 20);
  poolGeo.rotateX(-Math.PI / 2);
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1a2833, roughness: 0.5, metalness: 0.6 });
  const frameBackMat = new THREE.MeshStandardMaterial({ color: 0x0a1117, roughness: 0.55, metalness: 0.4 });

  for (let idx = 0; idx < roster.length; idx++) {
    const m = roster[idx];
    const seat = seating[m.id] || { x: 0, y: 0, z: 0, scale: 1.0 };
    const accentHex = SECTION_COLORS[m.section] || "#5fd0ff";
    const accentColor = new THREE.Color(accentHex);

    const w = CARD_W * seat.scale;
    const h = CARD_H * seat.scale;

    const group = new THREE.Group();
    group.position.set(seat.x, seat.y, seat.z);

    // Face the riser arc's centre, so the card stays inside its tier
    group.rotation.y = seat.face ?? 0;

    // Pedestal stand
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.y = 0.27;
    group.add(stand);

    // Subtle floor illumination disc under each member
    const poolMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.y = 0.015;
    group.add(pool);

    // Card assembly (lifts slightly on acoustic hits)
    const cardPivot = new THREE.Group();
    cardPivot.visible = stand.visible = !layout.performers; // the rigs stand in their place (rig/band.js)
    const baseY = 0.54 + h * 0.5;
    cardPivot.position.y = baseY;
    group.add(cardPivot);

    // Dark bezel backing
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.06), frameBackMat);
    bezel.position.z = -0.035;
    cardPivot.add(bezel);

    // Glowing section-coloured outer rim
    const borderMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.28,
    });
    const border = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.14, h + 0.14), borderMat);
    border.position.z = -0.004;
    cardPivot.add(border);

    // Offscreen 256×144 Fig. 2 canvas + CanvasTexture
    const canvas = document.createElement("canvas");
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    const fig = new window.Fig2(canvas, {
      lite: true,
      title: m.name.toUpperCase(),
      subtitle: m.section.toUpperCase(),
      accent: accentHex,
      bath: bath.includes(m.id),
      surface: m.surface,
    });
    fig.draw(0, null);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    // mipmaps + anisotropy: cards are mostly drawn smaller than their texture, and at a slant; without them the
    // line art and labels alias into stair-steps
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = maxAniso;

    const screenMat = new THREE.MeshBasicMaterial({
      map: texture,
      color: new THREE.Color(0xaabbc6),
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
    screen.position.z = 0.005;
    cardPivot.add(screen);

    scene.add(group);

    const worldPos = new THREE.Vector3(seat.x, seat.y + baseY, seat.z);
    const boundingSphere = new THREE.Sphere(worldPos, Math.hypot(w, h) * 0.65);

    const card = {
      idx,
      member: m,
      group,
      cardPivot,
      baseY,
      borderMat,
      poolMat,
      screenMat,
      canvas,
      fig,
      texture,
      worldPos,
      boundingSphere,
      lastDrawMs: -999,
      wasActive: false,
      idleTailFrames: 0,
      smoothLevel: 0,
      drawnOnce: true,
    };
    cards.push(card);
    cardById.set(m.id, card);
  }

  // Camera anchors follow the generated seating: each section's centroid, at card-centre height
  for (const secName of ["choir", "strings", "brass", "woodwinds", "keys", "percussion"]) {
    const cs = cards.filter((c) => c.member.section === secName);
    if (!cs.length) continue;
    const v = new THREE.Vector3();
    for (const c of cs) v.add(c.worldPos);
    SECTION_ANCHORS[secName].copy(v.multiplyScalar(1 / cs.length));
  }

  // ---------- Special guests: CHIMERA's singers, in the choir loft beside their fart counterparts ----------
  // On the front lip of the loft riser (arc centre z = 4.6), a step in front of the fart choir and in the gaps:
  // soprano outside the fart soprano, alto between soprano and alto, tenor between tenor and bass, bass outside
  // the fart bass; the centre stays open so the fart alto and tenor are still seen.
  const GUEST_W = 2.1, GUEST_H = GUEST_W * 9 / 16, guestCards = [];
  const guestEntry = guests.length ? Math.min(...guests.map((gst) => gst.first)) : Infinity;
  guests.forEach((gst, j) => {
    const gs = guestSeats[j] || guestSeats[0];
    const group = new THREE.Group(); group.position.set(gs.x, gs.y, gs.z); group.rotation.y = gs.face; group.scale.setScalar(gs.scale ?? 1);
    const pivot = new THREE.Group(); group.add(pivot);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xc77dff, transparent: true, opacity: 0.35 });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(GUEST_W + 0.16, GUEST_H + 0.16), glowMat); glow.position.z = -0.004; pivot.add(glow);
    const canvas = document.createElement("canvas"); canvas.width = 384 * CTS; canvas.height = 216 * CTS;
    const plate = new window.GuestPlate(canvas, { title: gst.name.replace(/^CHIMERA · /, "").toUpperCase(), subtitle: "SPECIAL GUEST · CHIMERA", ranges: gst.ranges, body: gst.body, rest: gst.rest });
    plate.draw(0, null);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = maxAniso;
    const screenMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 1 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(GUEST_W, GUEST_H), screenMat); screen.position.z = 0.005; pivot.add(screen);
    // a small plinth so they read as soloists at the front of the stage
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.18, 32), new THREE.MeshStandardMaterial({ color: 0x1a0d2b, emissive: 0x3a1460, emissiveIntensity: 0.6, roughness: 0.5 }));
    plinth.position.set(0, 0.07, 0.15); group.add(plinth);
    scene.add(group);
    guestCards.push({ group, pivot, glowMat, screenMat, texture, plate, smooth: 0, lastDrawMs: -999, shown: 0, wasActive: false });
  });
  const GUEST_ROW = new THREE.Vector3(0, 3.8, -6.6);
  // later close-ups: the opening of each Veni and Gloriosa, the reprise's first chorus, and the outro
  const guestCues = guests.length ? sections.filter((sc) => /^Veni|^Gloriosa|^Chorus 1 .*reprise|^Outro/i.test(sc.name))
    .map((sc) => {
      // turn to the side that sings in the first 4 s (sop/alto on the left, tenor/bass on the right)
      const sung = (j) => (guests[j]?.syl || []).filter(([a]) => a >= sc.start && a < sc.start + 4).length;
      const side = sung(2) + sung(3) > sung(0) + sung(1) ? 1 : -1;
      return { t0: sc.start, t1: sc.start + 3.6, side, label: /^Outro/i.test(sc.name) ? "FAREWELL · CHIMERA" : "GUEST CLOSE-UP · CHIMERA" };
    }) : [];

  // ---------- The band as 3D performers (layout.performers) ----------
  let band = null, bandSize = "";
  const ready = layout.performers && performance ? (async () => {
    const optional = (url) => import(url).catch((e) => { console.error(url, e); return {}; });
    const [{ createBand }, clothes, gas] = await Promise.all([import("./rig/band.js"), optional("./rig/clothes.js"), optional("./rig/gas.js")]);
    band = await createBand(THREE, scene, {
      ...performance, seating, bath, colours: SECTION_COLORS, fixed: fixedRender, detail: phone ? "lite" : "full",
      cross: layout.cross, roam: layout.roam, instrument: layout.instrument, guests, guestSeats, wasmUrl: CHIMERA_WASM_URL,
      poseOf: layout.poseOf, dancerSeats: layout.dancerSeats, poseScore: cameraScore, gasTint: layout.gasTint, gasGain: layout.gasGain,
      dress: clothes.dress, outfitOf: layout.outfitOf ?? clothes.outfitOf, memberPose: layout.memberPose,
      createGas: gas.createGas, gasQuality: phone ? "lite" : "full",
    });
  })().catch((e) => {
    console.error("The 3D band did not load; showing the plates.", e);
    for (const c of cards) c.cardPivot.visible = true;
    layout = { ...layout, performers: false };
  }) : Promise.resolve();

  // ---------- Scripted Battle Camera ----------
  const camPos = new THREE.Vector3(0, 4.4, 13.5);
  const camLook = new THREE.Vector3(0, 2.0, -2.0);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  let curFov = 46;
  let lastT = -999;
  let camCueLabel = "ESTABLISHING";
  let smoothSephFlare = 0;

  // Focus with hysteresis: section energies smoothed over ~1.5 s; the focus is held for at least 4 s and only
  // passes to a section that is clearly (30 %) louder. The choir's smoothed energy says whether it is singing.
  const LEADS = ["brass", "strings", "woodwinds", "percussion", "keys"], WEIGHT = { brass: 1.15, keys: 1.25 };
  const focus = { sec: "strings", since: -99, sm: {}, choir: 0, peak: 1e-6 };
  function updateFocus(t, dtSec, secEnergies, reset) {
    const a = reset ? 1 : 1 - Math.exp(-Math.min(dtSec, 0.25) / 1.5);
    for (const s of LEADS) focus.sm[s] = (reset ? 0 : focus.sm[s] || 0) + a * ((secEnergies[s] || 0) * (WEIGHT[s] || 1) - (reset ? 0 : focus.sm[s] || 0));
    focus.choir += a * ((secEnergies.choir || 0) - focus.choir); if (reset) focus.choir = secEnergies.choir || 0;
    focus.peak = Math.max(focus.peak * Math.exp(-Math.min(dtSec, 0.25) / 20), focus.choir, ...LEADS.map((s) => focus.sm[s]));
    let best = focus.sec; for (const s of LEADS) if (focus.sm[s] > focus.sm[best]) best = s;
    if (reset) { focus.sec = best; focus.since = t; }
    else if (best !== focus.sec && t - focus.since >= 4 && focus.sm[best] > 1.3 * focus.sm[focus.sec]) { focus.sec = best; focus.since = t; }
  }
  const LOFT = { left: new THREE.Vector3(-3.1, 3.75, -7.2), right: new THREE.Vector3(3.1, 3.75, -7.2), centre: new THREE.Vector3(0, 3.75, -7.4) };

  function computeCameraTarget(t, sec, secEnergies, reducedMotion) {
    const secName = sec ? sec.name : "";
    const secDur = sec ? Math.max(1, sec.end - sec.start) : 10;
    const u = sec ? clamp((t - sec.start) / secDur, 0, 1) : 0;

    if (bandCamera) {
      const shot = layout.shot(t, sec ?? sections[0], cameraScore, camera.aspect < 1.7, reducedMotion, camera.aspect);
      targetPos.set(...shot.pos);
      targetLook.set(...shot.look);
      return { fov: shot.fov, damp: 3, shake: 0, flare: 0, label: shot.label, roll: shot.roll, up: shot.up };
    }

    // 0. The guests' entrance: the first choral entry pushes in on CHIMERA's singers
    if (t >= guestEntry - 1.6 && t < guestEntry + 3.4) {
      const e = clamp((t - guestEntry + 1.6) / 5.0, 0, 1);
      targetPos.set(-1.6 + 3.2 * e, GUEST_ROW.y + 1.2, GUEST_ROW.z + 9.0 - 1.0 * e);
      targetLook.set(0, GUEST_ROW.y - 0.1, GUEST_ROW.z - 0.8);
      return { fov: 46, damp: 3.0, shake: 0, flare: 0.05, label: "SPECIAL GUEST · CHIMERA" };
    }

    // 1. Check Sephiroth! shout cue (within -0.15..+2.25 s of any "Se-" onset)
    let activeSeph = null;
    for (let i = 0; i < sephirothHits.length; i++) {
      const dt = t - sephirothHits[i];
      if (dt >= -0.15 && dt <= 2.25) {
        activeSeph = { index: i, dt };
        break;
      }
    }

    const gc = guestCues.find((c) => t >= c.t0 && t < c.t1);
    if (gc && !activeSeph) {
      const e = clamp((t - gc.t0) / (gc.t1 - gc.t0), 0, 1), side = gc.side;
      targetPos.set(side * (4.2 - 2.4 * e), GUEST_ROW.y + 0.9 + 0.4 * e, GUEST_ROW.z + 5.6);
      targetLook.set(side * (3.6 - 2.2 * e), GUEST_ROW.y - 0.1, GUEST_ROW.z - 1.0);
      return { fov: 42, damp: 2.6, shake: 0, flare: 0, label: gc.label };
    }

    if (activeSeph) {
      const side = Math.floor((sec ? sec.start : 0) / 10) % 2 === 0 ? -1 : 1; // one side per section, no ping-pong
      const dt = activeSeph.dt;
      const flare = dt >= 0 ? Math.exp(-dt * 1.9) : clamp((dt + 0.15) / 0.15, 0, 1);
      if (reducedMotion) {
        targetPos.set(side * 1.2, 3.35, -0.4);
        targetLook.set(0, 4.25, -7.6);
        return { fov: 52, damp: 2.6, shake: 0, flare: flare * 0.45, label: "HERO · SEPHIROTH!" };
      }
      // Dramatic unobstructed low-angle upward hero shot over the orchestra at the soaring Choir loft
      const push = clamp(dt / 1.4, 0, 1);
      targetPos.set(side * (1.7 - 0.55 * push), 3.32 - 0.12 * push, 0.2 - 1.1 * push);
      targetLook.set(0, 4.35, -7.6);
      const shake = dt >= 0 && dt < 1.15 ? 0.22 * Math.exp(-dt * 2.9) : 0;
      return { fov: 53 - 3 * push, damp: 6.5, shake, flare, label: "LOW HERO · SEPHIROTH!" };
    }

    // The instrumental focus, held (see updateFocus): no more frame-by-frame flips between sections
    const hottestSec = focus.sec;
    const choirSinging = focus.choir > 0.35 * Math.max(1e-6, focus.peak);

    // 2. Reduced-motion mode: composed, gentle section framings (no orbit/whip/shake)
    if (reducedMotion) {
      if (/outro/i.test(secName)) {
        targetPos.set(0, 5.8, 15.6);
        targetLook.set(0, 2.0, -2.5);
        return { fov: 48, damp: 1.8, shake: 0, flare: 0, label: "WIDE · OUTRO" };
      }
      if (/veni/i.test(secName)) {
        targetPos.set(-2.5, 3.6, 8.8);
        targetLook.set(-1.2, 2.3, -3.5);
        return { fov: 45, damp: 2.2, shake: 0, flare: 0, label: "STILL · VENI" };
      }
      if (/gloriosa|chorus|sephiroth/i.test(secName)) {
        targetPos.set(0, 4.0, 11.4);
        targetLook.set(0, 2.6, -4.4);
        return { fov: 45, damp: 2.2, shake: 0, flare: 0, label: "WIDE · CHORUS" };
      }
      if (/battle/i.test(secName)) {
        targetPos.set(3.2, 4.1, 11.2);
        targetLook.set(0.6, 2.0, -2.4);
        return { fov: 45, damp: 2.2, shake: 0, flare: 0, label: "STILL · BATTLE" };
      }
      targetPos.set(0, 4.5, 13.0);
      targetLook.set(0, 1.9, -2.0);
      return { fov: 46, damp: 2.0, shake: 0, flare: 0, label: "ESTABLISHING" };
    }

    // 3. Full scripted Battle Camera per form.json section
    if (/opening/i.test(secName)) {
      // Dramatic low push-in toward front strings & brass
      targetPos.set(-1.5 + 3.0 * u, 3.8 - 1.1 * u, 13.6 - 3.6 * u);
      targetLook.set(0, 1.6 + 0.3 * u, -1.0);
      return { fov: 47 - 4 * u, damp: 2.8, shake: 0, flare: 0, label: "OPENING · PUSH-IN" };
    }

    if (/intro march/i.test(secName)) {
      // Sub-phases: 0..0.38 slow orbit strings, 0.38..0.72 whip-pan brass/winds, 0.72..1.0 sweeping arc
      if (u < 0.38) {
        const a = -0.35 + (u / 0.38) * 0.65;
        targetPos.set(Math.sin(a) * 11.5, 3.4, Math.cos(a) * 10.8);
        targetLook.set(-0.6, 1.5, -0.5);
        return { fov: 45, damp: 2.2, shake: 0, flare: 0, label: "ORBIT · STRINGS" };
      } else if (u < 0.72) {
        const p = (u - 0.38) / 0.34;
        targetPos.set(4.8 - 1.5 * p, 2.9, 6.4 - 1.2 * p);
        targetLook.copy(SECTION_ANCHORS.brass).lerp(SECTION_ANCHORS.woodwinds, p * 0.45);
        return { fov: 41, damp: 4.5, shake: 0, flare: 0, label: "WHIP-PAN · BRASS" };
      } else {
        const a = 0.5 - ((u - 0.72) / 0.28) * 1.05;
        targetPos.set(Math.sin(a) * 12.2, 4.1, Math.cos(a) * 11.4);
        targetLook.set(0, 2.0, -2.5);
        return { fov: 46, damp: 2.4, shake: 0, flare: 0, label: "SWEEP · MARCH" };
      }
    }

    if (/prelude ostinato/i.test(secName)) {
      // Skim low across Violin I/II, steadily rising toward the Choir Loft before Chorus 1
      targetPos.set(-4.6 + 5.2 * u, 2.2 + 2.3 * u, 8.2 + 2.8 * u);
      targetLook.set(-1.5 + 1.5 * u, 1.2 + 1.9 * u, 1.5 - 6.8 * u);
      return { fov: 43 + 3 * u, damp: 2.4, shake: 0, flare: 0, label: "CRANE · PRELUDE" };
    }

    if (/chorus/i.test(secName)) {
      // Heroic sweep focusing on Choir Loft & full ensemble, with whip-pan push-in to melody section
      const barPhase = ((t - sec.start) % 8.0) / 8.0;
      if (barPhase < 0.62) {
        const a = -0.34 + (barPhase / 0.62) * 0.68;
        targetPos.set(Math.sin(a) * 11.4, 4.1 + 0.4 * Math.sin(u * Math.PI), Math.cos(a) * 10.2);
        targetLook.set(0, 2.75, -4.6);
        return { fov: 45, damp: 3.4, shake: 0, flare: 0.08, label: "HERO · CHOIR" };
      } else if (choirSinging) {
        // the words are the tune here: push in on the singers (fart choir + guests) in the loft
        const side = Math.floor((t - sec.start) / 8.0) % 2 === 0 ? -1 : 1;
        targetPos.set(side * 2.6, 4.9, -1.2);
        targetLook.set(side * 1.2, 3.75, -7.3);
        return { fov: 46, damp: 3.0, shake: 0, flare: 0.06, label: "PUSH-IN · CHOIR" };
      } else {
        const anchor = SECTION_ANCHORS[hottestSec] || SECTION_ANCHORS.brass;
        const side = anchor.x >= 0 ? 1 : -1;
        targetPos.set(anchor.x * 0.55 + side * 2.2, anchor.y + 2.1, anchor.z + 8.0);
        targetLook.set(anchor.x * 0.6, anchor.y + 0.5, anchor.z - 1.8);
        return { fov: 43, damp: 5.0, shake: 0, flare: 0.06, label: `PUSH-IN · ${hottestSec.toUpperCase()}` };
      }
    }

    if (/sors immanis/i.test(secName)) {
      // Sombre slow wide orbit low from the bass/cello flank
      const a = 0.55 - 1.1 * u;
      targetPos.set(Math.sin(a) * 12.6, 3.0 + 0.7 * Math.sin(u * Math.PI), Math.cos(a) * 11.4);
      targetLook.set(0, 2.2, -3.2);
      return { fov: 46, damp: 1.9, shake: 0, flare: 0, label: "SLOW ORBIT · SORS" };
    }

    if (/battle march/i.test(secName)) {
      // Tactical 8-second section-tracking battle cuts + smooth push-ins
      const slot = Math.floor((t - sec.start) / 8.0);
      const localU = ((t - sec.start) % 8.0) / 8.0;
      const mode = slot % 4;
      if (mode === 0) {
        // Track hottest melodic section with whip-pan + push-in
        const anchor = SECTION_ANCHORS[hottestSec] || SECTION_ANCHORS.brass;
        targetPos.set(anchor.x * 0.5 + 1.8 * (1 - localU), anchor.y + 1.4, anchor.z + 7.8 - 1.5 * localU);
        targetLook.copy(anchor);
        return { fov: 40, damp: 5.2, shake: 0, flare: 0, label: `WHIP-PAN · ${hottestSec.toUpperCase()}` };
      } else if (mode === 1) {
        // Low dramatic glide across Percussion & Brass backline
        targetPos.set(-5.8 + 11.2 * localU, 3.1, 4.6);
        targetLook.set(-1.0 + 3.0 * localU, 2.2, -3.8);
        return { fov: 43, damp: 3.4, shake: 0, flare: 0, label: "TRACK · BACKLINE" };
      } else if (mode === 2) {
        // High tactical sweeping overview
        const a = -0.45 + 0.9 * localU;
        targetPos.set(Math.sin(a) * 12.4, 5.6 - 0.6 * localU, Math.cos(a) * 11.0);
        targetLook.set(0, 1.8, -2.0);
        return { fov: 47, damp: 2.6, shake: 0, flare: 0, label: "TACTICAL · OVERVIEW" };
      } else {
        // Push-in across Strings & Woodwinds
        targetPos.set(-3.4 + 2.2 * localU, 2.4, 8.0 - 2.0 * localU);
        targetLook.set(0.4, 1.5, -0.5);
        return { fov: 41, damp: 4.4, shake: 0, flare: 0, label: "PUSH-IN · STRINGS" };
      }
    }

    if (/veni, veni/i.test(secName)) {
      // Signature spinning sweep orbiting smoothly through Veni, veni, venias!
      // Full ~240° cinematic sweep around Tenor/Bass/Piano/Timpani
      // a front-arc sweep (it used to swing behind the loft and film the backs of the cards), aimed at the loft
      const angle = -0.7 + u * 1.4;
      const radius = 10.2 - 1.2 * Math.sin(u * Math.PI);
      const y = 4.3 + 0.7 * Math.sin(u * Math.PI * 2);
      targetPos.set(Math.sin(angle) * radius, y, -7.2 + Math.cos(angle) * radius);
      targetLook.copy(LOFT.right).lerp(LOFT.centre, 0.5).setY(3.4);
      return { fov: 45, damp: 3.2, shake: 0, flare: 0.05, label: "SPINNING SWEEP · VENI" };
    }

    if (/gloriosa/i.test(secName)) {
      // Soaring ascending sweep over overlapping Choir counterpoint & full orchestra
      const angle = 0.72 - u * 1.44;
      targetPos.set(Math.sin(angle) * 11.4, 3.2 + 2.4 * u, Math.cos(angle) * 10.2);
      targetLook.set(0, 3.2, -5.6);
      return { fov: 46 - 2 * u, damp: 2.6, shake: 0, flare: 0.14 * u, label: "SOARING · GLORIOSA" };
    }

    if (/sephiroth/i.test(secName)) {
      // Between the two climax shouts: dramatic high-contrast framing of Choir + Brass
      targetPos.set(0.0, 2.4, 8.6);
      targetLook.set(0, 3.2, -6.2);
      return { fov: 43, damp: 4.5, shake: 0, flare: 0.22, label: "CLIMAX · SEPHIROTH" };
    }

    if (/outro/i.test(secName)) {
      // Grand majestic pull-back revealing all 24 members across the hall
      const ease = 1 - Math.pow(1 - u, 2);
      targetPos.set(Math.sin(u * 0.4) * 2.2, 3.9 + 3.1 * ease, 10.6 + 6.4 * ease);
      targetLook.set(0, 2.1 - 0.2 * ease, -2.5);
      return { fov: 46 + 4 * ease, damp: 1.8, shake: 0, flare: 0, label: "PULL-BACK · FINALE" };
    }

    // Default fallback
    targetPos.set(0, 4.4, 13.0);
    targetLook.set(0, 2.0, -2.2);
    return { fov: 46, damp: 2.2, shake: 0, flare: 0, label: "ORCHESTRA" };
  }

  // ---------- Resize Handling ----------
  let lastW = 0, lastH = 0;
  function resize() {
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 500;
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();

  // ---------- Per-frame Update ----------
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const activeColor = new THREE.Color(0xffffff);
  const idleColor = new THREE.Color(0x9fb2bf);
  let updateCursor = 0;
  const MAX_UPDATES_PER_FRAME = 6; // caps texture uploads so desktop stays well under ~10 ms/frame

  function update({ nowMs, dtSec, t, section, states, secEnergies, guestStates = [] }) {
    resize();
    const reducedMotion = !!getReducedMotion();
    const jumped = Math.abs(t - lastT) > 1.25;
    lastT = t;

    // 1. Update Battle Camera
    updateFocus(t, dtSec, secEnergies, jumped);
    const cue = computeCameraTarget(t, section, secEnergies, reducedMotion);
    camCueLabel = cue.label;
    if (bandCamera) {
      camPos.copy(targetPos);
      camLook.copy(targetLook);
      curFov = cue.fov;
    } else {
      const alpha = jumped ? 1 : 1 - Math.exp(-cue.damp * Math.min(dtSec, 0.1));
      camPos.lerp(targetPos, alpha);
      camLook.lerp(targetLook, alpha);
      curFov += (cue.fov - curFov) * alpha;
    }

    if (bandCamera ? camera.fov !== curFov : Math.abs(camera.fov - curFov) > 0.02) {
      camera.fov = curFov;
      camera.updateProjectionMatrix();
    }

    // Apply camera shake impulse (zero under reduced motion)
    let sx = 0, sy = 0;
    if (cue.shake > 0.002 && !reducedMotion) {
      sx = Math.sin(nowMs * 0.067) * cue.shake + Math.cos(nowMs * 0.113) * cue.shake * 0.5;
      sy = Math.cos(nowMs * 0.083) * cue.shake * 0.8;
    }
    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    if (cue.up) camera.up.set(...cue.up); // a fly's ground is the card it sits on
    camera.lookAt(camLook.x + sx * 0.3, camLook.y + sy * 0.3, camLook.z);
    if (cue.up) camera.up.set(0, 1, 0);
    if (cue.roll) camera.rotateZ(cue.roll);

    // Stage lighting drama (Sephiroth flare + gentle energy lift)
    smoothSephFlare += (cue.flare - smoothSephFlare) * (jumped ? 1 : 0.2);
    sephLightL.intensity = smoothSephFlare * 3.4;
    sephLightR.intensity = smoothSephFlare * 3.1;
    if (!reducedMotion) {
      if (fixedRender) motes.rotation.y = t * 0.018;
      else motes.rotation.y += dtSec * 0.018;
    }

    // 2. Frustum-cull & selectively redraw Fig. 2 textures (~20 fps max per card)
    camera.updateMatrixWorld();
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    // First update lightweight 3D transform / glow reactivity for every card
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const st = states[i];
      const lvl = st && st.playing ? st.level : 0;
      card.smoothLevel += (lvl - card.smoothLevel) * (jumped || fixedRender ? 1 : 0.25);

      const sl = card.smoothLevel;
      card.borderMat.opacity = 0.22 + sl * 0.78;
      card.poolMat.opacity = 0.06 + sl * 0.38;
      card.screenMat.color.copy(idleColor).lerp(activeColor, clamp(sl * 2.4, 0, 1));

      if (!reducedMotion) {
        card.cardPivot.position.y = card.baseY + sl * 0.11;
        const sc = 1 + sl * 0.045;
        card.cardPivot.scale.set(sc, sc, 1);
      } else {
        card.cardPivot.position.y = card.baseY;
        card.cardPivot.scale.set(1, 1, 1);
      }
    }

    // Staggered canvas + texture updates (up to MAX_UPDATES_PER_FRAME, or all visible on seek jump)
    const budget = layout.performers ? 0 : jumped || RTS.on ? cards.length : MAX_UPDATES_PER_FRAME;
    let updated = 0;
    for (let step = 0; step < cards.length && updated < budget; step++) {
      const i = (updateCursor + step) % cards.length;
      const card = cards[i];
      if (!frustum.intersectsSphere(card.boundingSphere)) continue;

      const st = states[i];
      const active = !!(st && st.playing);
      const needsTransitionDraw = !active && (card.wasActive || card.idleTailFrames > 0);
      if (!active && !needsTransitionDraw && !jumped && !RTS.on) continue;
      if (!jumped && !RTS.on && nowMs - card.lastDrawMs < 48) continue; // ~20 fps cap per card

      if (active) {
        card.fig.draw(nowMs, st);
        card.wasActive = true;
        card.idleTailFrames = 2; // clear lingering plume particles over 2 idle frames
      } else {
        card.fig.draw(nowMs, null);
        card.wasActive = false;
        if (card.idleTailFrames > 0) card.idleTailFrames--;
      }
      card.texture.needsUpdate = true;
      card.lastDrawMs = nowMs;
      updated++;
    }
    updateCursor = (updateCursor + Math.max(1, updated)) % cards.length;

    // Guests: rise into place for their entrance, glow and lift while singing, redraw at ~25 fps
    for (let j = 0; j < guestCards.length; j++) {
      const c = guestCards[j], st = guestStates[j];
      if (layout.replaceArchitecture && layout.performers) { c.group.visible = false; continue; }
      const want = t >= guestEntry - 1.2 ? 1 : 0;
      c.shown += (want - c.shown) * (jumped || fixedRender || reducedMotion ? 1 : 1 - Math.exp(-3 * Math.min(dtSec, 0.1)));
      const lv = st && st.a ? st.level : 0;
      c.smooth += (lv - c.smooth) * (jumped || fixedRender ? 1 : 0.3);
      c.group.visible = c.shown > 0.01 && !layout.performers; // as bodies on the band's stage
      c.pivot.position.y = 0.35 + GUEST_H / 2 - (1 - c.shown) * (GUEST_H + 0.6) + (reducedMotion ? 0 : c.smooth * 0.12);
      c.glowMat.opacity = 0.2 + c.smooth * 0.8;
      if (!c.group.visible) continue;
      const active = !!(st && st.a && (st.level > 0.02 || (bandCamera && st.syl)));
      if ((active || c.wasActive || jumped || fixedRender || c.plate.needsHead) && (jumped || bandCamera || RTS.on || nowMs - c.lastDrawMs >= 40)) {
        c.plate.draw(nowMs, fixedRender ? st : active ? st : null); c.texture.needsUpdate = true; c.lastDrawMs = nowMs; c.wasActive = active;
      }
    }

    let hz;
    if (band) {
      const size = renderer.domElement.width + "x" + renderer.domElement.height;
      if (size !== bandSize) { bandSize = size; band.resize(lastW, lastH, renderer.getPixelRatio()); }
      band.update({ camera, frustum, t, dt: dtSec, reducedMotion, guestStates });
      // the lingering gas's haze: the fog (and the room behind it) take the blend of everything let out so far
      hz = band.gas?.haze?.(t);
      if (hz && !scenery) { scene.fog.color.setRGB(hz.color[0], hz.color[1], hz.color[2]); scene.fog.density = hz.density; scene.background.copy(scene.fog.color); }
    }
    scenery?.update(t, reducedMotion, hz, band);
    renderer.render(scene, camera);
    return { camCueLabel, updatedCards: updated };
  }

  // Camera audit (window.__orchestra.auditCamera): one simulated camera step, no rendering. Reports which cue is
  // active, how far the look target jumped, how fast the view turns, and where the sounding members land on screen.
  const _v = new THREE.Vector3(), _d0 = new THREE.Vector3(), _d1 = new THREE.Vector3();
  function auditStep({ t, dtSec, section, states, secEnergies, guestStates = [], reset = false }) {
    const prevLook = targetLook.clone();
    _d0.subVectors(camLook, camPos).normalize();
    updateFocus(t, dtSec, secEnergies, reset);
    const cue = computeCameraTarget(t, section, secEnergies, false);
    const alpha = reset || bandCamera ? 1 : 1 - Math.exp(-cue.damp * Math.min(dtSec, 0.1));
    camPos.lerp(targetPos, alpha); camLook.lerp(targetLook, alpha); curFov += (cue.fov - curFov) * alpha;
    camera.fov = curFov; camera.aspect = 16 / 10; camera.position.copy(camPos); camera.lookAt(camLook);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    _d1.subVectors(camLook, camPos).normalize();
    const turnDegPerSec = reset ? 0 : (Math.acos(clamp(_d0.dot(_d1), -1, 1)) * 180 / Math.PI) / dtSec;
    let wSum = 0, inView = 0, centred = 0, n = 0, sSum = 0, sIn = 0;
    const visit = (pos, w, singer) => {
      if (w <= 0.004) return; n++;
      _v.copy(pos).project(camera);
      const front = _v.z < 1, onScreen = front && Math.abs(_v.x) < 0.95 && Math.abs(_v.y) < 0.95;
      wSum += w; if (onScreen) inView += w; if (onScreen && Math.hypot(_v.x, _v.y) < 0.6) centred += w;
      if (singer) { sSum += 1; if (onScreen) sIn += 1; }
    };
    cards.forEach((c, i) => { const st = states[i]; visit(c.worldPos, st && st.playing ? st.level : 0, c.member.section === "choir"); });
    guestCards.forEach((c, j) => { const st = guestStates[j]; visit(c.group.position, st && st.a && st.level > 0.05 ? 0.01 : 0, true); });
    return { label: cue.label, lookJump: reset ? 0 : prevLook.distanceTo(targetLook), turnDegPerSec, active: n,
      inView: wSum ? inView / wSum : 1, centred: wSum ? centred / wSum : 1, singersInView: sSum ? sIn / sSum : -1 };
  }

  function dispose() {
    for (const c of cards) c.texture.dispose();
    band?.dispose();
    scenery?.dispose();
    renderer.dispose();
  }

  return { update, resize, dispose, ready, auditStep, getCueLabel: () => camCueLabel };
}
