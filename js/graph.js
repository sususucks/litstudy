/* A small force-directed SVG graph with drag, selection and neighbour highlighting.
   Layout is computed up front (deterministic seed), so the first frame is already settled. */
(function () {
  "use strict";
  const LS = window.LitScope;
  const h = LS.h;

  LS.ForceGraph = function (opts) {
    const W = opts.width || 820, H = opts.height || 560;
    const nodes = opts.nodes.map((n, i) => Object.assign({}, n, {
      x: n.x != null ? n.x : W / 2 + Math.cos((i / opts.nodes.length) * Math.PI * 2) * W * 0.32,
      y: n.y != null ? n.y : H / 2 + Math.sin((i / opts.nodes.length) * Math.PI * 2) * H * 0.32,
      vx: 0, vy: 0, r: n.r || 14,
    }));
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const links = opts.links.filter((l) => byId[l.source] && byId[l.target]).map((l) => Object.assign({}, l, { s: byId[l.source], t: byId[l.target] }));
    const neighbours = {};
    for (const l of links) { (neighbours[l.source] = neighbours[l.source] || new Set()).add(l.target); (neighbours[l.target] = neighbours[l.target] || new Set()).add(l.source); }

    const P = Object.assign({ charge: 2600, linkDist: 120, linkK: 0.04, center: 0.012, collide: 10 }, opts.physics || {});
    function tick(alpha) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy || 0.01;
          const d = Math.sqrt(d2);
          let f = (P.charge * alpha) / d2;
          const minD = a.r + b.r + P.collide;
          if (d < minD) f += ((minD - d) / d) * 0.5;
          dx /= d; dy /= d;
          a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
        }
      }
      for (const l of links) {
        let dx = l.t.x - l.s.x, dy = l.t.y - l.s.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const target = l.distance || P.linkDist;
        const f = (d - target) * P.linkK * alpha * (l.strength || 1);
        dx /= d; dy /= d;
        l.s.vx += dx * f; l.s.vy += dy * f; l.t.vx -= dx * f; l.t.vy -= dy * f;
      }
      for (const n of nodes) {
        if (n.fixed || n.pinned) { n.vx = n.vy = 0; continue; }
        const cx = n.cx != null ? n.cx : W / 2, cy = n.cy != null ? n.cy : H / 2;
        n.vx += (cx - n.x) * P.center * alpha * (n.gravity || 1); n.vy += (cy - n.y) * P.center * alpha * (n.gravity || 1);
        n.vx *= 0.6; n.vy *= 0.6;
        n.x += n.vx; n.y += n.vy;
        n.x = Math.max(n.r + 40, Math.min(W - n.r - 40, n.x));
        n.y = Math.max(n.r + 16, Math.min(H - n.r - 26, n.y));
      }
    }
    for (let i = 0; i < 420; i++) tick(1 - i / 480);
    // Stretch the settled layout to fill the frame, leaving room for labels.
    (function fit() {
      if (nodes.length < 2) return;
      const padX = 70, padTop = 46, padBottom = 44;
      const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const sx = Math.min(2.6, (W - 2 * padX) / ((x1 - x0) || 1)), sy = Math.min(2.6, (H - padTop - padBottom) / ((y1 - y0) || 1));
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      for (const n of nodes) { n.x = W / 2 + (n.x - cx) * sx; n.y = padTop + (H - padTop - padBottom) / 2 + (n.y - cy) * sy; }
    })();

    /* ---------- Render ---------- */
    const svg = h("svg", { class: "graph", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.label || "Network graph" });
    const gLinks = h("g"), gNodes = h("g");
    svg.append(gLinks, gNodes);
    const linkEls = links.map((l) => {
      const el = h("line", { class: "link" + (l.dashed ? " dashed" : ""), stroke: l.color || "var(--rule-strong)" }, h("title", null, l.title || ""));
      gLinks.appendChild(el); return el;
    });
    const nodeEls = nodes.map((n) => {
      const g = h("g", { class: "node " + (n.cls || ""), tabindex: "0", role: "button", "aria-label": n.label },
        h("circle", { r: n.r, fill: n.color || "var(--accent)" }),
        h("text", { y: n.r + 14, "text-anchor": "middle" }, n.label));
      g.addEventListener("click", (e) => { if (!g._dragged) select(n.id, true); });
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(n.id, true); } });
      g.addEventListener("pointerenter", () => hover(n.id));
      g.addEventListener("pointerleave", () => hover(null));
      drag(g, n);
      gNodes.appendChild(g); return g;
    });
    function draw() {
      links.forEach((l, i) => { const e = linkEls[i]; e.setAttribute("x1", l.s.x); e.setAttribute("y1", l.s.y); e.setAttribute("x2", l.t.x); e.setAttribute("y2", l.t.y); });
      nodes.forEach((n, i) => nodeEls[i].setAttribute("transform", `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`));
    }
    draw();

    let selected = opts.selected || null, hovered = null;
    function paint() {
      const focus = hovered || selected;
      const nb = focus ? neighbours[focus] || new Set() : null;
      nodes.forEach((n, i) => {
        const el = nodeEls[i];
        el.classList.toggle("sel", n.id === selected);
        el.classList.toggle("dim", !!focus && n.id !== focus && !nb.has(n.id));
      });
      links.forEach((l, i) => linkEls[i].classList.toggle("dim", !!focus && l.source !== focus && l.target !== focus));
    }
    function hover(id) { hovered = id; paint(); }
    function select(id, fromUser) { selected = id; paint(); if (fromUser && opts.onSelect) opts.onSelect(id); }
    paint();

    /* ---------- Drag (re-runs a short simulation so neighbours follow) ---------- */
    let raf = null, heat = 0;
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    function warm() { heat = 0.35; if (!raf) raf = requestAnimationFrame(loop); }
    function loop() { tick(heat); draw(); heat *= 0.94; raf = heat > 0.01 ? requestAnimationFrame(loop) : null; }
    function toLocal(evt) { const pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
    function drag(g, n) {
      let start = null;
      g.addEventListener("pointerdown", (e) => { start = { x: e.clientX, y: e.clientY }; g._dragged = false; g.setPointerCapture(e.pointerId); });
      g.addEventListener("pointermove", (e) => {
        if (!start) return;
        if (!g._dragged && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
        g._dragged = true; n.fixed = true;
        const p = toLocal(e); n.x = Math.max(20, Math.min(W - 20, p.x)); n.y = Math.max(20, Math.min(H - 20, p.y));
        if (reduce) draw(); else warm();
      });
      const end = (e) => { if (!start) return; start = null; n.fixed = false; setTimeout(() => (g._dragged = false), 0); };
      g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
    }

    return { el: svg, select: (id) => select(id, false), destroy() { if (raf) cancelAnimationFrame(raf); } };
  };
})();
