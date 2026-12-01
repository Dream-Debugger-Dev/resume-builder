// ===== Resume data store (schema v3) =====
(function (root) {
  'use strict';
  const U = root.Util || require('./util.js');

  const SECTION_KEYS = ['education', 'experience', 'skills', 'projects', 'certifications',
    'languages', 'awards', 'volunteer', 'publications', 'custom'];
  const DEFAULT_ORDER = ['experience', 'education', 'skills', 'projects', 'certifications',
    'languages', 'awards', 'volunteer', 'publications', 'custom'];
  const TEMPLATE_IDS = ['modern', 'classic', 'corporate', 'creative', 'compact', 'timeline'];

  const FONTS = {
    auto:    { label: 'Template default' },
    inter:   { label: 'Modern Sans', body: "'Inter','Segoe UI',Arial,sans-serif", head: "'Poppins','Inter','Segoe UI',Arial,sans-serif", docx: 'Calibri' },
    lora:    { label: 'Classic Serif', body: "'Lora',Georgia,'Times New Roman',serif", head: "'Lora',Georgia,'Times New Roman',serif", docx: 'Cambria' },
    poppins: { label: 'Geometric', body: "'Poppins','Inter',Arial,sans-serif", head: "'Poppins','Inter',Arial,sans-serif", docx: 'Arial' },
    source:  { label: 'Humanist Sans', body: "'Source Sans 3','Segoe UI',Arial,sans-serif", head: "'Source Sans 3','Segoe UI',Arial,sans-serif", docx: 'Calibri' },
    arial:   { label: 'Arial / Helvetica', body: "Arial,Helvetica,'Liberation Sans',sans-serif", head: "Arial,Helvetica,'Liberation Sans',sans-serif", docx: 'Arial' }
  };
  const ACCENTS = ['#6C63FF', '#2563EB', '#0E7490', '#059669', '#B45309', '#DC2626', '#BE185D', '#475569'];

  const DEFAULT_DESIGN = Object.freeze({
    accent: '#6C63FF', font: 'auto', size: 'm', spacing: 'normal', page: 'a4',
    bullets: true, order: DEFAULT_ORDER.slice(), hidden: []
  });

  // text fields per section (values are always strings unless noted)
  const SCHEMA = {
    education:      ['institution', 'degree', 'field', 'startDate', 'endDate', 'gpa'],
    experience:     ['company', 'position', 'startDate', 'endDate', 'description'],
    skills:         ['name'],
    projects:       ['name', 'tech', 'description', 'link'],
    certifications: ['name', 'issuer', 'date'],
    languages:      ['name', 'proficiency'],
    awards:         ['title', 'issuer', 'date', 'description'],
    volunteer:      ['organization', 'role', 'startDate', 'endDate', 'description'],
    publications:   ['title', 'publisher', 'date', 'link', 'description']
  };
  const LONG = { description: 4000, summary: 3000, link: 500 };
  const PERSONAL_KEYS = ['fullName', 'jobTitle', 'email', 'phone', 'location', 'linkedin', 'portfolio', 'summary'];
  const MAX_ENTRIES = 60;

  const lim = (key) => LONG[key] || 200;

  function cleanId(id, seen) {
    let v = typeof id === 'string' ? id.replace(/[^\w-]/g, '').slice(0, 40) : (typeof id === 'number' && isFinite(id) ? String(id) : '');
    if (!v || seen.has(v)) v = U.uid();
    seen.add(v);
    return v;
  }

  function cleanDesign(d) {
    const src = d && typeof d === 'object' ? d : {};
    const out = {
      accent: U.isHex(src.accent) ? src.accent.toLowerCase() : DEFAULT_DESIGN.accent.toLowerCase(),
      font: Object.prototype.hasOwnProperty.call(FONTS, src.font) ? src.font : 'auto',
      size: ['s', 'm', 'l'].includes(src.size) ? src.size : 'm',
      spacing: ['compact', 'normal', 'relaxed'].includes(src.spacing) ? src.spacing : 'normal',
      page: src.page === 'letter' ? 'letter' : 'a4',
      bullets: src.bullets !== false,
      order: [], hidden: []
    };
    const seen = new Set();
    (Array.isArray(src.order) ? src.order : []).forEach((k) => {
      if (DEFAULT_ORDER.includes(k) && !seen.has(k)) { seen.add(k); out.order.push(k); }
    });
    DEFAULT_ORDER.forEach((k) => { if (!seen.has(k)) out.order.push(k); });
    (Array.isArray(src.hidden) ? src.hidden : []).forEach((k) => {
      if (DEFAULT_ORDER.includes(k) && !out.hidden.includes(k)) out.hidden.push(k);
    });
    return out;
  }

  /** Builds a brand-new, fully validated resume object from untrusted input. */
  function sanitize(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = { version: 3, personal: {}, template: 'modern', design: null };
    const p = src.personal && typeof src.personal === 'object' ? src.personal : {};
    PERSONAL_KEYS.forEach((k) => { out.personal[k] = U.str(p[k], lim(k)); });

    const seen = new Set();
    Object.keys(SCHEMA).forEach((type) => {
      const list = Array.isArray(src[type]) ? src[type] : [];
      out[type] = list.slice(0, MAX_ENTRIES).filter((e) => e && typeof e === 'object').map((e) => {
        const item = { id: cleanId(e.id, seen) };
        SCHEMA[type].forEach((f) => { item[f] = U.str(e[f], lim(f)); });
        if (type === 'skills') {
          const lv = Number(e.level);
          item.level = isFinite(lv) ? U.clamp(Math.round(lv), 10, 100) : 80;
        }
        if (type === 'languages' && !item.proficiency) item.proficiency = 'Fluent';
        return item;
      });
    });

    const custom = Array.isArray(src.custom) ? src.custom : [];
    out.custom = custom.slice(0, 20).filter((s) => s && typeof s === 'object').map((s) => ({
      id: cleanId(s.id, seen),
      title: U.str(s.title, 120),
      items: (Array.isArray(s.items) ? s.items : []).slice(0, 40).filter((i) => i && typeof i === 'object').map((i) => ({
        id: cleanId(i.id, seen), heading: U.str(i.heading, 200), description: U.str(i.description, 4000)
      }))
    }));

    out.template = TEMPLATE_IDS.includes(src.template) ? src.template : 'modern';
    out.design = cleanDesign(src.design);
    return out;
  }

  function emptyState() { return sanitize({}); }

  const ResumeData = {
    VERSION: 3,
    STORAGE_KEY: 'resumeforge.v3',
    LEGACY_KEY: 'resumeData',
    SECTION_KEYS, DEFAULT_ORDER, TEMPLATE_IDS, FONTS, ACCENTS, DEFAULT_DESIGN, SCHEMA, PERSONAL_KEYS,
    sanitize,

    personal: {}, education: [], experience: [], skills: [], projects: [], certifications: [],
    languages: [], awards: [], volunteer: [], publications: [], custom: [],
    template: 'modern', design: cleanDesign(null),
    lastSaved: null, saveOk: true, loadInfo: { source: 'empty' },
    _listeners: {},

    on(evt, fn) { (this._listeners[evt] = this._listeners[evt] || []).push(fn); },
    emit(evt, payload) { (this._listeners[evt] || []).forEach((fn) => { try { fn(payload); } catch (e) { /* listener errors must not break saving */ } }); },

    _assign(clean) {
      this.personal = clean.personal;
      SECTION_KEYS.forEach((k) => { this[k] = clean[k]; });
      this.template = clean.template;
      this.design = clean.design;
    },

    /** Plain, serialisable copy of the current state. */
    toJSON() {
      const out = { version: 3, personal: this.personal, template: this.template, design: this.design };
      SECTION_KEYS.forEach((k) => { out[k] = this[k]; });
      return JSON.parse(JSON.stringify(out));
    },

    load() {
      let raw = U.store.get(this.STORAGE_KEY);
      let source = 'v3';
      if (!raw) { raw = U.store.get(this.LEGACY_KEY); source = raw ? 'legacy' : 'empty'; }
      if (!raw) { this._assign(emptyState()); this.loadInfo = { source: 'empty' }; return this.loadInfo; }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
        this._assign(sanitize(parsed));
        this.loadInfo = { source };
      } catch (e) {
        U.store.set(this.STORAGE_KEY + '.corrupt-backup', String(raw).slice(0, 400000));
        this._assign(emptyState());
        this.loadInfo = { source: 'corrupt', error: String(e && e.message || e) };
      }
      return this.loadInfo;
    },

    save() {
      const ok = U.store.set(this.STORAGE_KEY, JSON.stringify(this.toJSON()));
      this.saveOk = ok;
      if (ok) this.lastSaved = Date.now();
      this.emit('save', { ok, at: this.lastSaved });
      return ok;
    },

    /** Debounced save; call flush() before the page goes away. */
    scheduleSave: U.debounce(function () { ResumeData.save(); }, 600),
    flush() { this.scheduleSave.flush(); },

    snapshot() { return JSON.stringify(this.toJSON()); },
    restore(snap) { this._assign(sanitize(JSON.parse(snap))); this.save(); },

    /** Replace everything with an (untrusted) imported object. Design is kept unless the import has one. */
    applyImport(incoming) {
      const hasDesign = incoming && typeof incoming.design === 'object' && incoming.design;
      const clean = sanitize(Object.assign({}, incoming, hasDesign ? {} : { design: this.design }));
      if (!incoming || !incoming.template) clean.template = this.template;
      this._assign(clean);
      this.save();
    },

    /** Clear all content but keep the chosen template and design. */
    reset() {
      const keep = { template: this.template, design: this.design };
      this._assign(sanitize(keep));
      this.save();
    },

    isEmpty() {
      const p = this.personal;
      if (PERSONAL_KEYS.some((k) => (p[k] || '').trim())) return false;
      return !SECTION_KEYS.some((k) => (this[k] || []).length > 0);
    },

    exportJSON() {
      const blob = new Blob([JSON.stringify(this.toJSON(), null, 2)], { type: 'application/json' });
      U.download(blob, 'resume_' + U.slug(this.personal.fullName, 'data') + '.json');
    }
  };

  ResumeData._assign(emptyState());
  root.ResumeData = ResumeData;
  if (typeof module !== 'undefined' && module.exports) module.exports = ResumeData;
})(typeof window !== 'undefined' ? window : globalThis);
