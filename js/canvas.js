/* ==========================================================================
   canvas.js — the infinite canvas (guide 4.1, 4.3)
   Camera = { x, y, zoom }: x and y are the world point at the centre of the
   screen. There are NO limits on x or y anywhere: the world never ends.
   Only zoom has a range: up to 180%, and down to the zoom that shows everything.
   Nothing changes shape while zooming: text and pictures simply get smaller or
   larger together, like a map (Teja, 22.12.2026).
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD;
  var C = (TD.canvas = {});

  /* Behaviour constants from guide 4.1 */
  var FRICTION = 0.92;          // inertia: speed kept per frame
  var STOP_SPEED = 0.05;        // px per frame: inertia stops below this
  var FRAME = 1000 / 60;        // one frame at 60 fps, in ms
  var MAX_FLING = 4000 / 1000 * FRAME; // 4,000 px/s, as px per frame
  var GLIDE = 0.11;             // glide covers 11% of the remaining way per frame
  var ZOOM_EASE = 0.16;         // wheel / trackpad / key zoom: 16% of the remaining change per frame (R2)
  var PINCH_CARRY = 160;        // ms: after a pinch, the zoom runs on for about this long and settles
  var PINCH_STRETCH = 0.2;      // past the smallest / largest zoom, a pinch stretches this softly, then springs back
  var REST = 180;               // ms without movement before the text is redrawn sharp
  var KEY_STEP = 80;            // arrow keys
  var KEY_STEP_BIG = 400;       // arrow keys with Shift
  var DRAG_THRESHOLD = 6;       // px before a press counts as a drag, not a tap
  var REBASE_AT = 100000;       // px from the current base before re-basing (guide 4.3)

  var viewport, world, ground;
  var cam = { x: 0, y: 0, zoom: 1 };
  var base = { x: 0, y: 0 };    // re-base offset; world positions are drawn relative to it
  var vw = 0, vh = 0;
  var zoomMin, zoomMax, zoomRead, gridMinor, gridMajor, chunk;
  var clusters = [];
  var bounds = null;
  var changeFns = [], rebaseFns = [];

  var frameId = 0, lastTime = 0, dirty = false;
  var velocity = { x: 0, y: 0 }, coasting = false;
  var glide = null;             // { x, y, zoom } — zoom null means "leave zoom alone"
  var zoomEase = null;          // { target, sx, sy } — smooth zoom around a screen point
  var gridOn = true;
  var marks = [], restTimer = 0, layoutW = 0;

  /* ---------- setup ---------- */

  C.init = function () {
    viewport = document.querySelector('[data-canvas]');
    if (!viewport) return false;
    world = viewport.querySelector('.world');
    ground = viewport.querySelector('.ground');

    zoomMax = TD.tokenNum('--zoom-max');
    zoomRead = TD.tokenNum('--zoom-read');
    marks = [].slice.call(viewport.querySelectorAll('.ambient'));
    gridMinor = TD.tokenNum('--grid-minor');
    gridMajor = TD.tokenNum('--grid-major');
    chunk = TD.tokenNum('--chunk');

    measureViewport();
    readClusters();

    var w = window.innerWidth;
    cam.zoom = w < 600 ? TD.tokenNum(viewport.dataset.zoomSmall || '--zoom-start-phone')
             : w < 1024 ? TD.tokenNum(viewport.dataset.zoomSmall || '--zoom-start-tablet')
             : TD.tokenNum(viewport.dataset.zoom || '--zoom-start'); // a page may name its own opening zoom token

    bindPointer();
    bindWheel();
    bindKeys();
    bindLinks();

    window.addEventListener('resize', function () {
      measureViewport();
      if (vw !== layoutW) relayout(); else setZoomMin(); // phones change only the height when the address bar hides
      requestFrame();
    });
    world.addEventListener('toggle', noteHeight, true);
    /* The viewport hides overflow, but focusing a card can still scroll it. Undo that. */
    viewport.addEventListener('scroll', function () { viewport.scrollLeft = 0; viewport.scrollTop = 0; });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { relayout(); requestFrame(); });
    }

    /* Every visit and every reload starts at Home: the logo in the centre
       (Teja, 16.12.2026). A leftover #section in the address is cleared. */
    if (location.hash && history.replaceState) history.replaceState(null, '', location.pathname + location.search);

    requestFrame();
    requestAnimationFrame(function () { document.documentElement.classList.add('is-placed'); });   // after the first drawing: now it may be seen (css/canvas.css)
    return true;
  };

  function measureViewport() {
    vw = viewport.clientWidth;
    vh = viewport.clientHeight;
  }

  /* measure and place everything again, and redraw the lines between sections */
  function relayout() {
    readClusters();
    for (var i = 0; i < rebaseFns.length; i++) rebaseFns[i](base);
  }

  /* "Read more" opens downwards: the section keeps its top edge and only its height is noted */
  function noteHeight(e) {
    var el = e.target.closest && e.target.closest('[data-cluster]'), c = el && C.getCluster(el.id);
    if (!c || c.h === el.offsetHeight) return;
    c.y += (el.offsetHeight - c.h) / 2;
    c.h = el.offsetHeight;
    computeBounds();
    setZoomMin();
    requestFrame();
  }

  /* The smallest zoom always shows the whole canvas, on any screen */
  function setZoomMin() {
    zoomMin = 0;
    zoomMin = Math.min(TD.tokenNum(viewport.dataset.zoomMin || '--zoom-min'), fitZoom(
      Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX)),
      Math.max(Math.abs(bounds.minY), Math.abs(bounds.maxY))));
  }

  /* Clusters are written in the HTML as [data-cluster] with data-x / data-y
     (the cluster's centre in world px) and data-w (its width).
     Phones and tablets (under 1024 px) stack things in one narrow column, so they
     may have their own numbers: data-mw / data-tw = width on a phone / a tablet,
     data-mx = centre, data-mt = TOP edge (the height depends on the text). */
  function readClusters() {
    layoutW = vw;
    var compact = window.innerWidth < 1024, phone = window.innerWidth < 600;
    var els = viewport.querySelectorAll('[data-cluster]');
    clusters = [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var d = el.dataset, w = parseFloat((phone ? d.mw : compact ? d.tw : null) || d.w);
      el.style.width = w + 'px';
      if (!el.getClientRects().length) continue; // hidden (e.g. still a placeholder): not on the canvas
      clusters.push({
        id: el.id,
        el: el,
        x: parseFloat(compact && d.mx != null ? d.mx : d.x),
        y: compact && d.mt != null ? parseFloat(d.mt) + el.offsetHeight / 2 : parseFloat(d.y),
        w: w,
        h: el.offsetHeight,
        code: el.dataset.code || '',
        name: el.dataset.name || el.id
      });
    }
    computeBounds();
    setZoomMin();
    placeClusters();
  }

  function computeBounds() {
    if (!clusters.length) { bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 }; return; }
    bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    clusters.forEach(function (c) {
      bounds.minX = Math.min(bounds.minX, c.x - c.w / 2);
      bounds.maxX = Math.max(bounds.maxX, c.x + c.w / 2);
      bounds.minY = Math.min(bounds.minY, c.y - c.h / 2);
      bounds.maxY = Math.max(bounds.maxY, c.y + c.h / 2);
    });
  }

  function placeClusters() {
    clusters.forEach(function (c) {
      c.el.style.left = (c.x - c.w / 2 - base.x) + 'px';
      c.el.style.top = (c.y - c.h / 2 - base.y) + 'px';
    });
    /* Decorations, if a page has any: [data-place] with data-x / data-y
       as their centre. They sit on the canvas but are not content. */
    /* On phones and tablets, decorations with data-mx / data-my use those
       (closer) positions instead, so they are on screen at the smaller zoom. */
    var compact = window.innerWidth < 1024;
    viewport.querySelectorAll('[data-place]').forEach(function (el) {
      if (el.dataset.w) el.style.width = el.dataset.w + 'px';
      if (el.dataset.h) el.style.height = el.dataset.h + 'px';
      var x = parseFloat(compact && el.dataset.mx != null ? el.dataset.mx : el.dataset.x);
      var y = parseFloat(compact && el.dataset.my != null ? el.dataset.my : el.dataset.y);
      el.style.left = (x - el.offsetWidth / 2 - base.x) + 'px';
      el.style.top = (y - el.offsetHeight / 2 - base.y) + 'px';
    });
  }

  /* ---------- drawing ---------- */

  function requestFrame() {
    dirty = true;
    if (!frameId) frameId = requestAnimationFrame(tick);
  }

  function tick(time) {
    frameId = 0;
    var dt = lastTime ? Math.min(64, time - lastTime) : FRAME;
    lastTime = time;
    var f = dt / FRAME;
    var moving = false;

    if (coasting) {
      cam.x -= (velocity.x / cam.zoom) * f;
      cam.y -= (velocity.y / cam.zoom) * f;
      var keep = Math.pow(FRICTION, f);
      velocity.x *= keep;
      velocity.y *= keep;
      if (Math.hypot(velocity.x, velocity.y) < STOP_SPEED) coasting = false;
      else moving = true;
      dirty = true;
    }

    if (zoomEase) {
      /* even ratio steps: ease the logarithm of the zoom */
      var kz = 1 - Math.pow(1 - ZOOM_EASE, f);
      var lc = Math.log(cam.zoom), lt = Math.log(zoomEase.target);
      var ln = lc + (lt - lc) * kz;
      if (Math.abs(lt - ln) < 0.0005) ln = lt;
      applyZoom(Math.exp(ln), zoomEase.sx, zoomEase.sy);
      if (ln === lt) zoomEase = null; else moving = true;
      dirty = true;
    }

    if (glide) {
      var k = 1 - Math.pow(1 - GLIDE, f);
      cam.x += (glide.x - cam.x) * k;
      cam.y += (glide.y - cam.y) * k;
      var zoomDone = true;
      if (glide.zoom != null) {
        var lz = Math.log(cam.zoom), tz = Math.log(glide.zoom);
        cam.zoom = Math.exp(lz + (tz - lz) * k);
        zoomDone = Math.abs(tz - Math.log(cam.zoom)) < 0.001;
      }
      var left = Math.hypot(glide.x - cam.x, glide.y - cam.y) * cam.zoom;
      if (left < 0.5 && zoomDone) {
        cam.x = glide.x; cam.y = glide.y;
        if (glide.zoom != null) cam.zoom = glide.zoom;
        glide = null;
      } else {
        moving = true;
      }
      dirty = true;
    }

    checkRebase();

    if (dirty) { render(); dirty = false; }

    if (moving) frameId = requestAnimationFrame(tick);
    else lastTime = 0;
  }

  function mod(a, m) { return ((a % m) + m) % m; }

  function render() {
    var z = cam.zoom;
    var tx = vw / 2 - (cam.x - base.x) * z;
    var ty = vh / 2 - (cam.y - base.y) * z;
    world.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + z + ')';
    /* only the lines and marks need to know the zoom (telling every card would make phones stutter) */
    for (var m = 0; m < marks.length; m++) marks[m].style.setProperty('--zoom', z);
    /* while moving, the canvas slides as one picture; at rest it is redrawn sharp */
    if (!restTimer) world.classList.add('is-moving');
    clearTimeout(restTimer);
    restTimer = setTimeout(function () { restTimer = 0; world.classList.remove('is-moving'); }, REST);

    /* The ground: only its pattern position and size change, so it is
       equally cheap 10 px or 10 million px from the origin. */
    var ox = vw / 2 - mod(cam.x, gridMajor) * z;
    var oy = vh / 2 - mod(cam.y, gridMajor) * z;
    var gMinor = gridMinor * z;
    var s = ground.style;
    s.setProperty('--g-minor', gMinor + 'px');
    s.setProperty('--g-minor-x', (ox - gMinor / 2) + 'px');
    s.setProperty('--g-minor-y', (oy - gMinor / 2) + 'px');


    for (var i = 0; i < changeFns.length; i++) changeFns[i](cam);
  }

  /* Precision guard (guide 4.3): far from the base, shift everything back. */
  function checkRebase() {
    if (Math.abs(cam.x - base.x) < REBASE_AT && Math.abs(cam.y - base.y) < REBASE_AT) return;
    base.x = Math.round(cam.x / chunk) * chunk;
    base.y = Math.round(cam.y / chunk) * chunk;
    placeClusters();
    for (var i = 0; i < rebaseFns.length; i++) rebaseFns[i](base);
    dirty = true;
  }

  /* ---------- moving the camera ---------- */

  function stopMotion() { coasting = false; glide = null; zoomEase = null; }

  function panScreen(dx, dy) {
    cam.x -= dx / cam.zoom;
    cam.y -= dy / cam.zoom;
    requestFrame();
  }

  /* Set a new zoom while keeping the world point under (sx, sy) still */
  function applyZoom(nz, sx, sy) {
    var wx = cam.x + (sx - vw / 2) / cam.zoom;
    var wy = cam.y + (sy - vh / 2) / cam.zoom;
    cam.x = wx - (sx - vw / 2) / nz;
    cam.y = wy - (sy - vh / 2) / nz;
    cam.zoom = nz;
  }

  /* Instant zoom, used when the visitor prefers no motion */
  function zoomAt(factor, sx, sy) {
    applyZoom(TD.clamp(cam.zoom * factor, zoomMin, zoomMax), sx, sy);
    requestFrame();
  }

  /* Finger pinch: follows the fingers exactly, but stretches softly past the limits */
  function stretch(z) {
    if (z < zoomMin) return zoomMin * Math.pow(z / zoomMin, PINCH_STRETCH);
    if (z > zoomMax) return zoomMax * Math.pow(z / zoomMax, PINCH_STRETCH);
    return z;
  }
  /* Letting go: the zoom carries on a little in the same direction and settles */
  function releasePinch(p, now) {
    var last = p.log[p.log.length - 1], first = p.log[0], speed = 0;
    if (now - last.t < 60 && last.t > first.t) speed = TD.clamp((last.z - first.z) / (last.t - first.t), -0.006, 0.006);
    var calm = TD.reducedMotion();
    var target = TD.clamp(cam.zoom * Math.exp(calm ? 0 : speed * PINCH_CARRY), zoomMin, zoomMax);
    if (calm) applyZoom(target, p.x, p.y);
    else if (target !== cam.zoom) zoomEase = { target: target, sx: p.x, sy: p.y };
    requestFrame();
  }

  /* Eased zoom: wheel, trackpad and keys. Quick steps add to the same target,
     so several wheel clicks blend into one continuous zoom. */
  function smoothZoom(factor, sx, sy) {
    if (TD.reducedMotion()) { zoomAt(factor, sx, sy); return; }
    coasting = false;
    glide = null;
    var from = zoomEase ? zoomEase.target : cam.zoom;
    zoomEase = { target: TD.clamp(from * factor, zoomMin, zoomMax), sx: sx, sy: sy };
    requestFrame();
  }

  /* Arrow keys: glide softly to a stop; repeated presses add up */
  function glideBy(dx, dy) {
    if (TD.reducedMotion()) { panScreen(dx, dy); return; }
    coasting = false;
    var bx = glide ? glide.x : cam.x, by = glide ? glide.y : cam.y;
    glide = { x: bx - dx / cam.zoom, y: by - dy / cam.zoom, zoom: glide ? glide.zoom : null };
    requestFrame();
  }

  C.glideTo = function (x, y, zoom) {
    zoom = TD.clamp(zoom == null ? cam.zoom : zoom, zoomMin, zoomMax);
    coasting = false;
    zoomEase = null;
    if (TD.reducedMotion()) {
      glide = null;
      cam.x = x; cam.y = y; cam.zoom = zoom;
    } else {
      glide = { x: x, y: y, zoom: zoom };
    }
    requestFrame();
  };

  /* space left around a section on screen: slim on phones, so text is as large as possible */
  function edgePad() { return TD.tokenNum(vw < 600 ? '--s-3' : '--s-8'); }

  function fitZoom(halfW, halfH) {
    var pad = edgePad();
    var zx = (vw / 2 - pad) / Math.max(1, halfW);
    var zy = (vh / 2 - pad) / Math.max(1, halfH);
    return TD.clamp(Math.min(zx, zy, 1), zoomMin, zoomMax);
  }

  /* Overview and the 0 key: glide to the origin and fit all content around it */
  C.overview = function () {
    if (!clusters.length) { C.glideTo(cam.x, cam.y, zoomMin); return; } // an endless field has no centre: simply step back
    var hw = Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX));
    var hh = Math.max(Math.abs(bounds.minY), Math.abs(bounds.maxY));
    C.glideTo(0, 0, fitZoom(hw, hh));
  };

  /* Fit all: centre on the content itself */
  C.fitAll = function () {
    C.glideTo((bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2,
      fitZoom((bounds.maxX - bounds.minX) / 2, (bounds.maxY - bounds.minY) / 2));
  };

  C.zoomIn = function () { C.glideTo(cam.x, cam.y, cam.zoom * 1.25); };
  C.zoomOut = function () { C.glideTo(cam.x, cam.y, cam.zoom / 1.25); };

  C.jumpTo = function (id) {
    var c = C.getCluster(id);
    if (!c) return false;
    var whole = fitZoom(c.w / 2, c.h / 2);
    var pad = edgePad(), wide = TD.clamp((vw - 2 * pad) / c.w, 0, 1);
    /* on a phone a section fills the width of the screen, unless all of it fits at nearly that size */
    if (whole >= (vw < 600 ? wide * 0.8 : zoomRead)) { C.glideTo(c.x, c.y, whole); return true; }
    /* A tall section would only fit at a tiny, unreadable zoom. Instead go to
       its top at a readable size; the rest is below, a drag away. */
    var padTop = TD.tokenNum('--s-8') + TD.tokenNum('--s-3'); // clear of the buttons at the top
    var z = vw < 600 ? Math.max(wide, Math.min(1, zoomRead)) : Math.max(wide, zoomRead);
    var x = (c.w * z > vw - 2 * pad) ? c.x - c.w / 2 + (vw / 2 - pad) / z : c.x; // too wide: start at its left edge
    var y = c.y - c.h / 2 + (vh / 2 - padTop) / z;
    C.glideTo(x, y, z);
    return true;
  };

  C.toggleGrid = function () {
    gridOn = !gridOn;
    viewport.querySelectorAll('.ground, .ambient').forEach(function (el) {
      el.classList.toggle('is-grid-off', !gridOn);
    });
  };

  /* ---------- information for other files ---------- */

  C.camera = function () { return { x: cam.x, y: cam.y, zoom: cam.zoom }; };
  C.base = function () { return { x: base.x, y: base.y }; };
  C.view = function () { return { w: vw, h: vh }; };
  C.clusters = function () { return clusters; };
  C.bounds = function () { return bounds; };
  C.getCluster = function (id) {
    for (var i = 0; i < clusters.length; i++) if (clusters[i].id === id) return clusters[i];
    return null;
  };
  C.viewRect = function () {
    var hw = vw / 2 / cam.zoom, hh = vh / 2 / cam.zoom;
    return { minX: cam.x - hw, maxX: cam.x + hw, minY: cam.y - hh, maxY: cam.y + hh };
  };
  C.worldToScreen = function (x, y) {
    return { x: vw / 2 + (x - cam.x) * cam.zoom, y: vh / 2 + (y - cam.y) * cam.zoom };
  };
  C.onChange = function (fn) { changeFns.push(fn); };
  C.onRebase = function (fn) { rebaseFns.push(fn); };
  C.isVisible = function (c) {
    var v = C.viewRect();
    return c.x + c.w / 2 > v.minX && c.x - c.w / 2 < v.maxX &&
           c.y + c.h / 2 > v.minY && c.y - c.h / 2 < v.maxY;
  };

  /* ---------- input: drag, fling, pinch ---------- */

  function bindPointer() {
    var pointers = new Map();
    var drag = null, pinch = null, suppressClick = false;

    function pinchState() {
      var p = Array.from(pointers.values());
      return {
        dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y),
        x: (p[0].x + p[1].x) / 2,
        y: (p[0].y + p[1].y) / 2
      };
    }

    viewport.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      /* With a mouse, typing or selecting text in a form field must not drag the canvas.
         Fingers may start anywhere, also on the form: on a phone it fills the whole
         screen, so ignoring it left Contact stuck (Teja, 22.12.2026). A tap still
         opens the field. */
      if (e.pointerType === 'mouse' && e.target.closest && e.target.closest('input, textarea, select, label')) return;
      stopMotion();
      /* a first finger always starts afresh, so a finger the phone lost track of cannot jam the canvas */
      if (e.isPrimary) { pointers.clear(); drag = null; pinch = null; viewport.classList.remove('is-dragging'); }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY,
                 moved: false, samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] };
      } else if (pointers.size === 2) {
        pinch = pinchState();
        pinch.raw = cam.zoom;
        pinch.log = [{ t: e.timeStamp, z: Math.log(pinch.raw) }];
        if (drag) drag.moved = true;
        pointers.forEach(function (_, id) { try { viewport.setPointerCapture(id); } catch (err) { /* ignore */ } });
      }
    });

    viewport.addEventListener('pointermove', function (e) {
      var p = pointers.get(e.pointerId);
      if (!p) return;
      if (e.pointerType === 'mouse' && !e.buttons) { end(e); return; }   // the button was let go where the page could not see it: never stick to the mouse
      p.x = e.clientX; p.y = e.clientY;

      if (pinch && pointers.size >= 2) {
        var now = pinchState();
        now.raw = pinch.raw * (pinch.dist > 0 && now.dist > 0 ? now.dist / pinch.dist : 1);
        now.log = pinch.log;
        now.log.push({ t: e.timeStamp, z: Math.log(now.raw) });
        while (now.log.length > 2 && e.timeStamp - now.log[0].t > 100) now.log.shift();
        panScreen(now.x - pinch.x, now.y - pinch.y);
        applyZoom(stretch(now.raw), now.x, now.y);
        pinch = now;
        return;
      }

      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > DRAG_THRESHOLD) {
        drag.moved = true;
        try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        viewport.classList.add('is-dragging');
      }
      if (drag.moved) {
        panScreen(e.clientX - drag.lx, e.clientY - drag.ly);
        drag.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
        while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
      }
      drag.lx = e.clientX; drag.ly = e.clientY;
    });

    function end(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pinch && pointers.size >= 2) { // a third finger left: carry on from the two that remain
        var rest = pinchState();
        rest.raw = pinch.raw; rest.log = pinch.log;
        pinch = rest;
        return;
      }

      if (pinch && pointers.size < 2) {
        releasePinch(pinch, e.timeStamp);
        pinch = null;
        if (pointers.size === 1) {
          /* one finger left after a pinch: keep panning with it, no fling */
          var id = pointers.keys().next().value, q = pointers.get(id);
          drag = { id: id, sx: q.x, sy: q.y, lx: q.x, ly: q.y, moved: true, samples: [] };
          return;
        }
      }
      if (pointers.size > 0 || !drag) return;

      if (drag.moved) {
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 0);
        if (e.type === 'pointerup' && !TD.reducedMotion()) fling(drag.samples, e.timeStamp);
      }
      drag = null;
      viewport.classList.remove('is-dragging');
    }
    viewport.addEventListener('pointerup', end);
    viewport.addEventListener('pointercancel', end);

    /* A drag must never count as a click on a card link */
    viewport.addEventListener('click', function (e) {
      if (suppressClick) { e.preventDefault(); e.stopPropagation(); suppressClick = false; }
    }, true);
  }

  function fling(samples, upTime) {
    if (samples.length < 2) return;
    var last = samples[samples.length - 1], first = samples[0];
    if (upTime - last.t > 60) return; // the finger stopped before letting go
    var dt = last.t - first.t;
    if (dt <= 0) return;
    var vx = (last.x - first.x) / dt * FRAME;
    var vy = (last.y - first.y) / dt * FRAME;
    var speed = Math.hypot(vx, vy);
    if (speed > MAX_FLING) { vx *= MAX_FLING / speed; vy *= MAX_FLING / speed; }
    if (speed < STOP_SPEED) return;
    velocity.x = vx; velocity.y = vy;
    coasting = true;
    requestFrame();
  }

  /* ---------- input: wheel and trackpad ---------- */

  /* A real mouse wheel zooms; a trackpad two-finger scroll pans; pinch
     (sent by browsers as Ctrl + wheel) zooms. Browsers do not say directly
     which device sent the event, so this is a best guess. */
  function isMouseWheel(e) {
    if (e.deltaMode !== 0) return true;
    if (e.deltaX !== 0) return false;
    var w = e.wheelDeltaY;
    return typeof w === 'number' && w !== 0 && w % 120 === 0;
  }

  function bindWheel() {
    viewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      var dx = e.deltaX, dy = e.deltaY;
      if (e.deltaMode === 1) { dx *= 33; dy *= 33; }
      else if (e.deltaMode === 2) { dx *= vw; dy *= vh; }
      if (e.ctrlKey || e.metaKey) smoothZoom(Math.exp(-dy * 0.01), e.clientX, e.clientY);
      else if (isMouseWheel(e)) smoothZoom(Math.exp(-dy * 0.0015), e.clientX, e.clientY);
      else { stopMotion(); panScreen(-dx, -dy); }
    }, { passive: false });
  }

  /* ---------- input: keyboard ---------- */

  function bindKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.body.classList.contains('hub-open') || document.body.classList.contains('list-open')) return;
      var t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
      var step = e.shiftKey ? KEY_STEP_BIG : KEY_STEP;
      switch (e.key) {
        case 'ArrowLeft': glideBy(step, 0); break;
        case 'ArrowRight': glideBy(-step, 0); break;
        case 'ArrowUp': glideBy(0, step); break;
        case 'ArrowDown': glideBy(0, -step); break;
        case '+': case '=': smoothZoom(1.2, vw / 2, vh / 2); break;
        case '-': case '_': smoothZoom(1 / 1.2, vw / 2, vh / 2); break;
        case '0': C.overview(); break;
        default: return;
      }
      e.preventDefault();
    });

    /* Tab moves through cards: bring the focused card into view */
    world.addEventListener('focusin', function (e) {
      var t = e.target;
      /* a form field: bring that field itself into view, at a readable size (at least 100%) */
      if (t.matches && t.matches('input, textarea, select')) {
        var r = t.getBoundingClientRect(), pad = TD.tokenNum('--s-8');
        var off = r.top < pad || r.bottom > vh - pad || r.left < 0 || r.right > vw;
        if (off || cam.zoom < 1) {
          var wx = cam.x + (r.left + r.width / 2 - vw / 2) / cam.zoom;
          var wy = cam.y + (r.top + r.height / 2 - vh / 2) / cam.zoom;
          C.glideTo(wx, wy, Math.max(cam.zoom, 1));
        }
        return;
      }
      var el = t.closest && t.closest('[data-cluster]');
      var c = el && C.getCluster(el.id);
      if (c && !fullyVisible(c)) C.jumpTo(c.id);
    });
  }

  function fullyVisible(c) {
    var v = C.viewRect();
    return c.x - c.w / 2 >= v.minX && c.x + c.w / 2 <= v.maxX &&
           c.y - c.h / 2 >= v.minY && c.y + c.h / 2 <= v.maxY;
  }

  /* Links inside the canvas that point to a cluster (#id) glide there */
  /* Any link to a section on this canvas (#its-id) glides there, also from
     outside the canvas. Links that handle themselves
     (the list view) have already stopped the default and are left alone. */
  function bindLinks() {
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href').slice(1);
      if (C.getCluster(id)) {
        e.preventDefault();
        C.jumpTo(id);
      }
    });
  }
})();
