// Guest plate: a midsagittal cutaway of a CHIMERA singer, drawn from CHIMERA's own articulator tracks
// (`chimera render notes --artic`: jaw opening, tongue body and tip in the head frame, lip aperture and
// protrusion, velum port, larynx height). Our own plate style, not CHIMERA's look; credit on the plate.
// Usage: const p = new GuestPlate(canvas, { title, subtitle }); p.draw(nowMs, { a, level, syl }) where
// `a` maps the articulator names to their values in CHIMERA's units (cm, cm², 0..1), or null when idle.
(function () {
  const INK = "#e9d8ff", DIM = "rgba(233,216,255,0.35)", ACC = "#c77dff", GLOW = "#ff9ef5", BG0 = "#0d0716", BG1 = "#1a0d2b";
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  class GuestPlate {
    constructor(canvas, { title = "CHIMERA", subtitle = "SPECIAL GUEST", ranges = null, body = "female", rest = null } = {}) {
      this.c = canvas; this.g = canvas.getContext("2d"); this.title = title; this.subtitle = subtitle;
      this.body = body;
      this.lastA = null; this.lastMs = 0;
      // Video render mode: the pose and the eyes come from the frame being drawn, never from earlier frames
      this.fixed = !!window.ORCH_RENDER?.fixedFrame; this.rest = rest;
      this.r = ranges; // { key: [lo, hi] } so the motion is shown over each singer's own range
    }
    // value of key k as 0..1 over this singer's range
    n(a, k, d = 0.5) { if (!a || a[k] == null) return d; const r = this.r && this.r[k]; return r && r[1] > r[0] ? clamp((a[k] - r[0]) / (r[1] - r[0]), 0, 1) : d; }

    get needsHead() { return this.head === undefined && !!window.__chimeraMakeHead; }

    draw(nowMs, st) {
      if (this.needsHead) {
        this.head = window.__chimeraMakeHead(this.body, this.c, 640, 360) || null;
        if (this.fixed && this.head) this.fixEyes();
      }
      if (this.head) return this.drawChimera(nowMs, st);
      if (st?.a) this.lastA = st.a;
      const g = this.g, W = this.c.width, H = this.c.height, s = H / 144;
      const a = st && st.a, lvl = st ? clamp(st.level || 0, 0, 1) : 0;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, BG1); bg.addColorStop(1, BG0);
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // faint grid, like a lab plate
      g.strokeStyle = "rgba(199,125,255,0.07)"; g.lineWidth = 1;
      for (let x = 0; x < W; x += 16 * s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 16 * s) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

      // the head, facing right, in a 100×100 box placed at (ox, oy)
      const ox = W * 0.08, oy = 14 * s, k = (H - 20 * s) / 100, P = (x, y) => [ox + x * k, oy + y * k];
      const jaw = this.n(a, "jaw", 0.2), lipAp = this.n(a, "lipAp", 0.4), prot = this.n(a, "lipProt", 0.3);
      const tbx = this.n(a, "tbX"), tby = this.n(a, "tbY"), ttx = this.n(a, "ttX"), tty = this.n(a, "ttY");
      const vel = this.n(a, "velum", 0.1), lar = this.n(a, "larynx", 0.5), root = this.n(a, "root", 0.5);
      const jawRot = jaw * 0.22; // radians, about the condyle
      const cx = 52, cy = 44, rot = (x, y) => { const dx = x - cx, dy = y - cy, c = Math.cos(jawRot), sn = Math.sin(jawRot); return [cx + dx * c - dy * sn, cy + dx * sn + dy * c]; };

      const path = (pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => { const [X, Y] = P(x, y); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); if (close) g.closePath(); };
      g.lineJoin = "round"; g.lineCap = "round";

      // skull, face and neck (upper, fixed)
      g.lineWidth = 1.6 * s; g.strokeStyle = INK;
      path([[30, 100], [30, 78], [22, 62], [14, 40], [20, 16], [42, 4], [66, 6], [80, 18], [84, 30], [92, 38], [86, 44], [88, 48], [90 + prot * 4, 52]]); g.stroke();
      // nasal cavity and hard palate
      g.lineWidth = 1 * s; g.strokeStyle = DIM;
      path([[50, 36], [64, 34], [80, 36], [86, 42]]); g.stroke();
      g.strokeStyle = INK; g.lineWidth = 1.3 * s; path([[52, 46], [64, 43], [76, 44], [84, 48]]); g.stroke(); // palate
      // velum: hangs from the palate's back, lifts to close the nose
      const vAng = 1.15 - (1 - vel) * 0.75, vx = 52 - Math.cos(vAng) * 10, vy = 46 + Math.sin(vAng) * 10;
      g.lineWidth = 3 * s; g.strokeStyle = ACC; path([[52, 46], [vx, vy]]); g.stroke();
      // pharynx back wall
      g.lineWidth = 1.3 * s; g.strokeStyle = INK; path([[40, 40], [38, 60], [38, 84], [37, 100]]); g.stroke();

      // lower jaw, lower lip, chin (rotate with the jaw)
      const lowLip = [88 + prot * 4, 56 + lipAp * 4];
      path([lowLip, [86, 62], [84, 72], [74, 80], [56, 78], [46, 70]].map(([x, y], i) => (i === 0 ? rot(x, y + jaw * 2) : rot(x, y)))); g.stroke();
      // upper lip
      g.lineWidth = 2.4 * s; g.strokeStyle = ACC; path([[86, 50], [90 + prot * 4, 52 - lipAp * 1.5]]); g.stroke();
      path([rot(86, 60), rot(lowLip[0], lowLip[1] + jaw * 2)]); g.stroke();

      // tongue: root (moves with root advance) → body (tbX, tbY) → tip (ttX, ttY), riding on the jaw
      const rootP = [44 + root * 4, 80];
      const body = rot(54 + tbx * 18, 62 - tby * 14), tip = rot(68 + ttx * 16, 64 - tty * 14);
      const [r0x, r0y] = P(...rootP), [bX, bY] = P(...body), [tX, tY] = P(...tip), [fX, fY] = P(...rot(70, 74));
      g.beginPath(); g.moveTo(r0x, r0y); g.bezierCurveTo(r0x - 2 * s, bY - 6 * k, bX - 6 * k, bY - 10 * k, bX, bY - 8 * k);
      g.quadraticCurveTo(tX - 4 * k, tY - 4 * k, tX, tY); g.quadraticCurveTo(tX - 2 * k, tY + 6 * k, fX, fY); g.lineTo(r0x + 6 * k, r0y);
      g.closePath(); g.fillStyle = "rgba(199,125,255,0.28)"; g.fill(); g.lineWidth = 1.5 * s; g.strokeStyle = ACC; g.stroke();

      // larynx and the voice: vocal folds glow with level, sound leaves the lips
      const ly = 88 - (lar - 0.5) * 8; g.lineWidth = 1.2 * s; g.strokeStyle = INK; path([[39, ly], [47, ly]]); g.stroke();
      if (lvl > 0.02) {
        const [gx, gy] = P(43, ly), rad = (3 + lvl * 7) * k, gr = g.createRadialGradient(gx, gy, 0, gx, gy, rad);
        gr.addColorStop(0, GLOW); gr.addColorStop(1, "rgba(255,158,245,0)"); g.fillStyle = gr; g.globalAlpha = 0.4 + 0.6 * lvl;
        g.beginPath(); g.arc(gx, gy, rad, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        // radiating wavefronts from the mouth
        const [mx, my] = P(93 + prot * 4, 54 + lipAp * 2 + jaw);
        for (let i = 0; i < 3; i++) {
          const ph = ((nowMs / 600 + i / 3) % 1), rr = (4 + ph * 22) * k;
          g.strokeStyle = `rgba(255,158,245,${(1 - ph) * lvl * 0.8})`; g.lineWidth = 1.2 * s;
          g.beginPath(); g.arc(mx, my, rr, -0.7, 0.7); g.stroke();
        }
      }

      // text column on the right; each line shrinks to fit the column
      const tx = W * 0.58, cw = W - tx - 8 * s;
      const fit = (txt, px, weight, fam, y, col) => { let f = px; g.font = `${weight} ${f}px ${fam}`; while (f > 5 && g.measureText(txt).width > cw) { f -= 0.5; g.font = `${weight} ${f}px ${fam}`; } g.fillStyle = col; g.fillText(txt, tx, y); };
      const MONO = "ui-monospace, Menlo, monospace";
      fit(this.subtitle, 7.5 * s, 700, MONO, 18 * s, ACC);
      fit(this.title, 12 * s, 700, MONO, 33 * s, INK);
      fit("physically modelled voice", 6.5 * s, 400, MONO, 44 * s, DIM);
      if (st && st.syl) fit(st.syl, 22 * s, "italic 700", "Georgia, serif", 80 * s, GLOW);
      // level meter
      g.fillStyle = "rgba(199,125,255,0.18)"; g.fillRect(tx, 98 * s, W * 0.32, 5 * s);
      g.fillStyle = GLOW; g.fillRect(tx, 98 * s, W * 0.32 * lvl, 5 * s);
      if (a) fit(`jaw ${a.jaw.toFixed(2)} cm · lips ${a.lipAp.toFixed(2)} cm`, 6.5 * s, 400, MONO, 116 * s, DIM);
      fit("chimera.audio · MIT", 6.5 * s, 400, MONO, 132 * s, DIM);
      // frame
      g.strokeStyle = lvl > 0.02 ? GLOW : "rgba(199,125,255,0.4)"; g.lineWidth = 2 * s; g.strokeRect(1, 1, W - 2, H - 2);
    }
  }
  // CHIMERA's blinks and glances are random and carry over between frames. For video, make both a function of time.
  GuestPlate.prototype.fixEyes = function () {
    const r = this.head.renderer, seed = [...this.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
    const rand = (n, salt) => { const x = Math.sin((n + 1) * 127.1 + seed * 0.73 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
    r.face.update = () => {
      const t = this.eyeT, n = Math.floor(t / 4), b = (t - n * 4 - rand(n, 1) * 3.5) / 0.17;
      r.face.lid = b > 0 && b < 1 ? Math.sin(Math.PI * b) ** 0.7 : 0;
    };
    const aim = (n, salt, span) => rand(n, 2) < 0.35 ? 0 : (rand(n, salt) * 2 - 1) * span;
    r.gaze.update = () => {
      const t = this.eyeT, n = Math.floor(t / 2.7), e = 1 - Math.exp(-(t - n * 2.7) * 28);
      for (const [key, salt, span] of [["pitch", 3, 0.55], ["yaw", 4, 0.9]]) r.gaze[key] = aim(n - 1, salt, span) + (aim(n, salt, span) - aim(n - 1, salt, span)) * e;
    };
  };
  // CHIMERA's midsagittal head (its own AnatomyRenderer and glow), with our caption on the right
  GuestPlate.prototype.drawChimera = function (nowMs, st) {
    const a = st?.a ?? (this.fixed ? this.rest : this.lastA ?? this.rest);
    const lvl = st ? clamp(st.level || 0, 0, 1) : 0;
    const dt = this.lastMs ? Math.min(0.1, (nowMs - this.lastMs) / 1000) : 0.04; this.lastMs = nowMs; this.eyeT = nowMs / 1000;
    if (!a) { const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#000"; g.fillRect(0, 0, this.c.width, this.c.height); }
    else { this.lastA = a; this.head.draw(a, dt); }
    const g = this.g, W = this.c.width, H = this.c.height, s = H / 144;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over";
    const tx = W * 0.64, cw = W - tx - 8 * s, MONO = "ui-monospace, Menlo, monospace";
    const fit = (txt, px, weight, fam, y, col) => { let f = px; g.font = `${weight} ${f}px ${fam}`; while (f > 5 && g.measureText(txt).width > cw) { f -= 0.5; g.font = `${weight} ${f}px ${fam}`; } g.fillStyle = col; g.fillText(txt, tx, y); };
    fit(this.subtitle, 7.5 * s, 700, MONO, 18 * s, ACC);
    fit(this.title, 12 * s, 700, MONO, 33 * s, "#dff6ff");
    if (st && st.syl) fit(st.syl, 22 * s, "italic 700", "Georgia, serif", 80 * s, GLOW);
    g.fillStyle = "rgba(120,200,255,0.18)"; g.fillRect(tx, 98 * s, cw, 4 * s);
    g.fillStyle = "#7fd8ff"; g.fillRect(tx, 98 * s, cw * lvl, 4 * s);
    fit("chimera.audio · MIT", 6.5 * s, 400, MONO, 132 * s, "rgba(200,230,255,0.55)");
    g.strokeStyle = lvl > 0.02 ? GLOW : "rgba(199,125,255,0.4)"; g.lineWidth = 2 * s; g.strokeRect(1, 1, W - 2, H - 2);
  };
  window.GuestPlate = GuestPlate;
})();
