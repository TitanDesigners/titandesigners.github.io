/* ==========================================================================
   glimpses.js — project windows around the logo on Home (Teja, 16.12.2026)
   Windows ("slots") are listed in index.html. At least three always show a
   project's cover photo; after a while a new one appears in another window and
   then an old one fades away. Clicking one opens that
   project's page. Projects come from data/projects.json (only those with a
   cover photo). Hovering a window keeps it open.
   With reduced motion, a fixed set shows and nothing changes.
   The same projects are always reachable through the Projects page, so the
   windows are left out of the keyboard and screen-reader route.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD;
  var slots = [], projects = [];
  var showing = new Map();   // window -> project slug
  var queue = [];            // projects in the order they will appear
  var lastGone = '', lastSlot = null, swapping = false;

  TD.glimpses = {
    /* before the canvas starts, so it can put the windows in place */
    place: function () {
      slots = Array.prototype.slice.call(document.querySelectorAll('[data-glimpse]'));
      place();
      window.addEventListener('resize', place);
    },
    init: function () {
      if (!slots.length) return;
      fetch('/data/projects.json', { cache: 'no-cache' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          projects = (data.projects || []).filter(function (p) { return p.launch && p.cover && p.cover.file; });
          if (!projects.length) return;
          start();
        })
        .catch(function (err) { console.error('[glimpses] could not load data/projects.json:', err); });
    }
  };

  /* ---------- where the windows sit ----------
     Each window gives its centre as a share of half the opening screen
     (0 = the logo, 1 = the edge), so all of them are on screen when the page
     opens, on any screen. data-fx / data-fy: wide screens; data-tx / data-ty:
     tall screens (phones). Sizes follow the screen too. */
  function place() {
    var w = window.innerWidth, h = window.innerHeight, tall = h > w;
    var zoom = TD.tokenNum(w < 600 ? '--zoom-start-phone' : w < 1024 ? '--zoom-start-tablet' : '--zoom-start');
    var halfW = w / 2 / zoom, halfH = h / 2 / zoom;
    var k = tall ? Math.min(halfW / 375, halfH / 812) : Math.min(halfW / 720, halfH / 410);
    k = Math.max(0.6, Math.min(1.35, k));
    slots.forEach(function (s) {
      var d = s.dataset;
      d.x = halfW * (tall ? d.tx : d.fx);
      d.y = halfH * (tall ? d.ty : d.fy);
      d.w = Math.round(d.sw * k);
      d.h = Math.round(d.sh * k);
    });
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* next project that is not already showing, and preferably not the one that just left */
  function nextProject() {
    var shown = Array.from(showing.values()), fallback = null;
    for (var tries = 0; tries < projects.length * 2; tries++) {
      if (!queue.length) queue = shuffle(projects);
      var p = queue.shift();
      if (shown.indexOf(p.slug) !== -1) continue;
      if (p.slug !== lastGone) return p;
      fallback = p;
    }
    return fallback;
  }

  function fill(slot, p) {
    var base = '/assets/projects/' + p.cover.file;
    slot.href = p.page || '/projects/';  // projects without their own page yet open the Projects canvas
    slot.innerHTML =
      '<span class="pic-img"><img src="' + base + '-400.jpg" srcset="' + base + '-400.jpg 400w, ' + base + '-800.jpg 800w"' +
      ' sizes="' + slot.dataset.w + 'px" alt="" draggable="false"></span>' +
      '<span class="pic-cap">' + p.code + ' · ' + p.name + '</span>';
    showing.set(slot, p.slug);
  }

  /* "then" runs once the new picture has fully faded in */
  function show(slot, then) {
    var p = nextProject();
    if (!p) return false;
    fill(slot, p);
    slot._hideAt = 0;
    var img = slot.querySelector('img'), done = false;
    function reveal() {
      if (done) return;
      done = true;
      requestAnimationFrame(function () { slot.classList.add('is-on'); });
      /* a little variation, so the windows do not all want to leave together */
      slot._hideAt = Date.now() + TD.tokenMs('--glimpse-show') + Math.random() * 1500;
      if (then) setTimeout(then, TD.tokenMs('--glimpse-fade') * 1.5); // a little overlap
    }
    if (img.complete) reveal();
    else { img.addEventListener('load', reveal); img.addEventListener('error', reveal); }
    return true;
  }

  function hide(slot) {
    slot.classList.remove('is-on');
    lastGone = showing.get(slot);
    lastSlot = slot;
    showing.delete(slot);
    slot._hideAt = 0;
    slot._freeAt = Date.now() + TD.tokenMs('--glimpse-fade');
  }

  function solid(s) { return parseFloat(getComputedStyle(s).opacity) > 0.97; }

  function onScreen(s) {
    var r = s.getBoundingClientRect();
    var w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
    var h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    return w > r.width / 2 && h > r.height / 2;
  }

  /* The rhythm (Teja, 22.12.2026): there are always at least 3 pictures around
     the logo. When one has had its time, a new one first appears in an empty
     window, and only then does the old one fade away. If the canvas has been
     moved, the windows that are still on the screen are used first. */
  function step() {
    if (document.hidden || swapping) return;
    var now = Date.now(), min = TD.tokenNum('--glimpse-min');
    var free = slots.filter(function (s) { return !showing.has(s) && now >= (s._freeAt || 0); });
    var seenFree = free.filter(onScreen);
    var shown = Array.from(showing.keys()), seen = shown.filter(onScreen);

    /* too few on the screen: fill up at once */
    while (seen.length < min && seenFree.length) {
      var s = take(seenFree);
      /* one that nobody can see gives up its place */
      if (showing.size > min) { var away = shown.filter(function (o) { return showing.has(o) && !onScreen(o); })[0]; if (away) hide(away); }
      if (!show(s)) return;
      seen.push(s);
    }
    while (showing.size < min) { // nothing on the screen (another section is open): keep the set ready
      free = slots.filter(function (o) { return !showing.has(o) && now >= (o._freeAt || 0); });
      if (!free.length || !show(take(free))) return;
    }

    /* one swap at a time, never the window someone is pointing at */
    var due = seen.filter(function (o) { return o._hideAt && now >= o._hideAt && !o.matches(':hover'); })
      .sort(function (a, b) { return a._hideAt - b._hideAt; })[0];
    if (!due) return;
    if (seen.length > min) { // more than needed: this one can simply go, once enough others are fully there
      if (seen.filter(function (o) { return o !== due && solid(o); }).length >= min) hide(due);
      return;
    }
    if (!seenFree.length) return;
    swapping = true;
    var fresh = take(seenFree);
    if (!show(fresh, function gone() {
      if (!solid(fresh)) { setTimeout(gone, 100); return; } // a slow device: wait until the new one is really there
      hide(due);
      swapping = false;
    })) swapping = false;
  }

  /* any of these windows, but not the one that emptied last if there is a choice */
  function take(list) {
    var pick = list.filter(function (s) { return s !== lastSlot; });
    var s = (pick.length ? pick : list)[Math.floor(Math.random() * (pick.length || list.length))];
    list.splice(list.indexOf(s), 1);
    return s;
  }

  function start() {
    if (TD.reducedMotion()) {
      /* nothing moves: show a fixed set */
      queue = projects.slice();
      slots.slice(0, TD.tokenNum('--glimpse-min')).forEach(function (s) { fill(s, nextProject()); s.classList.add('is-on'); });
      return;
    }
    /* the first three light up together, spread around the logo */
    slots.slice(0, TD.tokenNum('--glimpse-min')).forEach(function (s) { show(s); });
    setInterval(step, TD.tokenMs('--glimpse-step'));
  }
})();
