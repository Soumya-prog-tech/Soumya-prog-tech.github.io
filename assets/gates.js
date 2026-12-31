// "Through the gates": a drone flies a smooth racing line through four gates.
// Each gate is a world of work; hover to look inside, click to fly through.
(() => {
  const SITE = window.SITE;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.querySelector(".stage");
  const panel = document.querySelector(".panel");
  const tele = document.querySelector(".telemetry");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TRACK_METRES = 140; // the loop's pretend length, for the telemetry readout

  // Gate positions (g) and extra waypoints (w), in a fixed design box.
  const LAYOUTS = {
    wide: {
      W: 1600, H: 900,
      pts: [
        ["g", 700, 370], ["w", 900, 175], ["g", 1180, 235], ["w", 1470, 330],
        ["g", 1335, 600], ["w", 1130, 805], ["g", 860, 690], ["w", 575, 590]
      ]
    },
    tall: {
      W: 900, H: 1600,
      pts: [
        ["g", 270, 600], ["w", 470, 650], ["g", 580, 800], ["w", 440, 930],
        ["g", 260, 1010], ["w", 420, 1140], ["g", 620, 1220], ["w", 790, 1100],
        ["w", 800, 640], ["w", 560, 480]
      ]
    }
  };

  const el = (name, attrs = {}, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  // Closed Catmull-Rom spline through the points, as cubic Bezier segments.
  const splinePath = (P) => {
    const n = P.length;
    let d = `M${P[0][0]},${P[0][1]}`;
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
    }
    return d + "Z";
  };

  let layoutKey = null, L = 0, N = 1400, ds = 1, xs, ys, speed, gates = [], layout;
  let trail = [], drone, rings = [], ringLayer;
  let s = 0, lap = 1, lastT = null, flying = false, active = null, leaveTimer = null;
  let nextGate = 0, gateCount = 0, Z = 1, F = 1;
  const touch = matchMedia("(hover: none)").matches;

  const at = (q) => {
    q = ((q % L) + L) % L;
    const f = q / ds, i = Math.floor(f), t = f - i, j = (i + 1) % N;
    return [xs[i] + (xs[j] - xs[i]) * t, ys[i] + (ys[j] - ys[i]) * t];
  };

  const heading = (q) => {
    const a = at(q - 3), b = at(q + 3);
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };

  function fitViewBox() {
    const { W, H } = layout;
    const a = innerWidth / innerHeight;
    let vw = W, vh = H;
    if (a > W / H) vw = H * a; else vh = W / a;
    const vb = [(W - vw) / 2, (H - vh) / 2, vw, vh];
    svg.setAttribute("viewBox", vb.join(" "));
    svg.dataset.vb = vb.join(" ");
  }

  function build() {
    const key = innerWidth / innerHeight > 1.05 ? "wide" : "tall";
    if (key === layoutKey) { fitViewBox(); return; }
    layoutKey = key;
    layout = LAYOUTS[key];
    Z = key === "tall" ? 1.35 : 1;   // gate size
    F = key === "tall" ? 1.8 : 1;    // label size, so labels stay readable on phones
    svg.innerHTML = "";
    fitViewBox();

    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: "dots", width: 36, height: 36, patternUnits: "userSpaceOnUse" }, defs);
    el("circle", { cx: 18, cy: 18, r: 1.15, class: "grid-dot" }, pat);
    el("rect", { x: -4000, y: -4000, width: 9000, height: 9000, fill: "url(#dots)", opacity: .8 }, svg);

    const P = layout.pts.map((p) => [p[1], p[2]]);
    const plan = el("path", { d: splinePath(P), class: "plan" }, svg);
    L = plan.getTotalLength();
    ds = L / N;
    xs = new Float32Array(N); ys = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const p = plan.getPointAtLength(i * ds);
      xs[i] = p.x; ys[i] = p.y;
    }

    // Speed profile: slow in tight turns, fast on the straights (smoothed).
    const curv = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 6 + N) % N, b = (i + 6) % N;
      const h1 = Math.atan2(ys[i] - ys[a], xs[i] - xs[a]);
      const h2 = Math.atan2(ys[b] - ys[i], xs[b] - xs[i]);
      let dh = Math.abs(h2 - h1); if (dh > Math.PI) dh = 2 * Math.PI - dh;
      curv[i] = dh / (12 * ds);
    }
    speed = new Float32Array(N);
    const vmax = L / 8.5;
    for (let i = 0; i < N; i++) {
      let c = 0;
      for (let k = -40; k <= 40; k++) c += curv[(i + k + N) % N];
      c /= 81;
      speed[i] = vmax * (0.42 + 0.58 * Math.exp(-c * 260));
    }

    // Gates.
    const cx = P.reduce((m, p) => m + p[0], 0) / P.length;
    const cy = P.reduce((m, p) => m + p[1], 0) / P.length;
    gates = [];
    let gi = 0;
    layout.pts.forEach((p) => {
      if (p[0] !== "g") return;
      const world = SITE.worlds[gi];
      let best = 0, bd = Infinity;
      for (let i = 0; i < N; i++) {
        const d = (xs[i] - p[1]) ** 2 + (ys[i] - p[2]) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      const sg = best * ds;
      const ang = heading(sg) * 180 / Math.PI;
      const [gx, gy] = at(sg);

      const a = el("a", { href: `${world.id}/`, class: "gate", "aria-label": `${world.name}: ${world.blurb}` }, svg);
      el("circle", { cx: gx, cy: gy, r: 95 * Z, class: "hit-area" }, a);
      const body = el("g", { class: "body" }, a);
      const g = el("g", { transform: `translate(${gx} ${gy}) rotate(${ang}) scale(${Z})` }, body);
      el("rect", { x: -11, y: -62, width: 22, height: 124, rx: 4, class: "frame" }, g);
      el("line", { x1: -18, y1: -62, x2: 18, y2: -62, class: "tick" }, g);
      el("line", { x1: -18, y1: 62, x2: 18, y2: 62, class: "tick" }, g);

      // Label on the outside of the loop.
      let nx = gx - cx, ny = gy - cy; const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      const lx = gx + nx * 96 * Z, ly = gy + ny * 80 * Z;
      const anchor = nx > 0.35 ? "start" : nx < -0.35 ? "end" : "middle";
      el("text", { x: lx, y: ly - 8 * F, "text-anchor": anchor, class: "glabel", "font-size": 13 * F }, a).textContent =
        String(gi + 1).padStart(2, "0") + " / " + String(SITE.worlds.length).padStart(2, "0");
      el("text", { x: lx, y: ly + 16 * F, "text-anchor": anchor, class: "gname", "font-size": 19 * F }, a).textContent = world.name;

      const gate = { a, world, s: sg, x: gx, y: gy, i: gi };
      gates.push(gate);
      wireGate(gate);
      gi++;
    });
    gateCount = gates.length;

    ringLayer = el("g", {}, svg);
    rings = [];

    trail = [];
    for (let i = 0; i < 30; i++) {
      const k = 1 - i / 30;
      trail.push(el("path", { class: "trail", "stroke-width": (0.6 + 3.4 * k).toFixed(2), "stroke-opacity": (k ** 1.6).toFixed(3) }, svg));
    }

    drone = el("g", { class: "drone" }, svg);
    el("line", { x1: -11, y1: -11, x2: 11, y2: 11 }, drone);
    el("line", { x1: -11, y1: 11, x2: 11, y2: -11 }, drone);
    [[-11, -11], [11, 11], [-11, 11], [11, -11]].forEach(([x, y]) => el("circle", { cx: x, cy: y, r: 5.2 }, drone));
    drone.setAttribute("data-z", Z);
    el("circle", { cx: 0, cy: 0, r: 3.6, class: "core" }, drone);

    // Start just after the last gate so the first pass is through gate 01.
    s = gates[gateCount - 1].s + 40;
    nextGate = 0;
    draw();
  }

  // ---------- panel ----------

  const pad = (n) => String(n).padStart(2, "0");

  function showDefault() {
    active = null;
    gates.forEach((g) => g.a.classList.remove("on"));
    panel.innerHTML = `<div class="swap">
      <div class="idx mono">00 / ${pad(SITE.worlds.length)}</div>
      <h2>Four worlds</h2>
      <p class="blurb">${touch ? "Tap a gate to look inside. Tap again to fly through." : "Hover a gate to look inside. Click to fly through."}</p>
      <ul>${SITE.worlds.map((w, i) => `<li><span>${pad(i + 1)}  ${w.name}</span><span>${w.projects.length} projects</span></li>`).join("")}</ul>
    </div>`;
  }

  function showWorld(gate) {
    clearTimeout(leaveTimer);
    if (active === gate) return;
    active = gate;
    gates.forEach((g) => g.a.classList.toggle("on", g === gate));
    const w = gate.world;
    panel.innerHTML = `<div class="swap">
      <div class="idx mono">${pad(gate.i + 1)} / ${pad(SITE.worlds.length)} · gate</div>
      <h2>${w.name}</h2>
      <p class="blurb">${w.blurb}</p>
      <ul>${w.projects.slice(0, 4).map((p) => `<li><span>${p.title}</span><span>${(p.meta || "").split(" · ")[0]}</span></li>`).join("")}</ul>
    </div>`;
  }

  function wireGate(gate) {
    const a = gate.a;
    a.addEventListener("pointerenter", () => showWorld(gate));
    a.addEventListener("focus", () => showWorld(gate));
    a.addEventListener("pointerleave", () => { leaveTimer = setTimeout(showDefault, 500); });
    a.addEventListener("blur", () => { leaveTimer = setTimeout(showDefault, 500); });
    a.addEventListener("pointerdown", (e) => { a.dataset.touch = e.pointerType === "touch" ? "1" : ""; });
    a.addEventListener("click", (e) => {
      e.preventDefault();
      // On touch, the first tap opens the gate's panel, the second flies through.
      if (a.dataset.touch === "1" && active !== gate) { showWorld(gate); return; }
      flyThrough(gate);
    });
  }

  // ---------- fly through ----------

  function flyThrough(gate) {
    if (flying) return;
    const href = gate.a.getAttribute("href");
    if (reduce) { location.href = href; return; }
    flying = true;
    showWorld(gate);
    document.querySelectorAll(".hero, .panel, .telemetry, .topbar").forEach((n) => n.classList.add("fade-out"));
    const from = svg.getAttribute("viewBox").split(" ").map(Number);
    const aspect = from[2] / from[3];
    const tw = 26, th = tw / aspect;
    const to = [gate.x - tw / 2, gate.y - th / 2, tw, th];
    const t0 = performance.now(), dur = 850;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = t * t * t; // ease-in: accelerate into the gate
      // Zoom in log space so the scale change feels even.
      const z = Math.exp(Math.log(from[2]) + (Math.log(to[2]) - Math.log(from[2])) * e);
      const k = (from[2] - z) / (from[2] - to[2]);
      const x = from[0] + (to[0] - from[0]) * k, y = from[1] + (to[1] - from[1]) * k;
      svg.setAttribute("viewBox", `${x} ${y} ${z} ${z / aspect}`);
      if (t < 1) requestAnimationFrame(step);
      else location.href = href;
    };
    requestAnimationFrame(step);
  }

  // Coming back with the browser's back button: undo the zoom.
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    flying = false;
    document.querySelectorAll(".fade-out").forEach((n) => n.classList.remove("fade-out"));
    svg.setAttribute("viewBox", svg.dataset.vb);
    showDefault();
  });

  // ---------- frame loop ----------

  function draw() {
    const segLen = 14;
    for (let i = 0; i < trail.length; i++) {
      const a = s - i * segLen, b = s - (i + 1) * segLen;
      const p0 = at(a), p1 = at((a + b) / 2), p2 = at(b);
      trail[i].setAttribute("d", `M${p0[0].toFixed(1)},${p0[1].toFixed(1)} L${p1[0].toFixed(1)},${p1[1].toFixed(1)} L${p2[0].toFixed(1)},${p2[1].toFixed(1)}`);
    }
    const [x, y] = at(s);
    drone.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(heading(s) * 180 / Math.PI + 45).toFixed(1)}) scale(${Z})`);
  }

  function passGate(g) {
    g.a.classList.add("flash");
    setTimeout(() => g.a.classList.remove("flash"), 420);
    rings.push({ n: el("circle", { cx: g.x, cy: g.y, r: 12, class: "ring" }, ringLayer), t: 0 });
  }

  let elapsed = 0;
  function tick(now) {
    if (lastT === null) lastT = now;
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    if (!flying) {
      const i = Math.floor((((s % L) + L) % L) / ds) % N;
      let v = speed[i];
      if (active) v *= 0.55; // ease off while someone is looking at a gate
      const prev = s;
      s += v * dt;
      elapsed += dt;

      const g = gates[nextGate];
      const lapStart = Math.floor(prev / L) * L;
      let target = lapStart + g.s;
      if (target < prev) target += L;
      if (s >= target) {
        passGate(g);
        nextGate = (nextGate + 1) % gateCount;
        if (nextGate === 0) lap++;
      }

      draw();

      rings = rings.filter((r) => {
        r.t += dt;
        const k = r.t / 0.9;
        if (k >= 1) { r.n.remove(); return false; }
        r.n.setAttribute("r", (12 + 90 * (1 - (1 - k) ** 3)).toFixed(1));
        r.n.setAttribute("stroke-opacity", (0.7 * (1 - k)).toFixed(3));
        r.n.setAttribute("stroke-width", (2 * (1 - k) + 0.3).toFixed(2));
        return true;
      });

      const ms = v * TRACK_METRES / L;
      tele.innerHTML = `lap ${pad(lap)} · next gate ${pad(nextGate + 1)}<br>v ${ms.toFixed(1)} m/s · t ${elapsed.toFixed(1)} s`;
    }
    requestAnimationFrame(tick);
  }

  build();
  showDefault();
  addEventListener("resize", build);
  if (reduce) {
    tele.textContent = "motion reduced";
  } else {
    requestAnimationFrame(tick);
  }
})();
