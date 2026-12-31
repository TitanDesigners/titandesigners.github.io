/* ==========================================================================
   project.js: one project's page. It travels sideways: scroll, swipe, drag or
   arrow keys. The text on the left stays; only the pictures travel. The words and pictures are in <slug>/index.html.
   ========================================================================== */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  var root = document.documentElement, road = $('.road'), track = $('.track'), sun = $('.sun'), sunIn = sun && $('input', sun), calm = TD.reducedMotion();
  WIDE.addEventListener('change', function () { location.reload(); });
  var side = root.classList.contains('side');
  var story = $('.story'), words = $('.words'), fixed = !root.classList.contains('phone');
  function room() { return road.clientWidth - (fixed ? story.offsetWidth : 0); }   // the width the pictures have
  function left(e) { var x = 0; while (e && e !== road) { x += e.offsetLeft; e = e.offsetParent; } return x; }   // measured from the start of the page, also while a part of it leans
  TD.page = { goTo: function (id) { var e = document.getElementById(id); if (e) goTo(e); } };   // the menu's "Plans" and "Gallery" travel along this page
  TD.hub.init();
  TD.hub.stepAside();   // arriving from another page, the menu button moves off the cards

  /* ---------- pictures: every photo of the page, in order, opens full screen (the opening photo and the day and night pair too) ---------- */
  var SHOTS = $$('.sun img, .hero img, .pic img'), PICS = SHOTS.map(function (im) { var c = im.closest('.pic'); return [im.getAttribute('src'), c ? $('.pic-cap', c).textContent : im.alt]; });
  function enlarge(im) { show(PICS, SHOTS.indexOf(im)); }
  $$('.pic').forEach(function (b) { b.addEventListener('click', function () { enlarge($('img', b)); }); });
  $$('.hero').forEach(function (h) {
    h.tabIndex = 0; h.setAttribute('role', 'button'); h.setAttribute('aria-label', 'Open this picture full screen: ' + $('img', h).alt);
    h.addEventListener('click', function () { enlarge($('img', h)); });
    h.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); enlarge($('img', h)); } });
  });
  $$('img').forEach(function (i) { i.draggable = false; i.decoding = 'async'; });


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
  if (sun) sunIn.addEventListener('input', function () { sunMine = true; sun.style.setProperty('--p', this.value + '%'); });
  /* on a phone the handle itself is pulled left and right; a tap on the picture opens the side that was tapped */
  if (sun && !fixed) {
    var grip = $('.sun__grip', sun), hold = null;
    var pull = function (e) { var r = sun.getBoundingClientRect(); sunMine = true; setSun(Math.round(TD.clamp((e.clientX - hold - r.left) / r.width * 100, 0, 100) * 10) / 10); };
    grip.addEventListener('pointerdown', function (e) { var l = $('.sun__line', sun).getBoundingClientRect(); hold = e.clientX - (l.left + l.width / 2); grip.setPointerCapture(e.pointerId); on = false; aim = null; e.stopPropagation(); });
    grip.addEventListener('pointermove', function (e) { if (hold !== null) pull(e); });
    ['pointerup', 'pointercancel'].forEach(function (n) { grip.addEventListener(n, function () { hold = null; }); });
    ['touchstart', 'touchend', 'click'].forEach(function (n) { grip.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
    sun.addEventListener('click', function (e) { var r = sun.getBoundingClientRect(); enlarge($(e.clientX - r.left > r.width * sunIn.value / 100 ? '.dusk' : 'img', sun)); });
  }
  /* it starts turning as the slider comes into view, wherever it stands on the page */
  var sunFrom = sun && side ? Math.max(0, left(sun) - road.clientWidth) : 0;
  function sunByTravel(pos) { if (!sun || sunMine) return; var end = side ? left(sun) - (fixed ? story.offsetWidth : 0) + sun.offsetWidth * 0.6 : sun.offsetHeight; setSun(dawn * (1 - TD.clamp((pos - sunFrom) / (end - sunFrom), 0, 1))); }
  if (sunFrom) dawn = 100; else if (calm || !sun) dawn = 60; else { var t0 = 0; requestAnimationFrame(function step(t) { t0 = t0 || t; var k = Math.min(1, Math.max(0, (t - t0 - 900) / 1800)); dawn = 100 - 38 * (1 - Math.pow(1 - k, 3)); sunByTravel(side ? road.scrollLeft : scrollY); if (k < 1) requestAnimationFrame(step); }); }

  /* ---------- the room buttons at the top: made from the data-room names in the page ---------- */
  var tabs = $('.rooms'), spots = $$('[data-room]'), here = null;
  spots.forEach(function (e) { var b = document.createElement('button'); b.type = 'button'; b.className = 'room'; b.textContent = e.dataset.room; b.onclick = function () { jump(e); }; e.tab = b; tabs.append(b); });
  function jump(e) {   /* a far room: skip most of the way and glide in only at the end, so nobody waits */
    var i = pics.indexOf(e); if (i > -1) pics.slice(i, i + 5).forEach(function (p) { $('img', p).loading = 'eager'; });
    goTo(e);
    var far = target - road.scrollLeft, near = room() * 0.5;
    if (Math.abs(far) > room() * 1.5) { cur = target - (far > 0 ? near : -near); road.scrollLeft = cur; }
  }
  function mark() {   /* the button of the room now beside the text is lit */
    var x = road.scrollLeft + (fixed ? story.offsetWidth : 0) + room() * 0.35, now = null;
    spots.forEach(function (e) { if (left(e) <= x) now = e; });
    if (now === here) return; here = now;
    spots.forEach(function (e) { if (e === now) e.tab.setAttribute('aria-current', 'true'); else e.tab.removeAttribute('aria-current'); });
    if (now) tabs.scrollTo({ left: now.tab.offsetLeft - (tabs.clientWidth - now.tab.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
  }

  /* ---------- travelling sideways ---------- */
  var pics = $$('.pic'), cur = 0, target = 0, on = false, last = 0, aim = null;
  function max() { return road.scrollWidth - road.clientWidth; }
  function paint() {
    var pos = side ? road.scrollLeft : scrollY, m = side ? max() : root.scrollHeight - innerHeight;
    $('.bar').style.transform = 'scaleX(' + (m > 0 ? pos / m : 0) + ')';
    sunByTravel(pos);
    mark();
    if (side && !calm) pics.map(function (p) { return p.getBoundingClientRect(); }).forEach(function (r, i) { if (r.right > -50 && r.left < innerWidth + 50) pics[i].style.setProperty('--px', (((r.left + r.width / 2) / innerWidth - 0.5) * 12).toFixed(2)); });
  }
  function run(t) {
    if (aim) target = TD.clamp(spot(aim), 0, max());   // the page can shift while it travels (a phone's address bar hiding), so keep aiming at the room itself
    var k = calm ? 1 : 1 - Math.exp(-Math.min(250, t - last) / 130); last = t;
    cur += (target - cur) * k;
    if (Math.abs(target - cur) < 0.5) { cur = target; on = false; aim = null; }
    road.scrollLeft = cur;
    if (on) requestAnimationFrame(run);
  }
  function go(x, el) { aim = el || null; target = TD.clamp(x, 0, max()); if (!on) { on = true; cur = road.scrollLeft; last = performance.now(); requestAnimationFrame(run); } }
  function spot(el) { return left(el) - (fixed ? story.offsetWidth : TD.tokenNum('--s-6')); }
  function goTo(el) { if (side) go(spot(el), el); else el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }
  if (side) {
    road.addEventListener('scroll', function () { if (!on) cur = target = road.scrollLeft; paint(); }, { passive: true });
    road.addEventListener('wheel', function (e) {
      if (e.ctrlKey || (hidden() && e.target.closest('.words'))) return; e.preventDefault();
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      go((on ? target : road.scrollLeft) + d * (e.deltaMode ? 32 : 1) * 1.3);
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if ($('dialog[open]') || document.body.classList.contains('hub-open') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      var w = innerWidth, from = on ? target : road.scrollLeft, a = { ArrowRight: 200, ArrowDown: 200, ArrowLeft: -200, ArrowUp: -200, PageDown: w * 0.8, PageUp: -w * 0.8 }[e.key];
      if (e.key === ' ' && !e.target.closest('button, a')) a = w * 0.8 * (e.shiftKey ? -1 : 1);
      if (a) { e.preventDefault(); go(from + a); }
      if (e.key === 'Home') { e.preventDefault(); go(0); } if (e.key === 'End') { e.preventDefault(); go(max()); }
    });
    /* drag the page with the mouse; a real drag never counts as a click, and it glides on when let go */
    var d = null, dragged = false;
    road.addEventListener('pointerdown', function (e) { dragged = false; if (e.pointerType !== 'mouse' || e.button || e.target === sunIn) return; on = false; aim = null; d = { x: e.clientX, s: road.scrollLeft, v: 0, lx: e.clientX, lt: e.timeStamp }; });
    window.addEventListener('pointermove', function (e) {
      if (!d) return; if (!e.buttons) { d = null; road.classList.remove('is-drag'); return; }   // let go outside the page: never stick to the mouse
      if (!dragged && Math.abs(e.clientX - d.x) < 6) return;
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
  more.onclick = function () { go(road.scrollLeft + room() * 0.8); };
  road.addEventListener('scroll', function () { if (!moved && road.scrollLeft > 40) { moved = true; more.classList.add('is-gone'); } }, { passive: true });
  function nudge(left) {
    if (moved || !left) return;
    more.classList.remove('is-gone');
    if (!calm && !document.hidden && !$('dialog[open]')) $$('.panel').forEach(function (p) { p.animate([{ transform: 'none' }, { transform: 'translateX(-' + TD.token('--s-8') + ')', offset: 0.45 }, { transform: 'none' }], { duration: 1500, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }); });
    setTimeout(function () { nudge(left - 1); }, 5500);
  }
  setTimeout(function () { nudge(3); }, 2600);

  road.addEventListener('touchstart', function () { on = false; aim = null; }, { passive: true });   // a finger on the page always takes over

  /* on a phone, swiping up or down also moves along the page (unless a card has its own hidden text to scroll) */
  var ts = null;
  road.addEventListener('touchstart', function (e) { var c = e.target.closest('.words, .sheet'); ts = e.touches.length === 1 && !(c && !(c === words && !fixed) && c.scrollHeight > c.clientHeight + 2) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  road.addEventListener('touchend', function (e) { if (!ts) return; var dx = e.changedTouches[0].clientX - ts.x, dy = e.changedTouches[0].clientY - ts.y; ts = null; if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.5) go(road.scrollLeft + (dy < 0 ? 1 : -1) * room() * 0.86); }, { passive: true });

  /* if the description is taller than its space, it scrolls by itself and fades out at the bottom */
  function hidden() { return words && words.scrollHeight > words.clientHeight + 2; }
  function fade() { if (words) words.classList.toggle('has-more', words.scrollTop + words.clientHeight < words.scrollHeight - 2); }
  if (words) { words.addEventListener('scroll', fade, { passive: true }); new ResizeObserver(fade).observe(words); document.fonts.ready.then(fade); }

  /* on a phone the card shows how the text begins; "Read more" opens all of it, with the facts, at a comfortable size */
  if (words && !fixed) {
    var reader = document.createElement('dialog'), open = document.createElement('button'), title = $('h1', story).textContent;
    reader.className = 'reader'; reader.setAttribute('aria-label', 'About ' + title);
    reader.innerHTML = '<div class="reader__top"><h2></h2><button class="btn btn--outline" type="button">Close</button></div><div class="reader__text" tabindex="0"></div>';
    $('h2', reader).textContent = title;
    [$('.t-tagline', story)].concat($$('p', words), $('.facts', story)).forEach(function (e) { if (e) $('.reader__text', reader).append(e.cloneNode(true)); });
    document.body.append(reader);
    open.type = 'button'; open.className = 'btn btn--outline words-more'; open.textContent = 'Read more';
    open.onclick = function () { reader.showModal(); $('.reader__text', reader).scrollTop = 0; };
    $('.btn', reader).onclick = function () { reader.close(); };
    reader.addEventListener('click', function (e) { if (e.target === reader) reader.close(); });   // a tap beside the panel closes it
    words.removeAttribute('tabindex'); words.after(open);
  }

  /* plans: each .plan names its pictures (data-plan, with -plan.jpg and -3d.jpg) and its home (data-name) */
  var PLANS = $$('.plan').reduce(function (a, p) { return a.concat([[p.dataset.plan + '-plan.jpg', p.dataset.name], [p.dataset.plan + '-3d.jpg', p.dataset.name + ', 3D']]); }, []);
  $$('.plan').forEach(function (p) {
    var im = $('.plan__pic img', p), chips = $$('.chip', p), v = 'plan';
    function press() { chips.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === v); }); }
    chips.forEach(function (b) { b.onclick = function () {
      if (v === b.dataset.v) return;
      v = b.dataset.v; press();
      im.src = p.dataset.plan + '-' + v + '.jpg'; im.alt = p.dataset.name + (v === '3d' ? ', 3D view' : ', furnished floor plan');
      if (!calm) im.animate([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }; });
    $('.plan__pic', p).onclick = function () { show(PLANS, PLANS.findIndex(function (x) { return x[0] === p.dataset.plan + '-' + v + '.jpg'; })); };
    press();
  });
  /* large view: three pictures side by side, the open one in the middle. Swipe (or drag with the mouse) to go left and right; the arrow keys and the scroll wheel work too */
  var dlg = $('dialog'), mid = $('.lb__mid', dlg), slides = $$('img', mid), seen;
  function fill(im, i) { var p = seen.list[(i + seen.list.length) % seen.list.length]; if (im.getAttribute('src') !== p[0]) im.src = p[0]; im.alt = p[1]; }
  function lay(dx, glide) { slides.forEach(function (im, k) { im.style.transition = glide && !calm ? 'transform var(--t-base) var(--ease)' : 'none'; im.style.transform = 'translateX(calc(' + (k - 1) + ' * (100% + var(--s-6)) + ' + dx + 'px))'; im.setAttribute('aria-hidden', k !== 1); }); }
  function label() { var n = seen.list.length; $('#lbc').textContent = seen.list[seen.i][1]; $('#lbn').textContent = (seen.i + 1) + ' / ' + n; }
  function show(list, i) { seen = { list: list, i: i }; slides.forEach(function (im, k) { fill(im, i + k - 1); }); lay(0); label(); if (!dlg.open) dlg.showModal(); }
  function step(way) {
    seen.i = (seen.i + way + seen.list.length) % seen.list.length;
    if (way > 0) slides.push(slides.shift()); else slides.unshift(slides.pop());
    lay(0, true);
    var far = slides[way > 0 ? 2 : 0]; far.style.transition = 'none'; fill(far, seen.i + way);   // the picture that waits outside moves unseen
    label();
  }
  var sw = null;
  function zoomed() { return window.visualViewport && visualViewport.scale > 1.02; }
  if (window.visualViewport) visualViewport.addEventListener('resize', function () { mid.classList.toggle('is-zoomed', zoomed()); });   // zoomed in with two fingers: one finger moves around the picture
  mid.addEventListener('pointerdown', function (e) { if (sw) { sw = null; lay(0, true); return; } if (e.button || zoomed() || !e.isPrimary) return; sw = { id: e.pointerId, x: e.clientX, dx: 0, t: e.timeStamp }; mid.setPointerCapture(e.pointerId); });
  mid.addEventListener('pointermove', function (e) { if (!sw || e.pointerId !== sw.id) return; sw.dx = e.clientX - sw.x; lay(sw.dx); });
  mid.addEventListener('pointerup', function (e) { if (!sw || e.pointerId !== sw.id) return; var dx = sw.dx, fast = Math.abs(dx) / Math.max(1, e.timeStamp - sw.t) > 0.4; sw = null; if (Math.abs(dx) > mid.clientWidth * 0.2 || (fast && Math.abs(dx) > 24)) step(dx < 0 ? 1 : -1); else lay(0, true); });
  mid.addEventListener('pointercancel', function () { if (sw) { sw = null; lay(0, true); } });
  var rolled = 0;
  mid.addEventListener('wheel', function (e) { if (e.ctrlKey) return; e.preventDefault(); var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, now = performance.now(); if (Math.abs(d) < 8 || now - rolled < 450) return; rolled = now; step(d > 0 ? 1 : -1); }, { passive: false });
  $('[data-x]').onclick = function () { dlg.close(); };
  dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
})();
