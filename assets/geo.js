/* A toy version of thermal geo-localisation, computed in the browser.
   A generated 2 x 2 km "satellite" map, a thermal frame cut from it, a coarse
   search of structure descriptors inside the prior, a finer check of the best
   candidates, and a gate that answers only when answering is expected to pay.
   Nothing here is the team's models or the organisers' imagery. */
(function () {
  "use strict";

  var N = 512;            // map cells per side
  var CELL = 4;           // metres per cell
  var QW = 64, QH = 52;   // thermal frame, cells (256 x 208 m, the 320 x 256 aspect)
  var PRIOR_R = 100;      // prior radius, cells (400 m)
  var SIGMA = 9;          // metres: +10 within 1 sigma, +6 within 2, +3 within 4, 0 within 8, -20 beyond
  var NCH = 4;            // orientation channels

  // ---------- random ----------
  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v); }

  // smooth value noise
  function noiseField(r, n, step) {
    var g = Math.ceil(n / step) + 2, v = new Float32Array(g * g), out = new Float32Array(n * n);
    for (var i = 0; i < v.length; i++) v[i] = r();
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var fx = x / step, fy = y / step, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      var a = v[iy * g + ix], b = v[iy * g + ix + 1], c = v[(iy + 1) * g + ix], d = v[(iy + 1) * g + ix + 1];
      out[y * n + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    }
    return out;
  }

  // ---------- the map ----------
  // classes: 0 sand, 1 crop, 2 roof, 3 road, 4 water, 5 tree, 6 street, 7 track, 8 bare field, 9 tiled roof
  var K = { SAND: 0, CROP: 1, ROOF: 2, ROAD: 3, WATER: 4, TREE: 5, STREET: 6, TRACK: 7, BARE: 8, TILE: 9 };
  // optical colour per class
  var COL = [[224, 209, 176], [112, 140, 84], [214, 209, 199], [86, 86, 90], [66, 101, 120], [72, 100, 62], [201, 190, 169], [204, 186, 150], [181, 155, 118], [180, 112, 86]];
  // thermal: [day, night] temperature on a 0..1 scale
  var TEMP = [[0.70, 0.26], [0.34, 0.46], [0.88, 0.56], [0.96, 0.70], [0.16, 0.82], [0.30, 0.52], [0.80, 0.60], [0.62, 0.34], [0.78, 0.20], [0.92, 0.58]];

  // The map is a list of shapes. They are rasterised into 4 m cells for the matcher,
  // and drawn as smooth vectors for the page: the same geometry both ways.
  function genMap() {
    var r = mulberry(7), n = N;
    var cls = new Uint8Array(n * n), shade = new Float32Array(n * n), prims = [];
    var low = noiseField(r, n, 72), mid = noiseField(r, n, 18);
    var x, y, i;

    // the sand: broad, soft dunes and a faint ripple
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      i = y * n + x;
      var ph = (x * 0.7 + y * 0.45) / 11 + low[i] * 5;
      shade[i] = 0.022 * Math.sin(ph * 6.2831853) + 0.05 * (mid[i] - 0.5) + 0.07 * (low[i] - 0.5);
    }
    var bg = new Uint8ClampedArray(n * n * 4);
    for (i = 0; i < n * n; i++) {
      var m0 = 1 + shade[i];
      bg[i * 4] = COL[0][0] * m0; bg[i * 4 + 1] = COL[0][1] * m0; bg[i * 4 + 2] = COL[0][2] * m0; bg[i * 4 + 3] = 255;
    }

    function set(px, py, c, s) {
      if (px < 0 || py < 0 || px >= n || py >= n) return;
      var k = py * n + px; cls[k] = c; shade[k] = s;
    }
    function rasterDisk(cx, cy, rad, c, s) {
      for (var yy = Math.floor(cy - rad); yy <= cy + rad; yy++) for (var xx = Math.floor(cx - rad); xx <= cx + rad; xx++)
        if ((xx + 0.5 - cx) * (xx + 0.5 - cx) + (yy + 0.5 - cy) * (yy + 0.5 - cy) <= rad * rad) set(xx, yy, c, s);
    }
    function disk(cx, cy, rad, c, s) { s = s || 0; rasterDisk(cx, cy, rad, c, s); prims.push({ t: "disk", x: cx, y: cy, r: rad, c: c, s: s }); }
    function rect(x0, y0, w, h, c, s) {
      s = s || 0; x0 = Math.round(x0); y0 = Math.round(y0); w = Math.round(w); h = Math.round(h);
      for (var yy = y0; yy < y0 + h; yy++) for (var xx = x0; xx < x0 + w; xx++) set(xx, yy, c, s);
      prims.push({ t: "rect", x: x0, y: y0, w: w, h: h, c: c, s: s });
    }
    function line(pts, width, c) {
      for (var p = 0; p < pts.length - 1; p++) {
        var a = pts[p], b = pts[p + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (var t = 0; t <= len; t += 0.5) rasterDisk(a[0] + (b[0] - a[0]) * t / len, a[1] + (b[1] - a[1]) * t / len, width / 2, c, 0);
      }
      prims.push({ t: "line", pts: pts, w: width, c: c, s: 0 });
    }
    function blob(cx, cy, rx, ry, k, c, s) {   // a closed wobbly outline
      var poly = [];
      for (var j = 0; j < 160; j++) {
        var th = j / 160 * 6.2831853, rr = k * (1 + 0.12 * Math.sin(3 * th + 0.5) + 0.07 * Math.sin(5 * th + 1.3) + 0.04 * Math.sin(9 * th + 2.1));
        poly.push([cx + Math.cos(th) * rx * rr, cy + Math.sin(th) * ry * rr]);
      }
      for (var yy = Math.floor(cy - ry * 1.4 * k); yy <= cy + ry * 1.4 * k; yy++) for (var xx = Math.floor(cx - rx * 1.4 * k); xx <= cx + rx * 1.4 * k; xx++) {
        var dx = (xx + 0.5 - cx) / rx, dy = (yy + 0.5 - cy) / ry, th2 = Math.atan2(dy, dx);
        var lim = k * (1 + 0.12 * Math.sin(3 * th2 + 0.5) + 0.07 * Math.sin(5 * th2 + 1.3) + 0.04 * Math.sin(9 * th2 + 2.1));
        if (Math.sqrt(dx * dx + dy * dy) <= lim) set(xx, yy, c, s);
      }
      prims.push({ t: "poly", pts: poly, c: c, s: s });
    }

    // irrigated fields, south-west: plots of random size and crop
    var fy = 288;
    while (fy < 498) {
      var h = 18 + (r() * 24 | 0), fx = 26;
      h = Math.min(h, 498 - fy);
      while (fx < 260) {
        var w = 18 + (r() * 32 | 0), bare = r() < 0.26, tone = (r() - 0.5) * 0.2;
        w = Math.min(w, 260 - fx);
        if (w > 6 && h > 6) rect(fx, fy, w - 2, h - 2, bare ? K.BARE : K.CROP, tone);
        fx += w;
      }
      fy += h;
    }
    // centre-pivot circles, south-east
    disk(356, 408, 34, K.CROP, 0.06); disk(356, 408, 11, K.CROP, -0.1);
    disk(442, 456, 27, K.BARE, 0.03); disk(442, 456, 19, K.CROP, -0.04);

    // the lake, north-west: a wet-sand shore, then water
    blob(118, 132, 62, 48, 0.98, K.BARE, 0.12);
    blob(118, 132, 62, 48, 0.88, K.WATER, 0);
    for (i = 0; i < 46; i++) { var a = 0.25 + r() * 2.6; disk(118 + Math.cos(a) * 64, 134 + Math.sin(a) * 50, 1.6 + r() * 2, K.TREE, (r() - 0.5) * 0.12); }

    // the canal along the fields' northern edge
    var canal = []; for (x = 0; x <= n; x += 8) canal.push([x, 273 + 9 * Math.sin(x / 70)]);
    line(canal, 4, K.WATER);

    // roads
    line([[0, 236], [120, 229], [250, 238], [380, 232], [512, 215]], 4, K.ROAD);
    line([[352, 224], [336, 256], [300, 302], [262, 372], [240, 512]], 3, K.ROAD);
    // desert tracks
    line([[404, 122], [430, 88], [470, 42], [512, 22]], 2, K.TRACK);
    line([[206, 160], [236, 124], [258, 62], [268, 0]], 2, K.TRACK);

    // the village, north-east: a loose grid of lanes with houses along them
    var vx = 350, vy = 168, xs = [vx - 64, vx - 26, vx + 10, vx + 48], ys = [vy - 44, vy - 14, vy + 16, vy + 44];
    for (var bi = 0; bi < xs.length - 1; bi++) for (var bj = 0; bj < ys.length - 1; bj++) {
      var x0 = xs[bi] + 2, x1 = xs[bi + 1] - 2, y0 = ys[bj] + 2, y1 = ys[bj + 1] - 2;
      var ex = bi === 0 || bi === 2, ey = bj === 0;
      if (ex && ey && r() < 0.5) continue;       // a ragged edge
      [[y0, 1], [y1, -1]].forEach(function (row) {
        var hx = x0;
        while (hx < x1 - 4) {
          var hw = 4 + (r() * 4 | 0), hd = 5 + (r() * 3 | 0);
          hw = Math.min(hw, x1 - hx);
          if (r() > 0.14) rect(hx, row[1] > 0 ? row[0] : row[0] - hd, hw, hd, r() < 0.3 ? K.TILE : K.ROOF, (r() - 0.5) * 0.14);
          hx += hw + 1;
        }
      });
      if (r() < 0.7) disk((x0 + x1) / 2 + (r() - 0.5) * 8, (y0 + y1) / 2, 2 + r() * 1.5, K.TREE, 0);
    }
    xs.forEach(function (lx) { line([[lx, ys[0] - 4], [lx, ys[3] + 4]], 2, K.STREET); });
    ys.forEach(function (ly) { line([[xs[0] - 4, ly], [xs[3] + 4, ly]], 2, K.STREET); });
    line([[xs[1], ys[3]], [352, 224]], 2, K.STREET);
    line([[xs[3], ys[0]], [404, 122]], 2, K.TRACK);

    // a few shrubs on the sand
    for (i = 0; i < 150; i++) {
      var sx = r() * n, sy = r() * n;
      if (cls[(sy | 0) * n + (sx | 0)] === K.SAND) disk(sx, sy, 0.7 + r() * 0.8, K.TREE, 0.12);
    }

    var lum = new Float32Array(n * n), tDay = new Float32Array(n * n), tNight = new Float32Array(n * n);
    for (i = 0; i < n * n; i++) {
      var c = cls[i], s = shade[i], m = 1 + s;
      lum[i] = (0.299 * COL[c][0] + 0.587 * COL[c][1] + 0.114 * COL[c][2]) * m / 255;
      tDay[i] = TEMP[c][0] + s * 0.5; tNight[i] = TEMP[c][1] + s * 0.4;
    }
    return { n: n, cls: cls, bg: bg, prims: prims, lum: lum, t: [tDay, tNight] };
  }

  function rgb(c, s) { var m = 1 + s; return "rgb(" + Math.round(COL[c][0] * m) + "," + Math.round(COL[c][1] * m) + "," + Math.round(COL[c][2] * m) + ")"; }

  // draw the map's shapes at any size (browser only)
  function paintMap(ctx, map, size) {
    var s = size / map.n, bgc = document.createElement("canvas");
    bgc.width = bgc.height = map.n; bgc.getContext("2d").putImageData(new ImageData(map.bg, map.n, map.n), 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bgc, 0, 0, size, size);
    ctx.save(); ctx.scale(s, s); ctx.lineJoin = ctx.lineCap = "round";
    map.prims.forEach(function (p) {
      var shadow = p.c === K.ROOF || p.c === K.TILE || p.c === K.TREE;
      if (p.t === "rect") {
        if (shadow) { ctx.fillStyle = "rgba(40,30,20,0.22)"; ctx.fillRect(p.x + 0.7, p.y + 0.7, p.w, p.h); }
        ctx.fillStyle = rgb(p.c, p.s); ctx.fillRect(p.x, p.y, p.w, p.h);
        if (p.c === K.CROP && p.w > 8) {            // crop rows
          ctx.strokeStyle = "rgba(30,50,20,0.10)"; ctx.lineWidth = 0.5; ctx.beginPath();
          for (var k = p.x + 1.5; k < p.x + p.w; k += 2) { ctx.moveTo(k, p.y + 0.5); ctx.lineTo(k, p.y + p.h - 0.5); }
          ctx.stroke();
        }
      } else if (p.t === "disk") {
        if (shadow) { ctx.fillStyle = "rgba(40,30,20,0.2)"; ctx.beginPath(); ctx.arc(p.x + 0.6, p.y + 0.6, p.r, 0, 6.2832); ctx.fill(); }
        ctx.fillStyle = rgb(p.c, p.s); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      } else if (p.t === "poly") {
        ctx.fillStyle = rgb(p.c, p.s); ctx.beginPath();
        p.pts.forEach(function (q, j) { if (j) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
        ctx.closePath(); ctx.fill();
      } else {
        ctx.strokeStyle = rgb(p.c, p.s); ctx.lineWidth = p.w; ctx.beginPath();
        p.pts.forEach(function (q, j) { if (j) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  // ---------- descriptors ----------
  // oriented gradient energy in 4 directions, polarity-free (angle mod 180), smoothed, normalised per cell (CFOG-like)
  function boxBlur(src, w, h, rad) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h), x, y, k, s, c;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      s = 0; c = 0;
      for (k = -rad; k <= rad; k++) { var xx = x + k; if (xx >= 0 && xx < w) { s += src[y * w + xx]; c++; } }
      tmp[y * w + x] = s / c;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      s = 0; c = 0;
      for (k = -rad; k <= rad; k++) { var yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; c++; } }
      out[y * w + x] = s / c;
    }
    return out;
  }
  function structure(img, w, h) {
    var ch = [], c, x, y, i;
    for (c = 0; c < NCH; c++) ch.push(new Float32Array(w * h));
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x;
      var gx = img[i + 1] - img[i - 1], gy = img[i + w] - img[i - w];
      for (c = 0; c < NCH; c++) {
        var a = c * Math.PI / NCH, p = Math.abs(gx * Math.cos(a) + gy * Math.sin(a));
        ch[c][i] = p;
      }
    }
    for (c = 0; c < NCH; c++) ch[c] = boxBlur(ch[c], w, h, 1);
    for (i = 0; i < w * h; i++) {
      var ss = 1e-3;
      for (c = 0; c < NCH; c++) ss += ch[c][i] * ch[c][i];
      ss = Math.sqrt(ss);
      for (c = 0; c < NCH; c++) ch[c][i] /= ss;
    }
    return ch;
  }
  function raw(img) { return [img]; }
  function pool2(chs, w, h) {
    var w2 = w >> 1, h2 = h >> 1;
    return chs.map(function (a) {
      var o = new Float32Array(w2 * h2);
      for (var y = 0; y < h2; y++) for (var x = 0; x < w2; x++) {
        var i = 2 * y * w + 2 * x;
        o[y * w2 + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4;
      }
      return o;
    });
  }
  // integral images of each channel and of its square, for windowed mean and variance
  function integrals(chs, w, h) {
    return chs.map(function (a) {
      var S = new Float64Array((w + 1) * (h + 1)), Q = new Float64Array((w + 1) * (h + 1));
      for (var y = 0; y < h; y++) {
        var rs = 0, rq = 0;
        for (var x = 0; x < w; x++) {
          var v = a[y * w + x]; rs += v; rq += v * v;
          S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + rs;
          Q[(y + 1) * (w + 1) + x + 1] = Q[y * (w + 1) + x + 1] + rq;
        }
      }
      return { S: S, Q: Q };
    });
  }
  function boxSum(T, w, x0, y0, bw, bh) {
    var W = w + 1;
    return T[(y0 + bh) * W + x0 + bw] - T[y0 * W + x0 + bw] - T[(y0 + bh) * W + x0] + T[y0 * W + x0];
  }
  // zero-mean, unit-norm query stack
  function prepQuery(chs, n) {
    var out = [], norm = 0;
    chs.forEach(function (a) {
      var m = 0, i, b = new Float32Array(n);
      for (i = 0; i < n; i++) m += a[i];
      m /= n;
      for (i = 0; i < n; i++) { b[i] = a[i] - m; norm += b[i] * b[i]; }
      out.push(b);
    });
    return { ch: out, norm: Math.sqrt(norm) };
  }
  // ZNCC of the query stack with the map window whose top-left is (x0, y0)
  function zncc(mapCh, ints, mw, q, qw, qh, x0, y0) {
    var dot = 0, vsum = 0, n = qw * qh;
    for (var c = 0; c < mapCh.length; c++) {
      var a = mapCh[c], b = q.ch[c], s = 0;
      for (var y = 0; y < qh; y++) {
        var row = (y0 + y) * mw + x0, qr = y * qw;
        for (var x = 0; x < qw; x++) s += b[qr + x] * a[row + x];
      }
      dot += s;
      var S = boxSum(ints[c].S, mw, x0, y0, qw, qh), Q = boxSum(ints[c].Q, mw, x0, y0, qw, qh);
      vsum += Math.max(0, Q - S * S / n);
    }
    return dot / (q.norm * Math.sqrt(vsum) + 1e-9);
  }

  // ---------- the thermal frame ----------
  function renderQuery(map, tod, cx, cy, head, r) {
    var T = map.t[tod], n = map.n, q = new Float32Array(QW * QH);
    var ca = Math.cos(head), sa = Math.sin(head);
    for (var y = 0; y < QH; y++) for (var x = 0; x < QW; x++) {
      var u = x - QW / 2 + 0.5, v = y - QH / 2 + 0.5;
      var px = cx + u * ca - v * sa, py = cy + u * sa + v * ca;
      var ix = Math.floor(px), iy = Math.floor(py), tx = px - ix, ty = py - iy;
      ix = Math.max(0, Math.min(n - 2, ix)); iy = Math.max(0, Math.min(n - 2, iy));
      var i = iy * n + ix;
      q[y * QW + x] = (T[i] * (1 - tx) + T[i + 1] * tx) * (1 - ty) + (T[i + n] * (1 - tx) + T[i + n + 1] * tx) * ty;
    }
    q = boxBlur(q, QW, QH, 1);
    var lo = 1e9, hi = -1e9, i2;
    for (var yy = 0; yy < QH; yy++) for (var xx = 0; xx < QW; xx++) {
      i2 = yy * QW + xx;
      var dx = (xx - QW / 2) / (QW / 2), dy = (yy - QH / 2) / (QH / 2);
      q[i2] += -0.07 * (dx * dx + dy * dy) + 0.035 * gauss(r);
      if (q[i2] < lo) lo = q[i2]; if (q[i2] > hi) hi = q[i2];
    }
    for (i2 = 0; i2 < q.length; i2++) q[i2] = (q[i2] - lo) / (hi - lo + 1e-6);
    return q;
  }

  // ---------- the pipeline ----------
  function Engine() {
    var map = genMap(), n = map.n;
    var fine = { s: structure(map.lum, n, n), r: raw(map.lum) };
    var coarse = { s: pool2(fine.s, n, n), r: pool2(fine.r, n, n) };
    var ints = {
      fs: integrals(fine.s, n, n), fr: integrals(fine.r, n, n),
      cs: integrals(coarse.s, n / 2, n / 2), cr: integrals(coarse.r, n / 2, n / 2)
    };
    this.map = map;

    // truth (cx, cy) in cells; opts: {tod 0|1, mode 's'|'r', seed}
    this.run = function (cx, cy, opts) {
      var r = mulberry(opts.seed || 1);
      var head = (r() - 0.5) * 2 * 2.5 * Math.PI / 180;          // heading error up to 2.5 degrees
      var pa = r() * 6.2831853, pd = Math.sqrt(r()) * 0.6 * PRIOR_R;
      var prior = [cx + Math.cos(pa) * pd, cy + Math.sin(pa) * pd];
      var img = renderQuery(map, opts.tod, cx, cy, head, r);
      var sm = opts.mode === "s";
      var qf = sm ? structure(img, QW, QH) : raw(img);
      var qc = pool2(qf, QW, QH), cw = QW >> 1, chh = QH >> 1, m = n >> 1;
      var Qf = prepQuery(qf, QW * QH), Qc = prepQuery(qc, cw * chh);
      var res = { prior: prior, img: img, head: head, truth: [cx, cy] };
      var mapC = sm ? coarse.s : coarse.r, intC = sm ? ints.cs : ints.cr;
      var mapF = sm ? fine.s : fine.r, intF = sm ? ints.fs : ints.fr;

      // coarse search at 8 m over every centre inside the prior disc
      var heat = new Float32Array(m * m).fill(NaN), pr = PRIOR_R / 2, px = prior[0] / 2, py = prior[1] / 2;
      var vals = [];
      for (var y = Math.max(chh / 2, Math.ceil(py - pr)); y <= Math.min(m - chh / 2 - 1, py + pr); y++)
        for (var x = Math.max(cw / 2, Math.ceil(px - pr)); x <= Math.min(m - cw / 2 - 1, px + pr); x++) {
          if ((x - px) * (x - px) + (y - py) * (y - py) > pr * pr) continue;
          var s = Qc.norm > 1e-6 ? zncc(mapC, intC, m, Qc, cw, chh, x - cw / 2, y - chh / 2) : 0;
          heat[y * m + x] = s; vals.push(s);
        }
      var mean = 0, sd = 0;
      vals.forEach(function (v) { mean += v; }); mean /= vals.length;
      vals.forEach(function (v) { sd += (v - mean) * (v - mean); }); sd = Math.sqrt(sd / vals.length) + 1e-9;
      res.heat = heat; res.heatMean = mean; res.heatSd = sd;

      // top 10 peaks, at least 40 m apart
      var order = [];
      for (var k = 0; k < heat.length; k++) if (heat[k] === heat[k]) order.push(k);
      order.sort(function (a, b) { return heat[b] - heat[a]; });
      var peaks = [];
      for (k = 0; k < order.length && peaks.length < 10; k++) {
        var X = order[k] % m, Y = (order[k] / m) | 0, ok = true;
        for (var j = 0; j < peaks.length; j++) if (Math.hypot(peaks[j].cx - X, peaks[j].cy - Y) < 5) { ok = false; break; }
        if (ok) peaks.push({ cx: X, cy: Y, coarse: heat[order[k]] });
      }

      // finer check at 4 m around each peak
      peaks.forEach(function (p) {
        var best = -2, bx = 0, by = 0;
        for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) {
          var fx = p.cx * 2 + dx, fy = p.cy * 2 + dy;
          var x0 = fx - QW / 2, y0 = fy - QH / 2;
          if (x0 < 0 || y0 < 0 || x0 + QW > n || y0 + QH > n) continue;
          var v = Qf.norm > 1e-6 ? zncc(mapF, intF, n, Qf, QW, QH, x0, y0) : 0;
          if (v > best) { best = v; bx = fx; by = fy; }
        }
        p.x = bx; p.y = by; p.score = best;
      });
      peaks.sort(function (a, b) { return b.score - a.score; });
      // runner-up: the best candidate at a different place (over 60 m away)
      var top = peaks[0], second = null;
      for (k = 1; k < peaks.length; k++) if (Math.hypot(peaks[k].x - top.x, peaks[k].y - top.y) * CELL > 60) { second = peaks[k]; break; }
      res.peaks = peaks;
      res.s1 = top.score; res.s2 = second ? second.score : -1;
      res.z = (top.coarse - mean) / sd;
      res.texture = Qf.norm / Math.sqrt(QW * QH * qf.length);
      res.err = Math.hypot(top.x - cx, top.y - cy) * CELL;
      res.answer = [top.x, top.y];
      return res;
    };
  }

  // gate: P(the answer earns points), a logistic on the match signals (fitted on simulated flights)
  var GATE = { b: -4.57, s1: 2.88, margin: 84.4, z: 0.63 };
  function gate(res) {
    var margin = res.s1 - res.s2;
    var t = GATE.b + GATE.s1 * res.s1 + GATE.margin * margin + GATE.z * res.z;
    return 1 / (1 + Math.exp(-t));
  }
  function points(err) {
    var k = err / SIGMA;
    return k <= 1 ? 10 : k <= 2 ? 6 : k <= 4 ? 3 : k <= 8 ? 0 : -20;
  }

  var api = { Engine: Engine, gate: gate, points: points, GATE: GATE, N: N, CELL: CELL, QW: QW, QH: QH, PRIOR_R: PRIOR_R, SIGMA: SIGMA, mulberry: mulberry, K: K };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.GEO = api;

  // ---------- the page ----------
  var cv = document.getElementById("geo-map");
  if (!cv) return;
  var qcv = document.getElementById("geo-frame"), cap = document.getElementById("geo-read");
  var $ = function (id) { return document.getElementById(id); };
  var engine = new Engine(), M = engine.map;
  var state = { mode: "s", tod: 0, x: 350, y: 172, seed: 1 }, res = null, t0 = 0, raf = 0;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var PRESETS = { village: [350, 172], fields: [150, 380], desert: [450, 320], lake: [118, 130] };

  // the map once, at its own resolution
  var base = document.createElement("canvas");   // the map drawn at the canvas's pixel size, redrawn on resize
  var heatC = document.createElement("canvas"); heatC.width = heatC.height = N / 2;
  var css = getComputedStyle(document.documentElement);
  function col(name) { return css.getPropertyValue(name).trim(); }
  // outside the prior, the map fades towards the page colour
  function veil() {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(col("--bg"));
    return m ? "rgba(" + parseInt(m[1], 16) + "," + parseInt(m[2], 16) + "," + parseInt(m[3], 16) + ",0.3)" : "rgba(246,245,241,0.3)";
  }

  function paintHeat() {
    var m = N / 2, img = new ImageData(m, m), d = img.data, h = res.heat;
    for (var i = 0; i < m * m; i++) {
      var v = h[i];
      if (v !== v) continue;
      var z = (v - res.heatMean) / res.heatSd, a = Math.max(0, Math.min(1, (z - 0.6) / 3));
      d[i * 4] = 255; d[i * 4 + 1] = 90; d[i * 4 + 2] = 31; d[i * 4 + 3] = Math.round(Math.pow(a, 1.5) * 200);
    }
    heatC.getContext("2d").putImageData(img, 0, 0);
  }

  function paintFrame() {
    var c = qcv.getContext("2d"), img = new ImageData(QW, QH), d = img.data;
    for (var i = 0; i < QW * QH; i++) { var v = res.img[i] * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    var t = document.createElement("canvas"); t.width = QW; t.height = QH; t.getContext("2d").putImageData(img, 0, 0);
    qcv.width = QW * 4; qcv.height = QH * 4;
    c.imageSmoothingEnabled = false; c.drawImage(t, 0, 0, qcv.width, qcv.height);
  }

  // marker size: full on a desktop map, smaller on a phone
  function dprScale() { return (window.devicePixelRatio || 1) * Math.max(0.6, Math.min(1, cv.clientWidth / 680)); }
  function footprint(c, s, x, y, ang) {
    c.save(); c.translate(x * s, y * s); c.rotate(ang || 0);
    c.strokeRect(-QW / 2 * s, -QH / 2 * s, QW * s, QH * s); c.restore();
  }

  function draw() {
    var dpr = window.devicePixelRatio || 1, size = cv.clientWidth;
    if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
    var u = dprScale(), c = cv.getContext("2d"), s = cv.width / N, k = reduce ? 1 : Math.min(1, (performance.now() - t0) / 1100);
    var acc = col("--accent");
    c.imageSmoothingEnabled = true;
    if (base.width !== cv.width) { base.width = base.height = cv.width; paintMap(base.getContext("2d"), M, cv.width); }
    c.drawImage(base, 0, 0);
    if (!res) return;
    var px = res.prior[0] * s, py = res.prior[1] * s, pr = PRIOR_R * s;

    // dim what the search may not look at
    c.save(); c.fillStyle = veil(); c.beginPath(); c.rect(0, 0, cv.width, cv.height);
    c.arc(px, py, pr, 0, 6.2832, true); c.fill(); c.restore();

    // heat, fading in
    var hk = Math.max(0, Math.min(1, (k - 0.12) / 0.45));
    if (hk > 0) { c.globalAlpha = hk; c.drawImage(heatC, 0, 0, cv.width, cv.height); c.globalAlpha = 1; }

    c.lineWidth = Math.max(1, 1.2 * dpr);
    c.setLineDash([5 * dpr, 4 * dpr]); c.strokeStyle = "rgba(22,22,26,0.55)";
    c.beginPath(); c.arc(px, py, pr, 0, 6.2832); c.stroke(); c.setLineDash([]);

    // where the drone really was
    c.strokeStyle = "rgba(22,22,26,0.9)"; c.setLineDash([3 * dpr, 3 * dpr]);
    footprint(c, s, res.truth[0], res.truth[1], res.head); c.setLineDash([]);
    c.fillStyle = "#16161a"; c.beginPath(); c.arc(res.truth[0] * s, res.truth[1] * s, 3.2 * u, 0, 6.2832); c.fill();
    c.strokeStyle = "#fff"; c.lineWidth = 1.2 * dpr; c.stroke();

    // candidates
    if (k > 0.6) {
      c.font = Math.round(10 * u) + "px " + col("--mono");
      res.peaks.slice(0, 5).forEach(function (p, i) {
        var x = p.x * s, y = p.y * s;
        c.beginPath(); c.arc(x, y, 7 * u, 0, 6.2832);
        c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 3.2 * u; c.stroke();
        c.strokeStyle = "#16161a"; c.lineWidth = 1.3 * u; c.stroke();
        c.lineWidth = 3 * dpr; c.strokeStyle = "rgba(255,255,255,0.9)"; c.strokeText(String(i + 1), x + 9 * u, y - 6 * u);
        c.fillStyle = "#16161a"; c.fillText(String(i + 1), x + 9 * u, y - 6 * u);
      });
    }
    // the answer
    if (k >= 1 && res.answered) {
      var ax = res.answer[0] * s, ay = res.answer[1] * s, r = 10 * u;
      c.strokeStyle = acc || "#ff5a1f"; c.lineWidth = 2.2 * dpr;
      c.beginPath(); c.moveTo(ax - r, ay); c.lineTo(ax + r, ay); c.moveTo(ax, ay - r); c.lineTo(ax, ay + r); c.stroke();
      footprint(c, s, res.answer[0], res.answer[1], 0);
    }
    if (k < 1) raf = requestAnimationFrame(draw);
    else if (!res.shown) { res.shown = true; show(); }
  }

  function pct(p) { return p > 0.99 ? "99%+" : p < 0.01 ? "<1%" : Math.round(p * 100) + "%"; }
  function show() {
    var p = res.p, E = res.E, pts = points(res.err);
    $("geo-dec").textContent = res.answered ? "answer" : "no match";
    $("geo-dec").className = res.answered ? "on" : "";
    $("geo-err").textContent = Math.round(res.err) + " m";
    $("geo-pts").textContent = res.answered ? (pts > 0 ? "+" : pts < 0 ? "−" : "") + Math.abs(pts) : "0";
    $("geo-s1").textContent = res.s1.toFixed(2);
    $("geo-s2").textContent = res.s2 > -1 ? res.s2.toFixed(2) : "–";
    $("geo-p").textContent = pct(p);
    $("geo-e").textContent = (E >= 0 ? "+" : "−") + Math.abs(E).toFixed(1);
    var where = M.cls[(res.truth[1] | 0) * N + (res.truth[0] | 0)];
    var raw = state.mode === "r", night = state.tod === 1, msg;
    var gap = "the best place beat the runner-up by " + (res.s1 - res.s2).toFixed(2);
    if (res.answered && pts > 0) {
      msg = "Answered " + Math.round(res.err) + " m from the true spot: " + (pts > 0 ? "+" : "") + pts + ". " + cap1(gap) + ", so the gate put the chance of being right at " + pct(p) + ".";
    } else if (res.answered) {
      msg = "Answered, and wrong: " + Math.round(res.err) + " m off, −20. " + (raw && night
        ? "At night water and crops are warmer than sand, so brightness no longer lines up with the daytime map, and the matcher is sure of the wrong place. The gate was fitted for the structure matcher, so it cannot tell."
        : "Two places looked alike and the gate was fooled. It happens, rarely, which is why a wrong answer costs twice what a right one earns.");
    } else if (pts > 0) {
      msg = "No match, though the best guess was " + Math.round(res.err) + " m off. Only " + gap + ", too thin to risk −20 for +10: a right answer given up.";
    } else {
      msg = "No match. The best guess was " + Math.round(res.err) + " m off, so answering would have cost −20. " +
        (raw ? (night ? "At night water and crops are warmer than the sand, so the thermal frame no longer looks like the daytime map."
          : "Brightness is a poor guide in thermal: roofs and asphalt glow hot while they look pale or dark from above.") + " Edge direction copes with both."
        : where === K.WATER ? "Open water has no edges to match." : where === K.SAND ? "Open sand looks much the same everywhere, so several places scored almost alike." : "Several places scored almost alike.");
    }
    cap.textContent = msg; cap.classList.remove("in"); void cap.offsetWidth; cap.classList.add("in");
  }
  function cap1(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function run() {
    res = engine.run(state.x, state.y, { tod: state.tod, mode: state.mode, seed: state.seed });
    res.p = gate(res); res.E = res.p * 10 - (1 - res.p) * 20; res.answered = res.E > 0;
    paintHeat(); paintFrame();
    cancelAnimationFrame(raf); t0 = performance.now(); draw();
    // a hidden tab gets no animation frames: finish the drawing anyway
    var mine = res; setTimeout(function () { if (res === mine && !res.shown) { t0 = -1e9; draw(); } }, 1400);
  }

  cv.addEventListener("click", function (e) {
    var b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * N, y = (e.clientY - b.top) / b.height * N;
    state.x = Math.max(QW / 2 + 3, Math.min(N - QW / 2 - 3, x));
    state.y = Math.max(QH / 2 + 3, Math.min(N - QH / 2 - 3, y));
    state.seed++; setPreset(null); run();
  });
  function setPreset(name) {
    document.querySelectorAll("#geo-presets button").forEach(function (b) { b.classList.toggle("on", b.dataset.p === name); });
  }
  document.querySelectorAll("#geo-presets button").forEach(function (b) {
    b.addEventListener("click", function () {
      var p = PRESETS[b.dataset.p]; state.x = p[0]; state.y = p[1]; state.seed = 1; setPreset(b.dataset.p); run();
    });
  });
  document.querySelectorAll(".geo .seg").forEach(function (g) {
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      g.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
      state[g.dataset.k] = g.dataset.k === "tod" ? +b.dataset.v : b.dataset.v;
      run();
    });
  });
  var rt = 0;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { t0 = 0; draw(); }, 120); });
  setPreset("village"); run();
})();
