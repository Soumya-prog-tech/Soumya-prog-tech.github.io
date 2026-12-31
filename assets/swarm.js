// A small, live re-creation of the ICUAS'26 swarm logic, drawn top-down.
// Same ideas as the real stack, simplified: BFS relay chain with greedy
// line-of-sight jumps, minimum-bottleneck drone assignment, A* per drone
// (with generation tokens), pole view zones, a battery state machine with
// two charging slots, and a repulsion field between drones.
(() => {
  const cv = document.getElementById("swarm");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const $ = (id) => document.getElementById(id);

  // ---------- world (metres, y down) ----------
  const W = 100, N = W * W;
  const RANGE = 28;          // radio range between neighbours in the chain
  const PLAN_RANGE = RANGE * 0.8; // plan with margin, so a moving robot doesn't snap the last link
  const INFL = 1.5;          // obstacle inflation for planning
  const VMAX = 8;            // drone speed, m/s
  const AGV_SPEED = 2.6;
  const BUILDINGS = [
    [18, 14, 16, 22], [46, 8, 14, 18], [70, 16, 18, 14], [14, 52, 20, 14],
    [44, 40, 16, 22], [72, 46, 14, 22], [26, 78, 22, 12], [62, 78, 16, 12]
  ];
  const POLES = [[38, 31], [64, 31], [38, 68], [92, 40], [64, 68], [9, 40]];
  const DIRS = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
  const MARKERS = [[0, "E"], [0, "W"], [1, "N"], [1, "S"], [2, "S"], [3, "W"], [4, "E"], [5, "N"]];
  const BASE = [5, 5];
  const SLOTS = [[14, 5], [5, 14]];
  const AGV_LOOP = [[40, 37], [67, 37], [67, 73], [40, 73]];

  const occ = new Uint8Array(N), inf = new Uint8Array(N);
  const id = (x, y) => y * W + x;
  const cell = (p) => [Math.max(0, Math.min(W - 1, Math.floor(p[0]))), Math.max(0, Math.min(W - 1, Math.floor(p[1])))];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    if (BUILDINGS.some(([bx, by, bw, bh]) => cx >= bx && cx <= bx + bw && cy >= by && cy <= by + bh)) occ[id(x, y)] = 1;
    if (POLES.some(([px, py]) => Math.hypot(cx - px, cy - py) <= 1)) occ[id(x, y)] = 1;
  }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let hit = 0;
    for (let dy = -2; dy <= 2 && !hit; dy++) for (let dx = -2; dx <= 2 && !hit; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= W) continue;
      if (occ[id(nx, ny)] && Math.hypot(dx, dy) <= INFL + 0.01) hit = 1;
    }
    inf[id(x, y)] = hit;
  }

  const zones = [];
  POLES.forEach(([px, py], pi) => {
    for (const d in DIRS) zones.push({ pole: pi, dir: d, x: px + DIRS[d][0] * 3.2, y: py + DIRS[d][1] * 3.2, visited: false, marker: MARKERS.some(([mp, md]) => mp === pi && md === d) });
  });

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function los(a, b, grid) {
    let [x0, y0] = cell(a); const [x1, y1] = cell(b);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      if (grid[id(x0, y0)]) return false;
      if (x0 === x1 && y0 === y1) return true;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  // BFS on the inflated grid: base -> AGV.
  const bfsPrev = new Int32Array(N);
  function bfs(a, b) {
    const s = id(...cell(a)), g = id(...cell(b));
    bfsPrev.fill(-2);
    const q = new Int32Array(N); let h = 0, t = 0;
    q[t++] = s; bfsPrev[s] = -1;
    while (h < t) {
      const c = q[h++];
      if (c === g) break;
      const x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of NB) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= W) continue;
        const n = id(nx, ny);
        if (bfsPrev[n] !== -2 || (inf[n] && n !== g)) continue;
        bfsPrev[n] = c; q[t++] = n;
      }
    }
    if (bfsPrev[g] === -2) return null;
    const path = [];
    for (let c = g; c !== -1; c = bfsPrev[c]) path.push([(c % W) + 0.5, ((c / W) | 0) + 0.5]);
    return path.reverse();
  }

  // Relay chain: greedy line-of-sight jumps, each hop within radio range.
  function relayChain(agv) {
    const path = bfs(BASE, agv);
    if (!path) return [];
    const wps = [];
    let i = 0, anchor = BASE;
    for (let guard = 0; guard < 12; guard++) {
      if (dist(anchor, agv) <= PLAN_RANGE && los(anchor, agv, inf)) break;
      let best = -1;
      for (let j = path.length - 1; j > i; j--) {
        if (dist(anchor, path[j]) <= PLAN_RANGE && los(anchor, path[j], inf)) { best = j; break; }
      }
      if (best < 0) break;
      i = best; anchor = path[best];
      wps.push(anchor);
    }
    return wps;
  }

  // A* with reusable buffers and a generation token (no clearing between calls).
  const gScore = new Float32Array(N), seen = new Uint32Array(N), parent = new Int32Array(N);
  let gen = 0;
  function astar(a, b) {
    gen++;
    const s = id(...cell(a)), g = id(...cell(b));
    const gx = g % W, gy = (g / W) | 0;
    const heap = [];
    const push = (f, n) => { heap.push([f, n]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    seen[s] = gen; gScore[s] = 0; parent[s] = -1;
    push(0, s);
    let found = false;
    while (heap.length) {
      const [f, c] = pop();
      const x = c % W, y = (c / W) | 0;
      if (f - Math.max(Math.abs(x - gx), Math.abs(y - gy)) > gScore[c] + 1e-4) continue; // stale entry
      if (c === g) { found = true; break; }
      for (const [dx, dy] of NB) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= W) continue;
        const n = id(nx, ny);
        if (inf[n] && n !== g) continue;
        const ng = gScore[c] + (dx && dy ? 1.4142 : 1);
        if (seen[n] === gen && ng >= gScore[n]) continue;
        seen[n] = gen; gScore[n] = ng; parent[n] = c;
        push(ng + Math.max(Math.abs(nx - gx), Math.abs(ny - gy)), n);
      }
    }
    if (!found) return [b];
    const raw = [];
    for (let c = g; c !== -1; c = parent[c]) raw.push([(c % W) + 0.5, ((c / W) | 0) + 0.5]);
    raw.reverse();
    raw[raw.length - 1] = b;
    // Smooth: keep only the points we can't see past.
    const out = [];
    let k = 0;
    while (k < raw.length - 1) {
      let j = raw.length - 1;
      while (j > k + 1 && !los(raw[k], raw[j], inf)) j--;
      out.push(raw[j]); k = j;
    }
    return out.length ? out : [b];
  }

  // ---------- state ----------
  let drones, agv, chain, t, connected, connTime, loops, found, speed = 1, running = true;
  let chainTimer, planTimer, hudTimer, lastLoopPoint;

  function reset() {
    drones = [100, 93, 86, 97, 79].map((bat, i) => ({
      i, x: 7 + (i % 3) * 2.2, y: 7 + Math.floor(i / 3) * 2.2, bat, role: "search",
      cstate: null, slot: -1, target: null, path: [], wp: -1, zone: -1, leaveT: 0
    }));
    agv = { seg: 0, s: 0, x: AGV_LOOP[0][0], y: AGV_LOOP[0][1] };
    chain = []; t = 0; connected = false; connTime = 0; loops = 0; found = 0;
    zones.forEach((z) => { z.visited = false; z.found = false; });
    chainTimer = planTimer = hudTimer = 0; lastLoopPoint = 0;
    plan();
  }

  function assign(avail, wps) {
    const m = Math.min(avail.length, wps.length);
    let best = null, bestMax = Infinity, bestSum = Infinity;
    const used = new Array(avail.length).fill(false), pick = [];
    const rec = (k, mx, sum) => {
      if (mx > bestMax || (mx === bestMax && sum >= bestSum)) return;
      if (k === m) { best = pick.slice(); bestMax = mx; bestSum = sum; return; }
      for (let d = 0; d < avail.length; d++) {
        if (used[d]) continue;
        const dr = avail[d];
        const c = dist([dr.x, dr.y], wps[k]) - (dr.wp === k ? 4 : 0);
        used[d] = true; pick.push(d);
        rec(k + 1, Math.max(mx, c), sum + c);
        used[d] = false; pick.pop();
      }
    };
    rec(0, -Infinity, 0);
    return best || [];
  }

  function plan() {
    const slotsBusy = SLOTS.map((_, s) => drones.some((d) => d.slot === s));
    for (const d of drones) {
      const p = [d.x, d.y];
      if (!d.cstate && d.bat <= 70) {
        const s = slotsBusy.indexOf(false);
        if (s >= 0) { d.cstate = "going"; d.slot = s; slotsBusy[s] = true; }
      } else if (d.cstate === "going" && dist(p, SLOTS[d.slot]) < 0.6) {
        d.cstate = "charging";
      } else if (d.cstate === "charging" && d.bat >= 88) {
        d.cstate = "leaving"; d.leaveT = 0;
      } else if (d.cstate === "leaving" && (dist(p, SLOTS[d.slot]) > 4 || d.leaveT > 3)) {
        d.cstate = null; d.slot = -1;
      }
    }

    const avail = drones.filter((d) => !d.cstate);
    const pick = assign(avail, chain);
    avail.forEach((d) => { d.wp = -1; });
    pick.forEach((di, k) => { avail[di].wp = k; });

    const claimed = new Set();
    for (const d of drones) {
      if (d.cstate === "going" || d.cstate === "charging") { d.role = "charge"; d.target = SLOTS[d.slot]; d.zone = -1; }
      else if (d.cstate === "leaving") { d.role = "charge"; d.target = [SLOTS[d.slot][0] + 4, SLOTS[d.slot][1] + 4]; }
      else if (d.wp >= 0) { d.role = "relay"; d.target = chain[d.wp]; d.zone = -1; }
      else d.role = "search";
    }
    for (const d of drones) {
      if (d.role !== "search") continue;
      let open = zones.filter((z, k) => !z.visited && !claimed.has(k));
      if (!zones.some((z) => !z.visited)) { zones.forEach((z) => { z.visited = false; }); open = zones.slice(); }
      let bi = -1, bd = Infinity;
      zones.forEach((z, k) => {
        if (z.visited || claimed.has(k)) return;
        const dd = dist([d.x, d.y], [z.x, z.y]) - (k === d.zone ? 6 : 0);
        if (dd < bd) { bd = dd; bi = k; }
      });
      if (bi < 0) { d.target = [d.x, d.y]; continue; }
      claimed.add(bi); d.zone = bi; d.target = [zones[bi].x, zones[bi].y];
    }
    for (const d of drones) {
      if (d.cstate === "charging") { d.path = []; continue; }
      d.path = astar([d.x, d.y], d.target);
    }
  }

  function moveAgv(dt) {
    let left = AGV_SPEED * dt;
    while (left > 0) {
      const a = AGV_LOOP[agv.seg], b = AGV_LOOP[(agv.seg + 1) % AGV_LOOP.length];
      const L = dist(a, b), rem = L - agv.s;
      if (left < rem) { agv.s += left; left = 0; }
      else { left -= rem; agv.s = 0; agv.seg = (agv.seg + 1) % AGV_LOOP.length; if (agv.seg === 0) loops++; }
      const a2 = AGV_LOOP[agv.seg], b2 = AGV_LOOP[(agv.seg + 1) % AGV_LOOP.length], k = agv.s / dist(a2, b2);
      agv.x = a2[0] + (b2[0] - a2[0]) * k; agv.y = a2[1] + (b2[1] - a2[1]) * k;
    }
  }

  // The robot is "connected" if radio hops (in range, in sight) reach it from
  // the base through any flying drones. Show that route when it exists.
  const linkOk = (a, b) => dist(a, b) <= RANGE * 1.08 && los(a, b, occ);
  function chainLinks() {
    const nodes = [BASE, ...drones.filter((d) => d.cstate !== "charging").map((d) => [d.x, d.y]), [agv.x, agv.y]];
    const goal = nodes.length - 1, prev = new Array(nodes.length).fill(-2);
    prev[0] = -1;
    const q = [0];
    while (q.length) {
      const a = q.shift();
      if (a === goal) break;
      for (let b = 1; b < nodes.length; b++) if (prev[b] === -2 && linkOk(nodes[a], nodes[b])) { prev[b] = a; q.push(b); }
    }
    if (prev[goal] !== -2) {
      const links = [];
      for (let b = goal; prev[b] !== -1; b = prev[b]) links.push([nodes[prev[b]], nodes[b], true]);
      return { links, ok: true };
    }
    const relays = drones.filter((d) => d.role === "relay").sort((a, b) => a.wp - b.wp);
    const pts = [BASE, ...relays.map((d) => [d.x, d.y]), [agv.x, agv.y]];
    const links = [];
    let ok = relays.length === chain.length;
    for (let k = 0; k < pts.length - 1; k++) {
      const good = dist(pts[k], pts[k + 1]) <= RANGE * 1.08 && los(pts[k], pts[k + 1], occ);
      links.push([pts[k], pts[k + 1], good]);
      if (!good) ok = false;
    }
    return { links, ok };
  }

  function step(dt) {
    t += dt;
    moveAgv(dt);
    chainTimer += dt; planTimer += dt;
    if (chainTimer >= 0.33) { chainTimer = 0; chain = relayChain([agv.x, agv.y]); }
    if (planTimer >= 0.25) { planTimer = 0; plan(); }

    for (const d of drones) {
      if (d.cstate === "charging") { d.bat = Math.min(100, d.bat + 7 * dt); d.x += (SLOTS[d.slot][0] - d.x) * 0.2; d.y += (SLOTS[d.slot][1] - d.y) * 0.2; continue; }
      d.bat = Math.max(0, d.bat - 0.6 * dt);
      if (d.cstate === "leaving") d.leaveT += dt;
      while (d.path.length > 1 && dist([d.x, d.y], d.path[0]) < 0.6) d.path.shift();
      const nxt = d.path[0] || d.target || [d.x, d.y];
      const dd = dist([d.x, d.y], nxt);
      const v = Math.min(VMAX, dd * 2.2);
      let vx = dd > 1e-3 ? (nxt[0] - d.x) / dd * v : 0, vy = dd > 1e-3 ? (nxt[1] - d.y) / dd * v : 0;
      if (d.cstate !== "going") {
        for (const o of drones) {
          if (o === d || o.cstate === "charging") continue;
          const r = dist([d.x, d.y], [o.x, o.y]);
          if (r < 3 && r > 1e-3) { const k = 4 * (3 - r) / r; vx += (d.x - o.x) * k; vy += (d.y - o.y) * k; }
        }
      }
      const sp = Math.hypot(vx, vy);
      if (sp > VMAX) { vx *= VMAX / sp; vy *= VMAX / sp; }
      const nx = d.x + vx * dt, ny = d.y + vy * dt;
      if (!occ[id(...cell([nx, ny]))]) { d.x = nx; d.y = ny; }
      d.heading = Math.atan2(vy, vx);
      if (d.role === "search") {
        zones.forEach((z) => {
          if (!z.visited && Math.hypot(z.x - d.x, z.y - d.y) < 1.6) {
            z.visited = true;
            if (z.marker && !z.found) { z.found = true; z.flash = 1; found++; }
          }
        });
      }
    }
    zones.forEach((z) => { if (z.flash) z.flash = Math.max(0, z.flash - dt * 0.8); });
    const c = chainLinks();
    connected = c.ok;
    if (connected) connTime += dt;
    return c;
  }

  // ---------- drawing ----------
  let C = {}, S = 6, dpr = 1;
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ["bg", "ink", "muted", "line", "faint", "accent"]) C[k] = cs.getPropertyValue("--" + k).trim();
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    const w = cv.clientWidth;
    cv.width = w * dpr; cv.height = w * dpr;
    S = w / W;
  }
  const P = (x) => x * S;

  function draw(links) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = C.line;
    for (let y = 5; y < W; y += 10) for (let x = 5; x < W; x += 10) ctx.fillRect(P(x) - 0.75, P(y) - 0.75, 1.5, 1.5);

    // AGV loop
    ctx.setLineDash([2, 5]); ctx.strokeStyle = C.muted; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
    ctx.beginPath(); AGV_LOOP.forEach(([x, y], k) => (k ? ctx.lineTo(P(x), P(y)) : ctx.moveTo(P(x), P(y)))); ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    // buildings
    for (const [x, y, w, h] of BUILDINGS) {
      ctx.fillStyle = C.faint; ctx.fillRect(P(x), P(y), P(w), P(h));
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.strokeRect(P(x) + 0.5, P(y) + 0.5, P(w) - 1, P(h) - 1);
    }

    // chain waypoints (planned)
    ctx.strokeStyle = C.accent; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
    for (const [x, y] of chain) { ctx.beginPath(); ctx.arc(P(x), P(y), P(1.6), 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1;

    // radio links
    for (const [a, b, good] of links) {
      ctx.strokeStyle = good ? C.accent : C.muted;
      ctx.lineWidth = good ? 1.8 : 1.2;
      ctx.setLineDash(good ? [] : [4, 4]);
      ctx.beginPath(); ctx.moveTo(P(a[0]), P(a[1])); ctx.lineTo(P(b[0]), P(b[1])); ctx.stroke();
    }
    ctx.setLineDash([]);

    // poles and markers
    POLES.forEach(([x, y]) => { ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(P(x), P(y), P(1), 0, Math.PI * 2); ctx.fill(); });
    zones.forEach((z) => {
      if (!z.marker) return;
      const [px, py] = POLES[z.pole], [dx, dy] = DIRS[z.dir];
      const mx = P(px + dx * 1.7), my = P(py + dy * 1.7), r = P(0.75);
      if (z.flash) { ctx.strokeStyle = C.accent; ctx.globalAlpha = z.flash; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mx, my, r + P(6) * (1 - z.flash), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
      if (z.found) { ctx.fillStyle = C.accent; ctx.fillRect(mx - r, my - r, r * 2, r * 2); }
      else { ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.strokeRect(mx - r, my - r, r * 2, r * 2); }
    });

    // base and charging slots
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
    ctx.strokeRect(P(BASE[0] - 2), P(BASE[1] - 2), P(4), P(4));
    ctx.fillStyle = C.muted; ctx.font = `${Math.max(9, P(2.2))}px JetBrains Mono, monospace`;
    ctx.fillText("base", P(BASE[0] + 3), P(BASE[1] - 1));
    SLOTS.forEach(([x, y]) => { ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(P(x), P(y), P(1.8), 0, Math.PI * 2); ctx.stroke(); });

    // AGV
    ctx.save(); ctx.translate(P(agv.x), P(agv.y));
    ctx.fillStyle = C.ink; ctx.fillRect(-P(1.8), -P(1.2), P(3.6), P(2.4));
    ctx.restore();
    ctx.fillStyle = C.muted; ctx.fillText("AGV", P(agv.x + 2.6), P(agv.y - 1.6));

    // drones
    for (const d of drones) {
      const col = d.role === "relay" ? C.accent : d.role === "charge" ? C.muted : C.ink;
      ctx.save(); ctx.translate(P(d.x), P(d.y)); ctx.rotate((d.heading || 0) + Math.PI / 4);
      const a = P(1.3), rr = P(0.65);
      ctx.strokeStyle = col; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-a, -a); ctx.lineTo(a, a); ctx.moveTo(-a, a); ctx.lineTo(a, -a); ctx.stroke();
      ctx.fillStyle = C.bg;
      for (const [x, y] of [[-a, -a], [a, a], [-a, a], [a, -a]]) { ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = col; ctx.fillText(String(d.i + 1), P(d.x + 1.9), P(d.y + 2.9));
    }
  }

  // ---------- HUD ----------
  const fleet = $("fleet");
  const ROLE = { relay: "relay", search: "search", charge: "charging" };
  function hud() {
    $("conn").textContent = t > 1 ? Math.round(100 * connTime / t) + "%" : "–";
    $("found").textContent = `${found} / ${MARKERS.length}`;
    $("loops").textContent = String(loops);
    $("clock").textContent = t.toFixed(0) + " s";
    $("linkstate").textContent = connected ? "linked" : "broken";
    $("linkstate").className = connected ? "on" : "";
    fleet.innerHTML = drones.map((d) => `<li class="r-${d.role}"><span>drone ${d.i + 1}</span><span>${d.cstate === "charging" ? "on pad" : ROLE[d.role]}</span><span class="bat"><i style="width:${d.bat.toFixed(0)}%"></i></span><span>${d.bat.toFixed(0)}%</span></li>`).join("");
  }

  // ---------- loop ----------
  let last = null, visible = true;
  function frame(now) {
    if (last === null) last = now;
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    let links;
    if (running && visible) {
      // Fixed small steps, so slow devices run the same mission, just choppier.
      let rem = dt * speed;
      while (rem > 1e-6) { const h = Math.min(0.05, rem); links = step(h); rem -= h; }
      hudTimer += dt;
      if (hudTimer > 0.2) { hudTimer = 0; hud(); }
    }
    if (!links) links = chainLinks();
    draw(links.links);
    requestAnimationFrame(frame);
  }

  $("speed").addEventListener("click", (e) => {
    speed = speed === 1 ? 4 : 1;
    e.currentTarget.textContent = `Speed ${speed}×`;
  });
  $("restart").addEventListener("click", () => { reset(); hud(); });
  const playBtn = $("play");
  playBtn.addEventListener("click", () => { running = !running; playBtn.textContent = running ? "Pause" : "Play"; });

  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { threshold: 0.05 }).observe(cv);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", readColors);
  addEventListener("resize", resize);

  readColors(); resize(); reset();
  chain = relayChain([agv.x, agv.y]); plan(); hud();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { running = false; playBtn.textContent = "Play"; }
  requestAnimationFrame(frame);
})();
