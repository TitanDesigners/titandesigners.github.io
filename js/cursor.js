/* Drawing-lines cursor (chosen by Teja, 22.12.2026): two thin lines cross the
   screen at the pointer, with a small box where they meet and, on the canvas,
   the position beside it. Mouse only: nothing is made until a mouse moves.
   Over form fields, the map and pop-up windows the normal cursor comes back. */
(function () {
  var root = document.documentElement;
  var NORMAL = 'input, textarea, select, iframe, dialog';
  var LINK = 'a[href], button, summary, [role="button"]';
  var el, text, x = 0, y = 0, over = null, inside = false, queued = false;

  function make() {
    el = document.createElement('div');
    el.className = 'cross t-label';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="cross__box"></i><span class="cross__pos"></span>';
    text = el.lastChild;
    text.hidden = !TD.canvas || !document.querySelector('.canvas');
    document.body.append(el);
    if (!text.hidden) TD.canvas.onChange(queue); // the canvas can move while the mouse is still
  }

  function at(sel) { return !!(over && over.closest && over.closest(sel)); }

  function draw() {
    queued = false;
    var on = inside && !at(NORMAL);
    root.classList.toggle('has-cross', on);
    if (!on) return;
    el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    el.classList.toggle('is-link', at(LINK));
    if (text.hidden) return;
    var c = TD.canvas.camera();
    text.textContent = 'X ' + Math.round(c.x + (x - innerWidth / 2) / c.zoom).toLocaleString('en-IN') +
      '  Y ' + Math.round(c.y + (y - innerHeight / 2) / c.zoom).toLocaleString('en-IN');
    /* near the right and bottom edges the text moves to the other side */
    el.classList.toggle('is-left', x + text.offsetWidth * 1.5 > innerWidth);
    el.classList.toggle('is-up', y + text.offsetHeight * 2 > innerHeight);
  }

  function queue() {
    if (!queued && el) { queued = true; requestAnimationFrame(draw); }
  }

  function move(e) {
    if (e.pointerType !== 'mouse') { inside = false; queue(); return; }
    if (!el) make();
    inside = true; x = e.clientX; y = e.clientY; over = e.target;
    queue();
  }

  addEventListener('pointermove', move, { capture: true, passive: true });
  addEventListener('pointerover', move, { capture: true, passive: true }); // also tells us when the mouse enters the map
  root.addEventListener('mouseleave', function () { inside = false; queue(); });
})();
