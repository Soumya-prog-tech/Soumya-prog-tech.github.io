// Entity resolution story page: the per-business expected-F0.5 decision,
// and the leaderboard climb.
(function () {
  const $ = (id) => document.getElementById(id);

  // ---------- accept which matches? ----------
  const CANDS = [
    ["Sharma Sweets Private Limited", "Shop No 12, M.G. Rd, Jaipur 302001"],
    ["शर्मा स्वीट्स", "12 MG Road, near SBI ATM, Jaipur"],
    ["Sharma Sweets & Namkeen", "Shop 14, MG Road, Jaipur"],
    ["Sharma Sweet House", "Tonk Road, Jaipur"]
  ];
  const THRESH = 0.74;
  let P = [0.96, 0.88, 0.52, 0.18];

  // Expected F0.5 of accepting the k most likely picks, k = 0..n.
  // Enumerates which picks are truly matches (2^n outcomes, n = 4).
  function expected(p) {
    const order = p.map((v, i) => i).sort((a, b) => p[b] - p[a]);
    const n = p.length, E = new Array(n + 1).fill(0);
    for (let m = 0; m < 1 << n; m++) {
      let pr = 1, T = 0;
      for (let i = 0; i < n; i++) {
        const t = (m >> i) & 1;
        pr *= t ? p[i] : 1 - p[i]; T += t;
      }
      for (let k = 0; k <= n; k++) {
        let a = 0;
        for (let j = 0; j < k; j++) a += (m >> order[j]) & 1;
        const f = k === 0 ? (T === 0 ? 1 : 0) : 1.25 * a / (0.25 * T + k);
        E[k] += pr * f;
      }
    }
    return { E, order };
  }

  const list = $("cands"), bars = $("bars");
  const rows = CANDS.map(([name, addr], i) => {
    const li = document.createElement("li");
    li.innerHTML = `<div class="rec"><strong></strong><span></span></div>
      <input type="range" min="0" max="100" aria-label="Model probability for candidate ${i + 1}">
      <output class="mono"></output><span class="verdict mono"></span>`;
    li.querySelector("strong").textContent = name;
    li.querySelector(".rec span").textContent = addr;
    const r = li.querySelector("input");
    r.addEventListener("input", () => { P[i] = r.value / 100; render(); });
    list.appendChild(li);
    return li;
  });
  const barRows = CANDS.concat([null]).map((_, k) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="mono">${k === 0 ? "none" : "top " + k}</span><i><b></b></i><span class="mono"></span>`;
    bars.appendChild(li);
    return li;
  });

  function render() {
    const { E, order } = expected(P);
    let best = 0;
    E.forEach((v, k) => { if (v > E[best] + 1e-12) best = k; });
    const accepted = new Set(order.slice(0, best));
    rows.forEach((li, i) => {
      li.querySelector("input").value = Math.round(P[i] * 100);
      li.querySelector("output").textContent = P[i].toFixed(2);
      const v = li.querySelector(".verdict");
      v.textContent = accepted.has(i) ? "accept" : "reject";
      li.classList.toggle("on", accepted.has(i));
    });
    barRows.forEach((li, k) => {
      li.querySelector("b").style.width = (E[k] * 100).toFixed(1) + "%";
      li.querySelector("span:last-child").textContent = E[k].toFixed(3);
      li.classList.toggle("on", k === best);
    });
    $("best").textContent = best === 0 ? "accept none" : `accept ${best}`;
    const kT = P.filter((v) => v >= THRESH).length;
    const gap = E[best] - E[kT];
    $("thresh").textContent = kT === best
      ? `A single threshold at ${THRESH} would make the same call here: accept ${kT === 0 ? "none" : kT}.`
      : `A single threshold at ${THRESH} would accept ${kT === 0 ? "none" : kT}, worth ${E[kT].toFixed(3)}: ${gap.toFixed(3)} less for this business.`;
  }

  document.querySelectorAll("#presets button").forEach((b) =>
    b.addEventListener("click", () => { P = b.dataset.p.split(",").map(Number); render(); }));
  render();

  // ---------- the leaderboard climb ----------
  const SUBS = [
    ["1", 0.971242, "First LightGBM pair classifier, one threshold for everything."],
    ["2", 0.971404, "Trained with 20% of the clean businesses hidden, to add unmatched records."],
    ["4", 0.972009, "House-number shift features and features from a record’s siblings."],
    ["5", 0.972651, "A second LightGBM stage re-scores each record’s top picks."],
    ["6", 0.972338, "Dropped the state features. Worse, so they went back in.", "miss"],
    ["7", 0.974709, "Validation made to look like the test: a third of the businesses hidden, one copy kept."],
    ["8", 0.979477, "Stage 2 trained on every row instead of 35%, plus 10 extra features."],
    ["9", 0.980004, "Decided per business by expected F0.5 instead of one threshold."],
    ["10", 0.980658, "Stage 2 trained on 1.5 times more rows."],
    ["11", 0.971093, "Stage 3: agreement between copies as evidence. 109,000 false merges on the test set.", "miss"],
    ["12", 0.980578, "Extra caution for France, the country with no training data. Slightly worse, dropped.", "miss"],
    ["final", 0.9871, "mDeBERTa cross-encoders decide the uncertain 8%."]
  ];
  const svg = $("climb"), desc = $("climb-desc");
  // Draw at the real width so the labels keep their size on phones.
  const W = Math.round(Math.max(320, Math.min(680, svg.clientWidth || 680)));
  const H = W < 500 ? 230 : 260, L = 46, R = 14, T = 14, B = 30, Y0 = 0.968, Y1 = 0.989;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const x = (i) => L + (W - L - R) * i / (SUBS.length - 1);
  const y = (v) => T + (H - T - B) * (1 - (v - Y0) / (Y1 - Y0));
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };
  for (const v of [0.970, 0.975, 0.980, 0.985]) {
    el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" });
    el("text", { x: L - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }).textContent = v.toFixed(3);
  }
  // best score so far, as a step line
  let best = -1, d = "";
  SUBS.forEach((s, i) => {
    if (s[1] > best) best = s[1];
    d += (i ? `H${x(i)}V${y(best)}` : `M${x(i)},${y(best)}`);
  });
  el("path", { d, class: "best" });
  el("polyline", { points: SUBS.map((s, i) => `${x(i)},${y(s[1])}`).join(" "), class: "trace" });
  const dots = SUBS.map((s, i) => {
    el("text", { x: x(i), y: H - 10, class: "tick", "text-anchor": "middle" }).textContent = s[0];
    const g = el("g", { class: "pt" + (s[3] ? " miss" : "") + (i === SUBS.length - 1 ? " last" : ""), tabindex: 0, role: "button", "aria-label": `Submission ${s[0]}: ${s[1]}` });
    el("circle", { cx: x(i), cy: y(s[1]), r: 14, class: "hit" }, g);
    el("circle", { cx: x(i), cy: y(s[1]), r: 4.5, class: "dot" }, g);
    const show = () => {
      dots.forEach((o) => o.classList.remove("sel"));
      g.classList.add("sel");
      desc.textContent = `${s[0] === "final" ? "Final" : "Submission " + s[0]}: ${s[1].toFixed(4)}. ${s[2]}`;
    };
    g.addEventListener("mouseenter", show);
    g.addEventListener("focus", show);
    g.addEventListener("click", show);
    g.show = show;
    return g;
  });
  dots[dots.length - 1].show();
  el("text", { x: W - R, y: T + 2, class: "tick note", "text-anchor": "end" }).textContent = "submission 3, a probe that blanked France, scored 0.839: off the chart";
})();
