/* ==========================================================================
   hub.js — the floating logo hub and its ring menu (guide 4.4)
   The menu for each page is read from /data/menus.json.
   NOTHING about menu items is written in this file: only the engine.
   The page says which menu it uses with <body data-page="...">.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD;
  var STORE_KEY = 'td.hub.position';
  var MOVED_KEY = 'td.hub.moved';   // set once the visitor has dragged the hub
  var DRAG_THRESHOLD = 6;
  var MAX_SWEEP = 270;          // degrees: items fan along at most this much of a ring
  var EXTRA_RINGS = 6;          // emergency rings beyond ring 3, only if items still do not fit

  /* The fixed list of named actions a menu item may use (guide 4.4).
     Canvas actions do nothing on pages without a canvas. */
  var ACTIONS = {
    'overview':    function () { canvasDo('overview'); },
    'fit-all':     function () { canvasDo('fitAll'); },
    'zoom-in':     function () { canvasDo('zoomIn'); },
    'zoom-out':    function () { canvasDo('zoomOut'); },
    'toggle-grid': function () { canvasDo('toggleGrid'); },
    'list-view':   function () { if (TD.listView) TD.listView.open(hub); },
    'filter':      function (item) { if (TD.projects) TD.projects.filter(item.filter, item.label); },
    'jump':        function (item) { canvasDo('jumpTo', item.target); }
  };
  function canvasDo(name, arg) {
    if (TD.canvas && TD.canvas.clusters && document.querySelector('[data-canvas]')) TD.canvas[name](arg);
    else console.warn('[hub] action "' + name + '" needs a canvas page');
  }

  var hub, menu, ringsSvg, notice;
  var pageKey, pageMenu = null, loadProblem = null;
  var pos = null;               // centre of the hub on screen
  var isOpen = false;
  var itemEls = [];             // in ring order

  TD.hub = { init: init, stepAside: function () { settle = true; waitForRest(); } };

  /* ---------- setup ---------- */

  function init() {
    pageKey = document.body.dataset.page || '';

    hub = document.createElement('button');
    hub.type = 'button';
    hub.className = 'hub';
    hub.setAttribute('aria-label', 'Menu');
    hub.setAttribute('aria-expanded', 'false');
    hub.setAttribute('aria-controls', 'hub-menu');
    hub.innerHTML = '<img src="/assets/logo/hub-mark.svg" alt="" width="80" height="80" draggable="false">';
    document.body.appendChild(hub);

    menu = document.createElement('div');
    menu.id = 'hub-menu';
    menu.className = 'hub-menu';
    menu.hidden = true;
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', 'Menu for ' + (document.body.dataset.pageName || document.title));
    menu.innerHTML = '<div class="hub-menu__scrim"></div>' +
      '<svg class="hub-menu__rings" aria-hidden="true"></svg>' +
      '<p class="hub-menu__notice ui-panel t-label" hidden></p>';
    ringsSvg = menu.querySelector('svg');
    notice = menu.querySelector('.hub-menu__notice');
    document.body.insertBefore(menu, hub);

    setupHint();
    /* only a place the visitor chose is kept as it was; otherwise the spot is worked out again for this screen size */
    pos = (TD.session.get(MOVED_KEY) && TD.session.get(STORE_KEY)) || spotPosition(TD.session.get(SPOT_KEY) || 0);
    applyPosition();
    if (location.hash || TD.session.get(SPOT_KEY)) TD.hub.stepAside();   // arriving at a section, or from a page where the button had moved: keep off what is here

    bindDrag();
    menu.querySelector('.hub-menu__scrim').addEventListener('click', function () { close(true); });
    menu.addEventListener('keydown', onMenuKey);
    /* Esc closes the menu wherever the keyboard focus is (e.g. after a drag) */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) { e.preventDefault(); close(true); }
    });
    menu.addEventListener('focusout', function (e) {
      var to = e.relatedTarget;
      if (isOpen && to && !menu.contains(to) && to !== hub) close(false);
    });
    window.addEventListener('resize', function () {
      /* until the visitor drags the hub, it keeps its home spot (bottom centre) on any screen size */
      if (!TD.session.get(MOVED_KEY)) pos = spotPosition(TD.session.get(SPOT_KEY) || 0);
      applyPosition();
      TD.hub.stepAside();
      if (isOpen) layout();
    });

    if (TD.canvas && document.querySelector('.canvas')) TD.canvas.onChange(function () { if (settle) waitForRest(); });
    loadMenus();
  }

  function loadMenus() {
    fetch('/data/menus.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        pageMenu = data[pageKey] || null;
        if (!pageMenu) loadProblem = 'No menu is set for this page ("' + pageKey + '") in data/menus.json.';
      })
      .catch(function (err) {
        loadProblem = 'The menu could not load. Open the site through the local server (see README).';
        console.error('[hub] could not load data/menus.json:', err);
      });
  }

  /* ---------- sizes from the tokens, per screen size (guide 7) ---------- */

  function sizes() {
    var w = window.innerWidth;
    var p = w < 600 ? '-phone' : w < 1024 ? '-tablet' : '';
    return {
      hub: hub.offsetWidth,
      rings: [TD.tokenNum('--ring' + p + '-1'), TD.tokenNum('--ring' + p + '-2'), TD.tokenNum('--ring' + p + '-3')],
      margin: TD.tokenNum('--edge-margin'),
      gaps: [TD.tokenNum('--ring-gap') * 2, TD.tokenNum('--ring-gap'), TD.tokenNum('--ring-gap-tight')]
    };
  }

  function safeBottom() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(probe);
    var v = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
    probe.remove();
    return v;
  }

  /* Starts bottom centre (guide 4.4, phone rule; used on all screens for now) */

  /* ---------- the hub travels after each choice (Teja, 16.12.2026) ----------
     So visitors see that the button is not fixed, after each menu choice it
     glides to the next of a few calm spots around the edge of the screen,
     clear of the List view link. Once the visitor
     has dragged it themselves, it stays where they put it. */
  var SPOT_KEY = 'td.hub.spot';
  var SPOTS = 6;

  function spotPosition(i) {
    var half = hub.offsetWidth / 2;
    var w = window.innerWidth, h = window.innerHeight;
    var side = half + TD.tokenNum('--edge-margin') + TD.tokenNum('--s-5');
    var bottom = h - half - TD.tokenNum('--s-6') - safeBottom();
    var top = half + TD.tokenNum('--edge-margin') + TD.tokenNum('--touch') + TD.tokenNum('--s-5');
    switch (i % SPOTS) {
      case 1: return { x: w - side, y: h / 2 };   // right side
      case 2: return { x: side, y: bottom };      // bottom left
      case 3: return { x: side, y: h / 2 };       // left side
      case 4: return { x: w / 2, y: top };        // top centre
      case 5: return { x: w - side, y: bottom };  // bottom right (free since the small map went)
      default: return { x: w / 2, y: bottom };    // bottom centre (where it starts)
    }
  }

  /* Once the canvas has come to rest after a menu choice, the hub steps aside
     if it covers something to read or press, to the calmest of its spots. */
  var settle = false, settleTimer = 0;

  function covers(p) {
    var half = hub.offsetWidth / 2 + TD.tokenNum('--s-2'), label = hint ? hint.offsetWidth + TD.tokenNum('--s-2') : 0;
    var L = p.x - half, R = p.x + half, T = p.y - half, B = p.y + half, score = 0;
    if (R + label > window.innerWidth) L -= label; else R += label;
    document.querySelectorAll('main a[href], main button, main input:not([type="range"]), main select, main textarea, main iframe, main summary, main p, main li, main h1, main h2, main h3, main dd, main .person__photo').forEach(function (e) {
      var r = e.getBoundingClientRect();
      var cut = e.closest('.words'); if (cut) { cut = cut.getBoundingClientRect(); r = { left: r.left, right: r.right, width: r.width, top: Math.max(r.top, cut.top), bottom: Math.min(r.bottom, cut.bottom) }; if (r.bottom <= r.top) return; } // only the lines that show
      if (!r.width || e.matches('.opening__photo') || r.right < L || r.left > R || r.bottom < T || r.top > B || e.closest('.visually-hidden')) return;
      if (e.closest('.detail, .ptile.is-open')) { score += 100; return; } // never on what the visitor just opened
      /* words and portraits count by how much of them is covered: headings most, portraits least */
      var part = (Math.min(R, r.right) - Math.max(L, r.left)) * (Math.min(B, r.bottom) - Math.max(T, r.top)) / ((R - L) * (B - T));
      score += /^H[1-3]$/.test(e.tagName) ? part * 5 : e.tagName === 'DIV' ? part * 0.5 : /^(P|LI|DD)$/.test(e.tagName) ? part : 10;
    });
    document.querySelectorAll('.rooms, .more-right, .cookies').forEach(function (e) { // never on the room buttons, the cookie notice or the place where Swipe appears after a moment
      var r = e.getBoundingClientRect();
      if (r.width && r.left < R && r.right > L && r.top < B && r.bottom > T) score += 100;
    });
    var a = TD.opening && TD.opening.area();
    if (a && a.left < R && a.right > L && a.top < B && a.bottom > T) score += 10; // the buildings on the Home opening
    return score;
  }

  function stepAside() {
    if (!settle || isOpen || TD.session.get(MOVED_KEY)) return;
    settle = false;
    var now = TD.session.get(SPOT_KEY) || 0, best = now, low = covers(spotPosition(now));
    for (var i = 1; i < SPOTS && low; i++) {
      var s = (now + i) % SPOTS, c = covers(spotPosition(s));
      if (c < low) { low = c; best = s; }
    }
    if (best !== now) glideTo(best);
  }

  function travel() {
    if (TD.session.get(MOVED_KEY)) return;
    glideTo(((TD.session.get(SPOT_KEY) || 0) + 1) % SPOTS);
    settle = true;
    waitForRest();
  }

  function waitForRest() {
    clearTimeout(settleTimer);
    var mine = settleTimer = setTimeout(function () {   // two more frames, so a slow phone has really finished moving
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (mine === settleTimer) stepAside(); }); });
    }, 400);
  }

  function glideTo(next) {
    TD.session.set(SPOT_KEY, next);
    pos = spotPosition(next);
    hub.classList.add('is-traveling');
    if (hint) hint.classList.add('is-traveling');
    applyPosition();
    TD.session.set(STORE_KEY, pos);
    setTimeout(function () {
      hub.classList.remove('is-traveling');
      if (hint) hint.classList.remove('is-traveling');
    }, TD.tokenMs('--t-slow') + 100);
  }

  function applyPosition() {
    var half = hub.offsetWidth / 2, m = TD.tokenNum('--edge-margin');
    pos.x = TD.clamp(pos.x, m + half, window.innerWidth - m - half);
    pos.y = TD.clamp(pos.y, m + half, window.innerHeight - m - half);
    hub.style.transform = 'translate(' + (pos.x - half) + 'px,' + (pos.y - half) + 'px)';
    placeHint();
  }

  /* ---------- the label beside the hub (Teja, 16.12.2026) ----------
     Every page: a small "Menu" label always sits beside the hub, so it reads
     as a button. On Home, until the menu is first opened in the visit, the
     label says "Click to start" ("Tap to start" on touch) and the hub pops. */

  var hint = null;
  var USED_KEY = 'td.hub.used';

  function setupHint() {
    hint = document.createElement('span');
    hint.className = 'hub-hint t-label';
    hint.setAttribute('aria-hidden', 'true'); // the button itself is named "Menu"
    hint.textContent = 'Menu';
    document.body.appendChild(hint);

    var text = document.body.dataset.hubHint;
    if (!text || TD.session.get(USED_KEY)) return;
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    hint.textContent = (touch && document.body.dataset.hubHintTouch) || text;
    hint.classList.add('is-calling');
    hub.classList.add('is-calling');
    hub.setAttribute('aria-describedby', 'hub-hint-text');
    var sr = document.createElement('span');
    sr.id = 'hub-hint-text';
    sr.className = 'visually-hidden';
    sr.textContent = hint.textContent;
    document.body.appendChild(sr);
  }

  /* beside the hub, on whichever side has room */
  function placeHint() {
    if (!hint) return;
    var half = hub.offsetWidth / 2, gap = TD.tokenNum('--s-3'), m = TD.tokenNum('--edge-margin');
    var w = hint.offsetWidth, h = hint.offsetHeight;
    var left = pos.x + half + gap;
    if (left + w > window.innerWidth - m) left = pos.x - half - gap - w;
    hint.style.transform = 'translate(' + Math.max(m, left) + 'px,' + (pos.y - h / 2) + 'px)';
  }

  /* after the first open: no more popping, and the label just says "Menu" */
  function stopHint() {
    if (!hint || !hub.classList.contains('is-calling')) return;
    TD.session.set(USED_KEY, true);
    hub.classList.remove('is-calling');
    hint.classList.remove('is-calling');
    hint.textContent = 'Menu';
    hub.removeAttribute('aria-describedby');
    placeHint();
  }

  /* ---------- drag (a drag is never a tap) ---------- */

  function bindDrag() {
    var d = null, suppress = false;

    hub.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: pos.x, py: pos.y, moved: false };
      try { hub.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    hub.addEventListener('pointermove', function (e) {
      if (!d || e.pointerId !== d.id) return;
      var dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
        d.moved = true;
        hub.classList.add('is-dragging');
        /* An open menu stays open and travels with the hub (Teja, 04.12.2026) */
        if (isOpen) {
          finishAnimations();
          menu.classList.add('is-following');
        }
      }
      if (d.moved) {
        pos = { x: d.px + dx, y: d.py + dy };
        applyPosition();
        if (isOpen) scheduleLayout();
      }
    });
    function end(e) {
      if (!d || e.pointerId !== d.id) return;
      if (d.moved) {
        TD.session.set(STORE_KEY, pos);
        TD.session.set(MOVED_KEY, true);
        suppress = true;
        setTimeout(function () { suppress = false; }, 0);
        if (isOpen) { layout(); menu.classList.remove('is-following'); }
      }
      d = null;
      hub.classList.remove('is-dragging');
    }
    hub.addEventListener('pointerup', end);
    hub.addEventListener('pointercancel', end);

    hub.addEventListener('click', function () {
      if (suppress) { suppress = false; return; }
      if (isOpen) close(true); else open();
    });
  }

  /* While the hub is dragged with the menu open, the rings are laid out
     again around the new position, at most once per frame. */
  var layoutFrame = 0;
  function scheduleLayout() {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(function () {
      layoutFrame = 0;
      if (isOpen) layout();
    });
  }

  /* Jump any running open animation to its end, so items follow the hub at once */
  function finishAnimations() {
    menu.querySelectorAll('.ring-item, circle').forEach(function (el) {
      if (el.getAnimations) el.getAnimations().forEach(function (a) { a.finish(); });
    });
  }

  /* ---------- open / close ---------- */

  function open() {
    stopHint();
    isOpen = true;
    TD.session.set(STORE_KEY, pos);
    document.body.classList.add('hub-open');
    hub.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    buildItems();
    layout();
    animateOpen();
    if (itemEls.length) itemEls[0].focus();
  }

  function close(returnFocus, instant) {
    if (!isOpen) return;
    isOpen = false;
    document.body.classList.remove('hub-open');
    hub.setAttribute('aria-expanded', 'false');
    var finish = function () {
      if (isOpen) return; // reopened meanwhile
      clearFades();
      menu.hidden = true;
      itemEls.forEach(function (el) { el.remove(); });
      itemEls = [];
      ringsSvg.innerHTML = '';
    };
    if (instant || TD.reducedMotion()) finish();
    else { animateClose(); setTimeout(finish, TD.tokenMs('--t-fast')); }
    if (returnFocus) hub.focus();
  }

  /* ---------- items from the data ---------- */

  function isCurrent(href) {
    try {
      var u = new URL(href, location.href);
      return u.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '');
    } catch (e) { return false; }
  }

  function buildItems() {
    itemEls.forEach(function (el) { el.remove(); });
    itemEls = [];

    var msg = loadProblem;
    if (!msg && !pageMenu) msg = 'The menu is still loading.';
    if (!msg && pageMenu && pageMenu.status !== 'DECIDED') {
      msg = 'Placeholder menu · items to be decided by Teja';
    }
    notice.hidden = !msg;
    notice.textContent = msg || '';
    if (!pageMenu) return;

    var rings = (pageMenu.rings || []).slice().sort(function (a, b) { return a.ring - b.ring; });
    rings.forEach(function (ring) {
      (ring.items || []).forEach(function (item) {
        if ((item.label || '').length > 14) console.warn('[hub] label longer than 14 characters:', item.label);
        /* a "jump" to a section that is not on this page (or still hidden) is left out */
        if (item.action === 'jump' && !(TD.canvas && TD.canvas.getCluster && TD.canvas.getCluster(item.target))) return;
        var el;
        if (item.type === 'link') {
          el = document.createElement('a');
          el.href = item.href;
          var along = item.href.charAt(0) === '#';           // a place further along this same page
          if (!along && isCurrent(item.href)) el.setAttribute('aria-current', 'page');
          el.addEventListener('click', function (e) {
            TD.session.set(STORE_KEY, pos);
            if (along && TD.page) { e.preventDefault(); close(true); TD.page.goTo(item.href.slice(1)); return; }
            if (isCurrent(item.href)) { e.preventDefault(); close(true); return; }
            close(false, true);
          });
        } else {
          el = document.createElement('button');
          el.type = 'button';
          el.addEventListener('click', function () {
            var fn = ACTIONS[item.action];
            if (!fn) console.warn('[hub] unknown action:', item.action);
            close(item.action !== 'list-view');
            if (fn) fn(item);
            /* after the menu has folded away, the hub glides to its next spot */
            setTimeout(travel, TD.tokenMs('--t-fast'));
          });
        }
        el.className = 'ring-item';
        el.textContent = item.label;
        el.dataset.ring = ring.ring;
        menu.appendChild(el);
        itemEls.push(el);
      });
    });
  }

  /* ---------- ring layout (guide 4.4 "Ring geometry") ----------
     For each ring, try every starting angle and pack the items along the
     ring, keeping each item fully on screen (12 px margin) and clear of the
     hub and of the other items. Pick the arrangement that fits the most
     items and points most toward the middle of the screen. Items that do
     not fit move out to the next ring. */

  function layout() {
    var S = sizes();
    var vw = window.innerWidth, vh = window.innerHeight;
    var half = S.hub / 2;

    var boxes = itemEls.map(function (el) {
      el.hidden = false; // (the width and height do not depend on the current position)
      return { el: el, w: el.offsetWidth, h: el.offsetHeight, ring: +el.dataset.ring };
    });

    var noticeRect = null;
    if (!notice.hidden) {
      var nr = notice.getBoundingClientRect();
      noticeRect = { l: nr.left, r: nr.right, t: nr.top, b: nr.bottom };
    }

    var groups = [[], [], []];
    boxes.forEach(function (b) { groups[TD.clamp(b.ring, 1, 3) - 1].push(b); });

    var radii = S.rings.slice();
    var step = S.rings[2] - S.rings[1];
    for (var k = 1; k <= EXTRA_RINGS; k++) radii.push(S.rings[2] + k * step);

    var toward = Math.atan2(vh / 2 - pos.y, vw / 2 - pos.x);
    if (Math.hypot(vh / 2 - pos.y, vw / 2 - pos.x) < half) toward = -Math.PI / 2; // centred: fan upward

    function inView(r) {
      return r.l >= S.margin && r.t >= S.margin && r.r <= vw - S.margin && r.b <= vh - S.margin;
    }
    function hits(r, list, gap) {
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        if (r.l < o.r + gap && r.r + gap > o.l && r.t < o.b + gap && r.b + gap > o.t) return true;
      }
      return false;
    }
    function rectAt(b, R, a) {
      var x = pos.x + R * Math.cos(a), y = pos.y + R * Math.sin(a);
      return { x: x, y: y, l: x - b.w / 2, r: x + b.w / 2, t: y - b.h / 2, b: y + b.h / 2 };
    }
    function angleGap(a, b) { return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); }

    function placeRing(items, R, placed, gap) {
      var DEG = Math.PI / 180, best = null;
      for (var s = 0; s < 360; s += 3) {
        var a0 = s * DEG, a = a0, limit = a0 + MAX_SWEEP * DEG, got = [];
        for (var i = 0; i < items.length; i++) {
          var ok = null;
          while (a <= limit) {
            var r = rectAt(items[i], R, a);
            if (inView(r) && !hits(r, placed, gap) && !hits(r, got, gap)) { ok = r; break; }
            if (i === 0) break;   // the first item sits exactly on the start angle
            a += 2 * DEG;
          }
          if (!ok) break;
          ok.a = a;
          got.push(ok);
          a += 2 * DEG;
        }
        if (!got.length) continue;
        var off = angleGap((got[0].a + got[got.length - 1].a) / 2, toward);
        if (!best || got.length > best.got.length || (got.length === best.got.length && off < best.off)) {
          best = { got: got, off: off };
        }
      }
      return best ? best.got : [];
    }

    function attempt(gap) {
      var placed = [{ l: pos.x - half, r: pos.x + half, t: pos.y - half, b: pos.y + half }];
      if (noticeRect) placed.push(noticeRect); // keep items clear of the placeholder note
      var out = new Map(), used = [], queue = [], moved = 0;
      for (var i = 0; i < radii.length; i++) {
        var items = queue.concat(groups[i] || []);
        if (!items.length) continue;
        var got = placeRing(items, radii[i], placed, gap);
        got.forEach(function (r, j) { out.set(items[j], r); placed.push(r); });
        if (got.length) used.push(radii[i]);
        queue = items.slice(got.length);
        moved += queue.length; // items pushed out of the ring they were meant for
      }
      return { out: out, used: used, left: queue, moved: moved };
    }

    /* A ring starts at its own circle and grows in small steps, only until its
       items fit, so the open menu stays compact (Teja, 22.12.2026). */
    var spacing = S.rings[1] - S.rings[0], GROW = 8, maxR = Math.hypot(vw, vh);

    /* Rings stay together (Teja, 16.12.2026): each ring's items are never mixed
       with another ring's. If a ring does not fit at its circle, the WHOLE ring
       moves out to the next bigger circle, and the rings after it move out too.
       Returns null if some ring cannot fit whole at any circle. */
    function attemptTogether(gap) {
      var placed = [{ l: pos.x - half, r: pos.x + half, t: pos.y - half, b: pos.y + half }];
      if (noticeRect) placed.push(noticeRect);
      var out = new Map(), used = [], moved = 0, last = 0;
      for (var i = 0; i < groups.length; i++) {
        var items = groups[i];
        if (!items.length) continue;
        var done = false;
        var from = Math.max(S.rings[i], last ? last + spacing : 0);
        for (var R = from; R <= maxR; R += GROW) {
          var got = placeRing(items, R, placed, gap);
          if (got.length === items.length) {
            got.forEach(function (r, j) { out.set(items[j], r); placed.push(r); });
            used.push(R);
            moved += (R - S.rings[i]) * items.length;
            last = R;
            done = true;
            break;
          }
        }
        if (!done) return null;
      }
      return { out: out, used: used, left: [], moved: moved };
    }

    /* Try roomy spacing, the 12 px minimum and 8 px, keeping rings together;
       prefer the arrangement that moves rings outward the least, and on a tie
       the roomier spacing. Only if no arrangement can keep every ring whole
       (a very cramped corner) do items spill into the next ring. */
    var result = null;
    for (var g = 0; g < S.gaps.length; g++) {
      var t = attemptTogether(S.gaps[g]);
      if (t && (!result || t.moved < result.moved)) result = t;
      if (t && !t.moved) break;
    }
    if (!result) {
      for (var g2 = 0; g2 < S.gaps.length; g2++) {
        var r = attempt(S.gaps[g2]);
        if (!result || r.left.length < result.left.length ||
            (r.left.length === result.left.length && r.moved < result.moved)) result = r;
        if (!r.left.length && !r.moved) break;
      }
    }

    boxes.forEach(function (b) {
      var p = result.out.get(b);
      if (!p) { b.el.hidden = true; return; }
      b.el.style.transform = 'translate(' + p.l + 'px,' + p.t + 'px)';
    });
    if (result.left.length) console.warn('[hub] ' + result.left.length + ' item(s) could not fit on screen and are hidden');

    var ns = 'http://www.w3.org/2000/svg';
    ringsSvg.innerHTML = '';
    result.used.forEach(function (R) {
      var c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', pos.x); c.setAttribute('cy', pos.y); c.setAttribute('r', R);
      ringsSvg.appendChild(c);
    });

    /* keep keyboard order = ring order, skipping hidden items */
    itemEls = boxes.filter(function (b) { return !b.el.hidden; }).map(function (b) { return b.el; })
      .concat(boxes.filter(function (b) { return b.el.hidden; }).map(function (b) { return b.el; }));
  }

  /* ---------- motion: rings inner to outer, items one after another ---------- */

  /* The closing fade keeps the scrim and rings at "invisible" until it is
     cleared. Clear it after every close and before every open, or the next
     open would show the menu with no faded background. */
  function clearFades() {
    [menu.querySelector('.hub-menu__scrim'), ringsSvg].forEach(function (el) {
      if (el.getAnimations) el.getAnimations().forEach(function (a) { a.cancel(); });
    });
  }

  function animateOpen() {
    clearFades();
    if (TD.reducedMotion() || !menu.animate) return;
    var dur = TD.tokenMs('--t-base'), ease = TD.token('--ease');
    var ringGap = TD.tokenMs('--stagger-ring'), itemGap = TD.tokenMs('--stagger-item');
    var from = TD.tokenNum('--scale-from');
    menu.querySelector('.hub-menu__scrim').animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, easing: ease });
    var circles = ringsSvg.querySelectorAll('circle');
    circles.forEach(function (c, i) {
      c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, easing: ease, delay: i * ringGap, fill: 'backwards' });
    });
    var ringIndex = -1, lastRing = null, inRing = 0;
    visibleItems().forEach(function (el) {
      var ring = ringOf(el);
      if (ring !== lastRing) { ringIndex++; lastRing = ring; inRing = 0; }
      var t = el.style.transform;
      el.animate([
        { opacity: 0, transform: t + ' scale(' + from + ')' },
        { opacity: 1, transform: t + ' scale(1)' }
      ], { duration: dur, easing: ease, delay: ringIndex * ringGap + inRing * itemGap, fill: 'backwards' });
      inRing++;
    });
  }

  function animateClose() {
    if (!menu.animate) return;
    var total = TD.tokenMs('--t-fast'), ease = TD.token('--ease');
    var from = TD.tokenNum('--scale-from');
    var items = visibleItems().reverse();
    var each = total * 0.6, spread = items.length > 1 ? (total - each) / (items.length - 1) : 0;
    items.forEach(function (el, i) {
      var t = el.style.transform;
      el.animate([
        { opacity: 1, transform: t + ' scale(1)' },
        { opacity: 0, transform: t + ' scale(' + from + ')' }
      ], { duration: each, easing: ease, delay: i * spread, fill: 'forwards' });
    });
    menu.querySelector('.hub-menu__scrim').animate([{ opacity: 1 }, { opacity: 0 }], { duration: total, easing: ease, fill: 'forwards' });
    ringsSvg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: total, easing: ease, fill: 'forwards' });
  }

  /* which ring an item actually landed on (it may have overflowed outward) */
  function ringOf(el) {
    var m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(el.style.transform);
    if (!m) return 0;
    var x = parseFloat(m[1]) + el.offsetWidth / 2, y = parseFloat(m[2]) + el.offsetHeight / 2;
    return Math.round(Math.hypot(x - pos.x, y - pos.y));
  }

  function visibleItems() {
    return itemEls.filter(function (el) { return !el.hidden; });
  }

  /* ---------- keyboard inside the menu ---------- */

  function onMenuKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
    var list = visibleItems();
    var i = list.indexOf(document.activeElement);
    if (i < 0 || !list.length) return;
    var next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = list[(i + 1) % list.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = list[(i - 1 + list.length) % list.length];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list[list.length - 1];
    if (next) { e.preventDefault(); next.focus(); }
  }
})();
