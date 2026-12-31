// Renders a world page (Autonomy, Perception, ...) from assets/data.js.
(() => {
  const SITE = window.SITE;
  const id = document.body.dataset.world;
  const worlds = SITE.worlds;
  const i = worlds.findIndex((w) => w.id === id);
  const w = worlds[i];
  const next = worlds[(i + 1) % worlds.length];
  const pad = (n) => String(n).padStart(2, "0");
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  document.title = `${w.name} · ${SITE.name}`;

  const links = (p) => {
    const out = [];
    if (p.demo) out.push(`<a href="${esc(p.demo)}">Live demo ↗</a>`);
    if (p.repo && p.status === "public") out.push(`<a href="${esc(p.repo)}">Code ↗</a>`);
    if (p.status === "private") out.push(`<span class="mono">Code private</span>`);
    if (p.page) out.unshift(`<a class="read" href="${esc(p.page)}">Read the story →</a>`);
    else out.push(`<span class="mono">Page soon</span>`);
    return out.join("");
  };

  document.querySelector("main").innerHTML = `
    <div class="eyebrow mono"><a href="../">← All gates</a><span>${pad(i + 1)} / ${pad(worlds.length)}</span></div>
    <h1>${esc(w.name)}</h1>
    <p class="lede">${esc(w.blurb)}</p>
    <svg class="flight" viewBox="0 0 880 70" preserveAspectRatio="none" aria-hidden="true">
      <path class="ghost" d="M0,50 C120,50 160,15 300,22 S520,62 640,40 S800,12 880,20"/>
      <path id="fl" d="M0,50 C120,50 160,15 300,22 S520,62 640,40 S800,12 880,20"/>
    </svg>
    <ul class="projects">
      ${w.projects.map((p, k) => `
        <li class="project" style="animation-delay:${0.15 + k * 0.08}s">
          <div class="n mono">${pad(k + 1)}</div>
          <div>
            <h3>${p.page ? `<a href="${esc(p.page)}">${esc(p.title)}</a>` : esc(p.title)}</h3>
            <p>${esc(p.text)}</p>
            ${p.highlight ? `<p class="highlight">${esc(p.highlight)}</p>` : ""}
            <div class="tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join("")}</div>
          </div>
          <div class="side"><span class="mono">${esc(p.meta || "")}</span>${links(p)}</div>
        </li>`).join("")}
    </ul>
    <a class="next" href="../${next.id}/"><span class="mono">Next gate</span><strong>${esc(next.name)} →</strong></a>
  `;

  // Draw the flight line in as the page arrives.
  const fl = document.getElementById("fl");
  const len = fl.getTotalLength();
  fl.style.strokeDasharray = len;
  fl.style.strokeDashoffset = len;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    fl.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 1400, delay: 200, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" });
  } else {
    fl.style.strokeDashoffset = 0;
  }
})();
