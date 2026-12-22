/* ==========================================================================
   wayfinding.js — staying oriented on an infinite canvas (guide 4.2)
   HUD (zoom + Overview; the cursor shows the position), adaptive minimap, edge pointers,
   and the plain list view panel.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD, C = TD.canvas;
  var POINTER_DELAY = 4000;   // ms with no cluster in view before pointers appear
  var MAX_POINTERS = 3;

  TD.wayfinding = {
    init: function () {
      buildHud();
      /* a page without sections (the endless Projects field) needs no small map or pointers */
      if (!C.clusters().length) { C.onChange(updateHud); return; }
      buildMinimap();
      buildPointers();
      C.onChange(function () { updateHud(); updateMinimap(); wakeMinimap(); updatePointers(); });
      wakeMinimap();
      setInterval(updatePointers, 250);
      window.addEventListener('resize', function () { updateMinimap(); updatePointers(); });
    }
  };

  var ARROW = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8H14M9 3L14 8L9 13"/></svg>';

  /* ---------- HUD (top left, hidden on phones by CSS) ---------- */

  var hudZ, lastHud = '';

  function buildHud() {
    var hud = document.createElement('div');
    hud.className = 'hud ui-panel t-label';
    hud.innerHTML =
      '<div class="hud__readout" aria-hidden="true"></div>' +
      '<button type="button" class="btn btn--outline">Overview</button>';
    hudZ = hud.querySelector('.hud__readout');
    hud.querySelector('button').addEventListener('click', C.overview);
    document.body.appendChild(hud);
  }

  function updateHud() {
    var s = Math.round(C.camera().zoom * 100) + '%';
    if (s === lastHud) return;
    lastHud = s;
    hudZ.textContent = s;
  }

  /* ---------- Adaptive minimap (bottom right, desktop only) ---------- */
  /* Its scale always fits all the content AND the visitor's view, so if you
     wander far away, the map zooms out and your rectangle shrinks. */

  var map, mapView, mapBoxes = [], mapScale = 1, mapOrigin = { x: 0, y: 0 };

  function buildMinimap() {
    map = document.createElement('div');
    map.className = 'minimap ui-panel';
    map.setAttribute('aria-hidden', 'true'); // the Overview button and list view cover keyboard users
    C.clusters().forEach(function (c) {
      var b = document.createElement('div');
      b.className = 'minimap__box';
      map.appendChild(b);
      mapBoxes.push(b);
    });
    mapView = document.createElement('div');
    mapView.className = 'minimap__view';
    map.appendChild(mapView);
    map.addEventListener('click', function (e) {
      var r = map.getBoundingClientRect();
      var wx = (e.clientX - r.left) / mapScale + mapOrigin.x;
      var wy = (e.clientY - r.top) / mapScale + mapOrigin.y;
      C.glideTo(wx, wy);
    });
    document.body.appendChild(map);
  }

  /* While the canvas moves the map shows; once it rests, the map fades away
     if it would cover a section or a picture. */
  var quiet = 0;
  function wakeMinimap() {
    map.classList.remove('is-away');
    clearTimeout(quiet);
    quiet = setTimeout(function () {
      var r = map.getBoundingClientRect();
      if (map.matches(':hover')) { wakeMinimap(); return; }
      var hit = Array.prototype.some.call(document.querySelectorAll('.cluster .card, .ptile'), function (e) {
        var c = e.getBoundingClientRect();
        return c.right > r.left && c.left < r.right && c.bottom > r.top && c.top < r.bottom;
      });
      map.classList.toggle('is-away', hit);
    }, 1200);
  }

  function updateMinimap() {
    var W = map.clientWidth, H = map.clientHeight;
    if (!W || !H) return; // hidden on this screen size
    var pad = TD.tokenNum('--s-2');
    var b = C.bounds(), v = C.viewRect();
    var minX = Math.min(b.minX, v.minX), maxX = Math.max(b.maxX, v.maxX);
    var minY = Math.min(b.minY, v.minY), maxY = Math.max(b.maxY, v.maxY);
    var bw = maxX - minX, bh = maxY - minY;
    mapScale = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
    /* centre the drawing inside the map */
    mapOrigin.x = minX - (W / mapScale - bw) / 2;
    mapOrigin.y = minY - (H / mapScale - bh) / 2;

    function place(el, x0, y0, x1, y1, minSize) {
      var w = Math.max(minSize, (x1 - x0) * mapScale), h = Math.max(minSize, (y1 - y0) * mapScale);
      el.style.transform = 'translate(' + ((x0 - mapOrigin.x) * mapScale) + 'px,' + ((y0 - mapOrigin.y) * mapScale) + 'px)';
      el.style.width = w + 'px';
      el.style.height = h + 'px';
    }
    C.clusters().forEach(function (c, i) {
      place(mapBoxes[i], c.x - c.w / 2, c.y - c.h / 2, c.x + c.w / 2, c.y + c.h / 2, 3);
    });
    place(mapView, v.minX, v.minY, v.maxX, v.maxY, 4);
  }

  /* ---------- Edge pointers ---------- */

  var pointers = [], lastSeen = performance.now(), showing = false;

  function buildPointers() {
    for (var i = 0; i < MAX_POINTERS; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pointer t-label';
      b.hidden = true;
      b.innerHTML = ARROW + '<span></span>';
      b.addEventListener('click', function () { C.jumpTo(this.dataset.target); });
      document.body.appendChild(b);
      pointers.push(b);
    }
  }

  function updatePointers() {
    var list = C.clusters();
    var inView = list.some(C.isVisible);
    var now = performance.now();
    if (inView) {
      lastSeen = now;
      if (showing) { pointers.forEach(function (p) { p.hidden = true; }); showing = false; }
      return;
    }
    if (now - lastSeen < POINTER_DELAY) return;
    showing = true;

    var cam = C.camera(), view = C.view();
    var nearest = list.map(function (c) {
      return { c: c, d: Math.hypot(c.x - cam.x, c.y - cam.y) };
    }).sort(function (a, b) { return a.d - b.d; }).slice(0, MAX_POINTERS);

    /* keep pointers off the HUD and list link at the top */
    var m = TD.tokenNum('--s-4');
    var L = m, R = view.w - m;
    var T = m + TD.tokenNum('--touch') + TD.tokenNum('--s-4'), B = view.h - m;
    var cx = view.w / 2, cy = view.h / 2;
    var placed = [];

    pointers.forEach(function (p, i) {
      var n = nearest[i];
      if (!n) { p.hidden = true; return; }
      var c = n.c;
      p.dataset.target = c.id;
      var label = c.code || c.name;
      var span = p.querySelector('span');
      if (span.textContent !== label) span.textContent = label;
      p.setAttribute('aria-label', 'Go to ' + c.name);
      p.hidden = false;

      var s = C.worldToScreen(c.x, c.y);
      var dx = s.x - cx, dy = s.y - cy;
      var angle = Math.atan2(dy, dx);
      p.querySelector('svg').style.transform = 'rotate(' + angle + 'rad)';

      /* where the line from the screen centre to the cluster meets the edge */
      var t = Math.min(
        dx > 0 ? (R - cx) / dx : dx < 0 ? (L - cx) / dx : Infinity,
        dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : Infinity
      );
      var px = cx + dx * t, py = cy + dy * t;
      var w = p.offsetWidth, h = p.offsetHeight;
      var left = TD.clamp(px - w / 2, L, R - w);
      var top = TD.clamp(py - h / 2, T, B - h);
      var onSide = Math.abs(px - L) < 1 || Math.abs(px - R) < 1;

      /* nudge along the edge so pointers never sit on top of each other */
      var gap = TD.tokenNum('--s-2');
      for (var tries = 0; tries < MAX_POINTERS; tries++) {
        var hit = placed.some(function (q) {
          return left < q.l + q.w + gap && left + w + gap > q.l && top < q.t + q.h + gap && top + h + gap > q.t;
        });
        if (!hit) break;
        if (onSide) top = TD.clamp(top + h + gap, T, B - h);
        else left = TD.clamp(left + w + gap, L, R - w);
      }
      placed.push({ l: left, t: top, w: w, h: h });
      p.style.left = left + 'px';
      p.style.top = top + 'px';
    });
  }

  /* ---------- List view panel (works without the hub) ---------- */

  var panel, opener;

  TD.listView = {
    init: function () {
      panel = document.getElementById('list-view');
      if (!panel) return;
      document.querySelectorAll('a[href="#list-view"]').forEach(function (a) {
        a.addEventListener('click', function (e) { e.preventDefault(); TD.listView.open(a); });
      });
      panel.querySelector('[data-close]').addEventListener('click', function (e) { e.preventDefault(); TD.listView.close(); });
      panel.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); TD.listView.close(); }
      });
      panel.querySelectorAll('a[href^="#"]').forEach(function (a) {
        a.addEventListener('click', function (e) {
          var id = a.getAttribute('href').slice(1);
          if (C.getCluster(id)) {
            e.preventDefault();
            TD.listView.close(false);
            C.jumpTo(id);
            var target = document.getElementById(id);
            var focusable = target && target.querySelector('h2, h1');
            if (focusable) { focusable.setAttribute('tabindex', '-1'); focusable.focus({ preventScroll: true }); }
          }
        });
      });
    },
    open: function (from) {
      opener = from || document.activeElement;
      panel.classList.remove('visually-hidden');
      document.body.classList.add('list-open');
      var h = panel.querySelector('h2');
      h.setAttribute('tabindex', '-1');
      h.focus();
    },
    close: function (returnFocus) {
      panel.classList.add('visually-hidden');
      document.body.classList.remove('list-open');
      if (returnFocus !== false && opener && opener.focus) opener.focus();
    }
  };
})();
