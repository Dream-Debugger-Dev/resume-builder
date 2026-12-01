// ===== Shared UI behaviour: dialogs and dropdown menus =====
(function (root) {
  'use strict';
  const doc = root.document;
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);

  const Modals = {
    stack: [],
    open(el) {
      if (!el || this.stack.includes(el)) return;
      // Safari and mouse clicks do not always focus a button, so fall back to the last element that was pressed
      const ae = doc.activeElement;
      el._returnFocus = ae && ae !== doc.body ? ae : (this.lastPressed && doc.contains(this.lastPressed) ? this.lastPressed : null);
      el.classList.add('active');
      this.stack.push(el);
      doc.body.classList.add('modal-open');
      const target = el.querySelector('[data-autofocus]') || el.querySelector('.modal-body button, .modal-body input, .modal-body textarea') || el.querySelector('.modal-close');
      setTimeout(() => { if (target && target.focus) target.focus(); }, 30);
    },
    close(el) {
      if (!el) return;
      el.classList.remove('active');
      this.stack = this.stack.filter((x) => x !== el);
      if (!this.stack.length) doc.body.classList.remove('modal-open');
      const back = el._returnFocus;
      el._returnFocus = null;
      if (back && back.focus && doc.contains(back)) back.focus();
    },
    closeTop() { this.close(this.stack[this.stack.length - 1]); },
    init() {
      doc.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('button, a, [tabindex]'); if (b) this.lastPressed = b; }, true);
      doc.querySelectorAll('.modal-overlay').forEach((ov) => {
        ov.addEventListener('mousedown', (e) => { if (e.target === ov) this.close(ov); });
        ov.querySelectorAll('.modal-close').forEach((b) => b.addEventListener('click', () => this.close(ov)));
      });
      doc.addEventListener('keydown', (e) => {
        if (!this.stack.length) return;
        const top = this.stack[this.stack.length - 1];
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(top); return; }
        if (e.key !== 'Tab') return;
        const items = Array.from(top.querySelectorAll(FOCUSABLE)).filter(visible);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (doc.activeElement === first || !top.contains(doc.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (doc.activeElement === last || !top.contains(doc.activeElement))) { e.preventDefault(); first.focus(); }
      });
    }
  };

  const Menus = {
    closeAll(except) {
      doc.querySelectorAll('.menu.open').forEach((m) => {
        if (m === except) return;
        m.classList.remove('open');
        const b = m.parentElement.querySelector('[aria-haspopup]');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    },
    init() {
      doc.querySelectorAll('.menu-wrap').forEach((wrap) => {
        const btn = wrap.querySelector('[aria-haspopup]');
        const menu = wrap.querySelector('.menu');
        if (!btn || !menu) return;
        const items = () => Array.from(menu.querySelectorAll('.menu-item'));
        const open = (focusFirst) => {
          this.closeAll(menu);
          menu.classList.add('open');
          btn.setAttribute('aria-expanded', 'true');
          if (focusFirst) { const f = items()[0]; if (f) f.focus(); }
        };
        const close = (returnFocus) => {
          menu.classList.remove('open');
          btn.setAttribute('aria-expanded', 'false');
          if (returnFocus) btn.focus();
        };
        btn.addEventListener('click', (e) => { e.stopPropagation(); if (menu.classList.contains('open')) close(); else open(false); });
        btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); open(true); } });
        menu.addEventListener('click', () => close());
        menu.addEventListener('keydown', (e) => {
          const list = items();
          const i = list.indexOf(doc.activeElement);
          if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
          else if (e.key === 'Tab') close();
        });
      });
      doc.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) this.closeAll(); });
      doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closeAll(); });
    }
  };

  /** h('div', {class:'x', onclick: fn}, child, 'text') -> element. Text is always inserted as text (never HTML). */
  function h(tag, attrs) {
    const el = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v === false || v == null) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? doc.createTextNode(String(c)) : c);
    };
    for (let i = 2; i < arguments.length; i++) add(arguments[i]);
    return el;
  }
  const icon = (name) => h('i', { class: 'fas fa-' + name, 'aria-hidden': 'true' });

  root.Modals = Modals;
  root.Menus = Menus;
  root.UI = { h, icon };
})(typeof window !== 'undefined' ? window : globalThis);
