/* ==========================================================================
   opening.js — the Home opening: “Unfolding narratives” (Teja, option A, 22.12.2026)
   The logo's lines draw themselves, become the drawing of a building, and the
   drawing becomes its picture. After a while the building folds back into
   lines and becomes the next project. Buildings: houses.js.
     Pointing at the building (or tapping it on a phone) shows its drawing.
     A click opens that project on the Projects page.
     The three short lines below the text choose a building; it stops turning
     by itself while someone points at it, has chosen one, or looks elsewhere.
     Coming back to Home during the same visit skips the long opening.
     With reduced motion nothing moves by itself.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD, HOUSES = window.TD_HOUSES;
  var LOGO = '/assets/logo/logo-full-maroon.svg', HOLD = TD.tokenMs('--opening-hold'), KEY = 'td.opening';
  /* the nine lines of the logo, measured on a 1148-px-wide copy of it */
  var LOGO_LINES = [
    [[45, 742], [352, 605], [352, 157], [592, 45]], [[82, 751], [372, 635], [372, 215], [628, 58]], [[157, 781], [420, 665], [420, 215], [660, 102]],
    [[195, 790], [441, 690], [441, 270], [698, 115]], [[283, 826], [498, 745], [498, 283], [738, 169]], [[315, 835], [519, 735], [519, 330], [773, 182]],
    [[781, 424], [800, 415], [823, 407], [852, 421]], [[781, 504], [835, 482], [903, 455], [929, 469]], [[781, 610], [860, 575], [1000, 513], [1028, 524]]];
  var BEND = 0.024, SOFT = 5, POINTS = 140;                               // how round the corners are: the logo's (share of its width) and a building's (px); points along one line
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
  var start, stage, W, H, k, side, low, phone, layers, lines, words, ground, shadow, facts = {};
  var now = 0, shape = null, busy = true, held = false, chosen = false, since = 0, width = 0, run = 0, wanted = -1;   // wanted = a building chosen while another was still changing

  TD.opening = { place: place, init: init, area: area };

  /* ---------- the stage: exactly the opening screen, with the logo's origin in the middle ---------- */

  function place() {
    start = document.getElementById('start');
    width = innerWidth;
    phone = innerWidth < 600;
    side = innerWidth >= 600 && innerWidth > innerHeight;             // text beside the building; otherwise above it
    low = innerHeight < 600;                                          // a phone on its side, or a very small phone
    k = 1 / TD.tokenNum(phone ? '--zoom-start-phone' : innerWidth < 1024 ? '--zoom-start-tablet' : '--zoom-start');
    W = innerWidth * k; H = innerHeight * k;
    ['w', 'mw', 'tw'].forEach(function (n) { start.dataset[n] = W; });
    start.innerHTML = '<h1 class="visually-hidden">Titan Designers</h1><div class="opening' + (side ? ' is-side' : '') + (low ? ' is-low' : '') + '" style="height:' + H + 'px;--k:' + k + '">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><g class="trees"></g><g class="fine"></g><g class="main"></g></svg><div class="opening__shadow" aria-hidden="true"></div>' +
      '<img class="opening__logo" src="' + LOGO + '" alt="" draggable="false">' +
      '<div class="opening__words"><img class="opening__mark" src="' + LOGO + '" alt="" draggable="false"><p class="t-tagline">“Unfolding narratives”</p>' +
      '<p class="opening__say">Every space holds a story</p><p class="opening__what">Architecture and interior design studio, Bengaluru</p>' +
      '<p class="opening__row"><a class="opening__name t-label" draggable="false"></a></p>' +
      '<div class="opening__pick" role="group" aria-label="Choose a building"></div><p class="opening__hint t-label">' + (touch ? 'Tap the building to see its drawing' : 'Point at the building to see its drawing') + '</p></div></div>';
    stage = start.querySelector('.opening');
    ground = side ? H * (low ? 0.75 : 0.88) : H * 0.83;
    shadow = stage.querySelector('.opening__shadow');
    words = stage.querySelector('.opening__words');
    layers = stage.querySelector('.fine');
    trees();
    if (!bound) { bound = true; follow(); }
  }

  /* a new window size (or a turned tablet): build the stage again, before the canvas
     measures it (so this must be registered first), and bring it back to the centre */
  var bound = false;
  function follow() {
    var timer, was = false;
    addEventListener('resize', function () {
      if (Math.abs(innerWidth - width) <= 40) return;
      if (!timer) was = document.body.classList.contains('at-opening');
      width = innerWidth; run++; busy = true;
      place(); show(); atOpening();
      clearTimeout(timer);
      timer = setTimeout(function () { timer = 0; if (was) TD.canvas.glideTo(0, 0, 1 / k); }, 250);
    });
  }

  function init() {
    fetch('/data/projects.json').then(function (r) { return r.json(); }).then(function (data) {
      data.projects.forEach(function (p) { facts[p.slug] = p; });
      buttons(); label();
    }).catch(function (err) { console.error('[opening] could not load data/projects.json:', err); buttons(); });
    document.addEventListener('td:theme', function () { if (!busy && HOUSES[now].dark) { run++; picture(true); } });
    addEventListener('pageshow', function (e) { if (e.persisted) since = Date.now(); });
    /* Home in the menu always shows the whole opening */
    var jump = TD.canvas.jumpTo;
    TD.canvas.jumpTo = function (id) { if (id !== 'start') return jump(id); TD.canvas.glideTo(0, 0, 1 / k); return true; };
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    var again = TD.session.get(KEY) && !(nav && nav.type === 'reload');
    TD.session.set(KEY, 1);
    if (calm || again) show(); else play();
    if (!calm) setInterval(turn, 500);
    /* the small map rests while the opening fills the screen */
    TD.canvas.onChange(atOpening); atOpening();
  }

  /* ---------- small helpers ---------- */

  function wait(ms) { return new Promise(function (r) { setTimeout(r, calm ? 0 : ms); }); }
  function house() { var h = HOUSES[now]; return h.dark && document.documentElement.dataset.theme === 'dark' ? Object.assign({ slug: h.slug }, h.dark) : h; }
  function pts(p) { return p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }

  /* the part of the screen where the buildings stand, also while one is being drawn: the menu button keeps off it */
  function area() {
    var r = stage.getBoundingClientRect(), z = r.width / W;
    return { left: r.left + (side ? r.width * 0.4 : 0), right: r.right, top: r.top + (ground - H * (side ? 0.8 : 0.46)) * z, bottom: r.top + ground * z };
  }

  /* where a building stands: as large as fits, on the ground line */
  function fit(h) {
    var wide = h.wide && innerWidth > innerHeight * 1.5;               // on squarer screens the words need the room
    var roomW = side ? W * (wide ? 0.555 : 0.53) : W * (phone ? 0.94 : 0.84), roomH = H * (side ? (low ? 0.7 : 0.79) : low ? 0.41 : phone ? 0.45 : 0.52), s = Math.min(roomW / h.w, roomH / h.h);
    return { s: s, x: (side ? W * (wide ? 0.7 : 0.705) : W / 2) - h.cx * s, y: ground - h.base * s };
  }
  function on(f, p) { return p.map(function (q) { return [f.x + q[0] * f.s, f.y + q[1] * f.s]; }); }
  function logoLines() {
    var w = side ? Math.min(W * 0.3, H * 0.55) : W * 0.6, z = w / 1148;
    var img = stage.querySelector('.opening__logo'); img.style.width = w + 'px'; img.style.left = W / 2 - w / 2 + 'px'; img.style.top = H / 2 - w * 442.3 / 531.2 / 2 + 'px';
    return LOGO_LINES.map(function (p, n) { return smooth(p.map(function (q) { return [W / 2 + (q[0] - 574) * z, H / 2 + (q[1] - 478) * z]; }), n < 6 ? w * BEND : w); });
  }
  function houseLines(h) {
    var f = fit(h), out = side ? TD.clamp(2200 - W / 2, 0, W / 2) : W * 0.04;   // the ground runs on past the screen, but never into another section
    return h.main.map(function (p) { return smooth(on(f, p), SOFT * k); }).concat([smooth([[[-out, ground], [W + out, ground]]][0], 0)]);
  }

  /* ---------- drawing ---------- */

  function drawMain(list) {
    shape = list;
    var g = stage.querySelector('.main');
    if (!g.children.length) g.innerHTML = list.map(function () { return '<path class="line" pathLength="1"/>'; }).join('');
    lines = g.children;
    list.forEach(function (p, n) { lines[n].setAttribute('d', 'M' + pts(p)); });
  }
  function drawFine(h) {
    var f = fit(h), n = h.fine.length;
    layers.innerHTML = h.fine.map(function (p, i) { return '<polyline class="line" pathLength="1" style="--i:' + (i / n).toFixed(3) + '" points="' + pts(on(f, p)) + '"/>'; }).join('');
    layers.getBoundingClientRect();
  }

  /* two thin trees, like the ones on an elevation drawing */
  function trees() {
    var out = '', list = side ? [[0.968, 0.27, 5], [0.435, 0.17, 2]] : [[0.955, 0.13, 5], [0.05, 0.1, 2]];
    list.forEach(function (t) {
      var x = W * t[0], h = H * t[1], r = h * 0.33, c = ground - h + r, j, q;
      for (var ring = 0; ring < 2; ring++) {
        q = [];
        for (j = 0; j <= 26; j++) { var a = j / 26 * Math.PI * 2, m = r * (ring ? 0.62 : 1) * (1 + 0.09 * Math.sin(a * t[2] + ring) + 0.05 * Math.sin(a * 11 + t[2])); q.push([x + Math.cos(a) * m * 0.9, c + Math.sin(a) * m]); }
        out += '<polyline class="line" pathLength="1" points="' + pts(q) + '"/>';
      }
      [[[x, ground], [x, c - r * 0.35]], [[x, c + r * 0.75], [x - r * 0.42, c + r * 0.12]], [[x, c + r * 0.45], [x + r * 0.45, c - r * 0.15]], [[x, c + r * 0.1], [x - r * 0.3, c - r * 0.4]]].forEach(function (b) { out += '<polyline class="line" pathLength="1" points="' + pts(b) + '"/>'; });
    });
    stage.querySelector('.trees').innerHTML = out;
  }

  /* ---------- the lines bend like the ones of the logo (Teja, 30.12.2026) ----------
     Every line is kept as many points at equal distances, with its corners rounded.
     While one drawing becomes the next, they gather into one flowing ribbon, the S of
     the logo, and open out again. */
  function smooth(p, r) {
    var fine = [p[0]], i, j;
    for (i = 1; i < p.length - 1; i++) {
      var a = p[i - 1], c = p[i], b = p[i + 1], da = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, db = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1, ra = Math.min(r, da / 2), rb = Math.min(r, db / 2);
      var s = [c[0] + (a[0] - c[0]) * ra / da, c[1] + (a[1] - c[1]) * ra / da], e = [c[0] + (b[0] - c[0]) * rb / db, c[1] + (b[1] - c[1]) * rb / db];
      for (j = 0; j <= 10; j++) { var u = j / 10, v = 1 - u; fine.push([v * v * s[0] + 2 * u * v * c[0] + u * u * e[0], v * v * s[1] + 2 * u * v * c[1] + u * u * e[1]]); }
    }
    fine.push(p[p.length - 1]);
    var t = [0]; for (i = 1; i < fine.length; i++) t.push(t[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
    var out = [], all = t[t.length - 1] || 1; j = 1;
    for (i = 0; i <= POINTS; i++) { var d = all * i / POINTS; while (j < t.length - 1 && d > t[j]) j++; var w = (d - t[j - 1]) / ((t[j] - t[j - 1]) || 1); out.push([fine[j - 1][0] + (fine[j][0] - fine[j - 1][0]) * w, fine[j - 1][1] + (fine[j][1] - fine[j - 1][1]) * w]); }
    return out;
  }
  /* takes the corners out of a line: every point becomes the average of its neighbours */
  function melt(p, reach) {
    var n = p.length - 1, lo = Math.floor(reach);
    return p.map(function (q, i) {
      var x = 0, y = 0, all = 0;
      for (var j = -lo; j <= lo; j++) {
        var a = i + j, z = 1 - (j / reach) * (j / reach), v = p[a < 0 ? -a : a > n ? 2 * n - a : a], end = a < 0 ? p[0] : a > n ? p[n] : null; z *= z;
        x += z * (end ? 2 * end[0] - v[0] : v[0]); y += z * (end ? 2 * end[1] - v[1] : v[1]); all += z;   // past its ends a line simply runs on
      }
      return [x / all, y / all];
    });
  }
  /* the S of the logo as one flowing ribbon: every line passes through it on its way to the next building */
  function ribbon(n) {
    var r = Math.min(W * (side ? 0.4 : 0.7), H * (side ? 0.62 : 0.42)), x = side ? W * 0.7 : W / 2, y = ground - r * 0.62, out = [], o = n - 3.5;
    for (var i = 0; i <= POINTS; i++) {
      var u = i / POINTS, s = Math.sin(Math.PI * 2 * u);
      out.push([x + r * ((u - 0.5) * 1.15 + 0.14 * s + o * 0.052), y - r * ((u - 0.5) * 0.8 - 0.1 * s - o * 0.022)]);
    }
    return out;
  }
  function morph(to, ms) {
    var from = shape, mine = run, by = from.map(function (a, n) { return ribbon(n); }), ground9 = from.length - 1;
    return new Promise(function (done) {
      var t0 = performance.now();
      (function frame(time) {
        if (mine !== run) return done();                               // the window changed size meanwhile
        var rest = false;
        shape = from.map(function (a, n) {
          var t = Math.max(0, Math.min(1, (time - t0 - n * 45) / ms)), b = to[n], c = by[n]; if (t < 1) rest = true;
          var e = t * t * (3 - 2 * t), mid = n === ground9 ? 0 : Math.pow(Math.sin(Math.PI * e), 2);
          var p = a.map(function (q, i) {
            var x = q[0] + (b[i][0] - q[0]) * e, y = q[1] + (b[i][1] - q[1]) * e;
            return [x + (c[i][0] - x) * mid, y + (c[i][1] - y) * mid];
          });
          if (mid > 0.001) p = melt(p, 1 + mid * POINTS * 0.12);
          lines[n].setAttribute('d', 'M' + pts(p));
          return p;                                                    // so a line caught on its way continues from there
        });
        if (rest) requestAnimationFrame(frame); else { drawMain(to); done(); }
      })(t0);
    });
  }

  /* ---------- the picture, cut out along the building ---------- */

  var ready = {};
  function load(h) {
    if (!ready[h.file]) ready[h.file] = new Promise(function (done, fail) {
      var img = new Image();
      img.onload = function () {
        var z = img.naturalWidth / 800, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: !!h.sky });
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        x.scale(z, z);
        x.beginPath();
        [h.cut].concat(h.holes).forEach(function (p) { p.forEach(function (q, i) { x[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); x.closePath(); });
        x.clip('evenodd');
        x.drawImage(img, 0, 0, 800, img.naturalHeight / z);
        if (h.sky) clearSky(x, c, h, z);
        done(c);
      };
      img.onerror = function (e) { delete ready[h.file]; fail(e); };   // a weak connection: try again next time
      img.src = '/assets/projects/' + h.file;
    });
    return ready[h.file];
  }
  /* blue sky between the leaves on the roof becomes see-through */
  function clearSky(x, c, h, z) {
    var line = h.sky[0], low = Math.max.apply(null, line.map(function (q) { return q[1]; })), d = x.getImageData(0, 0, c.width, Math.ceil(low * z)), p = d.data, t = line.map(function (q) { return q[0]; });
    for (var px = 0; px < c.width; px++) {
      var u = px / z, i = 1; while (i < t.length - 1 && u > t[i]) i++;
      var edge = u < t[0] || u > t[t.length - 1] ? low : line[i - 1][1] + (u - t[i - 1]) * (line[i][1] - line[i - 1][1]) / (t[i] - t[i - 1]);
      for (var py = 0; py < Math.min(d.height, (edge - 1) * z); py++) {
        var o = (py * c.width + px) * 4, blue = p[o + 2] - Math.max(p[o], p[o + 1] * 0.94);
        if (blue > h.sky[1] / 3) { p[o + 3] *= Math.max(0, 1 - (blue - h.sky[1] / 3) / h.sky[1]); p[o + 2] = Math.min(p[o + 2], p[o + 1]); }
      }
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(d, 0, 0);
  }

  async function picture(quick) {
    var h = house(), mine = run, c = await load(h).catch(function () { return null; });
    if (!c || mine !== run) return;
    var f = fit(h), a = document.createElement('a'), old = stage.querySelectorAll('.opening__photo'), w = 800 * f.s, tall = h.size[1] * f.s, copy = document.createElement('canvas');
    copy.width = c.width; copy.height = c.height; copy.getContext('2d').drawImage(c, 0, 0);
    a.className = 'opening__photo'; a.draggable = false; a.href = '/projects/#project-' + h.slug;
    a.setAttribute('aria-label', (facts[h.slug] || { name: 'This project' }).name + ': open the project');
    a.style.cssText = 'left:' + f.x + 'px;top:' + f.y + 'px;width:' + w + 'px;height:' + tall + 'px;' + h.fade.map(function (v, i) { return '--f' + i + ':' + v / 8 + '%'; }).join(';') + ';--f4:' + (h.base - 16) / h.size[1] * 100 + '%;--f5:' + (h.base + 1) / h.size[1] * 100 + '%';
    /* only the building itself reacts, not the empty part of the picture */
    a.style.clipPath = 'polygon(' + h.cut.map(function (q) { return q[0] / 8 + '% ' + q[1] / h.size[1] * 100 + '%'; }).join() + ')';
    a.append(copy);
    if (quick && HOUSES[now].dark) { drawMain(houseLines(h)); drawFine(h); }
    shadow.insertAdjacentElement('afterend', a);
    shadow.style.cssText = 'left:' + (f.x + (h.cx - h.w * 0.62) * f.s) + 'px;width:' + h.w * 1.24 * f.s + 'px;top:' + (ground - 14 * k) + 'px';
    react(a, f);
    a.getBoundingClientRect();
    if (quick) a.style.transitionDuration = '500ms';
    stage.classList.add('has-photo'); a.classList.add('is-on');
    old.forEach(function (o) { o.classList.remove('is-on'); setTimeout(function () { o.remove(); }, 1200); });
  }

  function react(a, f) {
    var used = function () { stage.classList.add('is-used'); };
    a.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (e.buttons) { a.style.setProperty('--lens', '0px'); return; }
      var r = a.getBoundingClientRect(); held = true;
      a.style.setProperty('--lx', (e.clientX - r.left) / r.width * 100 + '%'); a.style.setProperty('--ly', (e.clientY - r.top) / r.height * 100 + '%');
      a.style.setProperty('--lens', Math.min(W, H) * 0.19 + 'px'); setTimeout(used, 2500);
    });
    a.addEventListener('pointerleave', function () { a.style.setProperty('--lens', '0px'); held = false; since = Date.now() - HOLD / 2; });
    a.addEventListener('click', function (e) {                         // a finger: first the drawing, the name below opens the project
      if (e.pointerType === 'mouse' || (!touch && !e.pointerType) || e.detail === 0) return;
      e.preventDefault(); a.classList.toggle('is-drawing'); held = a.classList.contains('is-drawing'); since = Date.now(); used();
    });
    a.addEventListener('focus', function () { held = true; }); a.addEventListener('blur', function () { held = false; since = Date.now(); });
  }

  /* ---------- the words ---------- */

  var told = false;
  function label() {
    var p = facts[HOUSES[now].slug], name = stage.querySelector('.opening__name');
    if (!p) return;
    name.textContent = p.name; name.href = '/projects/#project-' + p.slug;
    if (told) stage.querySelector('.opening__say').textContent = p.tag && p.tag.indexOf('[') < 0 ? p.tag.replace(/\.$/, '') : 'Every space holds a story';
    [].forEach.call(stage.querySelectorAll('.opening__pick button'), function (b, i) { b.setAttribute('aria-pressed', i === now); });
  }
  function buttons() {
    var box = stage.querySelector('.opening__pick'); box.innerHTML = '';
    HOUSES.forEach(function (h, i) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', (facts[h.slug] || {}).name || 'Building ' + (i + 1)); b.setAttribute('aria-pressed', i === now);
      b.addEventListener('click', function () { chosen = true; if (busy) wanted = i; else if (i !== now) change(i); });
      box.append(b);
    });
  }

  /* ---------- the order of things ---------- */

  function settled() {
    since = Date.now(); busy = false;
    var i = wanted; wanted = -1;
    if (i >= 0 && i !== now) change(i);
    else if (HOUSES[now].dark && theme() !== begun) { run++; picture(true); }   // the theme was switched while the building was being drawn
  }

  var begun;
  function theme() { return document.documentElement.dataset.theme; }
  async function play() {
    begun = theme();
    var mine = run;                                                    // a resize meanwhile starts afresh
    load(house()); drawMain(logoLines());
    await wait(80); if (mine !== run) return; stage.classList.add('go-lines');
    await wait(620); if (mine !== run) return; stage.classList.add('go-logo');
    await wait(650); if (mine !== run) return; stage.classList.remove('go-logo'); stage.classList.add('go-words', 'is-free');
    var h = house(); morph(houseLines(h), 1700);
    await wait(1250); if (mine !== run) return; drawFine(h); stage.classList.add('go-fine');
    await wait(550); if (mine !== run) return; await picture(); if (mine !== run) return;
    settled();
    setTimeout(function () { load(HOUSES[1]); if (HOUSES[1].dark && document.documentElement.dataset.theme === 'dark') load(HOUSES[1].dark); load(HOUSES[2]); }, 1500);
  }
  function show() {
    begun = theme();
    var mine = run;
    drawMain(houseLines(house())); drawFine(house());
    stage.classList.add('go-lines', 'go-words', 'is-free', 'go-fine');
    picture(true).then(function () { if (mine !== run) return; settled(); buttons(); label(); });
  }
  async function change(i) {
    if (busy) return;
    busy = true; var mine = ++run; begun = theme();
    var next = HOUSES[i]; await load(next).catch(function () {}); if (mine !== run) return;
    var old = stage.querySelectorAll('.opening__photo');
    stage.classList.add('is-turning'); stage.classList.remove('has-photo');
    old.forEach(function (o) { o.classList.remove('is-on'); });
    await wait(250); if (mine !== run) return; stage.classList.remove('go-fine');
    setTimeout(function () { old.forEach(function (o) { o.remove(); }); }, 1200);
    await wait(150); if (mine !== run) return;
    now = i; told = true; held = false;
    var h = house(); morph(houseLines(h), 1500);
    await wait(200); if (mine !== run) return; label(); stage.classList.remove('is-turning');
    await wait(850); if (mine !== run) return; drawFine(h); stage.classList.add('go-fine');
    await wait(500); if (mine !== run) return; await picture(); if (mine !== run) return;
    settled();
  }
  function atOpening() {
    var r = stage.getBoundingClientRect();
    document.body.classList.toggle('at-opening', Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.2 && Math.abs(r.top + r.height / 2 - innerHeight / 2) < innerHeight * 0.2);
  }
  function turn() {
    if (busy || held || chosen || document.hidden || document.querySelector('.hub[aria-expanded="true"]') || Date.now() - since < HOLD) return;
    if (stage.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) return;
    var r = stage.getBoundingClientRect();
    if (r.right < innerWidth * 0.5 || r.left > innerWidth * 0.5 || r.bottom < innerHeight * 0.5 || r.top > innerHeight * 0.5) return;   // looking elsewhere
    change((now + 1) % HOUSES.length);
  }
})();
