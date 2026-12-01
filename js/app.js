// ===== ResumeForge 3 - main controller =====
(function () {
  'use strict';
  const U = window.Util, RD = window.ResumeData, M = window.Model, T = window.Templates;
  const { h, icon } = window.UI;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const STEPS = [
    { key: 'personal', label: 'Personal', icon: 'user' },
    { key: 'education', label: 'Education', icon: 'graduation-cap' },
    { key: 'experience', label: 'Experience', icon: 'briefcase' },
    { key: 'skills', label: 'Skills', icon: 'cogs' },
    { key: 'projects', label: 'Projects', icon: 'diagram-project' },
    { key: 'certifications', label: 'Certs', icon: 'certificate' },
    { key: 'languages', label: 'Languages', icon: 'language' },
    { key: 'awards', label: 'Awards', icon: 'trophy' },
    { key: 'volunteer', label: 'Volunteer', icon: 'hands-helping' },
    { key: 'publications', label: 'Publications', icon: 'book' },
    { key: 'custom', label: 'Custom', icon: 'star' }
  ];
  const TOTAL = STEPS.length;
  const LEVELS = [[20, 'Novice'], [40, 'Beginner'], [60, 'Intermediate'], [80, 'Advanced'], [100, 'Expert']];
  const PROFICIENCY = ['Native', 'Fluent', 'Professional', 'Conversational', 'Basic'];

  // ---- field definitions for card-style sections
  const DEFS = {
    education: {
      singular: 'education', title: (e) => [e.degree, e.institution].filter(Boolean).join(' \u00b7 '),
      blank: () => ({ institution: '', degree: '', field: '', startDate: '', endDate: '', gpa: '' }),
      fields: [
        { k: 'institution', label: 'Institution', ph: 'University name' }, { k: 'degree', label: 'Degree', ph: 'B.Tech, MBA...' },
        { k: 'field', label: 'Field of study', ph: 'Computer Science' }, { k: 'gpa', label: 'GPA / grade', ph: '8.5/10' },
        { dates: ['startDate', 'endDate'], ph: ['2020', '2024'], current: 'I am studying here now' }
      ]
    },
    experience: {
      singular: 'experience', title: (e) => [e.position, e.company].filter(Boolean).join(' \u00b7 '),
      blank: () => ({ company: '', position: '', startDate: '', endDate: '', description: '' }),
      fields: [
        { k: 'company', label: 'Company', ph: 'Company name' }, { k: 'position', label: 'Job title', ph: 'Software Engineer' },
        { dates: ['startDate', 'endDate'], ph: ['Jan 2023', 'Dec 2024'], current: 'I work here now' },
        { k: 'description', label: 'What you did (one line per achievement)', ph: 'Led a team of 5 to ship...\nCut load time by 40%...', type: 'textarea', full: true, suggest: 'experience' }
      ]
    },
    projects: {
      singular: 'project', title: (e) => e.name,
      blank: () => ({ name: '', tech: '', description: '', link: '' }),
      fields: [
        { k: 'name', label: 'Project name', ph: 'My awesome project' }, { k: 'tech', label: 'Technologies', ph: 'React, Node.js, MongoDB' },
        { k: 'description', label: 'What you built (one line per point)', ph: 'Built X that does Y for Z users', type: 'textarea', full: true, suggest: 'projects' },
        { k: 'link', label: 'Link', ph: 'github.com/you/project', full: true, mode: 'url' }
      ]
    },
    certifications: {
      singular: 'certification', title: (e) => e.name,
      blank: () => ({ name: '', issuer: '', date: '' }),
      fields: [{ k: 'name', label: 'Certification', ph: 'AWS Solutions Architect' }, { k: 'issuer', label: 'Issuing organization', ph: 'Amazon Web Services' }, { k: 'date', label: 'Year', ph: '2024' }]
    },
    awards: {
      singular: 'award', title: (e) => e.title,
      blank: () => ({ title: '', issuer: '', date: '', description: '' }),
      fields: [
        { k: 'title', label: 'Award', ph: 'Employee of the Year' }, { k: 'issuer', label: 'Issuer', ph: 'Organization' }, { k: 'date', label: 'Year', ph: '2024' },
        { k: 'description', label: 'Why you received it (optional)', ph: 'What was this award for?', type: 'textarea', full: true }
      ]
    },
    volunteer: {
      singular: 'volunteer role', title: (e) => [e.role, e.organization].filter(Boolean).join(' \u00b7 '),
      blank: () => ({ organization: '', role: '', startDate: '', endDate: '', description: '' }),
      fields: [
        { k: 'organization', label: 'Organization', ph: 'Red Cross, Goonj...' }, { k: 'role', label: 'Role', ph: 'Volunteer coordinator' },
        { dates: ['startDate', 'endDate'], ph: ['Jan 2022', 'Dec 2023'], current: 'I volunteer here now' },
        { k: 'description', label: 'What you did', ph: 'What did you do? What changed because of it?', type: 'textarea', full: true }
      ]
    },
    publications: {
      singular: 'publication', title: (e) => e.title,
      blank: () => ({ title: '', publisher: '', date: '', link: '', description: '' }),
      fields: [
        { k: 'title', label: 'Title', ph: 'Publication title' }, { k: 'publisher', label: 'Publisher / journal', ph: 'IEEE, Nature, Medium...' },
        { k: 'date', label: 'Year', ph: '2024' }, { k: 'link', label: 'Link', ph: 'doi.org/...', mode: 'url' },
        { k: 'description', label: 'Summary (optional)', ph: 'One or two sentences', type: 'textarea', full: true }
      ]
    }
  };

  const state = { step: 0, tab: 'content', zoom: 'fit', collapsed: new Set(), pageCount: 1, model: null, sample: false, pending: null };
  let idCounter = 0;
  const nextId = (p) => p + (++idCounter);

  // =========================================================== persistence / save indicator
  const saveEl = () => $('#save-state');
  function showSaving() { const el = saveEl(); if (el) { el.className = 'save-state saving'; el.textContent = 'Saving\u2026'; } }
  RD.on('save', (e) => {
    const el = saveEl();
    if (!el) return;
    if (!e.ok) { el.className = 'save-state error'; el.textContent = 'Not saved (storage blocked)'; $('#storage-notice').hidden = false; return; }
    el.className = 'save-state ok';
    el.innerHTML = '<i class="fas fa-check" aria-hidden="true"></i> Saved';
  });

  function touch() {
    RD.scheduleSave();
    showSaving();
    scheduleRender();
    updateChips();
  }

  // =========================================================== preview pipeline
  const scheduleRender = U.schedule(renderPreview, 30);

  function renderPreview() {
    const wasSample = state.sample;
    state.sample = RD.isEmpty();
    const src = state.sample ? RD.sanitize(Object.assign({}, window.SampleResume, { template: RD.template, design: RD.design })) : RD;
    const model = M.build(src);
    const res = T.render(model, RD.template);
    const html = res.pages.join('');
    $('#resume-preview').innerHTML = html;
    $('#print-root').innerHTML = state.sample ? '' : html;
    $('#rf-page-size').textContent = T.pageSizeCss(RD.design);
    state.model = M.build(RD);
    state.pageCount = res.count;
    $('#page-count').textContent = res.count + (res.count === 1 ? ' page' : ' pages');
    $('#page-count').classList.toggle('warn', res.count > 2);
    $('#sample-badge').hidden = !state.sample;
    const tplName = T.get(RD.template).name;
    $('#tpl-name').textContent = tplName;
    $('#btn-templates').setAttribute('aria-label', 'Template: ' + tplName + '. Change template');
    applyZoom();
    if (window.Panels) window.Panels.onRender({ model: state.model, data: RD, pageCount: res.count, sample: state.sample, changedSample: wasSample !== state.sample });
  }

  function applyZoom() {
    const scroll = $('#pv-scroll'), pages = $('#resume-preview'), sizer = $('#pv-sizer');
    const first = pages.firstElementChild;
    if (!first || !scroll.clientWidth) return;
    const pw = first.offsetWidth, ph = first.offsetHeight, n = pages.children.length, gap = 18;
    const pad = scroll.clientWidth < 600 ? 10 : 24;
    const fit = (scroll.clientWidth - pad * 2) / pw;
    const z = U.clamp(state.zoom === 'fit' ? Math.min(1.3, fit) : state.zoom, 0.25, 2);
    pages.style.width = pw + 'px';
    pages.style.transform = 'scale(' + z + ')';
    sizer.style.width = Math.round(pw * z) + 'px';
    sizer.style.height = Math.round((n * ph + (n - 1) * gap) * z) + 'px';
    $('#zoom-label').textContent = Math.round(z * 100) + '%';
    state.zoomNow = z;
  }

  function setZoom(delta) {
    const cur = state.zoomNow || 1;
    state.zoom = U.clamp(Math.round((cur + delta) * 20) / 20, 0.3, 2);
    applyZoom();
  }

  // =========================================================== section chips + navigation
  function sectionCount(key) {
    if (key === 'personal') return ['fullName', 'email', 'jobTitle', 'summary'].filter((k) => (RD.personal[k] || '').trim()).length ? 1 : 0;
    return (RD[key] || []).length;
  }

  function buildChips() {
    const box = $('#step-chips');
    box.textContent = '';
    STEPS.forEach((s, i) => {
      const b = h('button', { type: 'button', class: 'chip', role: 'tab', id: 'chip-' + i, 'data-step': i, 'aria-controls': 'step-' + i, onclick: () => goToStep(i, true) },
        icon(s.icon), h('span', { class: 'chip-label', text: s.label }), h('span', { class: 'chip-count', 'aria-hidden': 'true' }));
      box.appendChild(b);
    });
    box.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      let n = state.step;
      if (e.key === 'ArrowRight') n = (n + 1) % TOTAL; else if (e.key === 'ArrowLeft') n = (n - 1 + TOTAL) % TOTAL;
      else if (e.key === 'Home') n = 0; else n = TOTAL - 1;
      goToStep(n, true);
      $('#chip-' + n).focus();
    });
    updateChips();
  }

  function updateChips() {
    STEPS.forEach((s, i) => {
      const chip = $('#chip-' + i);
      if (!chip) return;
      const n = sectionCount(s.key);
      chip.classList.toggle('active', i === state.step);
      chip.setAttribute('aria-selected', i === state.step ? 'true' : 'false');
      chip.tabIndex = i === state.step ? 0 : -1;
      const c = chip.querySelector('.chip-count');
      c.textContent = i === 0 ? '' : (n || '');
      chip.classList.toggle('filled', n > 0);
      chip.setAttribute('aria-label', s.label + (i && n ? ', ' + n + ' entr' + (n === 1 ? 'y' : 'ies') : ''));
    });
  }

  function goToStep(step, focusHeading) {
    if (step < 0 || step >= TOTAL) return;
    if (state.tab !== 'content') switchTab('content');
    state.step = step;
    $$('.form-step').forEach((el) => {
      const on = parseInt(el.dataset.step, 10) === step;
      el.classList.toggle('active', on);
      el.id = 'step-' + el.dataset.step;
    });
    $('#btn-prev').disabled = step === 0;
    $('#btn-next').innerHTML = step === TOTAL - 1 ? '<i class="fas fa-circle-check" aria-hidden="true"></i> Check my resume' : 'Next <i class="fas fa-arrow-right" aria-hidden="true"></i>';
    updateChips();
    const chip = $('#chip-' + step);
    if (chip && chip.scrollIntoView) chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    $('#panel-body').scrollTop = 0;
    if (focusHeading) { const t = $('.form-step.active .form-title'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  }
  const nextStep = () => { if (state.step < TOTAL - 1) goToStep(state.step + 1, true); else switchTab('check'); };
  const prevStep = () => { if (state.step > 0) goToStep(state.step - 1, true); };

  function switchTab(name) {
    state.tab = name;
    $$('.ptab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    ['content', 'design', 'check', 'match'].forEach((n) => { const p = $('#pane-' + n); p.hidden = n !== name; p.classList.toggle('active', n === name); });
    $('#form-nav').hidden = name !== 'content';
    $('#panel-body').scrollTop = 0;
    if (window.Panels) window.Panels.onTab(name);
  }

  /** Jump to a field from the Check panel. */
  function goToField(step, selector) {
    goToStep(step || 0, false);
    const el = selector ? $(selector) : null;
    const target = el || $('.form-step.active input, .form-step.active textarea');
    if (target) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => target.focus({ preventScroll: true }), 250); }
    if (window.matchMedia('(max-width: 1000px)').matches) closeMobilePreview();
  }

  // =========================================================== form building blocks
  function field(def, entry, onChange, idBase) {
    const id = nextId(idBase + '-');
    const isArea = def.type === 'textarea';
    const input = h(isArea ? 'textarea' : 'input', { id, placeholder: def.ph || '', rows: isArea ? 4 : false, type: isArea ? false : 'text', inputmode: def.mode === 'url' ? 'url' : false, autocomplete: 'off' });
    input.value = entry[def.k] || '';
    input.addEventListener('input', () => { entry[def.k] = input.value; onChange(def.k); });
    const group = h('div', { class: 'form-group' + (def.full ? ' full-width' : '') }, h('label', { for: id, text: def.label }), input);
    if (def.suggest) {
      group.appendChild(h('div', { class: 'field-row' },
        h('button', { type: 'button', class: 'btn btn-suggest', onclick: () => window.Suggestions.show(def.suggest, input) }, icon('lightbulb'), ' Ideas')));
    }
    return group;
  }

  function dateFields(def, entry, onChange, idBase) {
    const [sk, ek] = def.dates;
    const sid = nextId(idBase + '-s'), eid = nextId(idBase + '-e'), cid = nextId(idBase + '-c');
    const start = h('input', { id: sid, type: 'text', placeholder: def.ph[0], autocomplete: 'off' });
    const end = h('input', { id: eid, type: 'text', placeholder: def.ph[1], autocomplete: 'off' });
    const cur = h('input', { id: cid, type: 'checkbox' });
    start.value = entry[sk] || '';
    const sync = () => { const now = U.isPresent(entry[ek]); cur.checked = now; end.disabled = now; end.value = now ? 'Present' : (entry[ek] || ''); };
    start.addEventListener('input', () => { entry[sk] = start.value; onChange(sk); });
    end.addEventListener('input', () => { entry[ek] = end.value; onChange(ek); });
    cur.addEventListener('change', () => {
      if (cur.checked) { entry[ek] = 'Present'; } else { entry[ek] = ''; }
      sync(); onChange(ek);
      if (!cur.checked) end.focus();
    });
    sync();
    return [
      h('div', { class: 'form-group' }, h('label', { for: sid, text: 'Start date' }), start),
      h('div', { class: 'form-group' }, h('label', { for: eid, text: 'End date' }), end,
        h('label', { class: 'check', for: cid }, cur, h('span', { text: def.current }))),
    ];
  }

  const deepCopy = (o) => JSON.parse(JSON.stringify(o));

  function listOf(type) { return RD[type]; }

  function moveEntry(type, id, dir) {
    const list = listOf(type);
    const i = list.findIndex((e) => e.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    renderList(type);
    touch();
    const btn = $('#' + type + '-entries [data-id="' + id + '"] ' + (dir < 0 ? '.btn-up' : '.btn-down'));
    if (btn && !btn.disabled) btn.focus(); else { const alt = $('#' + type + '-entries [data-id="' + id + '"] ' + (dir < 0 ? '.btn-down' : '.btn-up')); if (alt) alt.focus(); }
  }

  function duplicateEntry(type, id) {
    const list = listOf(type);
    const i = list.findIndex((e) => e.id === id);
    if (i < 0) return;
    const copy = deepCopy(list[i]);
    copy.id = U.uid();
    if (Array.isArray(copy.items)) copy.items.forEach((it) => { it.id = U.uid(); });
    list.splice(i + 1, 0, copy);
    renderList(type);
    touch();
    U.toast('Duplicated');
    const card = $('#' + type + '-entries [data-id="' + copy.id + '"]');
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function removeEntry(type, id, label) {
    const list = listOf(type);
    const i = list.findIndex((e) => e.id === id);
    if (i < 0) return;
    const removed = list[i];
    const card = $('#' + type + '-entries [data-id="' + id + '"]');
    const finish = () => {
      const k = list.indexOf(removed);
      if (k >= 0) list.splice(k, 1);
      renderList(type);
      touch();
      U.toast('Deleted ' + (label ? '"' + label + '"' : 'entry'), {
        action: { label: 'Undo', onClick: () => { list.splice(Math.min(i, list.length), 0, removed); renderList(type); touch(); } }
      });
    };
    if (card && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) { card.classList.add('leaving'); setTimeout(finish, 180); } else finish();
  }

  function addEntry(type) {
    let entry;
    if (type === 'custom') entry = { id: U.uid(), title: 'Interests', items: [{ id: U.uid(), heading: '', description: '' }] };
    else entry = Object.assign({ id: U.uid() }, DEFS[type].blank());
    RD[type].push(entry);
    state.collapsed.delete(entry.id);
    renderList(type);
    touch();
    const card = $('#' + type + '-entries [data-id="' + entry.id + '"]');
    if (card) { card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); const f = card.querySelector('input:not([type=checkbox]), textarea'); if (f) f.focus({ preventScroll: true }); }
  }

  function cardShell(type, entry, index, count, titleText) {
    const def = DEFS[type];
    const singular = def ? def.singular : 'section';
    const titleEl = h('span', { class: 'entry-title' });
    const setTitle = (t) => { const s = (t || '').trim(); titleEl.textContent = s || (singular.charAt(0).toUpperCase() + singular.slice(1) + ' ' + (index + 1)); titleEl.classList.toggle('empty', !s); };
    setTitle(titleText);
    const collapsed = state.collapsed.has(entry.id);
    const toggle = h('button', { type: 'button', class: 'entry-toggle', 'aria-expanded': collapsed ? 'false' : 'true', 'aria-label': 'Show or hide details' }, icon('chevron-down'), titleEl);
    const mk = (cls, ic, label, fn, disabled) => h('button', { type: 'button', class: 'icon-btn ' + cls, 'aria-label': label, title: label, disabled: disabled ? true : false, onclick: fn }, icon(ic));
    const label = () => (titleEl.classList.contains('empty') ? '' : titleEl.textContent);
    const actions = h('div', { class: 'entry-actions' },
      mk('btn-up', 'arrow-up', 'Move up', () => moveEntry(type, entry.id, -1), index === 0),
      mk('btn-down', 'arrow-down', 'Move down', () => moveEntry(type, entry.id, 1), index === count - 1),
      mk('btn-dup', 'copy', 'Duplicate', () => duplicateEntry(type, entry.id)),
      mk('btn-del', 'trash', 'Delete', () => removeEntry(type, entry.id, label())));
    const body = h('div', { class: 'entry-body' });
    const card = h('div', { class: 'entry-card' + (collapsed ? ' collapsed' : ''), 'data-id': entry.id }, h('div', { class: 'entry-header' }, toggle, actions), body);
    toggle.addEventListener('click', () => {
      const c = card.classList.toggle('collapsed');
      toggle.setAttribute('aria-expanded', c ? 'false' : 'true');
      if (c) state.collapsed.add(entry.id); else state.collapsed.delete(entry.id);
    });
    return { card, body, setTitle };
  }

  function renderCard(type, entry, index, count) {
    const def = DEFS[type];
    const shell = cardShell(type, entry, index, count, def.title(entry));
    const grid = h('div', { class: 'form-grid' });
    const onChange = () => { shell.setTitle(def.title(entry)); touch(); };
    def.fields.forEach((f) => {
      if (f.dates) dateFields(f, entry, onChange, type).forEach((g) => grid.appendChild(g));
      else grid.appendChild(field(f, entry, onChange, type));
    });
    shell.body.appendChild(grid);
    return shell.card;
  }

  function renderCustom(entry, index, count) {
    const shell = cardShell('custom', entry, index, count, entry.title);
    const tid = nextId('custom-title-');
    const titleInput = h('input', { id: tid, type: 'text', placeholder: 'e.g. Interests, References, Hobbies', autocomplete: 'off' });
    titleInput.value = entry.title || '';
    titleInput.addEventListener('input', () => { entry.title = titleInput.value; shell.setTitle(entry.title); touch(); });
    shell.body.appendChild(h('div', { class: 'form-group' }, h('label', { for: tid, text: 'Section title' }), titleInput));
    const wrap = h('div', { class: 'custom-items-wrap' });
    const drawItems = () => {
      wrap.textContent = '';
      entry.items.forEach((item, idx) => {
        const hid = nextId('ci-h-'), did = nextId('ci-d-');
        const hi = h('input', { id: hid, type: 'text', placeholder: 'Short label (optional)', autocomplete: 'off' });
        const di = h('textarea', { id: did, rows: 3, placeholder: 'Your content...' });
        hi.value = item.heading || ''; di.value = item.description || '';
        hi.addEventListener('input', () => { item.heading = hi.value; touch(); });
        di.addEventListener('input', () => { item.description = di.value; touch(); });
        wrap.appendChild(h('div', { class: 'custom-item-row' },
          h('div', { class: 'form-grid' },
            h('div', { class: 'form-group' }, h('label', { for: hid, text: 'Item ' + (idx + 1) + ' heading' }), hi),
            h('div', { class: 'form-group full-width' }, h('label', { for: did, text: 'Details' }), di)),
          h('button', { type: 'button', class: 'btn btn-danger btn-sm', onclick: () => { entry.items = entry.items.filter((x) => x.id !== item.id); drawItems(); touch(); } }, icon('trash'), ' Remove item')));
      });
    };
    drawItems();
    shell.body.appendChild(wrap);
    shell.body.appendChild(h('button', { type: 'button', class: 'btn btn-add btn-sm', onclick: () => { entry.items.push({ id: U.uid(), heading: '', description: '' }); drawItems(); touch(); const last = wrap.querySelector('.custom-item-row:last-child input'); if (last) last.focus(); } }, icon('plus'), ' Add item'));
    return shell.card;
  }

  function renderRows(type) {
    const box = $('#' + type + '-entries');
    box.textContent = '';
    const list = RD[type];
    if (!list.length) box.appendChild(h('p', { class: 'empty-note', text: type === 'skills' ? 'No skills yet. Type a few above, or tap Ideas.' : 'No languages yet.' }));
    list.forEach((entry, i) => {
      const nid = nextId(type + '-n-'), sid = nextId(type + '-s-');
      const name = h('input', { id: nid, type: 'text', placeholder: type === 'skills' ? 'Skill' : 'Language', 'aria-label': (type === 'skills' ? 'Skill ' : 'Language ') + (i + 1), autocomplete: 'off' });
      name.value = entry.name || '';
      name.addEventListener('input', () => { entry.name = name.value; touch(); });
      const sel = h('select', { id: sid, 'aria-label': type === 'skills' ? 'Level for skill ' + (i + 1) : 'Proficiency for language ' + (i + 1) });
      if (type === 'skills') {
        const cur = Number(entry.level) || 80;
        const nearest = LEVELS.reduce((b, l) => (Math.abs(l[0] - cur) < Math.abs(b[0] - cur) ? l : b), LEVELS[3]);
        LEVELS.forEach((l) => sel.appendChild(h('option', { value: l[0], text: l[1], selected: l[0] === nearest[0] })));
        sel.addEventListener('change', () => { entry.level = parseInt(sel.value, 10); touch(); });
      } else {
        const cur = entry.proficiency || 'Fluent';
        const opts = PROFICIENCY.includes(cur) ? PROFICIENCY : PROFICIENCY.concat([cur]);
        opts.forEach((p) => sel.appendChild(h('option', { value: p, text: p, selected: p === cur })));
        sel.addEventListener('change', () => { entry.proficiency = sel.value; touch(); });
      }
      const mv = (dir) => () => { const j = i + dir; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; renderRows(type); touch(); const b = $('#' + type + '-entries .row:nth-child(' + (j + 1) + ') ' + (dir < 0 ? '.btn-up' : '.btn-down')); if (b && !b.disabled) b.focus(); };
      box.appendChild(h('div', { class: 'row', 'data-id': entry.id },
        name, sel,
        h('button', { type: 'button', class: 'icon-btn btn-up', 'aria-label': 'Move up', title: 'Move up', disabled: i === 0, onclick: mv(-1) }, icon('arrow-up')),
        h('button', { type: 'button', class: 'icon-btn btn-down', 'aria-label': 'Move down', title: 'Move down', disabled: i === list.length - 1, onclick: mv(1) }, icon('arrow-down')),
        h('button', { type: 'button', class: 'icon-btn btn-del', 'aria-label': 'Delete', title: 'Delete', onclick: () => {
          const removed = list[i];
          list.splice(i, 1); renderRows(type); touch();
          U.toast('Removed "' + (removed.name || 'entry') + '"', { action: { label: 'Undo', onClick: () => { list.splice(Math.min(i, list.length), 0, removed); renderRows(type); touch(); } } });
        } }, icon('trash'))));
    });
  }

  function addSkills(raw) {
    const have = new Set(RD.skills.map((s) => s.name.trim().toLowerCase()));
    let added = 0;
    String(raw || '').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).forEach((name) => {
      if (name.length > 80 || have.has(name.toLowerCase()) || RD.skills.length >= 60) return;
      have.add(name.toLowerCase());
      RD.skills.push({ id: U.uid(), name, level: 80 });
      added++;
    });
    if (added) { renderRows('skills'); touch(); }
    return added;
  }

  function renderList(type) {
    if (type === 'skills' || type === 'languages') { renderRows(type); return; }
    const box = $('#' + type + '-entries');
    if (!box) return;
    box.textContent = '';
    const list = RD[type];
    list.forEach((entry, i) => box.appendChild(type === 'custom' ? renderCustom(entry, i, list.length) : renderCard(type, entry, i, list.length)));
  }

  function rebuildAll() {
    ['fullName', 'jobTitle', 'email', 'phone', 'location', 'linkedin', 'portfolio', 'summary'].forEach((k) => { const el = $('#' + k); if (el) el.value = RD.personal[k] || ''; });
    updatePersonalHints();
    ['education', 'experience', 'skills', 'projects', 'certifications', 'languages', 'awards', 'volunteer', 'publications', 'custom'].forEach(renderList);
    updateChips();
    renderPreview();
    if (window.Panels) window.Panels.syncDesign();
  }

  function updatePersonalHints() {
    const s = RD.personal.summary || '';
    const c = $('#summary-count');
    c.textContent = s.length ? s.length + ' characters' + (s.length < 120 ? ' (aim for 120 to 600)' : s.length > 600 ? ' (a little long)' : ' \u2713') : 'Aim for 120 to 600 characters';
    const em = RD.personal.email || '';
    const msg = $('#email-msg');
    const bad = em && !U.isEmail(em);
    msg.textContent = bad ? 'This does not look like an email address.' : '';
    $('#email').setAttribute('aria-invalid', bad ? 'true' : 'false');
  }

  // =========================================================== import / new / sample
  async function importFile(file) {
    if (!file) return;
    const btn = $('#btn-import-main');
    btn.disabled = true;
    const note = U.toast('Reading ' + file.name + '\u2026', { duration: 0 });
    try {
      const { data, report } = await window.Importer.importFile(file);
      state.pending = { data, report, name: file.name };
      showImportReport();
    } catch (err) {
      U.toast(err && err.message ? err.message : 'Could not read this file.', { type: 'error', duration: 8000 });
    } finally {
      note.close();
      btn.disabled = false;
    }
  }

  function showImportReport() {
    const { report, name } = state.pending;
    const body = $('#import-report');
    body.textContent = '';
    const list = (items) => h('ul', null, items.map((t) => h('li', { text: t })));
    body.appendChild(h('p', { class: 'import-source' }, h('b', { text: 'File: ' }), name, h('span', { class: 'import-badge', text: report.format || report.source.toUpperCase() })));
    if (report.source === 'pdf') {
      body.appendChild(h('div', { class: 'import-warning' }, icon('triangle-exclamation'),
        h('span', { text: 'PDF reading is best effort. Check each section after importing, especially dates and job titles.' })));
    }
    (report.warnings || []).forEach((w) => body.appendChild(h('div', { class: 'import-warning' }, icon('circle-info'), h('span', { text: w }))));
    if (report.imported.length) { body.appendChild(h('h4', { text: 'Found' })); body.appendChild(list(report.imported)); }
    else body.appendChild(h('div', { class: 'import-warning' }, icon('triangle-exclamation'), h('span', { text: 'No recognisable sections were found in this file.' })));
    if (report.skipped && report.skipped.length) { body.appendChild(h('h4', { text: 'Not imported' })); body.appendChild(list(report.skipped)); }
    body.appendChild(h('p', { class: 'import-note', text: RD.isEmpty() ? 'Nothing will be overwritten.' : 'This replaces your current resume. You can undo it right after.' }));
    $('#btn-import-confirm').disabled = !report.imported.length;
    window.Modals.open($('#import-modal'));
  }

  function confirmImport() {
    if (!state.pending) return;
    const snap = RD.snapshot();
    const empty = RD.isEmpty();
    RD.applyImport(state.pending.data);
    state.pending = null;
    window.Modals.close($('#import-modal'));
    rebuildAll();
    goToStep(0, false);
    U.toast('Resume imported', { type: 'success', action: empty ? null : { label: 'Undo', onClick: () => { RD.restore(snap); rebuildAll(); } } });
  }

  async function newResume() {
    if (RD.isEmpty()) { U.toast('Your resume is already empty.'); return; }
    const ok = await U.confirm('This clears every section. Your template and design are kept. You can undo it right after.', { title: 'Start a new resume?', confirmLabel: 'Clear everything', danger: true });
    if (!ok) return;
    const snap = RD.snapshot();
    RD.reset();
    rebuildAll();
    goToStep(0, false);
    U.toast('Started a new resume', { action: { label: 'Undo', onClick: () => { RD.restore(snap); rebuildAll(); } } });
  }

  async function loadSample() {
    if (!RD.isEmpty()) {
      const ok = await U.confirm('This replaces your current resume with a made-up sample. You can undo it right after.', { title: 'Load the sample?', confirmLabel: 'Load sample' });
      if (!ok) return;
    }
    const snap = RD.snapshot();
    RD.applyImport(Object.assign({}, window.SampleResume, { template: RD.template }));
    rebuildAll();
    U.toast('Sample loaded. Edit anything, or use New to start fresh.', { action: { label: 'Undo', onClick: () => { RD.restore(snap); rebuildAll(); } } });
  }

  // =========================================================== downloads
  const fileTitle = () => (RD.personal.fullName || 'My').trim() + ' - Resume';

  function requireContent() {
    if (!RD.isEmpty()) return true;
    U.toast('Add some details first. The preview is only a sample.', { type: 'error' });
    return false;
  }

  function downloadPdf() {
    if (!requireContent()) return;
    if (!U.store.get('pdfTipSeen')) {
      U.toast('In the print window, set Destination to "Save as PDF".', { duration: 6000 });
      U.store.set('pdfTipSeen', '1');
    }
    setTimeout(() => window.Export.pdf(), 400);
  }

  async function downloadDocx() {
    if (!requireContent()) return;
    const btn = $('#btn-download-main');
    btn.disabled = true;
    const note = U.toast('Preparing your Word document\u2026', { duration: 0 });
    try { await window.Export.docx(state.model); U.toast('Word document downloaded', { type: 'success' }); }
    catch (e) { U.toast((e && e.message) || 'Could not create the Word document.', { type: 'error', duration: 8000 }); }
    finally { note.close(); btn.disabled = false; }
  }

  // =========================================================== theme
  function applyThemeButton() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const b = $('#btn-dark-mode');
    b.innerHTML = '<i class="fas fa-' + (dark ? 'sun' : 'moon') + '" aria-hidden="true"></i>';
    b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }
  function toggleTheme() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
    U.store.set('theme', dark ? 'light' : 'dark');
    applyThemeButton();
  }

  // =========================================================== preview overlays
  function toggleFullscreen() {
    const on = !document.body.classList.contains('preview-fullscreen');
    document.body.classList.toggle('preview-fullscreen', on);
    $('#preview-panel').classList.toggle('fullscreen', on);
    const b = $('#btn-fullscreen-preview');
    b.innerHTML = '<i class="fas fa-' + (on ? 'compress' : 'expand') + '" aria-hidden="true"></i>';
    b.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen preview');
    state.zoom = 'fit';
    requestAnimationFrame(applyZoom);
  }
  function openMobilePreview() { $('#preview-panel').classList.add('mobile-visible'); document.body.classList.add('preview-open'); state.zoom = 'fit'; requestAnimationFrame(applyZoom); $('#btn-close-preview').focus(); }
  function closeMobilePreview() { $('#preview-panel').classList.remove('mobile-visible'); document.body.classList.remove('preview-open'); }

  // =========================================================== events
  function bind() {
    $$('[data-field]').forEach((input) => {
      input.addEventListener('input', () => {
        RD.personal[input.dataset.field] = input.value;
        if (input.id === 'summary' || input.id === 'email') updatePersonalHints();
        touch();
      });
    });
    $('#btn-suggest-summary').addEventListener('click', () => window.Suggestions.show('summary', $('#summary')));
    $('#btn-suggest-skills').addEventListener('click', () => window.Suggestions.show('skills', null, {
      has: (n) => RD.skills.some((s) => s.name.trim().toLowerCase() === n.toLowerCase()),
      onAdd: (n) => addSkills(n)
    }));
    const quick = $('#skill-quick');
    const doQuick = () => { const n = addSkills(quick.value); if (n) { quick.value = ''; U.toast(n + (n === 1 ? ' skill added' : ' skills added')); } else if (quick.value.trim()) U.toast('Already in your list.'); quick.focus(); };
    $('#btn-add-skills').addEventListener('click', doQuick);
    quick.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doQuick(); } });

    const adds = { 'add-education': 'education', 'add-experience': 'experience', 'add-project': 'projects', 'add-certification': 'certifications', 'add-award': 'awards', 'add-volunteer': 'volunteer', 'add-publication': 'publications', 'add-custom': 'custom' };
    Object.keys(adds).forEach((id) => $('#' + id).addEventListener('click', () => addEntry(adds[id])));
    $('#add-language').addEventListener('click', () => { RD.languages.push({ id: U.uid(), name: '', proficiency: 'Fluent' }); renderRows('languages'); touch(); const l = $('#languages-entries .row:last-child input'); if (l) l.focus(); });

    $('#btn-next').addEventListener('click', nextStep);
    $('#btn-prev').addEventListener('click', prevStep);

    // top-level tabs (with arrow-key support)
    const tabs = $('#main-tabs');
    tabs.addEventListener('click', (e) => { const t = e.target.closest('.ptab'); if (t) switchTab(t.dataset.tab); });
    tabs.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      const list = $$('.ptab', tabs); const i = list.findIndex((t) => t.dataset.tab === state.tab);
      const n = list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
      switchTab(n.dataset.tab); n.focus();
    });

    // header
    $('#btn-new').addEventListener('click', newResume);
    const fileInput = $('#file-import');
    $('#btn-import-json').addEventListener('click', () => { fileInput.accept = '.json,application/json'; fileInput.click(); });
    $('#btn-import-pdf').addEventListener('click', () => { fileInput.accept = '.pdf,application/pdf'; fileInput.click(); });
    $('#btn-load-sample').addEventListener('click', loadSample);
    fileInput.addEventListener('change', () => { const f = fileInput.files[0]; fileInput.value = ''; importFile(f); });
    $('#btn-export-json').addEventListener('click', () => { RD.exportJSON(); U.toast('Backup saved to your downloads', { type: 'success' }); });
    $('#btn-export-txt').addEventListener('click', () => { if (requireContent()) window.Export.text(state.model); });
    $('#btn-copy-text').addEventListener('click', async () => { if (!requireContent()) return; U.toast((await window.Export.copy(state.model)) ? 'Copied to your clipboard' : 'Copy failed. Use Plain text instead.', { type: 'success' }); });
    $('#btn-download-pdf').addEventListener('click', downloadPdf);
    $('#btn-download-docx').addEventListener('click', downloadDocx);
    $('#btn-dark-mode').addEventListener('click', toggleTheme);

    // import dialog
    $('#btn-import-confirm').addEventListener('click', confirmImport);
    $('#btn-import-cancel').addEventListener('click', () => { state.pending = null; window.Modals.close($('#import-modal')); });
    $('#close-import').addEventListener('click', () => { state.pending = null; });

    // welcome
    $('#welcome-dismiss').addEventListener('click', () => { $('#welcome').hidden = true; U.store.set('welcomeDismissed', '1'); });
    $('#welcome-sample').addEventListener('click', () => { $('#welcome').hidden = true; U.store.set('welcomeDismissed', '1'); loadSample(); });
    $('#welcome-import').addEventListener('click', () => $('#btn-import-main').click());
    $('#welcome-tour').addEventListener('click', () => { U.store.set('welcomeDismissed', '1'); $('#welcome').hidden = true; window.Tutorial.start(); });

    // preview
    $('#zoom-in').addEventListener('click', () => setZoom(0.1));
    $('#zoom-out').addEventListener('click', () => setZoom(-0.1));
    $('#zoom-fit').addEventListener('click', () => { state.zoom = 'fit'; applyZoom(); });
    $('#btn-fullscreen-preview').addEventListener('click', toggleFullscreen);
    $('#btn-preview-toggle').addEventListener('click', openMobilePreview);
    $('#btn-close-preview').addEventListener('click', closeMobilePreview);
    $('#btn-tutorial').addEventListener('click', () => window.Tutorial.start());
    $('#btn-tutorial-h').addEventListener('click', () => window.Tutorial.start());
    $('#pv-scroll').addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(e.deltaY < 0 ? 0.05 : -0.05); } }, { passive: false });
    window.addEventListener('resize', U.debounce(applyZoom, 120));
    if (window.ResizeObserver) new ResizeObserver(U.debounce(applyZoom, 60)).observe($('#pv-scroll'));

    // keyboard
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      const editing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      if (e.altKey && e.shiftKey && e.key === 'ArrowRight') { e.preventDefault(); nextStep(); return; }
      if (e.altKey && e.shiftKey && e.key === 'ArrowLeft') { e.preventDefault(); prevStep(); return; }
      if (!editing && e.ctrlKey && !e.shiftKey && e.key === 'ArrowRight') { e.preventDefault(); nextStep(); return; }
      if (!editing && e.ctrlKey && !e.shiftKey && e.key === 'ArrowLeft') { e.preventDefault(); prevStep(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); RD.flush(); RD.save(); U.toast('Saved in this browser', { type: 'success', duration: 1800 }); return; }
      if (e.key === 'Escape') {
        if (window.Modals.stack.length) return;
        if (document.body.classList.contains('preview-fullscreen')) toggleFullscreen();
        else if ($('#preview-panel').classList.contains('mobile-visible')) closeMobilePreview();
      }
    });

    // drag and drop import
    let depth = 0;
    const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const overlay = $('#drop-overlay');
    window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; depth++; overlay.classList.add('show'); });
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) overlay.classList.remove('show'); });
    window.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; overlay.classList.remove('show'); importFile(e.dataTransfer.files[0]); });

    // never lose the last keystrokes
    const flush = () => RD.flush();
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

    // fonts arrive late: re-measure so page breaks are exact
    if (document.fonts) {
      document.fonts.ready.then(() => scheduleRender());
      document.fonts.addEventListener('loadingdone', () => scheduleRender());
    }
    window.Export.initPrint(fileTitle);
  }

  /** Landing-page links: builder.html?template=classic and builder.html?sample=1 (never overwrites existing work). */
  function handleQuery() {
    let q;
    try { q = new URLSearchParams(window.location.search); } catch (e) { return; }
    const tpl = q.get('template'), sample = q.get('sample');
    if (!tpl && !sample) return;
    let changed = false;
    if (tpl && RD.TEMPLATE_IDS.includes(tpl)) { RD.template = tpl; changed = true; }
    if (sample === '1' && RD.isEmpty()) {
      RD.applyImport(Object.assign({}, window.SampleResume, { template: RD.template }));
      U.store.set('welcomeDismissed', '1');
      $('#welcome').hidden = true;
      changed = true;
      U.toast('Sample loaded. Edit anything, or use New to start fresh.');
    }
    try { window.history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) { /* ignore */ }
    if (changed) { RD.save(); rebuildAll(); }
  }

  // =========================================================== boot
  function init() {
    const info = RD.load();
    if (info.source === 'corrupt') U.toast('Your saved resume could not be read. A backup copy was kept in this browser.', { type: 'error', duration: 9000 });
    window.Modals.init();
    window.Menus.init();
    buildChips();
    bind();
    applyThemeButton();
    if (window.Panels) window.Panels.init({
      state, RD, goToField, goToStep, switchTab, scheduleRender, touch, renderPreview,
      getModel: () => state.model
    });
    rebuildAll();
    goToStep(0, false);
    switchTab('content');
    if (!U.store.ok || !U.store.set('rf.probe', '1')) $('#storage-notice').hidden = false; else U.store.remove('rf.probe');
    if (RD.isEmpty() && !U.store.get('welcomeDismissed')) $('#welcome').hidden = false;
    handleQuery();
    if (!window.Tutorial.completed()) { $('#btn-tutorial').classList.add('pulse'); $('#btn-tutorial-h').classList.add('pulse-h'); }
    const el = saveEl();
    if (el && RD.loadInfo.source !== 'empty') { el.className = 'save-state ok'; el.innerHTML = '<i class="fas fa-check" aria-hidden="true"></i> Loaded'; }
    window.ResumeApp = { state, goToStep, goToField, switchTab, renderPreview, rebuildAll, touch, applyZoom, importFile };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
