// ===== ResumeForge utilities (no dependencies) =====
(function (root) {
  'use strict';

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const Util = {};

  // ---------- text ----------
  Util.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

  /** Coerce any JSON value to a plain string (objects/arrays become ''), optionally capped. */
  Util.str = (v, max) => {
    let s = '';
    if (typeof v === 'string') s = v;
    else if (typeof v === 'number' && isFinite(v)) s = String(v);
    else if (typeof v === 'boolean') s = String(v);
    return max && s.length > max ? s.slice(0, max) : s;
  };

  let seq = 0;
  Util.uid = () => 'r' + Date.now().toString(36) + (++seq).toString(36) +
    Math.floor(Math.random() * 1296).toString(36);

  Util.clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  Util.slug = (s, fallback) => {
    const t = Util.str(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60);
    return t || fallback || 'resume';
  };

  Util.wordCount = (s) => (Util.str(s).trim().match(/\S+/g) || []).length;

  // ---------- links ----------
  Util.isEmail = (s) => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(Util.str(s).trim());

  /** Returns a safe absolute http(s) URL, or '' when the input is not a usable web link. */
  Util.normalizeUrl = (raw) => {
    let u = Util.str(raw, 500).trim();
    if (!u || /\s/.test(u)) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) && !/^https?:/i.test(u)) return '';   // javascript:, data:, mailto: ...
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
    try {
      const url = new URL(u);
      if (!/^https?:$/.test(url.protocol) || !/^[^.]+\.[^.]+/.test(url.hostname)) return '';
      return url.href;
    } catch (e) { return ''; }
  };

  Util.displayUrl = (raw) => Util.str(raw).trim()
    .replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');

  Util.mailHref = (email) => (Util.isEmail(email) ? 'mailto:' + Util.str(email).trim() : '');

  Util.telHref = (phone) => {
    const p = Util.str(phone).trim();
    const digits = p.replace(/\D/g, '');
    return digits.length >= 6 ? 'tel:' + p.replace(/[^\d+]/g, '') : '';
  };

  // ---------- dates ----------
  Util.isPresent = (s) => /^(present|current|currently|now|ongoing|till date|to date|till now|today)$/i
    .test(Util.str(s).trim());

  /** "2022-05" or "2022-05-14" -> "May 2022"; anything else is returned unchanged. */
  Util.fmtIsoDate = (s) => {
    const t = Util.str(s).trim();
    const m = t.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/);
    return m ? MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1] : t;
  };

  /** "Jan 2020" + "" -> "Jan 2020 - Present"; no dates -> ''. */
  Util.fmtRange = (start, end) => {
    const a = Util.str(start).trim();
    const b = Util.str(end).trim();
    if (!a && !b) return '';
    if (a && !b) return a + ' \u2013 Present';
    if (!a) return b;
    return a + ' \u2013 ' + b;
  };

  // ---------- description lines ----------
  const BULLET_RE = /^\s*(?:[\u2022\u00b7\u25cf\u25aa\u25a0\u25e6\u25b8\u25ba\u2023\u2043]|[-\u2013\u2014*](?=\s))\s*/;

  /** Splits a free-text field into lines; marks the ones the user typed with a bullet marker. */
  Util.splitLines = (text) => Util.str(text).split(/\r?\n/).map((raw) => {
    const hadMarker = BULLET_RE.test(raw);
    return { text: raw.replace(BULLET_RE, '').trim(), marker: hadMarker };
  }).filter((l) => l.text);

  // ---------- colour ----------
  Util.isHex = (h) => /^#[0-9a-f]{6}$/i.test(Util.str(h));
  Util.hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  Util.rgbToHex = (r, g, b) => '#' + [r, g, b]
    .map((v) => Util.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  Util.mix = (a, b, t) => {
    const x = Util.hexToRgb(a), y = Util.hexToRgb(b);
    return Util.rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  };
  /** amt < 0 darkens (towards black), amt > 0 lightens (towards white). */
  Util.shade = (h, amt) => (amt < 0 ? Util.mix(h, '#000000', -amt) : Util.mix(h, '#ffffff', amt));
  Util.luminance = (h) => {
    const [r, g, b] = Util.hexToRgb(h).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  Util.inkOn = (h) => (Util.luminance(h) > 0.32 ? '#111827' : '#ffffff');
  Util.contrast = (a, b) => {
    const l1 = Util.luminance(a), l2 = Util.luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  // ---------- storage (never throws) ----------
  Util.store = {
    ok: true,
    get(k) { try { return root.localStorage.getItem(k); } catch (e) { Util.store.ok = false; return null; } },
    set(k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { Util.store.ok = false; return false; } },
    remove(k) { try { root.localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  // ---------- timing ----------
  Util.debounce = (fn, ms) => {
    let t = null, args = [];
    const d = (...a) => { args = a; clearTimeout(t); t = setTimeout(() => { t = null; fn(...args); }, ms); };
    d.flush = () => { if (t !== null) { clearTimeout(t); t = null; fn(...args); } };
    d.cancel = () => { clearTimeout(t); t = null; };
    d.pending = () => t !== null;
    return d;
  };

  /** Coalesces many calls into one run after `ms`. `.now()` runs immediately. */
  Util.schedule = (fn, ms) => {
    let t = null;
    const s = () => { if (t === null) t = setTimeout(() => { t = null; fn(); }, ms == null ? 16 : ms); };
    s.now = () => { if (t !== null) { clearTimeout(t); t = null; } fn(); };
    return s;
  };

  // ---------- DOM helpers (browser only) ----------
  Util.toast = (message, opts) => {
    const doc = root.document;
    if (!doc) return null;
    const o = opts || {};
    let box = doc.getElementById('toasts');
    if (!box) {
      box = doc.createElement('div');
      box.id = 'toasts';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      doc.body.appendChild(box);
    }
    const el = doc.createElement('div');
    el.className = 'toast toast-' + (o.type || 'info');
    const msg = doc.createElement('span');
    msg.className = 'toast-msg';
    msg.textContent = message;
    el.appendChild(msg);
    const close = () => {
      if (!el.parentNode) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 200);
    };
    if (o.action) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'toast-action';
      b.textContent = o.action.label;
      b.addEventListener('click', () => { try { o.action.onClick(); } finally { close(); } });
      el.appendChild(b);
    }
    const x = doc.createElement('button');
    x.type = 'button';
    x.className = 'toast-x';
    x.setAttribute('aria-label', 'Dismiss');
    x.textContent = '\u00d7';
    x.addEventListener('click', close);
    el.appendChild(x);
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    const ms = o.duration == null ? (o.action ? 8000 : 3500) : o.duration;
    if (ms > 0) setTimeout(close, ms);
    return { close, el };
  };

  /** Accessible replacement for window.confirm(). Resolves true/false. */
  Util.confirm = (message, opts) => new Promise((resolve) => {
    const doc = root.document;
    const o = opts || {};
    const prevFocus = doc.activeElement;
    const overlay = doc.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.innerHTML = '<div class="modal modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby="cf-msg">' +
      '<div class="modal-header"><h3 id="cf-title"></h3></div>' +
      '<div class="modal-body"><p id="cf-msg"></p></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-r="0"></button>' +
      '<button type="button" class="btn ' + (o.danger ? 'btn-danger-solid' : 'btn-primary') + '" data-r="1"></button></div></div>';
    overlay.querySelector('#cf-title').textContent = o.title || 'Are you sure?';
    overlay.querySelector('#cf-msg').textContent = message;
    const [cancelBtn, okBtn] = overlay.querySelectorAll('.modal-footer button');
    cancelBtn.textContent = o.cancelLabel || 'Cancel';
    okBtn.textContent = o.confirmLabel || 'Confirm';
    const done = (v) => {
      doc.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
      if (e.key === 'Tab') {
        e.preventDefault();
        (doc.activeElement === okBtn ? cancelBtn : okBtn).focus();
      }
    };
    cancelBtn.addEventListener('click', () => done(false));
    okBtn.addEventListener('click', () => done(true));
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) done(false); });
    doc.addEventListener('keydown', onKey, true);
    doc.body.appendChild(overlay);
    okBtn.focus();
  });

  Util.download = (blob, filename) => {
    const doc = root.document;
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    doc.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
  };

  Util.copyText = async (text) => {
    try {
      if (root.navigator && root.navigator.clipboard && root.isSecureContext) {
        await root.navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    const doc = root.document;
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
    doc.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  };

  const loaded = {};
  /** Loads a script once (memoised). Pass an SRI hash to pin the file's contents. */
  Util.loadScript = (src, integrity) => {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((resolve, reject) => {
      const doc = root.document;
      const s = doc.createElement('script');
      s.src = src;
      if (integrity) { s.integrity = integrity; s.crossOrigin = 'anonymous'; }
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { delete loaded[src]; s.remove(); reject(new Error('Could not load ' + src.split('/').slice(2, 4).join('/'))); };
      doc.head.appendChild(s);
    });
    return loaded[src];
  };

  root.Util = Util;
  if (typeof module !== 'undefined' && module.exports) module.exports = Util;
})(typeof window !== 'undefined' ? window : globalThis);
