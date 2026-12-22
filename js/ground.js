/* ==========================================================================
   ground.js — ambient marks (guide 4.1, 4.3)
   The dot grid itself is pure CSS (see canvas.js render()).
   Here we add sparse decorative marks on the empty ground beyond the
   content. Each 1,600 px chunk gets its marks from a fixed seed, so the
   same marks appear in the same place on every visit.
   Decorative only: the layer is aria-hidden.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD, C = TD.canvas;
  var SEED = 0x7d2026;        // fixed seed: change it and every mark moves
  var MAX_NODES = 60;         // never more than about 60 ambient nodes alive
  var CLEAR = 200;            // keep marks this far from the content

  /* How the dots respond to zoom (guide 4.1, R2). Dot size = zoom ^ DOT_GROWTH,
     so at 25% a dot is about 62% size and at 180% about 23% bigger.
     Strength fades from 100% at 100% zoom down to DOT_FADE_MIN at 25%. */
  var DOT_GROWTH = 0.35;
  var DOT_FADE_MIN = 0.45;

  var layer, chunk, groundEl, dotSize, zoomMin, lastZoom = null;
  var active = new Map();     // chunk key -> list of DOM nodes
  var pool = [];
  var created = 0;
  var lastRange = '';

  TD.ground = {
    init: function () {
      layer = document.querySelector('.ambient');
      groundEl = document.querySelector('.ground');
      chunk = TD.tokenNum('--chunk');
      dotSize = TD.tokenNum('--dot-size');
      zoomMin = TD.tokenNum('--zoom-min');
      C.onChange(function (cam) { updateDots(cam.zoom); update(); });
      C.onRebase(function () { clearAll(); });
    }
  };

  /* ---------- dots: same 4 x 4 per square always; only size and strength change ---------- */

  function updateDots(z) {
    if (z === lastZoom) return;
    lastZoom = z;
    var r = dotSize * Math.pow(z, DOT_GROWTH);
    var t = z >= 1 ? 0 : TD.clamp(Math.log(z) / Math.log(zoomMin), 0, 1);
    var a = 1 - (1 - DOT_FADE_MIN) * t;
    groundEl.style.setProperty('--g-dot-r', r.toFixed(3) + 'px');
    groundEl.style.setProperty('--g-dot-a', a.toFixed(3));
  }

  /* ---------- seeded random numbers ---------- */

  function hash(x, y) {
    var h = SEED ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function random(seed) {
    var a = seed;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- which marks live in a chunk ---------- */

  function marksFor(cx, cy) {
    var b = C.bounds();
    var x0 = cx * chunk, y0 = cy * chunk;
    if (x0 + chunk > b.minX - CLEAR && x0 < b.maxX + CLEAR &&
        y0 + chunk > b.minY - CLEAR && y0 < b.maxY + CLEAR) return []; // inside the content field

    var r = random(hash(cx, cy));
    var v = r();
    var count = v < 0.3 ? 0 : v < 0.85 ? 1 : 2;
    var marks = [];
    for (var i = 0; i < count; i++) {
      var p = r();
      var x = x0 + Math.floor(r() * 8) * 200, y = y0 + Math.floor(r() * 8) * 200;
      if (p < 0.75) marks.push({ x: x, y: y }); // small crosses only: no coordinate texts, no dashed lines (Teja, 22.12.2026)
      r(); r(); // keeps every cross where it was
    }
    return marks;
  }

  /* ---------- DOM nodes ---------- */

  var CROSS = '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 0V16M0 8H16" vector-effect="non-scaling-stroke"/></svg>';

  function getNode() {
    if (pool.length) return pool.pop();
    if (created >= MAX_NODES) return null;
    created++;
    return document.createElement('div');
  }

  function fill(node, m) {
    var bs = C.base();
    node.className = 'amb amb--cross';
    node.style.left = (m.x - bs.x) + 'px';
    node.style.top = (m.y - bs.y) + 'px';
    node.innerHTML = CROSS;
  }

  function release(key) {
    var nodes = active.get(key);
    if (!nodes) return;
    nodes.forEach(function (n) { n.remove(); pool.push(n); });
    active.delete(key);
  }

  function clearAll() {
    Array.from(active.keys()).forEach(release);
    lastRange = '';
    update();
  }

  /* ---------- keep marks only near the view ---------- */

  function update() {
    if (!layer) return; // this page has no small crosses
    var v = C.viewRect();
    var cx0 = Math.floor(v.minX / chunk) - 1, cx1 = Math.floor(v.maxX / chunk) + 1;
    var cy0 = Math.floor(v.minY / chunk) - 1, cy1 = Math.floor(v.maxY / chunk) + 1;
    var range = cx0 + ',' + cy0 + ',' + cx1 + ',' + cy1;
    if (range === lastRange) return;
    lastRange = range;

    var cam = C.camera();
    var ccx = Math.floor(cam.x / chunk), ccy = Math.floor(cam.y / chunk);
    var wanted = [];
    for (var cx = cx0; cx <= cx1; cx++) {
      for (var cy = cy0; cy <= cy1; cy++) wanted.push({ cx: cx, cy: cy, d: Math.hypot(cx - ccx, cy - ccy) });
    }
    wanted.sort(function (a, b) { return a.d - b.d; }); // nearest first

    var keep = new Set();
    wanted.forEach(function (w) { keep.add(w.cx + ',' + w.cy); });
    Array.from(active.keys()).forEach(function (k) { if (!keep.has(k)) release(k); });

    for (var i = 0; i < wanted.length; i++) {
      var key = wanted[i].cx + ',' + wanted[i].cy;
      if (active.has(key)) continue;
      var marks = marksFor(wanted[i].cx, wanted[i].cy);
      var nodes = [];
      for (var j = 0; j < marks.length; j++) {
        var n = getNode();
        if (!n) break; // node budget used up; farther chunks stay plain
        fill(n, marks[j]);
        layer.appendChild(n);
        nodes.push(n);
      }
      active.set(key, nodes);
    }
  }
})();
