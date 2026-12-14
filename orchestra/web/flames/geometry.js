// Assemble static pieces in local coordinates. One draw per moving part and finish,
// even for the hundreds of individual scales, teeth, tracery and battlements.
export function batch(T, parent, name, finish = {}) {
  const pos = [],
    normals = [],
    colours = [],
    index = [];
  const transform = new T.Matrix4(),
    q = new T.Quaternion(),
    v = new T.Vector3();
  const up = new T.Vector3(0, 1, 0),
    point = new T.Vector3(),
    size = new T.Vector3();
  const white = new T.Color();
  function add(geo, colour, at = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0]) {
    if (turn.isQuaternion) q.copy(turn);
    else q.setFromEuler(new T.Euler(...turn));
    transform.compose(point.fromArray(at), q, size.fromArray(scale));
    geo.applyMatrix4(transform);
    const col = white.set(colour),
      n = pos.length / 3,
      attrs = geo.attributes;
    for (let i = 0; i < attrs.position.count; i++) {
      pos.push(attrs.position.getX(i), attrs.position.getY(i), attrs.position.getZ(i));
      normals.push(attrs.normal.getX(i), attrs.normal.getY(i), attrs.normal.getZ(i));
      colours.push(col.r, col.g, col.b);
    }
    if (geo.index) for (const j of geo.index.array) index.push(n + j);
    else for (let i = 0; i < attrs.position.count; i++) index.push(n + i);
    geo.dispose();
  }
  const box = (at, whd, col, rot) => add(new T.BoxGeometry(), col, at, whd, rot);
  const oval = (at, xyz, col, rot, detail = 1) => add(new T.IcosahedronGeometry(1, detail), col, at, xyz, rot);
  const rod = (a, b, r0, r1, col, sides = 8) => {
    const length = v.fromArray(b).sub(point.fromArray(a)).length();
    if (length < 0.0001) return;
    q.setFromUnitVectors(up, v.normalize());
    add(
      new T.CylinderGeometry(r1, r0, length, sides),
      col,
      a.map((x, i) => (x + b[i]) / 2),
      [1, 1, 1],
      q,
    );
  };
  const ring = (at, radius, tube, col, rot, sides = 64) =>
    add(new T.TorusGeometry(radius, tube, 6, sides), col, at, [1, 1, 1], rot);
  // Rings perpendicular to the curve, with a radius at every control point.
  function sweep(points, radii, col, sides = 10, steps = points.length * 2) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const geo = new T.TubeGeometry(curve, steps, 1, sides, false);
    const { position, normal } = geo.attributes;
    for (let i = 0; i <= steps; i++) {
      const f = curve.getUtoTmapping(i / steps) * (radii.length - 1);
      const j = Math.min(radii.length - 2, Math.floor(f)),
        r = T.MathUtils.lerp(radii[j], radii[j + 1], f - j);
      curve.getPointAt(i / steps, point);
      for (let k = i * (sides + 1); k < (i + 1) * (sides + 1); k++) {
        v.fromBufferAttribute(normal, k).multiplyScalar(r).add(point);
        position.setXYZ(k, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    add(geo, col);
  }
  function build() {
    const geo = new T.BufferGeometry();
    for (const [key, data] of [
      ["position", pos],
      ["normal", normals],
      ["color", colours],
    ]) {
      geo.setAttribute(key, new T.Float32BufferAttribute(data, 3));
    }
    geo.setIndex(index);
    const mat =
      finish.lit === false
        ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: T.DoubleSide })
        : new T.MeshStandardMaterial({
            vertexColors: true,
            roughness: finish.roughness ?? 0.54,
            metalness: finish.metalness ?? 0.26,
            flatShading: finish.facets ?? false,
            side: T.DoubleSide,
          });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  return { add, box, oval, rod, ring, sweep, build };
}

export function group(T, parent, name, position = [0, 0, 0]) {
  const g = new T.Group();
  g.name = name;
  g.position.set(...position);
  parent.add(g);
  return g;
}

export function glowMap(T) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, a] of [
    [0, 1],
    [0.12, 0.65],
    [0.32, 0.27],
    [0.6, 0.08],
    [1, 0],
  ])
    g.addColorStop(stop, "rgba(255,255,255," + a + ")");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

export function glow(T, parent, map, colour, at, radius, alpha = 0.7) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color: colour,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
      opacity: alpha,
      transparent: true,
      fog: false,
    }),
  );
  s.position.set(...at);
  s.scale.setScalar(radius);
  s.renderOrder = 3;
  parent.add(s);
  return s;
}

export function disposeTree(root) {
  const seen = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    for (const item of [o.geometry, o.material]) {
      if (item && !seen.has(item)) {
        item.dispose();
        seen.add(item);
      }
    }
  });
  root.removeFromParent();
}

// Deterministic from run to run and shared between desktop and phone.
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
