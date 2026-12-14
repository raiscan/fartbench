// Painted enamel faces and embossed, turned hardware. Coordinates in the
// paint callbacks are pixels on the face. The meshes themselves use metres.
import { batch, group } from "../flames/geometry.js";
const { sin, cos, PI } = Math;
export const gold = 0xffbe4e,
  ivory = 0xfff0cb,
  spruce = 0x09594d,
  cherry = 0xbd1d3d,
  midnight = 0x102135;
export const flat = [-PI / 2, 0, 0];

export function enamel(T, parent, name, at, w, h, paint, px = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = Math.round((px * h) / w);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  paint(ctx, px, canvas.height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      toneMapped: false,
      alphaTest: 0.03,
      side: T.DoubleSide,
    }),
  );
  mesh.name = name;
  mesh.position.set(...at);
  parent.add(mesh);
  mesh.material.addEventListener("dispose", () => map.dispose());
  return mesh;
}

export function lettering(T, parent, at, w, h, caption, bg, ink, px = 256) {
  return enamel(
    T,
    parent,
    caption,
    at,
    w,
    h,
    (c, x, y) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, x, y);
      c.strokeStyle = ink;
      c.lineWidth = y * 0.034;
      c.strokeRect(0.085 * y, 0.085 * y, x - 0.17 * y, 0.83 * y);
      c.fillStyle = ink;
      c.font = "bold " + Math.round(0.59 * y) + "px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(caption, x * 0.5, y * 0.54, x - 0.37 * y);
    },
    px,
  );
}

// A ridged five-pointed star with a convex face and recessed valleys.
export function star(T, b, at, r, colour, points = 5, rot) {
  const vertices = [],
    p = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i * PI) / points,
      d = i % 2 ? 0.46 : 1;
    p.push([sin(a) * d, cos(a) * d, 0]);
  }
  for (let i = 0; i < p.length; i++) {
    const x = p[i],
      y = p[(i + 1) % p.length];
    vertices.push(0, 0, 0.38, ...y, ...x, 0, 0, -0.3, ...x, ...y);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  b.add(g, colour, at, [r, r, r], rot);
}

export function bell(b, [x, y, z], r) {
  b.rod([x, y, z], [x, y + 1.44 * r, z], r * 0.77, r * 0.64, gold, 12);
  b.rod([x, y + 0.37 * r, z], [x, y - 0.18 * r, z], r * 0.68, r, gold, 12);
  b.oval([x, y + 1.37 * r, z], [0.64 * r, 0.47 * r, 0.64 * r], gold);
  b.oval([x, y - 0.22 * r, z], [0.38 * r, 0.42 * r, 0.38 * r], 0xbc6423);
  b.ring([x, y - 0.13 * r, z], r, 0.09 * r, ivory, flat, 12);
}

export function dimm(T, parent, l = 1) {
  const part = group(T, parent, "DIMM");
  const b = batch(T, part, "RAM chips", { metalness: 0.32 });
  b.box([0, 0, 0], [1, 0.274, 0.047], 0x008e64);
  b.box([0, -0.127, 0], [0.94, 0.054, 0.052], gold);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.129;
      b.box([x, 0.019, 0.033 * s], [0.107, 0.152, 0.041], 0x13112b);
      b.box([x, 0.087, 0.059 * s], [0.08, 0.016, 0.009], 0x7ce6af);
    }
    b.box([0.035, -0.139, s * 0.03], [0.032, 0.037, 0.014], midnight);
  }
  b.build();
  const light = batch(T, part, "Edge connector", { lit: false });
  light.box([0, 0.13, 0], [1, 0.031, 0.065], 0x65ffe2);
  light.build();
  part.scale.setScalar(l);
  return part;
}

export function dial(T, world, at, r, clock) {
  const face = enamel(
    T,
    world,
    clock ? "Astronomical dial" : "Inlaid carpet",
    at,
    r * 2,
    r * 2,
    (c, w) => {
      c.translate(w / 2, w / 2);
      c.scale(w / 1000, w / 1000);
      const brass = clock ? "#ffd280" : "#f5b867",
        light = clock ? "#8dfbef" : "#ffdfa3";
      function circle(r, col, line = 0) {
        c.beginPath();
        c.arc(0, 0, r, 0, PI * 2);
        if (line) {
          c.lineWidth = line;
          c.strokeStyle = col;
          c.stroke();
        } else {
          c.fillStyle = col;
          c.fill();
        }
      }
      const g = c.createRadialGradient(0, 0, 1, 0, 0, 490);
      g.addColorStop(0, clock ? "#117e82" : "#912339");
      g.addColorStop(0.72, clock ? "#0c304d" : "#6a1028");
      g.addColorStop(1, clock ? "#181b30" : "#370f23");
      circle(499, g);
      for (const j of [494, 481, 459, 355, 347, 323, 192, 181, 98]) circle(j, brass, j === 481 || j === 347 ? 5 : 2);
      for (let i = 0; i < 120; i++) {
        c.save();
        c.rotate((i * PI) / 60);
        c.fillStyle = brass;
        c.fillRect(i % 10 ? -1 : -3, -476, i % 10 ? 2 : 6, i % 10 ? 13 : 23);
        if (i % 10 === 0 && clock) {
          c.font = "bold 65px serif";
          c.textAlign = "center";
          c.fillStyle = "#ffde93";
          c.fillText(["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"][i / 10], 0, -383);
        }
        if (i % 5 === 0) {
          const k = clock ? 314 : 419;
          c.beginPath();
          c.moveTo(0, -k);
          c.lineTo(-13, -270);
          c.lineTo(0, -211);
          c.lineTo(13, -270);
          c.closePath();
          c.fillStyle = i % 10 ? brass : light;
          c.fill();
          c.fillStyle = brass;
          c.fillRect(-2, -248, 4, 160);
          if (!clock) {
            c.translate(0, -407);
            c.rotate(PI / 4);
            c.fillStyle = i % 10 ? "#1c6a61" : "#ad3247";
            c.fillRect(-21, -21, 42, 42);
            c.strokeStyle = brass;
            c.lineWidth = 4;
            c.strokeRect(-21, -21, 42, 42);
          }
        }
        c.restore();
      }
      for (let i = 0; i < 12; i++) {
        c.rotate(PI / 6);
        c.strokeStyle = light;
        c.lineWidth = 3.3;
        c.beginPath();
        c.ellipse(0, -142, 49, 135, 0, 0, 2 * PI);
        c.stroke();
        c.fillStyle = brass;
        c.fillRect(-3, -173, 6, 165);
      }
      circle(65, brass, 5);
      circle(57, light, 2);
    },
    1024,
  );
  if (!clock) face.rotation.x = -PI / 2;
  return face;
}
