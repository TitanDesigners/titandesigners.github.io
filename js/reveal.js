/* ==========================================================================
   reveal.js — "unfold" (guide 4.5)
   Cards fade in and rise 12 px, 80 ms apart, the first time their cluster
   comes into view. With reduced motion, nothing animates.
   ========================================================================== */
(function () {
  'use strict';

  var TD = window.TD;

  TD.reveal = {
    init: function () {
      var clusters = document.querySelectorAll('[data-cluster]');
      if (TD.reducedMotion() || !('IntersectionObserver' in window)) return;

      var gap = TD.tokenMs('--stagger-card');
      clusters.forEach(function (c) {
        c.querySelectorAll('.card, .ptile').forEach(function (card) { card.classList.add('is-pending'); });
      });

      var io = new IntersectionObserver(function (entries) {
        var n = 0;
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          entry.target.querySelectorAll('.card.is-pending, .ptile.is-pending').forEach(function (card) {
            card.style.setProperty('--reveal-delay', (n++ * gap) + 'ms');
            card.classList.remove('is-pending');
            card.classList.add('is-revealed');
          });
        });
      });
      clusters.forEach(function (c) { io.observe(c); });
    }
  };
})();
