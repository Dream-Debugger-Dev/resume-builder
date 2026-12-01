// ===== ResumeForge landing + legal pages: theme toggle, mobile menu =====
(function () {
  'use strict';
  var root = document.documentElement;
  var themeBtn = document.getElementById('theme-toggle');

  function paint() {
    var dark = root.getAttribute('data-theme') === 'dark';
    if (themeBtn) {
      themeBtn.innerHTML = '<i class="fas fa-' + (dark ? 'sun' : 'moon') + '" aria-hidden="true"></i>';
      themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    }
  }
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) { /* storage blocked: the choice just is not remembered */ }
      paint();
    });
    paint();
  }

  var nav = document.getElementById('lp-mobile-nav');
  var open = document.getElementById('lp-mobile-menu');
  var close = document.getElementById('lp-mobile-close');
  if (nav && open && close) {
    var setOpen = function (on) {
      nav.classList.toggle('open', on);
      open.setAttribute('aria-expanded', on ? 'true' : 'false');
      document.body.style.overflow = on ? 'hidden' : '';
      if (on) close.focus(); else open.focus();
    };
    open.addEventListener('click', function () { setOpen(true); });
    close.addEventListener('click', function () { setOpen(false); });
    nav.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('open'); open.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false); });
  }

  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());
})();
