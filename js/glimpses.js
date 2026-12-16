/* ==========================================================================
   glimpses.js — project windows around the logo on Home (Teja, 16.12.2026)
   Windows ("slots") are placed on the canvas in index.html. A few at a time,
   each slowly shows a project's cover photo for a while, then fades away,
   and another project appears in another window. Clicking one opens that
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
  var showing = new Map();   // slot element -> project slug
  var queue = [];            // projects in the order they will appear
  var stepTimer = 0;

  TD.glimpses = {
    init: function () {
      slots = Array.prototype.slice.call(document.querySelectorAll('[data-glimpse]'));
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

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* next project that is not already showing, and preferably not one that just left */
  var recent = [];
  function nextProject() {
    var shown = Array.from(showing.values());
    var fallback = null;
    for (var tries = 0; tries < projects.length * 2; tries++) {
      if (!queue.length) queue = shuffle(projects);
      var p = queue.shift();
      if (shown.indexOf(p.slug) !== -1) continue;
      if (recent.indexOf(p.slug) === -1) return p;
      if (!fallback) fallback = p;
    }
    return fallback;
  }

  function fill(slot, p) {
    var base = '/assets/projects/' + p.cover.file;
    slot.href = '/projects/' + p.slug + '/';
    slot.innerHTML =
      '<span class="glimpse__img"><img src="' + base + '-400.jpg" srcset="' + base + '-400.jpg 400w, ' + base + '-800.jpg 800w"' +
      ' sizes="' + slot.dataset.w + 'px" alt="" draggable="false"></span>' +
      '<span class="glimpse__cap t-label">' + p.code + ' · ' + p.name + '</span>';
    showing.set(slot, p.slug);
  }

  function show(slot) {
    var p = nextProject();
    if (!p) return;
    fill(slot, p);
    var img = slot.querySelector('img');
    var reveal = function () { slot.classList.add('is-on'); };
    if (img.complete) requestAnimationFrame(reveal); else img.addEventListener('load', reveal, { once: true });
    /* a little variation, so the windows do not all leave at the same moment */
    slot._hideAt = Date.now() + TD.tokenMs('--glimpse-show') + Math.random() * 1500;
  }

  function hide(slot) {
    slot.classList.remove('is-on');
    recent.push(showing.get(slot));  // this project rests for a turn
    if (recent.length > 1) recent.shift();
    showing.delete(slot);
    hiddenLog.push(slot);            // so the next project appears somewhere else
    if (hiddenLog.length > 3) hiddenLog.shift();
    slot._hideAt = 0;
    setTimeout(function () { if (!showing.has(slot)) { slot.innerHTML = ''; slot.removeAttribute('href'); } }, TD.tokenMs('--glimpse-fade'));
  }

  /* The rhythm (Teja, 16.12.2026): there is always at least one window showing.
     Each time one fades away, up to two new ones appear elsewhere (never more
     than --glimpse-max at once), so the space around the logo is never empty. */
  function step() {
    if (document.hidden) return;
    var now = Date.now(), left = 0;
    /* windows whose time is up fade away, unless someone is pointing at them */
    slots.forEach(function (s) {
      if (showing.has(s) && s._hideAt && now >= s._hideAt && !s.matches(':hover')) { hide(s); left++; }
    });
    var want = left * 2;
    if (showing.size === 0) want = Math.max(want, 1);
    var max = TD.tokenNum('--glimpse-max');
    while (want-- > 0 && showing.size < max) {
      var free = slots.filter(function (s) { return !showing.has(s) && !s.classList.contains('is-on') && hiddenLog.indexOf(s) === -1; });
      if (!free.length) free = slots.filter(function (s) { return !showing.has(s) && !s.classList.contains('is-on'); });
      if (!free.length) break;
      show(free[Math.floor(Math.random() * free.length)]);
    }
  }

  var hiddenLog = [];        // windows that just emptied, so new projects appear elsewhere

  function start() {
    if (TD.reducedMotion()) {
      /* nothing moves: show a fixed set */
      var max = TD.tokenNum('--glimpse-max');
      queue = projects.slice();
      slots.slice(0, max).forEach(function (s) { fill(s, nextProject() || projects[0]); s.classList.add('is-on'); });
      return;
    }
    /* one window lights up right away, a second shortly after, then the rhythm takes over */
    show(slots[0]);
    setTimeout(function () { if (showing.size < 2) show(slots[2 % slots.length]); }, 1200);
    stepTimer = setInterval(step, TD.tokenMs('--glimpse-step'));
  }
})();
