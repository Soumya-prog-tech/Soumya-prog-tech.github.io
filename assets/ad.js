/* AetherDrive's key chain, run for real with the browser's WebCrypto:
   password -> PBKDF2 -> key that wraps a random master key;
   master key + file salt -> PBKDF2 -> file key -> AES-GCM on the file and on every chunk.
   Redaction and chunking are simple stand-ins for Presidio and the Markdown splitter.
   Nothing here leaves the browser. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  if (!$("ad-doc")) return;
  var enc = new TextEncoder(), dec = new TextDecoder(), subtle = window.crypto && window.crypto.subtle;
  var ITER = 100000, state = null, busy = 0;

  function rand(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function b64(u) { var s = ""; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function hex(u, n) { var s = ""; for (var i = 0; i < Math.min(u.length, n || u.length); i++) s += ("0" + u[i].toString(16)).slice(-2); return s; }
  function short(s, n) { return s.length > n ? s.slice(0, n) + "…" : s; }
  function esc(s) { return s.replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }

  function pbkdf2(secret, salt) {
    return subtle.importKey("raw", secret, { name: "PBKDF2" }, false, ["deriveBits"]).then(function (k) {
      return subtle.deriveBits({ name: "PBKDF2", salt: salt, iterations: ITER, hash: "SHA-256" }, k, 256);
    }).then(function (b) { return new Uint8Array(b); });
  }
  function aesKey(raw) { return subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]); }
  function seal(key, data) {
    var iv = rand(12);
    return subtle.encrypt({ name: "AES-GCM", iv: iv }, key, data).then(function (c) { return { ct: new Uint8Array(c), iv: iv }; });
  }
  function open(key, ct, iv) { return subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ct).then(function (p) { return new Uint8Array(p); }); }

  // ---------- stand-ins ----------
  var STOP = "Site|Pump|Item|Units|Cost|Decisions|Order|Hold|Review|Met|Kanpur|June|April|March|Friday|The|Call|Visit|Notes";
  var NAME = new RegExp("\\b(?!(?:" + STOP + ")\\b)([A-Z][a-z]+) (?!(?:" + STOP + ")\\b)([A-Z][a-z]+)\\b", "g");
  function redact(text) {
    var found = { PERSON: 0, EMAIL_ADDRESS: 0, PHONE_NUMBER: 0 };
    var out = text.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, function () { found.EMAIL_ADDRESS++; return "<EMAIL_ADDRESS>"; });
    out = out.replace(/\+?\d{1,3}[\s-]?\d{5}[\s-]?\d{5}\b/g, function () { found.PHONE_NUMBER++; return "<PHONE_NUMBER>"; });
    var names = {};
    out = out.replace(NAME, function (m, a) { names[a] = 1; found.PERSON++; return "<PERSON>"; });
    Object.keys(names).forEach(function (first) {
      out = out.replace(new RegExp("\\b" + first + "\\b", "g"), function () { found.PERSON++; return "<PERSON>"; });
    });
    return { text: out, found: found };
  }
  // greedy splitter: prefer headings, then blank lines, then lines, then spaces; 600 characters, 100 overlapping
  function split(text, size, overlap) {
    var seps = ["\n## ", "\n\n", "\n", " "], pieces = [text];
    seps.forEach(function (sep) {
      var next = [];
      pieces.forEach(function (p) {
        if (p.length <= size) { next.push(p); return; }
        var parts = p.split(sep);
        parts.forEach(function (q, i) { next.push(i ? sep + q : q); });
      });
      pieces = next;
    });
    var chunks = [], cur = "";
    pieces.forEach(function (p) {
      if ((cur + p).length > size && cur) {
        chunks.push(cur.trim());
        var tail = cur.slice(Math.max(0, cur.length - overlap)), cut = tail.search(/\s/);
        cur = (cut >= 0 ? tail.slice(cut) : "") + p;
      } else cur += p;
    });
    if (cur.trim()) chunks.push(cur.trim());
    return chunks;
  }

  // ---------- the run ----------
  function run() {
    var my = ++busy, pw = $("ad-pw").value, doc = $("ad-doc").value;
    if (!subtle) { $("ad-read").textContent = "This browser has no WebCrypto here (it needs a secure https page)."; return; }
    var s = { pw: pw }, t0 = performance.now();
    s.master = rand(32); s.salt = rand(16); s.fileSalt = rand(16);
    return pbkdf2(enc.encode(pw), s.salt).then(function (pk) {
      s.tPw = performance.now() - t0;
      return aesKey(pk);
    }).then(function (pwKey) {
      return seal(pwKey, s.master);
    }).then(function (w) {
      s.wrapped = w; var t1 = performance.now();
      return pbkdf2(s.master, s.fileSalt).then(function (fk) { s.tFile = performance.now() - t1; s.fileRaw = fk; return aesKey(fk); });
    }).then(function (fileKey) {
      s.fileKey = fileKey;
      var red = redact(doc); s.red = red; s.chunks = split(red.text, 600, 100);
      return Promise.all([seal(fileKey, enc.encode(doc))].concat(s.chunks.map(function (c) { return seal(fileKey, enc.encode(c)); })));
    }).then(function (sealed) {
      if (my !== busy) return;
      s.blob = sealed[0]; s.points = sealed.slice(1); s.docBytes = enc.encode(doc).length;
      state = s; render(); say("ok");
    });
  }

  function render() {
    var s = state;
    $("ad-master").textContent = hex(s.master, 12) + "…";
    $("ad-filekey").textContent = hex(s.fileRaw, 12) + "…";
    $("ad-chunks").innerHTML = s.chunks.map(function (c, i) {
      return '<li><span class="mono">chunk ' + (i + 1) + " · " + c.length + " chars</span><p>" +
        esc(c).replace(/&lt;(PERSON|EMAIL_ADDRESS|PHONE_NUMBER)&gt;/g, '<mark>&lt;$1&gt;</mark>') + "</p></li>";
    }).join("");
    $("ad-user").innerHTML = row("encrypted_master_key", short(b64(s.wrapped.ct), 34)) + row("master_key_salt", b64(s.salt)) + row("master_key_iv", b64(s.wrapped.iv));
    $("ad-blob").innerHTML = row("file bytes", s.blob.ct.length + " bytes of ciphertext (" + s.docBytes + " in, +16 tag)") + row("first bytes", hex(s.blob.ct, 14) + "…") + row("file_salt", b64(s.fileSalt));
    $("ad-points").innerHTML = s.points.map(function (p, i) {
      return '<li>' + row("id", "uuid5(file, " + i + ")") + row("text_content", short(b64(p.ct), 30)) + row("nonce", b64(p.iv)) +
        row("file_id, user_id, filename", "in the clear") + row("vector", "384 numbers, not encrypted") + "</li>";
    }).join("");
    var f = s.red.found;
    $("ad-t").textContent = Math.round(s.tPw + s.tFile) + " ms";
    $("ad-n").textContent = s.chunks.length;
    $("ad-pii").textContent = f.PERSON + f.EMAIL_ADDRESS + f.PHONE_NUMBER;
    $("ad-b").textContent = (s.blob.ct.length + s.points.reduce(function (a, p) { return a + p.ct.length; }, 0)).toLocaleString();
  }
  function row(k, v) { return '<div class="kv"><span class="mono">' + k + "</span><code>" + esc(v) + "</code></div>"; }

  function status(on, word) { var e = $("ad-status"); e.textContent = word; e.className = on ? "on" : ""; }
  function say(kind, extra) {
    var s = state, msg;
    if (kind === "ok") {
      status(true, "stored");
      msg = "Stored. Two rounds of PBKDF2 at " + ITER.toLocaleString() + " iterations took " + Math.round(s.tPw + s.tFile) + " ms in your browser. Without your password, column 3 gives away only what search needs in the clear: IDs, the file name and the vectors.";
    } else if (kind === "right") {
      status(true, "unlocked");
      msg = "Right password: the master key unwrapped, the file key was derived again from it and the file’s salt, and chunk 1 decrypted back to: “" + short(extra, 90) + "”";
    } else if (kind === "wrong") {
      status(false, "locked");
      msg = "Wrong password: the key it derives is different, so AES-GCM refuses to unwrap the master key (" + extra + "). There is no partial answer to learn from.";
    } else {
      status(false, "rejected");
      msg = "One bit flipped in a stored chunk, and decryption fails (" + extra + "). AES-GCM’s 16-byte tag means a database can’t quietly edit what it stores.";
    }
    var c = $("ad-read"); c.textContent = msg; c.classList.remove("in"); void c.offsetWidth; c.classList.add("in");
  }

  function login(pw) {
    var s = state;
    return pbkdf2(enc.encode(pw), s.salt).then(aesKey).then(function (k) { return open(k, s.wrapped.ct, s.wrapped.iv); })
      .then(function (master) { return pbkdf2(master, s.fileSalt); }).then(aesKey)
      .then(function (fk) { return open(fk, s.points[0].ct, s.points[0].iv); });
  }

  $("ad-right").addEventListener("click", function () {
    if (!state) return;
    login(state.pw).then(function (p) { say("right", dec.decode(p)); }, function (e) { say("wrong", e.name); });
  });
  $("ad-wrong").addEventListener("click", function () {
    if (!state) return;
    var bad = state.pw ? state.pw.slice(0, -1) + (state.pw.slice(-1) === "y" ? "z" : "y") : "x";
    login(bad).then(function () { say("right", "?"); }, function (e) { say("wrong", e.name); });
  });
  $("ad-flip").addEventListener("click", function () {
    if (!state) return;
    var p = state.points[0], ct = p.ct.slice(); ct[3] ^= 1;
    open(state.fileKey, ct, p.iv).then(function () { say("right", "?"); }, function (e) { say("flip", e.name); });
  });
  var tm = 0;
  function later() { clearTimeout(tm); status(false, "…"); tm = setTimeout(run, 450); }
  $("ad-pw").addEventListener("input", later);
  $("ad-doc").addEventListener("input", later);
  run();
})();
