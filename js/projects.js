/* ==========================================================================
   projects.js — the Projects canvas (guide 5.2; Teja, 22.12.2026)
   One endless field of project pictures, with no categories. The pictures in
   data/projects.json ("field") fill a block of columns, and that block repeats
   in every direction, so there is no edge to reach. Only the pictures near the
   screen exist at any moment. Adding a project means editing that file only.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD, C = TD.canvas;
  var AHEAD = 480;              // px around the screen where pictures are already in place
  var CHECK = 120;              // px of movement before looking again which pictures are needed
  var FEW = 6;                  // with fewer pictures than this, half the cells stay empty, so they repeat less
  var DROPS = [0, 0.45, 0.15, 0.7, 0.3]; // how far each column starts lower, as a share of one cell

  var bySlug = {}, tiles = [], live = new Map();
  var block = { w: 0, h: 0 }, small = null, last = null, layer, opened = false, startZoom = 0;
  var cell = { w: 0, h: 0, cols: 0, rows: 0 }, current = null; // current = the picture whose details are open
  var asked = location.hash; // read at once: the canvas clears it from the address when it starts
  var everything = null, shown = null, chosen = false; // the full field, the one showing now, and whether the menu chose a kind

  TD.projects = {
    filter: filter,
    init: function () {
      fetch('/data/projects.json', { cache: 'no-cache' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          data.projects.forEach(function (p) { bySlug[p.slug] = p; });
          layer = document.querySelector('.field');
          everything = shown = data.field;
          arrange(shown);
          list();
          window.addEventListener('resize', function () {
            if (small !== isSmall()) arrange(shown);
            last = null;
            fill();
          });
        })
        .catch(function (err) { console.error('[projects] could not load data/projects.json:', err); })
        .then(function () {           // the canvas and menu start even if the file is missing
          if (C.init()) {
            TD.ground.init();
            TD.wayfinding.init();
            TD.listView.init();
            C.onChange(function () { fill(); hint(); });
            C.onRebase(function () { live.forEach(place); placeDetail(); });
            document.addEventListener('keydown', function (e) {
              if (e.key === 'Escape' && current && !e.defaultPrevented) close(true);
            });
            document.querySelector('[data-canvas]').addEventListener('click', function (e) {
              if (!e.target.closest('.ptile, .detail')) close();   // a click on the empty ground
            });
            startZoom = C.camera().zoom;
            fill();
          }
          TD.hub.init();
          if (startZoom) fromLink();   // after the menu button: the details keep clear of it
        });
    }
  };

  /* ---------- small helpers ---------- */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function isSmall() { return window.innerWidth < 600; }

  /* Unknown facts are never shown */
  function known(v) { return v && String(v).indexOf('[TO CONFIRM]') < 0 ? String(v) : ''; }
  function facts(p) {   // two short lines: what it is, then where and when
    return [known(p.type), [known(p.location), p.status === 'in progress' ? 'In progress' : known(p.year)].filter(Boolean).join(', ')].filter(Boolean);
  }

  /* ---------- where every picture sits inside one block ---------- */

  /* Each picture has its own cell, so pictures can never overlap. Inside the
     cell it sits a little left or right, higher or lower, in a fixed pattern. */
  function arrange(field) {
    small = isSmall();
    var cw = TD.tokenNum(small ? '--cell-w-phone' : '--cell-w'), ch = TD.tokenNum(small ? '--cell-h-phone' : '--cell-h');
    var pw = TD.tokenNum(small ? '--cell-pic-phone' : '--cell-pic'), gap = TD.tokenNum(small ? '--cell-gap-phone' : '--cell-gap'), cap = TD.tokenNum(small ? '--cell-cap-phone' : '--cell-cap');
    var rows = Math.max.apply(null, field.columns.map(function (c) { return c.length; }));
    var n = 0, first = {}, centre = null;
    block = { w: cw * field.columns.length, h: ch * rows };
    cell = { w: cw, h: ch, cols: field.columns.length, rows: rows };
    tiles = [];
    close();
    live.forEach(function (t) { t.node.remove(); });
    live.clear();

    field.columns.forEach(function (column, ci) {
      column.forEach(function (t, ri) {
        n++;
        if (!t) return;   // an empty cell
        var p = bySlug[t.slug];
        if (!p) { console.warn('[projects] no project called', t.slug); return; }
        var w = pw * t.size, h = w * t.shape[1] / t.shape[0];
        var freeX = Math.max(0, cw - w - gap), freeY = Math.max(0, ch - h - cap - gap);
        var tile = {
          no: n, p: p, t: t, w: w, h: h, cap: cap, first: !t.icon && !first[t.slug],   // a drawn icon never stands for the project in the list
          col: ci, row: ri, cx: ci * cw, cy: ri * ch + ch * DROPS[ci % DROPS.length],
          x: ci * cw + gap / 2 + freeX * ((n * 0.618) % 1),
          y: ri * ch + ch * DROPS[ci % DROPS.length] + gap / 2 + freeY * ((n * 0.382) % 1)
        };
        if (!t.icon) first[t.slug] = true;
        if (t.slug === field.opens && !centre) centre = tile;
        tiles.push(tile);
      });
    });

    /* the opening picture sits in the middle of what the visitor sees */
    if (!centre) centre = tiles[0];
    var cam = C.camera(), ox = centre.x + centre.w / 2 - cam.x, oy = centre.y + centre.h / 2 - cam.y;
    tiles.forEach(function (t) { t.x -= ox; t.y -= oy; t.cx -= ox; t.cy -= oy; });
  }

  /* ---------- pictures come and go as the visitor moves ---------- */

  function fill() {
    var cam = C.camera(), v = C.viewRect();
    if (last && last.zoom === cam.zoom && Math.abs(cam.x - last.x) < CHECK && Math.abs(cam.y - last.y) < CHECK) return;
    last = cam;
    layer.classList.toggle('is-far', cam.zoom < TD.tokenNum('--zoom-far'));

    var wanted = new Set();
    function keep(t, i, j) { wanted.add(keyOf(t, i, j)); want(t, i, j); }
    tiles.forEach(function (t) {
      var i0 = Math.ceil((v.minX - AHEAD - t.x - t.w) / block.w), i1 = Math.floor((v.maxX + AHEAD - t.x) / block.w);
      var j0 = Math.ceil((v.minY - AHEAD - t.y - t.h - t.cap) / block.h), j1 = Math.floor((v.maxY + AHEAD - t.y) / block.h);
      for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) keep(t, i, j);
      if (t.first) keep(t, 0, 0);     // one of each project always exists, for the keyboard and screen readers
    });
    if (current) {   // the open picture stays until the visitor has moved well away from it
      var it = current.item, key = keyOf(it.t, it.i, it.j);
      if (wanted.has(key)) current.seen = true;
      else if (current.seen) close();
      else wanted.add(key);
    }
    live.forEach(function (item, key) {
      if (wanted.has(key)) return;
      item.node.remove();
      live.delete(key);
    });
    opened = true;
  }

  function keyOf(t, i, j) { return t.no + ',' + i + ',' + j; }

  function want(t, i, j) {
    var key = keyOf(t, i, j), item = live.get(key);
    if (item) return item;
    item = { t: t, i: i, j: j };
    item.node = build(item, t.first && !i && !j);
    if (!opened) item.node.style.setProperty('--reveal-delay', Math.min(12, live.size) * TD.tokenMs('--stagger-card') + 'ms');
    live.set(key, item);
    place(item);
    shift(item);
    layer.append(item.node);
    return item;
  }

  function place(item) {
    var b = C.base();
    item.node.style.left = (item.t.x + item.i * block.w - b.x) + 'px';
    item.node.style.top = (item.t.y + item.j * block.h - b.y) + 'px';
  }

  function build(item, real) {
    var tile = item.t, p = tile.p, t = tile.t, file = t.file || (p.cover && p.cover.file), a = el('a', 'ptile');
    a.href = p.page || '#project-' + p.slug;
    a.draggable = false;
    a.style.width = tile.w + 'px';
    a.setAttribute('aria-expanded', 'false');
    a.addEventListener('click', function (e) {
      if (!current || current.item !== item) { e.preventDefault(); open(tile, item.i, item.j); }   // first click: the details
      else if (!p.page) { e.preventDefault(); toast('The page for ' + p.name + ' is coming soon.'); } // second click: the page
    });

    var pic = el('span', file ? 'pic-img' : 'pic-img ptile__words');
    pic.style.height = tile.h + 'px';
    if (file) {
      var img = el('img');
      img.alt = t.alt || p.cover.alt;
      img.draggable = false;
      img.decoding = 'async';
      img.sizes = Math.round(tile.w * 1.5) + 'px';   // sharp also when opened or zoomed in
      img.srcset = '/assets/projects/' + file + '-400.jpg 400w, /assets/projects/' + file + '-800.jpg 800w';
      img.src = '/assets/projects/' + file + '-800.jpg';
      pic.append(img);
    } else pic.append(el('span', 'ptile__tag', known(p.tag)));

    var cap = el('span', 'pic-cap');
    var name = el('b', '', p.name);
    if (t.icon) name.append(el('span', 'ptile__render', 'Icon'));
    else if (p.render && file) name.append(el('span', 'ptile__render', 'Render'));   // never let a render pass for a photo
    cap.append(name);
    facts(p).forEach(function (f) { cap.append(el('span', 'ptile__facts', f)); });
    a.append(pic, cap);

    if (real) {
      a.addEventListener('focus', function () {   // Tab: bring this picture to the middle
        if (a.matches(':focus-visible') && !(current && current.item === item)) { close(); show(tile, 0, 0); }
      });
    } else { a.tabIndex = -1; a.setAttribute('aria-hidden', 'true'); }
    return a;
  }

  /* ---------- first click: the details open to the left (Teja, 22.12.2026) ----------
     The picture grows a little and keeps its colour; the others turn grey and
     slide aside to make room. On phones there is no room on the left, so the
     details open below. A second click, or the button, opens the project page. */

  function open(tile, i, j, moveFocus) {
    close();
    var item = want(tile, i, j), p = tile.p, below = isSmall();
    var node = el('div', 'detail' + (below ? ' detail--below' : ''));
    node.id = 'detail';
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', 'About ' + p.name);

    var head = el('div', 'detail__head'), x = el('button', 'detail__close');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.innerHTML = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13"/></svg>';
    x.addEventListener('click', function () { close(true); });
    head.append(el('h2', 'detail__name', p.name), x);
    node.append(head);
    if (known(p.tag)) node.append(el('p', 'detail__tag', p.tag));
    var first = known(p.summary).match(/^.*?\.(?=\s|$)/);   // only the opening sentence; the page tells the rest
    if (first) node.append(el('p', 'detail__text', first[0]));
    var dl = el('dl', 'detail__facts');
    [['Type', known(p.type)], ['Location', known(p.location)],
     ['Year', p.status === 'in progress' ? 'In progress' : known(p.year)],
     ['Site', known(p.site)], ['Built area', known(p.scale)], ['Picture', p.render ? 'Render' : '']].forEach(function (f) {
      if (f[1]) dl.append(el('dt', '', f[0]), el('dd', '', f[1]));
    });
    node.append(dl);
    if (p.page) {
      var go = el('a', 'btn btn--primary', 'See the project');
      go.href = p.page; go.draggable = false;
      node.append(go);
    } else node.append(el('p', 'detail__soon', 'Project page coming soon'));

    item.node.after(node);
    item.node.classList.add('is-open');
    item.node.setAttribute('aria-expanded', 'true');
    layer.classList.add('has-open');

    /* the space the picture and its details need, and how far the others must move for it */
    var px = tile.x + i * block.w, py = tile.y + j * block.h, gap = TD.tokenNum('--s-6'), air = TD.tokenNum('--s-5');
    var grow = (TD.tokenNum('--open-scale') - 1) / 2, dw = node.offsetWidth, dh = node.offsetHeight;
    var at = below ? { x: px + tile.w / 2 - dw / 2, y: py + tile.h * (1 + grow) + air }
                   : { x: px - tile.w * grow - gap - dw, y: py + tile.h / 2 - dh / 2 };
    var room = {
      x0: Math.min(at.x, px - tile.w * grow), x1: Math.max(at.x + dw, px + tile.w * (1 + grow)),
      y0: Math.min(at.y, py - tile.h * grow), y1: Math.max(at.y + dh, py + tile.h * (1 + grow))
    };
    var cx = tile.cx + i * block.w, cy = tile.cy + j * block.h;
    current = {
      item: item, node: node, at: at, seen: false, col: column(item), row: row(item),
      left: Math.max(0, cx - room.x0 + air), right: Math.max(0, room.x1 + air - cx - cell.w),
      up: Math.max(0, cy - room.y0 + air), down: Math.max(0, room.y1 + air - cy - cell.h)
    };
    placeDetail();
    live.forEach(shift);

    var v = C.view(), side = TD.tokenNum('--s-4') * 2, top = TD.tokenNum('--touch') + side;
    var foot = below ? document.querySelector('.hub').offsetHeight + TD.tokenNum('--s-6') + TD.tokenNum('--s-3') : top; // phones: the menu button keeps its place below
    var zoom = Math.min(1, (v.w - side) / (room.x1 - room.x0), (v.h - top - foot) / (room.y1 - room.y0));
    C.glideTo((room.x0 + room.x1) / 2, (room.y0 + room.y1) / 2 + (foot - top) / 2 / zoom, zoom);
    if (moveFocus) item.node.focus({ preventScroll: true });
    TD.hub.stepAside();
  }

  function close(returnFocus) {
    if (!current) return;
    var c = current;
    current = null;
    c.node.remove();
    c.item.node.classList.remove('is-open');
    c.item.node.setAttribute('aria-expanded', 'false');
    layer.classList.remove('has-open');
    live.forEach(shift);
    if (returnFocus) c.item.node.focus({ preventScroll: true });
  }

  function column(item) { return item.t.col + item.i * cell.cols; }
  function row(item) { return item.t.row + item.j * cell.rows; }

  /* Whole columns move together, so pictures never slide over each other */
  function shift(item) {
    var x = 0, y = 0;
    if (current && item !== current.item) {
      var dc = column(item) - current.col, dr = row(item) - current.row;
      if (dc < 0) x = -current.left;
      else if (dc > 0) x = current.right;
      else y = dr < 0 ? -current.up : current.down;
    }
    item.node.style.translate = x || y ? x + 'px ' + y + 'px' : '';
  }

  function placeDetail() {
    if (!current) return;
    var b = C.base();
    current.node.style.left = (current.at.x - b.x) + 'px';
    current.node.style.top = (current.at.y - b.y) + 'px';
  }


  /* ---------- the menu reshuffles the field to one kind of project (Teja, 22.12.2026) ---------- */

  function filter(kind, label) {
    var pics = [];
    everything.columns.forEach(function (c) { c.forEach(function (t) {
      if (bySlug[t.slug] && bySlug[t.slug].category === kind) pics.push(t);
    }); });
    if (kind !== 'all' && !pics.length) { console.warn('[projects] no pictures for', kind); return; }

    close();
    var cam = C.camera(), v = C.viewRect(), old = [];
    live.forEach(function (o) {
      var x = o.t.x + o.i * block.w, y = o.t.y + o.j * block.h;
      if (x > v.maxX || x + o.t.w < v.minX || y > v.maxY || y + o.t.h < v.minY) { o.node.remove(); return; }
      old.push({ pic: o.t.t, x: x, y: y, node: o.node });
    });
    live.clear();

    shown = kind === 'all' ? everything : spread(pics);
    arrange(shown);
    last = null;
    fill();
    C.glideTo(cam.x, cam.y, startZoom);

    /* pictures that stay travel to their new place; the rest fade out, new ones fade in */
    var timing = { duration: TD.tokenMs('--t-shuffle'), easing: TD.token('--ease'), fill: 'backwards' };
    var gap = TD.tokenMs('--stagger-item'), n = 0, view = C.view();
    live.forEach(function (o) {
      var x = o.t.x + o.i * block.w, y = o.t.y + o.j * block.h;
      if (Math.abs(x + o.t.w / 2 - cam.x) > view.w / startZoom || Math.abs(y + o.t.h / 2 - cam.y) > view.h / startZoom) return;
      var from = old.filter(function (q) { return q.pic === o.t.t && !q.used; })
        .sort(function (a, b) { return Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y); })[0];
      if (!from) { o.node.style.setProperty('--reveal-delay', Math.min(12, n++) * gap + 'ms'); return; }
      from.used = true;
      o.node.style.animation = 'none';
      if (!TD.reducedMotion()) o.node.animate([{ transform: 'translate(' + (from.x - x) + 'px,' + (from.y - y) + 'px)' }, { transform: 'none' }], timing);
    });
    old.forEach(function (q) {
      if (q.used || TD.reducedMotion()) { q.node.remove(); return; }
      q.node.style.pointerEvents = 'none';
      q.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TD.tokenMs('--t-base'), fill: 'forwards' }).onfinish = function () { q.node.remove(); };
    });

    var h = document.querySelector('.field-hint');
    chosen = kind !== 'all';
    h.classList.toggle('is-gone', !chosen);
    if (chosen) h.textContent = label;
  }

  /* A few pictures fill the endless field too: each column starts at another
     picture, with the step that keeps copies of one picture furthest apart. */
  function spread(pics) {
    var few = pics.length < FEW;
    if (few) pics = [].concat.apply([], pics.map(function (t) { return [t, null]; }));   // every second cell stays empty, like a chessboard
    var n = pics.length, best = { step: 0, d: 0 }, cols = 1;
    for (var step = 1; step < n; step += few ? 2 : 1) {
      var d = Infinity;
      for (var c = 0; c <= n; c++) for (var r = -n; r <= n; r++) {
        if ((c || r) && (r + c * step) % n === 0) d = Math.min(d, Math.hypot(c * cell.w, r * cell.h));
      }
      if (d > best.d) best = { step: step, d: d };
    }
    while (cols * best.step % n) cols++;
    var columns = [];
    for (var i = 0; i < cols; i++) columns.push(pics.map(function (_, k) { return pics[(k + i * best.step) % n]; }));
    return { columns: columns };
  }

  function show(tile, i, j) {
    C.glideTo(tile.x + i * block.w + tile.w / 2, tile.y + j * block.h + tile.h / 2, Math.max(C.camera().zoom, 1));
  }

  /* ---------- the plain list (keyboard and screen readers) ---------- */

  function list() {
    var ol = document.querySelector('#list-view ol');
    ol.textContent = '';   // the plain links in the page are replaced by the full list
    tiles.filter(function (t) { return t.first; }).forEach(function (t) {
      var li = el('li'), a = el('a');
      a.href = '#' + t.p.slug;
      a.append(el('span', 'list-view__name', t.p.name), el('span', 'list-view__facts t-small', facts(t.p).join(', ')));
      a.addEventListener('click', function (e) {
        e.preventDefault(); e.stopImmediatePropagation();
        TD.listView.close(false);
        var same = function (x) { return x.first && x.p === t.p; };
        if (!tiles.some(same)) filter('all');
        var now = tiles.filter(same)[0], cam = C.camera();
        open(now, Math.round((cam.x - now.x) / block.w), Math.round((cam.y - now.y) / block.h), true); // the nearest copy
      });
      li.append(a);
      ol.append(li);
    });
  }

  /* a link such as /projects/#project-split-house opens that project's details (used by the Home opening) */
  function fromLink() {
    var slug = (asked.match(/^#project-(.+)/) || [])[1];
    var tile = slug && tiles.filter(function (t) { return t.first && t.p.slug === slug; })[0];
    if (tile) open(tile, 0, 0);
  }

  /* the opening hint leaves once the visitor has moved or zoomed */
  function hint() {
    var h = document.querySelector('.field-hint'), cam = C.camera();
    if (h && !chosen && (Math.hypot(cam.x, cam.y) > CHECK || Math.abs(cam.zoom - startZoom) > 0.05)) h.classList.add('is-gone');
  }

  var timer;
  function toast(text) {
    var t = document.querySelector('.toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(function () { t.hidden = true; }, 3500);
  }
})();
