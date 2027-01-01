// CryptoLens story page: a live event study on BTC hourly closes.
(function () {
  const $ = (id) => document.getElementById(id);
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const S = { dir: "drop", thr: 0.10, L: 24, H: 168 };
  let C = null, START = 0, STEP = 3600;
  const baseCache = {};

  const pctile = (sorted, q) => {
    const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.min(lo + 1, sorted.length - 1);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  };
  const median = (a) => pctile(a.slice().sort((x, y) => x - y), 0.5);
  function wilson(k, n) {
    if (!n) return [0, 0];
    const z = 1.96, p = k / n, z2 = z * z / n;
    const c = (p + z2 / 2) / (1 + z2), h = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n)) / (1 + z2);
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }

  // Every hour where the move happened; events keep only non-overlapping forward windows.
  function events() {
    const { dir, thr, L, H } = S, n = C.length, ev = [];
    let raw = 0;
    for (let i = L; i < n - H; i++) {
      const r = C[i] / C[i - L] - 1;
      if (dir === "drop" ? r <= -thr : r >= thr) {
        raw++;
        if (!ev.length || i >= ev[ev.length - 1] + H) ev.push(i);
      }
    }
    return { ev, raw };
  }

  // The same forward return from (every third) hour, as the baseline.
  function baseline(H) {
    const key = H;
    if (baseCache[key]) return baseCache[key];
    const n = C.length, med = [0], term = [];
    const idx = [];
    for (let i = 72; i < n - H; i += 3) idx.push(i);
    for (let k = 1; k <= H; k++) {
      const a = idx.map((i) => C[i + k] / C[i] - 1);
      if (k % 4 === 0 || k === H || k < 4) med[k] = median(a);
      if (k === H) a.forEach((v) => term.push(v));
    }
    for (let k = 1; k <= H; k++) if (med[k] === undefined) {
      let a = k - 1, b = k + 1;
      while (med[b] === undefined) b++;
      med[k] = med[a] + (med[b] - med[a]) * (k - a) / (b - a);
    }
    const up = term.filter((v) => v > 0).length / term.length;
    return (baseCache[key] = { med, up, termMed: med[H] });
  }

  const fmtPct = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(d) + "%";
  const spanW = (h) => (h % 24 === 0 ? `${h / 24}-day` : `${h}-hour`);
  const fmtH = (h) => (h % 24 === 0 ? `${h / 24} d` : `${h} h`);

  // ---------- drawing ----------
  const fan = $("es-fan"), tl = $("es-time");
  function drawFan(bands, base) {
    fan.innerHTML = "";
    const W = Math.round(Math.max(320, Math.min(640, fan.clientWidth || 640)));
    const Hh = W < 500 ? 260 : 340, L = 44, R = 12, T = 12, B = 26;
    fan.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const H = S.H;
    let lo = -0.05, hi = 0.05;
    if (bands) bands.forEach((b) => { lo = Math.min(lo, b[0]); hi = Math.max(hi, b[4]); });
    base.med.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const x = (k) => L + (W - L - R) * k / H, y = (v) => T + (Hh - T - B) * (hi - v) / (hi - lo);
    // grid
    const span = hi - lo, stepv = span > 0.6 ? 0.2 : span > 0.3 ? 0.1 : span > 0.12 ? 0.05 : 0.02;
    for (let v = Math.ceil(lo / stepv) * stepv; v <= hi; v += stepv) {
      el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? "zero" : "grid" }, fan);
      el("text", { x: L - 6, y: y(v) + 3.5, class: "tick", "text-anchor": "end" }, fan).textContent = Math.round(v * 100) + "%";
    }
    const ticks = H <= 24 ? [0, 6, 12, 18, 24] : H <= 72 ? [0, 24, 48, 72] : [0, 24, 48, 72, 96, 120, 144, 168];
    ticks.forEach((k) => {
      el("text", { x: x(k), y: Hh - 8, class: "tick", "text-anchor": "middle" }, fan).textContent = k === 0 ? "event" : fmtH(k);
    });
    if (bands) {
      const area = (a, b) => {
        let d = `M${x(0)},${y(bands[0][a])}`;
        for (let k = 1; k <= H; k++) d += `L${x(k)},${y(bands[k][a])}`;
        for (let k = H; k >= 0; k--) d += `L${x(k)},${y(bands[k][b])}`;
        return d + "Z";
      };
      el("path", { d: area(0, 4), class: "band" }, fan);
      el("path", { d: area(1, 3), class: "band2" }, fan);
    }
    const line = (f) => { let d = ""; for (let k = 0; k <= H; k++) d += (k ? "L" : "M") + x(k) + "," + y(f(k)); return d; };
    el("path", { d: line((k) => base.med[k]), class: "base" }, fan);
    if (bands) el("path", { d: line((k) => bands[k][2]), class: "med" }, fan);
  }

  let tlPts = null;
  function drawTime(ev) {
    tl.innerHTML = "";
    const W = Math.round(Math.max(320, Math.min(640, tl.clientWidth || 640))), Hh = 90, T = 6, B = 18;
    tl.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const n = C.length, lo = Math.log(4000), hi = Math.log(110000);
    const x = (i) => W * i / (n - 1), y = (v) => T + (Hh - T - B) * (hi - Math.log(v)) / (hi - lo);
    if (!tlPts) {
      const step = Math.ceil(n / 700); let d = "";
      for (let i = 0; i < n; i += step) d += (i ? "L" : "M") + x(i).toFixed(1) + "," + y(C[i]).toFixed(1);
      tlPts = d;
    }
    ev.forEach((i) => el("line", { x1: x(i), x2: x(i), y1: T, y2: Hh - B, class: "evt" }, tl));
    el("path", { d: tlPts, class: "price" }, tl);
    for (let yr = 2020; yr <= 2024; yr++) {
      const i = (Date.UTC(yr, 0, 1) / 1000 - START) / STEP;
      el("text", { x: Math.max(2, x(i) + 2), y: Hh - 4, class: "tick" }, tl).textContent = yr;
    }
  }

  // ---------- update ----------
  function update() {
    const { ev, raw } = events(), H = S.H, base = baseline(H), n = ev.length;
    let bands = null;
    if (n >= 5) {
      bands = [];
      for (let k = 0; k <= H; k++) {
        const a = ev.map((i) => C[i + k] / C[i] - 1).sort((p, q) => p - q);
        bands.push([0.1, 0.25, 0.5, 0.75, 0.9].map((q) => pctile(a, q)));
      }
    }
    drawFan(bands, base);
    drawTime(ev);
    const word = S.dir === "drop" ? "fell" : "rose";
    $("es-title").textContent = `· BTC ${word} ${Math.round(S.thr * 100)}%+ within ${fmtH(S.L)}`;
    $("es-n").textContent = n;
    $("es-raw").textContent = raw;
    $("es-bmed").textContent = fmtPct(base.termMed);
    $("es-bwin").textContent = Math.round(base.up * 100) + "%";
    if (n >= 5) {
      const term = ev.map((i) => C[i + H] / C[i] - 1), up = term.filter((v) => v > 0).length;
      const [a, b] = wilson(up, n), inside = base.up >= a && base.up <= b;
      $("es-med").textContent = fmtPct(median(term));
      $("es-win").textContent = Math.round(up / n * 100) + "%";
      $("es-ci").textContent = `95% interval for “went up”: ${Math.round(a * 100)}–${Math.round(b * 100)}%`;
      $("es-read").textContent = inside
        ? `${n} independent events. The interval for “went up” includes the ${Math.round(base.up * 100)}% of all ${spanW(H)} windows: no clear edge here.`
        : `${n} independent events. The interval for “went up” excludes the ${Math.round(base.up * 100)}% of all ${spanW(H)} windows: worth a closer look, though with many settings tried, some will pass by chance.`;
    } else {
      $("es-med").textContent = "–"; $("es-win").textContent = "–"; $("es-ci").textContent = "";
      $("es-read").textContent = n === 0
        ? "Bitcoin never moved this far this fast in these five years. Try a smaller move or a longer window."
        : `Only ${n} independent event${n === 1 ? "" : "s"}: too few to say anything. Try a smaller move or a longer window.`;
    }
  }

  document.querySelectorAll(".seg").forEach((g) => g.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    g.querySelectorAll("button").forEach((o) => o.classList.toggle("on", o === b));
    const k = g.dataset.k; S[k] = k === "dir" ? b.dataset.v : Number(b.dataset.v);
    if (C) update();
  }));
  const thr = $("es-thr");
  thr.addEventListener("input", () => {
    S.thr = thr.value / 100; $("es-thr-v").textContent = thr.value + "%";
    if (C) update();
  });
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { tlPts = null; if (C) update(); }, 150); });

  $("es-read").textContent = "Loading five years of hourly prices…";
  fetch("btc-1h.json").then((r) => r.json()).then((d) => {
    C = d.close; START = d.start; STEP = d.step;
    update();
  }).catch(() => { $("es-read").textContent = "Could not load the price data."; });
})();
