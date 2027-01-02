/* Four-position Burmester synthesis, ported line for line from the project's Python solver
   (kinematic-solver/solver.py): a 360-degree sweep of the crank's second angle beta2 traces every
   possible ground pivot; each pair of pivots is a four-bar linkage, kept only if it is a Grashof
   crank-rocker with no order or branch defect. Then the chosen linkage is animated. */
(function () {
  "use strict";

  // ---------- complex numbers ----------
  function C(re, im) { return { re: re, im: im || 0 }; }
  function add(a, b) { return C(a.re + b.re, a.im + b.im); }
  function sub(a, b) { return C(a.re - b.re, a.im - b.im); }
  function mul(a, b) { return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re); }
  function div(a, b) { var d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); }
  function neg(a) { return C(-a.re, -a.im); }
  function conj(a) { return C(a.re, -a.im); }
  function abs(a) { return Math.hypot(a.re, a.im); }
  function arg(a) { return Math.atan2(a.im, a.re); }
  function cis(t) { return C(Math.cos(t), Math.sin(t)); }
  var ONE = C(1, 0), D2R = Math.PI / 180;

  // points: [{x, y, angle}] in screen pixels and degrees, as the app sends them
  function prep(points) {
    var p1 = points[0], z1 = C(p1.x, -p1.y), a1 = -p1.angle * D2R, deltas = [], alphas = [];
    for (var i = 1; i < points.length; i++) {
      deltas.push(sub(C(points[i].x, -points[i].y), z1));
      alphas.push(-points[i].angle * D2R - a1);
    }
    return { alphas: alphas, deltas: deltas, z1: z1 };
  }

  function solveDyad(deg, K) {
    var b2 = deg * D2R, Cc = add(K.D1, mul(K.D2, cis(b2))), absC2 = abs(Cc) * abs(Cc);
    var Z3 = mul(conj(Cc), K.D3), A = 2 * Z3.re, B = 2 * Z3.im, Dt = absC2 + K.d3 - K.d4;
    var R = Math.hypot(A, B);
    if (R < 1e-10) return null;
    var ratio = -Dt / R;
    if (Math.abs(ratio) > 1) return null;
    var phi = Math.atan2(B, A), gam = Math.acos(ratio), out = [];
    [-phi + gam, -phi - gam].forEach(function (b3) {
      var b4 = arg(div(sub(neg(Cc), mul(K.D3, cis(b3))), K.D4));
      // [[e^{ib2}-1, A2], [e^{ib3}-1, A3]] [W, Z]^T = [d2, d3]^T, by Cramer's rule
      var m11 = sub(cis(b2), ONE), m12 = K.A2, m21 = sub(cis(b3), ONE), m22 = K.A3;
      var det = sub(mul(m11, m22), mul(m12, m21));
      if (abs(det) < 1e-12) return;
      var W = div(sub(mul(K.deltas[0], m22), mul(m12, K.deltas[1])), det);
      var Z = div(sub(mul(m11, K.deltas[1]), mul(K.deltas[0], m21)), det);
      var c1 = sub(K.z1, Z), g1 = sub(c1, W);
      var gx = Math.round(g1.re * 100) / 100, gy = Math.round(-g1.im * 100) / 100;
      if (Math.abs(gx) > K.limit || Math.abs(gy) > K.limit) return;
      out.push({ beta: [0, b2, b3, b4], W: W, Z: Z, g: { x: gx, y: gy }, c: { x: Math.round(c1.re * 100) / 100, y: Math.round(-c1.im * 100) / 100 } });
    });
    return out;
  }

  function unwrap(a) {
    var o = [a[0]];
    for (var i = 1; i < a.length; i++) {
      var d = a[i] - a[i - 1];
      d = d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
      o.push(o[i - 1] + d);
    }
    return o;
  }

  function defects(L, Rd) {
    var G1 = C(L.g.x, -L.g.y), G2 = C(Rd.g.x, -Rd.g.y), C1 = C(L.c.x, -L.c.y), C2 = C(Rd.c.x, -Rd.c.y);
    if (abs(L.W) > 10000 || abs(Rd.W) > 10000 || abs(sub(C2, C1)) > 10000) return { valid: false, degenerate: true };
    var g = abs(sub(G2, G1)), inp = abs(L.W), cp = abs(sub(C2, C1)), outp = abs(Rd.W);
    var l = [g, inp, cp, outp].sort(function (a, b) { return a - b; });
    var grashof = l[0] + l[3] <= l[1] + l[2], crankRocker = grashof && l[0] === inp;
    var u = unwrap(L.beta), inc = true, dec = true;
    for (var i = 0; i < u.length - 1; i++) { if (!(u[i] < u[i + 1])) inc = false; if (!(u[i] > u[i + 1])) dec = false; }
    var order = !(inc || dec), signs = {};
    for (var j = 0; j < L.beta.length; j++) {
      var C1j = add(G1, mul(L.W, cis(L.beta[j]))), C2j = add(G2, mul(Rd.W, cis(Rd.beta[j])));
      var U = sub(C2j, C1j), V = sub(C2j, G2), cr = U.re * V.im - U.im * V.re;
      signs[Math.sign(cr)] = 1;
    }
    var branch = Object.keys(signs).length > 1;
    return { valid: crankRocker && !order && !branch, grashof: grashof, crankRocker: crankRocker, order: order, branch: branch, lengths: { ground: g, crank: inp, coupler: cp, rocker: outp } };
  }

  function solve(points, limit, quick) {
    var P = prep(points);
    var A2 = sub(cis(P.alphas[0]), ONE), A3 = sub(cis(P.alphas[1]), ONE), A4 = sub(cis(P.alphas[2]), ONE);
    var D2 = sub(mul(A3, P.deltas[2]), mul(A4, P.deltas[1]));
    var D3 = sub(mul(A4, P.deltas[0]), mul(A2, P.deltas[2]));
    var D4 = sub(mul(A2, P.deltas[1]), mul(A3, P.deltas[0]));
    var D1 = neg(add(add(D2, D3), D4));
    var K = { D1: D1, D2: D2, D3: D3, D4: D4, d3: abs(D3) * abs(D3), d4: abs(D4) * abs(D4), deltas: P.deltas, A2: A2, A3: A3, z1: P.z1, limit: limit || 5000 };
    var curve = [];
    for (var deg = 0; deg < 360; deg++) { var s = solveDyad(deg, K); if (s) curve = curve.concat(s); }
    curve.forEach(function (a, i) {
      a.id = i; a.partners = [];
      if (quick) return;
      for (var j = 0; j < curve.length; j++) if (j !== i && defects(a, curve[j]).valid) a.partners.push(j);
    });
    return { curve: curve, valid: curve.filter(function (a) { return a.partners.length; }) };
  }

  // ---------- assembled linkage: crank drives, the coupler and rocker follow ----------
  // Returns a function of the crank angle beta (relative to position 1) giving every joint,
  // or null where the loop can't close.
  function assemble(L, Rd) {
    var G1 = C(L.g.x, -L.g.y), G2 = C(Rd.g.x, -Rd.g.y), C1 = C(L.c.x, -L.c.y), C2 = C(Rd.c.x, -Rd.c.y);
    var rC = abs(sub(C2, C1)), rR = abs(Rd.W), ref = arg(sub(C2, C1));
    var U0 = sub(C2, C1), V0 = sub(C2, G2), side = Math.sign(U0.re * V0.im - U0.im * V0.re);
    return function (beta) {
      var c1 = add(G1, mul(L.W, cis(beta))), d = sub(G2, c1), dist = abs(d);
      if (dist > rC + rR || dist < Math.abs(rC - rR) || dist < 1e-9) return null;
      var a = (rC * rC - rR * rR + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, rC * rC - a * a));
      var ux = d.re / dist, uy = d.im / dist, mx = c1.re + a * ux, my = c1.im + a * uy, best = null;
      [1, -1].forEach(function (s) {
        var c2 = C(mx - s * h * uy, my + s * h * ux), U = sub(c2, c1), V = sub(c2, G2);
        if (Math.sign(U.re * V.im - U.im * V.re) === side) best = c2;
      });
      if (!best) return null;
      var phi = arg(sub(best, c1)) - ref, p = add(c1, mul(L.Z, cis(phi)));
      return { G1: G1, G2: G2, C1: c1, C2: best, P: p, phi: phi };
    };
  }

  // a compact, well-proportioned default: everything in view, links of similar length,
  // and a good transmission angle (coupler-to-rocker) over the whole turn
  function score(r, a, b, box) {
    var L = r.curve[a], Rd = r.curve[b], f = assemble(L, Rd), minT = 180, pts = [];
    for (var k = 0; k < 72; k++) {
      var s = f(k * Math.PI / 36);
      if (!s) return -Infinity;
      var U = sub(s.C2, s.C1), V = sub(s.C2, s.G2);
      var t = Math.abs(Math.atan2(U.re * V.im - U.im * V.re, U.re * V.re + U.im * V.im)) * 180 / Math.PI;
      minT = Math.min(minT, t, 180 - t);
      pts.push(s.G1, s.G2, s.C1, s.C2, s.P);
    }
    for (var i = 0; i < pts.length; i++) {
      var x = pts[i].re, y = -pts[i].im;
      if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) return -Infinity;
    }
    var d = defects(L, Rd).lengths, ls = [d.ground, d.crank, d.coupler, d.rocker];
    return minT - 20 * Math.log(Math.max.apply(null, ls) / Math.min.apply(null, ls));
  }

  function pick(r, box, only) {
    var best = null, bs = -Infinity;
    function inb(p) { return p.x > box[0] && p.y > box[1] && p.x < box[2] && p.y < box[3]; }
    (only != null ? [r.curve[only]] : r.valid).forEach(function (a) {
      if (!inb(a.g)) return;
      a.partners.forEach(function (b) {
        if (!inb(r.curve[b].g)) return;
        var sc = score(r, a.id, b, box);
        if (sc > bs) { bs = sc; best = [a.id, b]; }
      });
    });
    return best;
  }

  var api = { solve: solve, defects: defects, assemble: assemble, pick: pick, score: score, C: C, add: add, sub: sub, mul: mul, abs: abs, arg: arg, cis: cis };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.LK = api;

  // ================= page =================
  var svg = document.getElementById("lk-svg");
  if (!svg) return;
  var NS = "http://www.w3.org/2000/svg", VW = 900, VH = 650, BOX = [10, 10, 890, 640];
  var HOME = [{ x: 248, y: 426, angle: 12 }, { x: 363, y: 386, angle: -6 }, { x: 478, y: 394, angle: -24 }, { x: 593, y: 449, angle: -43 }];
  var pts = HOME.map(function (p) { return { x: p.x, y: p.y, angle: p.angle }; });
  var R = null, sel = null, showPartners = false, f = null, dir = -1, beta = 0, playing = true, last = 0, raf = 0;
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var gGrid = el("g", { "class": "lk-grid" }, svg), gCurve = el("g", { "class": "lk-curve" }, svg), gTrace = el("g", {}, svg),
      gGhost = el("g", { "class": "lk-ghosts" }, svg), gLink = el("g", { "class": "lk-link" }, svg), gHand = el("g", { "class": "lk-hands" }, svg);
  for (var gx = 50; gx < VW; gx += 50) for (var gy = 50; gy < VH; gy += 50) el("circle", { cx: gx, cy: gy, r: 1 }, gGrid);
  var trace = el("path", { "class": "lk-trace" }, gTrace), crankCircle = el("circle", { "class": "lk-orbit" }, gTrace);

  // the linkage's parts, created once and moved every frame
  var tri = el("polygon", { "class": "lk-body" }, gLink);
  var bars = ["crank", "coupler", "rocker"].map(function (n) { return el("line", { "class": "lk-bar lk-" + n }, gLink); });
  var grounds = [0, 1].map(function () {
    var g = el("g", { "class": "lk-ground" }, gLink);
    el("path", { d: "M0 0 L-9 15 L9 15 Z" }, g); el("line", { x1: -13, y1: 15, x2: 13, y2: 15 }, g);
    return g;
  });
  var joints = [0, 1].map(function () { return el("circle", { "class": "lk-joint", r: 4.5 }, gLink); });
  var tool = el("g", { "class": "lk-tool" }, gLink);
  el("line", { x1: -24, y1: 0, x2: 24, y2: 0 }, tool); el("circle", { r: 5 }, tool);

  // target poses: a ghost you can drag, with a knob that turns it
  var hands = pts.map(function (p, i) {
    var g = el("g", { "class": "lk-pose", tabindex: 0, role: "button", "aria-label": "Target pose " + (i + 1) + ": drag to move, drag its knob to turn" }, gHand);
    el("line", { "class": "lk-pose-bar", x1: -26, y1: 0, x2: 26, y2: 0 }, g);
    el("circle", { "class": "lk-pose-hit", r: 16 }, g);
    el("circle", { "class": "lk-pose-dot", r: 8 }, g);
    var t = el("text", { "class": "lk-pose-n", "dominant-baseline": "central" }, g); t.textContent = i + 1;
    var knob = el("circle", { "class": "lk-knob", cx: 36, cy: 0, r: 6.5 }, g);
    return { g: g, knob: knob, n: t };
  });

  // handles and strokes grow on small screens so they stay big enough to grab
  var K = 1;
  function sizeUp() {
    var w = svg.clientWidth || VW;
    K = Math.max(1, Math.min(2.2, 0.8 * VW / w));
    svg.style.setProperty("--k", K);
  }
  function placeHands() {
    hands.forEach(function (h, i) {
      h.g.setAttribute("transform", "translate(" + pts[i].x + " " + pts[i].y + ") rotate(" + pts[i].angle + ") scale(" + K + ")");
      h.n.setAttribute("transform", "rotate(" + -pts[i].angle + ")");
    });
  }
  function xy(c) { return [c.re, -c.im]; }

  function drawCurve() {
    gCurve.textContent = "";
    if (!R) return;
    var partner = {};
    if (sel && showPartners) R.curve[sel[0]].partners.forEach(function (j) { partner[j] = 1; });
    R.curve.forEach(function (p) {
      if (p.g.x < -20 || p.g.y < -20 || p.g.x > VW + 20 || p.g.y > VH + 20) return;
      var cls = p.partners.length ? "ok" : "no";
      if (sel && partner[p.id]) cls += " partner";
      if (sel && (p.id === sel[0] || p.id === sel[1])) cls += " chosen";
      el("circle", { cx: p.g.x, cy: p.g.y, r: p.partners.length ? 3 : 2, "class": cls }, gCurve);
    });
  }

  function frame(b) {
    if (!f) { gLink.style.display = "none"; return; }
    var s = f(b);
    if (!s) return;
    gLink.style.display = "";
    var G1 = xy(s.G1), G2 = xy(s.G2), C1 = xy(s.C1), C2 = xy(s.C2), P = xy(s.P);
    [[G1, C1], [C1, C2], [G2, C2]].forEach(function (ab, k) {
      bars[k].setAttribute("x1", ab[0][0]); bars[k].setAttribute("y1", ab[0][1]);
      bars[k].setAttribute("x2", ab[1][0]); bars[k].setAttribute("y2", ab[1][1]);
    });
    tri.setAttribute("points", [C1, C2, P].map(function (q) { return q.join(","); }).join(" "));
    grounds[0].setAttribute("transform", "translate(" + G1 + ") scale(" + K + ")"); grounds[1].setAttribute("transform", "translate(" + G2 + ") scale(" + K + ")");
    joints[0].setAttribute("cx", C1[0]); joints[0].setAttribute("cy", C1[1]);
    joints[1].setAttribute("cx", C2[0]); joints[1].setAttribute("cy", C2[1]);
    joints[0].setAttribute("r", 4.5 * K); joints[1].setAttribute("r", 4.5 * K);
    tool.setAttribute("transform", "translate(" + P + ") rotate(" + (pts[0].angle - s.phi * 180 / Math.PI) + ") scale(" + K + ")");
    // light up a target pose as the coupler passes through it
    var A = R.curve[sel[0]].beta;
    hands.forEach(function (h, i) {
      var d = Math.abs(((b - A[i]) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      h.g.classList.toggle("hit", d < 0.09);
    });
  }

  function build() {
    f = null; trace.setAttribute("d", ""); crankCircle.setAttribute("r", 0);
    if (!sel) { drawCurve(); frame(0); stats(); return; }
    var a = R.curve[sel[0]], b = R.curve[sel[1]];
    f = assemble(a, b);
    var u = unwrap(a.beta); dir = u[1] > u[0] ? 1 : -1;
    var d = [];
    for (var k = 0; k <= 360; k++) { var s = f(k * Math.PI / 180); if (s) d.push((d.length ? "L" : "M") + xy(s.P).map(function (v) { return v.toFixed(1); }).join(" ")); }
    trace.setAttribute("d", d.join(""));
    crankCircle.setAttribute("cx", a.g.x); crankCircle.setAttribute("cy", a.g.y); crankCircle.setAttribute("r", abs(a.W));
    beta = 0; drawCurve(); frame(beta); stats();
  }

  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function stats(ms) {
    if (ms != null) $("lk-ms").textContent = fmt(ms) + " ms";
    $("lk-cand").textContent = R ? fmt(R.curve.length) : "–";
    $("lk-valid").textContent = R ? fmt(R.valid.length) : "–";
    var st = $("lk-status"), gr = $("lk-gr"), len = $("lk-len");
    if (!sel) {
      st.textContent = R && R.valid.length ? "pick a pivot" : "no linkage"; st.classList.remove("on");
      gr.textContent = "–"; len.innerHTML = ""; return;
    }
    var d = defects(R.curve[sel[0]], R.curve[sel[1]]), l = d.lengths, s = [l.ground, l.crank, l.coupler, l.rocker].sort(function (x, y) { return x - y; });
    st.textContent = "crank-rocker"; st.classList.add("on");
    gr.textContent = fmt(s[0] + s[3]) + " ≤ " + fmt(s[1] + s[2]);
    len.innerHTML = [["ground", l.ground], ["crank", l.crank], ["coupler", l.coupler], ["rocker", l.rocker]].map(function (r) {
      return "<div><dt class=\"mono\">" + r[0] + "</dt><dd>" + fmt(r[1]) + " px</dd></div>";
    }).join("");
  }
  function say(t) { var c = $("lk-read"); c.textContent = t; c.classList.remove("in"); void c.offsetWidth; c.classList.add("in"); }

  function solveAll(msg) {
    var t = performance.now();
    R = solve(pts, 5000); showPartners = false;
    var ms = performance.now() - t;
    sel = R.valid.length ? pick(R, BOX) : null;
    build(); stats(ms);
    if (msg === false) return;
    if (!R.valid.length) say("No pair of pivots gives a defect-free crank-rocker through these four poses. Try a gentler arc, or less turn between poses.");
    else if (!sel) say(fmt(R.valid.length) + " pivots can be paired, but none of the linkages fits on this canvas. Click an orange dot anyway, or ease the poses back.");
    else say("Sweeping the crank’s second angle through 360° found " + fmt(R.curve.length) + " possible fixed pivots. " + fmt(R.valid.length) + " of them (orange) pair up into a crank-rocker that passes through all four poses in order, without flipping branch. Shown: the most compact. Drag a pose or turn its knob, or click an orange dot.");
  }

  // ---------- dragging poses ----------
  function toSvg(e) {
    var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    var q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(12, Math.min(VW - 12, q.x)), y: Math.max(12, Math.min(VH - 12, q.y)) };
  }
  var drag = null, pending = 0;
  function quick() {
    pending = 0;
    R = solve(pts, 5000, true); sel = null; f = null; drawCurve(); frame(0);
    $("lk-cand").textContent = fmt(R.curve.length); $("lk-valid").textContent = "…";
    $("lk-status").textContent = "solving"; $("lk-status").classList.remove("on");
    $("lk-gr").textContent = "–"; $("lk-len").innerHTML = "";
  }
  hands.forEach(function (h, i) {
    h.g.addEventListener("pointerdown", function (e) {
      e.preventDefault(); e.stopPropagation();
      var q = toSvg(e);
      drag = { i: i, turn: e.target === h.knob, dx: pts[i].x - q.x, dy: pts[i].y - q.y };
      svg.setPointerCapture(e.pointerId); svg.classList.add("dragging");
    });
    h.g.addEventListener("keydown", function (e) {
      var k = { ArrowLeft: [-10, 0, 0], ArrowRight: [10, 0, 0], ArrowUp: [0, -10, 0], ArrowDown: [0, 10, 0], q: [0, 0, -5], e: [0, 0, 5] }[e.key];
      if (!k) return;
      e.preventDefault(); pts[i].x += k[0]; pts[i].y += k[1]; pts[i].angle += k[2]; placeHands(); solveAll();
    });
  });
  svg.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var q = toSvg(e), p = pts[drag.i];
    if (drag.turn) p.angle = Math.round(Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI);
    else { p.x = Math.round(q.x + drag.dx); p.y = Math.round(q.y + drag.dy); }
    placeHands();
    if (!pending) pending = setTimeout(quick, 70);
  });
  function drop() {
    if (!drag) return;
    drag = null; svg.classList.remove("dragging");
    clearTimeout(pending); pending = 0;
    solveAll();
  }
  svg.addEventListener("pointerup", drop);
  svg.addEventListener("pointercancel", drop);

  // ---------- choosing pivots ----------
  svg.addEventListener("click", function (e) {
    if (!R || e.target.closest(".lk-pose")) return;
    var q = toSvg(e), best = null, bd = 18 * K;
    R.curve.forEach(function (p) { var d = Math.hypot(p.g.x - q.x, p.g.y - q.y); if (d < bd) { bd = d; best = p; } });
    if (!best) return;
    if (sel && R.curve[sel[0]].partners.indexOf(best.id) >= 0) {
      sel = [sel[0], best.id]; build();
      say("Second pivot swapped. Same first dyad, a different rocker: the coupler still passes through all four poses.");
      return;
    }
    if (!best.partners.length) {
      say("That pivot can’t be used. Every linkage built from it fails a check: its crank can’t turn fully, it reaches the poses out of order, or it has to flip branch between them.");
      return;
    }
    var p2 = pick(R, [-1e6, -1e6, 1e6, 1e6], best.id);
    sel = [best.id, p2 ? p2[1] : best.partners[0]]; showPartners = true; build();
    say("First pivot chosen. The ringed dots are the " + fmt(best.partners.length) + " pivots it pairs with; click one to swap the rocker.");
  });

  $("lk-play").addEventListener("click", function () {
    playing = !playing; this.textContent = playing ? "Pause" : "Play"; this.classList.toggle("on", !playing);
    if (playing) loop();
  });
  $("lk-best").addEventListener("click", function () { if (!R) return; showPartners = false; sel = R.valid.length ? pick(R, BOX) : null; build(); say("Back to the most compact linkage for these poses."); });
  $("lk-reset").addEventListener("click", function () { HOME.forEach(function (p, i) { pts[i].x = p.x; pts[i].y = p.y; pts[i].angle = p.angle; }); placeHands(); solveAll(); });

  function loop(t) {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function step(now) {
      if (!playing) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      if (f && !drag) { beta += dir * dt * (2 * Math.PI / 7); frame(beta); }
      raf = requestAnimationFrame(step);
    });
  }

  sizeUp(); placeHands();
  window.addEventListener("resize", function () { var k = K; sizeUp(); if (k !== K) { placeHands(); frame(beta); } });
  setTimeout(function () {
    solveAll();
    if (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) loop();
    else { playing = false; $("lk-play").textContent = "Play"; }
  }, 30);

})();
