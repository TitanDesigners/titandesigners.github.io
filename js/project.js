/* ==========================================================================
   project.js: one project's page. It travels sideways: scroll, swipe, drag or
   arrow keys. The words and pictures are in projects/<slug>/index.html.
   ========================================================================== */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  var root = document.documentElement, road = $('.road'), track = $('.track'), sun = $('.sun'), sunIn = $('input', sun), calm = TD.reducedMotion();
  WIDE.addEventListener('change', function () { location.reload(); });
  var side = root.classList.contains('side');
  TD.page = { goTo: function (id) { var e = document.getElementById(id); if (e) goTo(e); } };   // the menu's "Plans", "Gallery" and "Enquire" travel along this page
  TD.hub.init();
  TD.hub.stepAside();   // arriving from another page, the menu button moves off the cards

  /* ---------- pictures ---------- */
  var PICS = $$('.pic').map(function (b, i) { b.addEventListener('click', function () { show(PICS, i); }); return [$('img', b).getAttribute('src'), $('.pic-cap', b).textContent]; });
  $$('img').forEach(function (i) { i.draggable = false; });

  /* the closing line arrives word by word */
  var line = $('.calm p'); line.innerHTML = line.textContent.split(' ').map(function (w, i) { return '<span data-in style="--i:' + i + '">' + w + '</span>'; }).join(' ');

  /* ---------- arriving ---------- */
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target);
    /* once it has arrived, drop the delay so hovering reacts at once */
    setTimeout(function () { e.target.style.transitionDelay = '0ms'; }, 2000); } }); }, { threshold: 0.12 });
  /* "fold" pieces are clipped to nothing at first, so watch their section instead */
  $$('[data-in]').forEach(function (e) { if (e.dataset.in !== 'fold') io.observe(e); });
  var fo = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.querySelector('[data-in="fold"]').classList.add('is-in'); fo.unobserve(e.target); } }); }, { threshold: 0.25 });
  $$('.panel').forEach(function (p) { if ($('[data-in="fold"]', p)) fo.observe(p); });

  /* ---------- day to dusk: falls as you travel, until the visitor takes the handle ---------- */
  var sunMine = false, dawn = 100;
  function setSun(v) { sun.style.setProperty('--p', v + '%'); sunIn.value = v; }
  sunIn.addEventListener('input', function () { sunMine = true; sun.style.setProperty('--p', this.value + '%'); });
  function sunByTravel(pos) { if (sunMine) return; var end = side ? sun.offsetLeft + sun.offsetWidth * 0.6 : sun.offsetHeight; setSun(Math.max(0, dawn * (1 - Math.max(0, pos) / end))); }
  if (calm) dawn = 60; else { var t0 = 0; requestAnimationFrame(function step(t) { t0 = t0 || t; var k = Math.min(1, Math.max(0, (t - t0 - 900) / 1800)); dawn = 100 - 38 * (1 - Math.pow(1 - k, 3)); sunByTravel(side ? road.scrollLeft : scrollY); if (k < 1) requestAnimationFrame(step); }); }

  /* ---------- travelling sideways ---------- */
  var pics = $$('.pic'), cur = 0, target = 0, on = false, last = 0;
  function max() { return road.scrollWidth - road.clientWidth; }
  function paint() {
    var pos = side ? road.scrollLeft : scrollY, m = side ? max() : root.scrollHeight - innerHeight;
    $('.bar').style.transform = 'scaleX(' + (m > 0 ? pos / m : 0) + ')';
    sunByTravel(pos);
    if (side && !calm) pics.forEach(function (p) { var r = p.getBoundingClientRect(); if (r.right > -50 && r.left < innerWidth + 50) p.style.setProperty('--px', (((r.left + r.width / 2) / innerWidth - 0.5) * 12).toFixed(2)); });
  }
  function run(t) {
    var k = calm ? 1 : 1 - Math.exp(-Math.min(64, t - last) / 130); last = t;
    cur += (target - cur) * k;
    if (Math.abs(target - cur) < 0.5) { cur = target; on = false; }
    road.scrollLeft = cur;
    if (on) requestAnimationFrame(run);
  }
  function go(x) { target = TD.clamp(x, 0, max()); if (!on) { on = true; cur = road.scrollLeft; last = performance.now(); requestAnimationFrame(run); } }
  function goTo(el) { if (side) go(el.offsetLeft - TD.tokenNum('--s-6')); else el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }
  if (side) {
    road.addEventListener('scroll', function () { if (!on) cur = target = road.scrollLeft; paint(); }, { passive: true });
    road.addEventListener('wheel', function (e) {
      if (e.ctrlKey) return; e.preventDefault();
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      go((on ? target : road.scrollLeft) + d * (e.deltaMode ? 32 : 1) * 1.3);
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if ($('dialog').open || document.body.classList.contains('hub-open') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      var w = innerWidth, from = on ? target : road.scrollLeft, a = { ArrowRight: 200, ArrowDown: 200, ArrowLeft: -200, ArrowUp: -200, PageDown: w * 0.8, PageUp: -w * 0.8 }[e.key];
      if (e.key === ' ' && !e.target.closest('button, a')) a = w * 0.8 * (e.shiftKey ? -1 : 1);
      if (a) { e.preventDefault(); go(from + a); }
      if (e.key === 'Home') { e.preventDefault(); go(0); } if (e.key === 'End') { e.preventDefault(); go(max()); }
    });
    /* drag the page with the mouse; a real drag never counts as a click, and it glides on when let go */
    var d = null, dragged = false;
    road.addEventListener('pointerdown', function (e) { dragged = false; if (e.pointerType !== 'mouse' || e.button || e.target === sunIn) return; on = false; d = { x: e.clientX, s: road.scrollLeft, v: 0, lx: e.clientX, lt: e.timeStamp }; });
    window.addEventListener('pointermove', function (e) {
      if (!d) return; if (!dragged && Math.abs(e.clientX - d.x) < 6) return;
      dragged = true; road.classList.add('is-drag'); road.scrollLeft = d.s - (e.clientX - d.x);
      var dt = e.timeStamp - d.lt; if (dt > 0) { d.v = d.v * 0.6 + 0.4 * (d.lx - e.clientX) / dt; d.lx = e.clientX; d.lt = e.timeStamp; }
    });
    window.addEventListener('pointerup', function (e) { if (d && dragged && e.timeStamp - d.lt < 80) go(road.scrollLeft + TD.clamp(d.v * 220, -420, 420)); d = null; road.classList.remove('is-drag'); });
    road.addEventListener('click', function (e) { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);
    window.addEventListener('resize', paint);
  } else window.addEventListener('scroll', paint, { passive: true });
  paint();

  /* ---------- the nudge: the page leans a little to the left and back, until the visitor has moved ---------- */
  var more = $('.more-right'), moved = false, touch = matchMedia('(pointer: coarse)').matches;
  $('span', more).textContent = touch ? 'Swipe' : 'Scroll';
  more.setAttribute('aria-label', 'Move on to the right');
  more.onclick = function () { go(road.scrollLeft + road.clientWidth * 0.8); };
  road.addEventListener('scroll', function () { if (!moved && road.scrollLeft > 40) { moved = true; more.classList.add('is-gone'); } }, { passive: true });
  function nudge(left) {
    if (moved || !left) return;
    more.classList.remove('is-gone');
    if (!calm && !document.hidden && !$('dialog').open) track.animate([{ transform: 'none' }, { transform: 'translateX(-' + TD.token('--s-8') + ')', offset: 0.45 }, { transform: 'none' }], { duration: 1500, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
    setTimeout(function () { nudge(left - 1); }, 5500);
  }
  setTimeout(function () { nudge(3); }, 2600);

  /* on a phone, swiping up or down also moves along the page (unless a card has its own hidden text to scroll) */
  var ts = null;
  road.addEventListener('touchstart', function (e) { var c = e.target.closest('.sheet'); ts = e.touches.length === 1 && !(c && c.scrollHeight > c.clientHeight + 2) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  road.addEventListener('touchend', function (e) { if (!ts) return; var dx = e.changedTouches[0].clientX - ts.x, dy = e.changedTouches[0].clientY - ts.y; ts = null; if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.5) go(road.scrollLeft + (dy < 0 ? 1 : -1) * road.clientWidth * 0.86); }, { passive: true });

  /* numbered features */
  function pin(n) { $$('[data-pin]').forEach(function (e) { e.classList.toggle('is-on', e.dataset.pin === n); }); }
  $$('[data-pin]').forEach(function (e) { ['mouseenter', 'focus', 'click'].forEach(function (v) { e.addEventListener(v, function () { pin(e.dataset.pin); }); }); });
  pin('1');

  /* plans */
  var PLANS = JSON.parse($('#plans').textContent);   // listed in the page itself
  var st = { lvl: $$('button.lvl')[1], i: 0, v: 'plan' };
  function drawPlan() {
    var set = PLANS[st.lvl.dataset.level], p = set[st.i];
    $$('button.lvl').forEach(function (b) { b.classList.toggle('is-on', b === st.lvl); b.setAttribute('aria-pressed', b === st.lvl); });
    $('#which').innerHTML = '';
    set.forEach(function (x, i) { var b = document.createElement('button'); b.className = 'chip'; b.textContent = x[1]; b.setAttribute('aria-pressed', i === st.i); b.onclick = function () { st.i = i; drawPlan(); }; $('#which').append(b); });
    $$('#view .chip').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === st.v); });
    var im = $('.plan__pic img'); im.src = p[0] + '-' + st.v + '.jpg'; if (!calm) im.animate([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); im.alt = p[1] + (st.v === '3d' ? ', 3D view' : ', furnished floor plan with numbered rooms');
  }
  $$('button.lvl').forEach(function (b) { b.onclick = function () { st.lvl = b; st.i = 0; drawPlan(); }; });
  $$('#view .chip').forEach(function (b) { b.onclick = function () { st.v = b.dataset.v; drawPlan(); }; });
  drawPlan();
  /* large view */
  var dlg = $('dialog'), seen;
  function show(list, i) { seen = { list: list, i: (i + list.length) % list.length }; var p = list[seen.i]; var im = $('img', dlg); im.src = p[0]; im.alt = p[1]; $('#lbc').textContent = p[1]; $('#lbn').textContent = (seen.i + 1) + ' / ' + list.length; if (!dlg.open) dlg.showModal(); }
  $('.plan__pic').onclick = function () { var l = PLANS.apt.concat(PLANS.pent).reduce(function (a, p) { return a.concat([[p[0] + '-plan.jpg', p[1]], [p[0] + '-3d.jpg', p[1] + ', 3D']]); }, []); var k = PLANS[st.lvl.dataset.level][st.i][0] + '-' + st.v + '.jpg'; show(l, l.findIndex(function (x) { return x[0] === k; })); };
  $('[data-x]').onclick = function () { dlg.close(); };
  $$('[data-go]').forEach(function (b) { b.onclick = function () { show(seen.list, seen.i + +b.dataset.go); }; });
  dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(seen.list, seen.i + 1); if (e.key === 'ArrowLeft') show(seen.list, seen.i - 1); });
  dlg.addEventListener('click', function (e) { if (e.target.classList.contains('lb__mid')) dlg.close(); });
})();
