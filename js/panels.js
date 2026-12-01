// ===== Design, Check and Job-match panels + template gallery =====
(function () {
  'use strict';
  const U = window.Util, RD = window.ResumeData, M = window.Model, T = window.Templates, A = window.Analyzer;
  const { h, icon } = window.UI;
  const $ = (s, r) => (r || document).querySelector(s);

  const SECTION_LABEL = {
    experience: 'Work experience', education: 'Education', skills: 'Skills', projects: 'Projects', certifications: 'Certifications',
    languages: 'Languages', awards: 'Awards & honors', volunteer: 'Volunteer', publications: 'Publications', custom: 'Custom sections'
  };
  let api = null;
  let last = null;                 // last render info {model, data, pageCount, sample}
  let tab = 'content';
  const JD_KEY = 'rf.jobdesc';

  const Panels = {
    init(a) {
      api = a;
      buildDesign();
      buildCheck();
      buildMatch();
      $('#btn-templates').addEventListener('click', openGallery);
    },

    onTab(name) {
      tab = name;
      if (name === 'check') drawCheck();
      if (name === 'match') drawMatch(false);
      if (name === 'design') this.syncDesign();
    },

    onRender(info) {
      last = info;
      const badge = $('#check-badge');
      const res = analyze();
      badge.textContent = info.sample ? '\u2013' : String(res.score);
      badge.className = 'tab-badge ' + (info.sample ? '' : res.score >= 80 ? 'good' : res.score >= 55 ? 'mid' : 'low');
      if (tab === 'check') drawCheck();
      if (tab === 'match') drawMatchSoon();
      if (tab === 'design') updateSectionList();
    },

    syncDesign() { if (api) { drawDesignValues(); updateSectionList(); } }
  };

  function analyze() {
    if (!last) return { score: 0, fix: [], improve: [], good: [], info: [], stats: {} };
    if (last.sample) return { score: 0, fix: [], improve: [], good: [], info: [], stats: { pages: last.pageCount } };
    return A.analyze(last.model, { pageCount: last.pageCount, data: RD });
  }

  // =============================================================== Design
  function seg(name, options, get, set, label) {
    const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
    options.forEach(([val, text]) => {
      const b = h('button', { type: 'button', class: 'seg-btn', role: 'radio', 'data-val': val, onclick: () => { set(val); drawDesignValues(); } }, text);
      box.appendChild(b);
    });
    box._sync = () => Array.from(box.children).forEach((b) => { const on = String(get()) === b.dataset.val; b.classList.toggle('active', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    box.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      const kids = Array.from(box.children); const i = kids.findIndex((b) => b.classList.contains('active'));
      const n = kids[(i + (e.key === 'ArrowRight' ? 1 : -1) + kids.length) % kids.length];
      n.click(); n.focus(); e.preventDefault();
    });
    return box;
  }

  const ctl = {};
  function setDesign(patch) {
    Object.assign(RD.design, patch);
    api.touch();
  }

  function buildDesign() {
    const pane = $('#pane-design');
    pane.textContent = '';
    pane.appendChild(h('h2', { class: 'form-title' }, icon('palette'), ' Design'));

    // template
    ctl.tplName = h('b', { text: '' });
    pane.appendChild(h('div', { class: 'dz-card' },
      h('div', { class: 'dz-row' }, h('div', null, h('div', { class: 'dz-label', text: 'Template' }), ctl.tplName), h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: openGallery }, icon('table-cells-large'), ' Change'))));

    // accent
    const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Accent colour' });
    RD.ACCENTS.forEach((c) => swatches.appendChild(h('button', { type: 'button', class: 'swatch', role: 'radio', 'data-color': c, style: 'background:' + c, 'aria-label': 'Colour ' + c, title: c, onclick: () => { setDesign({ accent: c }); drawDesignValues(); } })));
    ctl.color = h('input', { type: 'color', id: 'accent-custom', 'aria-label': 'Custom accent colour' });
    ctl.color.addEventListener('input', () => { setDesign({ accent: ctl.color.value.toLowerCase() }); drawDesignValues(true); });
    swatches.appendChild(h('label', { class: 'swatch custom', title: 'Custom colour', for: 'accent-custom' }, icon('eye-dropper'), ctl.color));
    ctl.swatches = swatches;
    ctl.contrast = h('p', { class: 'dz-note', hidden: true });
    pane.appendChild(h('div', { class: 'dz-card' }, h('div', { class: 'dz-label', text: 'Accent colour' }), swatches, ctl.contrast));

    // font
    ctl.font = h('div', { class: 'font-list', role: 'radiogroup', 'aria-label': 'Font' });
    Object.keys(RD.FONTS).forEach((k) => {
      const f = RD.FONTS[k];
      ctl.font.appendChild(h('button', { type: 'button', class: 'font-opt', role: 'radio', 'data-val': k, onclick: () => { setDesign({ font: k }); ensureFonts(); drawDesignValues(); } },
        h('span', { class: 'font-aa', style: f.body ? 'font-family:' + f.body : false, text: 'Aa' }), h('span', { class: 'font-name', text: f.label })));
    });
    pane.appendChild(h('div', { class: 'dz-card' }, h('div', { class: 'dz-label', text: 'Font' }), ctl.font));

    // size / spacing / page
    ctl.size = seg('size', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], () => RD.design.size, (v) => setDesign({ size: v }), 'Text size');
    ctl.spacing = seg('spacing', [['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']], () => RD.design.spacing, (v) => setDesign({ spacing: v }), 'Spacing');
    ctl.page = seg('page', [['a4', 'A4'], ['letter', 'US Letter']], () => RD.design.page, (v) => setDesign({ page: v }), 'Page size');
    pane.appendChild(h('div', { class: 'dz-card' },
      h('div', { class: 'dz-label', text: 'Text size' }), ctl.size,
      h('div', { class: 'dz-label gap', text: 'Spacing' }), ctl.spacing,
      h('div', { class: 'dz-label gap', text: 'Page size' }), ctl.page));

    // bullets
    ctl.bullets = h('input', { type: 'checkbox', id: 'opt-bullets' });
    ctl.bullets.addEventListener('change', () => setDesign({ bullets: ctl.bullets.checked }));
    pane.appendChild(h('div', { class: 'dz-card' }, h('label', { class: 'switch', for: 'opt-bullets' }, ctl.bullets, h('span', { class: 'switch-ui' }), h('span', { class: 'switch-text' }, h('b', { text: 'Bullet points' }), h('small', { text: 'Show each line of your experience, projects and volunteer work as a bullet.' })))));

    // sections
    ctl.sections = h('ul', { class: 'sec-list', 'aria-label': 'Section order' });
    ctl.sideNote = h('p', { class: 'dz-note' });
    pane.appendChild(h('div', { class: 'dz-card' }, h('div', { class: 'dz-label', text: 'Section order and visibility' }),
      h('p', { class: 'dz-note', text: 'Hidden sections stay in your data. They just do not appear on the resume.' }), ctl.sections, ctl.sideNote));

    pane.appendChild(h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: async () => {
      const ok = await U.confirm('Accent colour, font, size, spacing, page size and section order go back to the defaults. Your content is not touched.', { title: 'Reset design?', confirmLabel: 'Reset' });
      if (!ok) return;
      RD.design = JSON.parse(JSON.stringify(RD.sanitize({}).design));
      api.touch(); drawDesignValues(); updateSectionList();
    } }, icon('rotate-left'), ' Reset design'));
    drawDesignValues();
  }

  function ensureFonts() {
    const f = RD.design.font === 'auto' ? T.get(RD.template).font : RD.design.font;
    const fam = { inter: ['Inter', 'Poppins'], lora: ['Lora'], poppins: ['Poppins'], source: ['Source Sans 3'] }[f] || [];
    if (!document.fonts || !document.fonts.load) return;
    Promise.all(fam.reduce((p, n) => p.concat(['400', '600', '700', '800'].map((w) => document.fonts.load(w + ' 12px "' + n + '"').catch(() => null))), [])).then(() => api.scheduleRender());
  }

  function drawDesignValues(fromPicker) {
    if (!ctl.size) return;
    const d = RD.design;
    ctl.tplName.textContent = T.get(RD.template).name;
    ctl.size._sync(); ctl.spacing._sync(); ctl.page._sync();
    Array.from(ctl.swatches.querySelectorAll('.swatch[data-color]')).forEach((s) => { const on = s.dataset.color.toLowerCase() === d.accent.toLowerCase(); s.classList.toggle('active', on); s.setAttribute('aria-checked', on ? 'true' : 'false'); });
    if (!fromPicker || ctl.color !== document.activeElement) ctl.color.value = d.accent;
    ctl.swatches.querySelector('.custom').classList.toggle('active', !RD.ACCENTS.some((c) => c.toLowerCase() === d.accent.toLowerCase()));
    const ratio = U.contrast(d.accent, '#ffffff');
    ctl.contrast.hidden = ratio >= 3;
    ctl.contrast.textContent = ratio < 3 ? 'This colour is quite light. Text in the accent colour may be hard to read on paper.' : '';
    Array.from(ctl.font.children).forEach((b) => { const on = b.dataset.val === d.font; b.classList.toggle('active', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on || (!ctl.font.querySelector('.active') && b.dataset.val === 'auto') ? 0 : -1; });
    ctl.bullets.checked = d.bullets !== false;
    const t = T.get(RD.template);
    ctl.sideNote.textContent = t.sidebar ? t.name + ' keeps ' + t.sidebar.map((k) => SECTION_LABEL[k].toLowerCase()).join(', ') + ' in the sidebar.' : '';
  }

  function updateSectionList() {
    if (!ctl.sections) return;
    const d = RD.design;
    ctl.sections.textContent = '';
    const count = (k) => (k === 'custom' ? RD.custom.length : (RD[k] || []).length);
    d.order.forEach((key, i) => {
      const hidden = d.hidden.includes(key);
      const n = count(key);
      const row = h('li', { class: 'sec-row' + (hidden ? ' hidden' : '') + (n ? '' : ' empty') },
        h('span', { class: 'sec-name' }, SECTION_LABEL[key], h('small', { text: n ? n + (n === 1 ? ' entry' : ' entries') : 'empty' })),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': (hidden ? 'Show ' : 'Hide ') + SECTION_LABEL[key], title: hidden ? 'Show on resume' : 'Hide from resume', 'aria-pressed': hidden ? 'true' : 'false', onclick: () => {
          d.hidden = hidden ? d.hidden.filter((k) => k !== key) : d.hidden.concat([key]); api.touch(); updateSectionList(); } }, icon(hidden ? 'eye-slash' : 'eye')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Move ' + SECTION_LABEL[key] + ' up', title: 'Move up', disabled: i === 0, onclick: () => moveSection(i, -1, key) }, icon('arrow-up')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Move ' + SECTION_LABEL[key] + ' down', title: 'Move down', disabled: i === d.order.length - 1, onclick: () => moveSection(i, 1, key) }, icon('arrow-down')));
      ctl.sections.appendChild(row);
    });
  }
  function moveSection(i, dir, key) {
    const o = RD.design.order; const j = i + dir;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    api.touch(); updateSectionList();
    const idx = RD.design.order.indexOf(key);
    const b = ctl.sections.children[idx] && ctl.sections.children[idx].querySelectorAll('.icon-btn')[dir < 0 ? 1 : 2];
    if (b && !b.disabled) b.focus();
  }

  // =============================================================== Check
  function buildCheck() { $('#pane-check').appendChild(h('div', { id: 'check-root' })); }

  function ring(score, label) {
    const C = 2 * Math.PI * 42;
    const color = score >= 80 ? 'var(--success)' : score >= 55 ? 'var(--warning)' : 'var(--danger)';
    const svg = '<svg viewBox="0 0 100 100" class="ring" aria-hidden="true"><circle cx="50" cy="50" r="42" class="ring-bg"/><circle cx="50" cy="50" r="42" class="ring-fg" style="stroke:' + color + ';stroke-dasharray:' + (C * score / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg>';
    const wrap = h('div', { class: 'ring-wrap', role: 'img', 'aria-label': label + ': ' + score + ' out of 100' });
    wrap.innerHTML = svg;
    wrap.appendChild(h('div', { class: 'ring-num' }, h('b', { text: String(score) }), h('small', { text: '/ 100' })));
    return wrap;
  }

  function ckItem(it) {
    const ic = it.level === 'good' ? 'circle-check' : it.level === 'improve' ? 'circle-exclamation' : it.level === 'info' ? 'circle-info' : 'circle-xmark';
    return h('li', { class: 'ck ck-' + it.level }, icon(ic),
      h('div', { class: 'ck-text' }, h('b', { text: it.title }), it.detail ? h('span', { text: it.detail }) : null),
      it.step != null && it.level !== 'good' ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => api.goToField(it.step, it.field) }, 'Fix') : null);
  }

  function drawCheck() {
    const root = $('#check-root');
    if (!root || !last) return;
    root.textContent = '';
    root.appendChild(h('h2', { class: 'form-title' }, icon('circle-check'), ' Resume check'));
    if (last.sample) {
      root.appendChild(h('div', { class: 'empty-state' }, icon('file-circle-question'), h('b', { text: 'Nothing to check yet' }),
        h('span', { text: 'Add your details, or load the sample resume to see how the check works.' }),
        h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => $('#btn-load-sample').click() }, icon('wand-magic-sparkles'), ' Try a sample')));
      return;
    }
    const r = analyze();
    const verdict = r.score >= 85 ? 'Strong resume' : r.score >= 70 ? 'Good, a few tweaks left' : r.score >= 50 ? 'Getting there' : 'Needs work';
    root.appendChild(h('div', { class: 'score-card' }, ring(r.score, 'Resume score'),
      h('div', null, h('b', { class: 'verdict', text: verdict }),
        h('p', { class: 'dz-note', text: r.fix.length ? 'Start with the red items. They add the most.' : r.improve.length ? 'Nice. The yellow items are optional polish.' : 'Everything we check looks good.' }),
        h('div', { class: 'stat-row' },
          h('span', { class: 'stat' }, h('b', { text: String(last.pageCount) }), last.pageCount === 1 ? ' page' : ' pages'),
          h('span', { class: 'stat' }, h('b', { text: String(r.stats.words || 0) }), ' words'),
          r.stats.bullets ? h('span', { class: 'stat' }, h('b', { text: r.stats.quantified + '/' + r.stats.bullets }), ' bullets with numbers') : null))));
    const group = (title, list, cls, open) => {
      if (!list.length) return;
      const det = h('details', { class: 'ck-group ' + cls, open: open }, h('summary', null, title, h('span', { class: 'ck-count', text: String(list.length) })), h('ul', { class: 'ck-list' }, list.map(ckItem)));
      root.appendChild(det);
    };
    group('Fix first', r.fix, 'fix', true);
    group('Improve', r.improve, 'improve', true);
    group('Worth knowing', r.info, 'info', true);
    group('Looking good', r.good, 'good', false);
    root.appendChild(h('p', { class: 'dz-note foot', text: 'The score is a guide, not a promise. It checks wording, numbers, length and completeness. It cannot judge how well you fit a specific job. Use Job match for that.' }));
  }

  // =============================================================== Job match
  let matchTimer = null;
  const drawMatchSoon = () => { clearTimeout(matchTimer); matchTimer = setTimeout(() => drawMatch(true), 350); };

  function buildMatch() {
    const pane = $('#pane-match');
    pane.textContent = '';
    pane.appendChild(h('h2', { class: 'form-title' }, icon('bullseye'), ' Job match'));
    pane.appendChild(h('p', { class: 'form-hint', text: 'Paste a job description. We list the keywords it uses and show which ones your resume already covers. ATS software and recruiters search for these words. Nothing leaves your browser.' }));
    ctl.jd = h('textarea', { id: 'jd-text', rows: 8, placeholder: 'Paste the job description here...', 'aria-label': 'Job description' });
    ctl.jd.value = U.store.get(JD_KEY) || '';
    ctl.jd.addEventListener('input', () => { U.store.set(JD_KEY, ctl.jd.value); drawMatchSoon(); });
    pane.appendChild(h('div', { class: 'form-group' }, h('label', { for: 'jd-text', text: 'Job description' }), ctl.jd));
    pane.appendChild(h('div', { class: 'field-row' },
      h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { ctl.jd.value = ''; U.store.remove(JD_KEY); drawMatch(false); ctl.jd.focus(); } }, icon('eraser'), ' Clear')));
    ctl.matchOut = h('div', { id: 'match-out', 'aria-live': 'polite' });
    pane.appendChild(ctl.matchOut);
  }

  function addSkillFromMatch(term) {
    const name = term.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bAws\b/, 'AWS').replace(/\bSql\b/, 'SQL').replace(/\bApi\b/, 'API').replace(/\bCi\/cd\b/i, 'CI/CD');
    if (RD.skills.some((s) => s.name.trim().toLowerCase() === term.toLowerCase())) return;
    RD.skills.push({ id: U.uid(), name, level: 80 });
    window.ResumeApp.rebuildAll();
    window.ResumeApp.touch();
    U.toast('Added "' + name + '" to your skills. Only keep it if it is true.', { type: 'success' });
  }

  function drawMatch() {
    const out = ctl.matchOut;
    if (!out || !last) return;
    out.textContent = '';
    const text = ctl.jd.value.trim();
    if (!text) { out.appendChild(h('div', { class: 'empty-state' }, icon('paste'), h('b', { text: 'Waiting for a job description' }), h('span', { text: 'Tailoring your resume to each job is the single biggest boost to getting interviews.' }))); return; }
    if (last.sample) { out.appendChild(h('div', { class: 'empty-state' }, icon('file-circle-question'), h('b', { text: 'Add your resume details first' }), h('span', { text: 'There is nothing to compare yet.' }))); return; }
    const r = A.matchJob(text, last.model);
    if (r.tooShort) { out.appendChild(h('p', { class: 'dz-note', text: 'That is very short. Paste the full job description for a useful comparison.' })); return; }
    const verdict = r.percent >= 75 ? 'Strong match' : r.percent >= 50 ? 'Decent match' : r.percent >= 30 ? 'Partial match' : 'Weak match';
    out.appendChild(h('div', { class: 'score-card' }, ring(r.percent, 'Keyword match'),
      h('div', null, h('b', { class: 'verdict', text: verdict }), h('p', { class: 'dz-note', text: r.matched.length + ' of ' + r.total + ' keywords found in your resume.' }))));
    const chip = (x, cls, onClick) => h(onClick ? 'button' : 'span', { type: onClick ? 'button' : false, class: 'kw ' + cls, title: x.count > 1 ? 'Appears ' + x.count + ' times in the job description' : false, onclick: onClick || false }, onClick ? icon('plus') : icon('check'), x.term);
    if (r.missing.length) {
      out.appendChild(h('h4', { class: 'kw-h' }, 'Missing from your resume'));
      out.appendChild(h('p', { class: 'dz-note', text: 'Add the ones that are true for you, in your experience bullets or skills. Tap a word to add it as a skill.' }));
      out.appendChild(h('div', { class: 'kw-list' }, r.missing.map((x) => chip(x, 'miss', () => addSkillFromMatch(x.term)))));
    }
    if (r.matched.length) {
      out.appendChild(h('h4', { class: 'kw-h' }, 'Already covered'));
      out.appendChild(h('div', { class: 'kw-list' }, r.matched.map((x) => chip(x, 'hit'))));
    }
    out.appendChild(h('p', { class: 'dz-note foot', text: 'Keywords come from a simple word count plus a list of common skills. Ignore anything that does not describe real requirements.' }));
  }

  // =============================================================== Template gallery
  function openGallery() {
    const grid = $('#tpl-grid');
    grid.textContent = '';
    const useSample = RD.isEmpty();
    const src = useSample ? RD.sanitize(Object.assign({}, window.SampleResume, { template: RD.template, design: RD.design })) : RD;
    const letter = RD.design.page === 'letter';
    const pw = letter ? 816 : 793.7, ph = letter ? 1056 : 1122.5;
    const THUMB_W = 190, s = THUMB_W / pw;
    T.list().forEach((tpl) => {
      const model = M.build(Object.assign({}, src, { template: tpl.id, personal: src.personal, design: src.design }));
      const res = T.render(model, tpl.id);
      const thumb = h('div', { class: 'tpl-thumb', style: 'width:' + THUMB_W + 'px;height:' + Math.round(ph * s) + 'px', 'aria-hidden': 'true' });
      const inner = h('div', { class: 'tpl-thumb-inner', style: 'transform:scale(' + s + ')' });
      inner.innerHTML = res.pages[0];
      thumb.appendChild(inner);
      const on = RD.template === tpl.id;
      const card = h('button', { type: 'button', class: 'tpl-card' + (on ? ' active' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: () => {
        RD.template = tpl.id; api.touch(); drawDesignValues(); window.Modals.close($('#templates-modal'));
        U.toast(tpl.name + ' template applied', { duration: 1800 });
      } }, thumb,
      h('span', { class: 'tpl-meta' }, h('b', { text: tpl.name }), on ? h('span', { class: 'tpl-sel' }, icon('check'), ' In use') : null),
      h('span', { class: 'tpl-desc', text: tpl.desc }),
      h('span', { class: 'tpl-tags' }, tpl.tags.map((t) => h('span', { class: 'tag-pill', text: t }))));
      grid.appendChild(card);
    });
    window.Modals.open($('#templates-modal'));
    const act = grid.querySelector('.tpl-card.active');
    if (act) setTimeout(() => act.focus(), 40);
  }

  window.Panels = Panels;
})();
