// ===== Resume templates + page layout engine =====
// Pages are real, fixed-size sheets (A4 / Letter). The model is turned into "blocks"; a measuring pass in a hidden
// stage reads each block's height and pack() distributes them over pages, so the preview and the printed PDF
// always break at the same place.
(function (root) {
  'use strict';
  const U = root.Util || require('./util.js');
  const RD = root.ResumeData || require('./data.js');
  const esc = U.esc;

  // ---------------------------------------------------------------- icons (vector, so no glyphs end up in PDF text)
  const SVG = (inner) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const IC = {
    email: SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
    phone: SVG('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>'),
    location: SVG('<path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    linkedin: SVG('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v5M8 8v.01M12 16v-5m0 2.2c0-1.4 1-2.2 2.2-2.2s2.3.9 2.3 2.5V16"/>'),
    web: SVG('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>')
  };

  // ---------------------------------------------------------------- HTML helpers
  function linkAttrs(href) {
    return /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
  }
  function anchor(text, href) {
    return href ? '<a href="' + esc(href) + '"' + linkAttrs(href) + '>' + esc(text) + '</a>' : esc(text);
  }
  function contactItems(model, icons) {
    return model.personal.contacts.map((c) =>
      '<span class="ci">' + (icons ? IC[c.type] || '' : '') + anchor(c.text, c.href) + '</span>').join('');
  }
  function headerHtml(model, icons) {
    const p = model.personal;
    return '<div class="h-main"><div class="name' + (p.name ? '' : ' ph') + '">' + esc(p.name || 'Your Name') + '</div>' +
      (p.title ? '<div class="role">' + esc(p.title) + '</div>' : '') + '</div>' +
      '<div class="contact">' + contactItems(model, icons) + '</div>';
  }

  function skillsHtml(items, style) {
    if (style === 'grid') {
      return '<div class="sk-grid">' + items.map((s) => '<div class="sk"><span class="sk-n">' + esc(s.name) +
        '</span><span class="sk-l">' + esc(s.levelText) + '</span></div>').join('') + '</div>';
    }
    if (style === 'inline') return '<div class="sk-inline">' + esc(items.map((s) => s.name).join(', ')) + '</div>';
    return '<div class="tags">' + items.map((s) => '<span class="tag">' + esc(s.name) + '</span>').join('') + '</div>';
  }
  function langsHtml(items) {
    return '<div class="langs">' + items.map((l) => '<span class="lang"><b>' + esc(l.name) + '</b>' +
      (l.proficiency ? ' <i>(' + esc(l.proficiency) + ')</i>' : '') + '</span>').join('') + '</div>';
  }

  function entryBlocks(sec, it, o, last) {
    const swap = o.roleFirst && (sec.key === 'experience' || sec.key === 'education' || sec.key === 'volunteer');
    const first = swap ? it.secondary : it.primary;
    const second = swap ? it.primary : it.secondary;
    const name = first || second;
    const sub = first ? second : '';
    let right = '';
    if (it.date) right = '<span class="e-date">' + esc(it.date) + '</span>';
    else if (it.meta) right = '<span class="e-date e-link">' + anchor(it.meta.text, it.meta.href) + '</span>';
    const endCls = last ? 's-end' : 'e-end';
    const blocks = [];
    const hasHead = name || sub || right;
    if (hasHead) {
      blocks.push({
        cls: 'entry-head' + (it.lines.length ? '' : ' ' + endCls),
        html: '<div class="e-top"><span class="e-name">' + (it.href ? anchor(name, it.href) : esc(name)) + '</span>' + right + '</div>' +
          (sub ? '<div class="e-sub">' + esc(sub) + '</div>' : ''),
        keep: it.lines.length > 0
      });
    }
    const n = it.lines.length;
    it.lines.forEach((ln, i) => {
      blocks.push({
        cls: 'e-line ' + (ln.bullet ? 'b' : 'p') + (i === n - 1 ? ' ' + endCls : ''),
        html: '<span>' + esc(ln.text) + '</span>',
        // keep the heading with the first two lines and the last two lines together (no orphans / widows)
        keep: n >= 2 && (i === 0 || i === n - 2)
      });
    });
    return blocks;
  }

  function sectionBlocks(sec, o) {
    const out = [{ cls: 'sec-title', html: '<span>' + esc(sec.title) + '</span>', keep: true }];
    if (sec.kind === 'skills') out.push({ cls: 'skills s-end', html: skillsHtml(sec.items, o.skills), keep: false });
    else if (sec.kind === 'languages') out.push({ cls: 'langs-blk s-end', html: langsHtml(sec.items), keep: false });
    else sec.items.forEach((it, i) => out.push(...entryBlocks(sec, it, o, i === sec.items.length - 1)));
    return out;
  }

  /** Sidebar content is its own flow of blocks, so a long list continues on the next page instead of being clipped. */
  function sidebarBlocks(model, sections) {
    const out = [{ cls: 'sd-head', html: headerHtml(model, true), keep: false }];
    sections.forEach((sec) => {
      out.push({ cls: 'sd-h', html: esc(sec.title), keep: true });
      sec.items.forEach((it, idx) => {
        let h;
        if (sec.kind === 'skills') {
          const on = U.clamp(Math.round(it.level / 20), 1, 5);
          h = '<div class="sd-name">' + esc(it.name) + '</div><div class="sd-dots">' +
            [1, 2, 3, 4, 5].map((i) => '<span class="sd-dot' + (i <= on ? ' on' : '') + '"></span>').join('') + '</div>';
        } else if (sec.kind === 'languages') {
          h = '<div class="sd-name">' + esc(it.name) + '</div>' + (it.proficiency ? '<div class="sd-sub">' + esc(it.proficiency) + '</div>' : '');
        } else {
          h = '<div class="sd-name">' + esc(it.primary || it.secondary) + '</div>' +
            (it.primary && it.secondary ? '<div class="sd-sub">' + esc(it.secondary) + '</div>' : '') +
            (it.date ? '<div class="sd-sub">' + esc(it.date) + '</div>' : '') +
            it.lines.map((l) => '<div class="sd-sub">' + esc(l.text) + '</div>').join('');
        }
        out.push({ cls: 'sd-item' + (idx === sec.items.length - 1 ? ' last' : ''), html: h, keep: false });
      });
    });
    return out;
  }

  // ---------------------------------------------------------------- registry
  const registry = {
    modern:    { id: 'modern', name: 'Modern', desc: 'Clean centred header with an accent rule and skill chips. A safe pick for almost any role.', tags: ['ATS-friendly', 'One column'], font: 'inter', layout: 'stack', icons: true, skills: 'tags' },
    classic:   { id: 'classic', name: 'Classic', desc: 'Traditional serif layout with thin rules. Best for law, finance, academia and conservative employers.', tags: ['ATS-friendly', 'Serif'], font: 'lora', layout: 'stack', icons: false, skills: 'inline' },
    corporate: { id: 'corporate', name: 'Corporate', desc: 'Bold header band and structured sections. Suits management, consulting and finance.', tags: ['Bold header', 'Skill levels'], font: 'inter', layout: 'band', icons: true, skills: 'grid', roleFirst: true },
    creative:  { id: 'creative', name: 'Creative', desc: 'Colour sidebar with skill dots. Good for design, marketing and early-career profiles.', tags: ['Sidebar', 'Colourful'], font: 'inter', layout: 'sidebar', icons: true, sidebar: ['skills', 'certifications', 'languages'], skills: 'tags' },
    compact:   { id: 'compact', name: 'Compact', desc: 'Dense one-page layout with smaller type. Fits a long career on a single sheet.', tags: ['Space-saving', 'ATS-friendly'], font: 'inter', layout: 'stack', icons: false, skills: 'inline', roleFirst: false },
    timeline:  { id: 'timeline', name: 'Timeline', desc: 'Vertical accent line with dots for each role. Makes career progress easy to follow.', tags: ['Visual', 'One column'], font: 'inter', layout: 'stack', icons: true, skills: 'tags' }
  };

  const SIZE = { s: 0.92, m: 1, l: 1.08 };
  const SPACE = { compact: 0.72, normal: 1, relaxed: 1.3 };

  function pageStyle(design, tpl) {
    const a = design.accent;
    const fontKey = design.font === 'auto' ? tpl.font : design.font;
    const f = RD.FONTS[fontKey] || RD.FONTS.inter;
    const side2 = U.shade(a, -0.35);
    const vars = {
      '--accent': a, '--accent-dark': side2, '--accent-deep': U.shade(a, -0.72),
      '--accent-soft': U.mix(a, '#ffffff', 0.9), '--accent-mid': U.mix(a, '#ffffff', 0.68),
      '--on-accent': U.inkOn(a), '--side-ink': U.inkOn(side2),
      '--f-body': f.body, '--f-head': f.head, '--fs': SIZE[design.size] || 1, '--sp': SPACE[design.spacing] || 1
    };
    return Object.keys(vars).map((k) => k + ':' + vars[k]).join(';');
  }

  function blockHtml(b) { return '<div class="blk ' + b.cls + '">' + b.html + '</div>'; }

  function makeCtx(model, tpl) {
    const sidebarKeys = tpl.sidebar || [];
    const side = model.sections.filter((s) => sidebarKeys.includes(s.key));
    const main = model.sections.filter((s) => !sidebarKeys.includes(s.key));
    const blocks = [];
    if (model.personal.summary) blocks.push({ cls: 'summary s-end', html: esc(model.personal.summary), keep: false });
    main.forEach((sec) => blocks.push(...sectionBlocks(sec, tpl)));
    const design = model.design;
    return {
      model, tpl, design, blocks,
      sideBlocks: tpl.layout === 'sidebar' ? sidebarBlocks(model, side) : [],
      style: pageStyle(design, tpl),
      headerHtml: tpl.layout === 'sidebar' ? '' : headerHtml(model, tpl.icons)
    };
  }

  function frame(ctx, i, flowHtml, sideHtml, extraCls) {
    const first = i === 0;
    const cls = 'rf-page tpl-' + ctx.tpl.id + (first ? ' p-first' : ' p-next') + ' size-' + (ctx.design.page === 'letter' ? 'letter' : 'a4') +
      (ctx.design.bullets === false ? ' no-bullets' : '') + (extraCls ? ' ' + extraCls : '');
    let inner;
    if (ctx.tpl.layout === 'sidebar') {
      inner = '<div class="pg-inner"><aside class="sidebar"><div class="sflow">' + (sideHtml || '') + '</div></aside><div class="main"><div class="flow">' + flowHtml + '</div></div></div>';
    } else if (ctx.tpl.layout === 'band') {
      inner = '<div class="pg-inner">' + (first ? '<header class="band">' + ctx.headerHtml + '</header>' : '') + '<div class="body"><div class="flow">' + flowHtml + '</div></div></div>';
    } else {
      inner = '<div class="pg-inner">' + (first ? '<header class="hdr">' + ctx.headerHtml + '</header>' : '') + '<div class="flow">' + flowHtml + '</div></div>';
    }
    return '<section class="' + cls + '" style="' + esc(ctx.style) + '">' + inner + '</section>';
  }

  // ---------------------------------------------------------------- pure paging (no DOM)
  /**
   * @param blocks  [{keep}] - keep=true means "stay on the same page as the next block"
   * @param heights outer height of each block including its margins
   * @param trail   bottom margin of each block (ignored when a block ends a page)
   * @returns array of pages, each an array of block indexes
   */
  function pack(blocks, heights, trail, avail0, availN) {
    const chains = [];
    let cur = [];
    blocks.forEach((b, i) => {
      cur.push(i);
      if (!b.keep || i === blocks.length - 1) { chains.push(cur); cur = []; }
    });
    const pages = [[]];
    let used = 0;
    let avail = avail0;
    const newPage = () => { pages.push([]); used = 0; avail = availN; };
    const sum = (idx) => idx.reduce((s, i) => s + heights[i], 0);
    chains.forEach((chain) => {
      let rest = chain;
      let guard = 0;
      while (rest.length && guard++ < 10000) {
        const page = pages[pages.length - 1];
        const need = sum(rest) - trail[rest[rest.length - 1]];
        if (used + need <= avail + 0.01) { page.push(...rest); used += sum(rest); rest = []; break; }
        if (page.length && need <= availN + 0.01) { newPage(); continue; }      // fits on a fresh page: move it whole
        // too big for any page (or the page is still empty): split the chain where it stops fitting
        let k = 0, acc = 0;
        while (k < rest.length && used + acc + heights[rest[k]] - trail[rest[k]] <= avail + 0.01) { acc += heights[rest[k]]; k++; }
        if (k === 0) {
          if (page.length) { newPage(); continue; }
          k = 1; acc = heights[rest[0]];                                              // force progress
        }
        page.push(...rest.slice(0, k)); used += acc; rest = rest.slice(k);
        if (rest.length) newPage();
      }
    });
    if (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();
    return pages;
  }

  // ---------------------------------------------------------------- measuring + rendering
  let stage = null;
  function getStage() {
    if (stage && stage.isConnected) return stage;
    stage = root.document.createElement('div');
    stage.id = 'rf-stage';
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:absolute;left:-12000px;top:0;visibility:hidden;pointer-events:none;contain:layout style';
    root.document.body.appendChild(stage);
    return stage;
  }

  const Templates = {
    registry,
    pack,
    list() { return Object.keys(registry).map((k) => registry[k]); },
    get(id) { return registry[id] || registry.modern; },
    SAFETY: 3,

    /** @returns {{pages: string[], count: number, fallback: boolean}} each page is a complete HTML string */
    render(model, templateId) {
      const tpl = this.get(templateId || model.template);
      const ctx = makeCtx(model, tpl);
      const html = (list) => list.map(blockHtml).join('');
      const allMain = html(ctx.blocks), allSide = html(ctx.sideBlocks);
      const fallback = () => ({ pages: [frame(ctx, 0, allMain, allSide, 'rf-overflow')], count: 1, fallback: true });
      if (!root.document || !root.document.body) return fallback();

      const st = getStage();
      st.innerHTML = '<div class="measure measure-all">' + frame(ctx, 0, allMain, allSide) + '</div><div class="measure">' +
        frame(ctx, 0, '', '') + '</div><div class="measure">' + frame(ctx, 1, '', '') + '</div>';
      const [mAll, m0, m1] = st.children;
      const room = (el, sel) => el.querySelector(sel).getBoundingClientRect().height - this.SAFETY;
      const measure = (container, count) => {
        const kids = Array.prototype.slice.call(container.children);
        const heights = [], trail = [];
        kids.forEach((el) => {
          const cs = root.getComputedStyle(el);
          const mt = parseFloat(cs.marginTop) || 0, mb = parseFloat(cs.marginBottom) || 0;
          heights.push(el.getBoundingClientRect().height + mt + mb);
          trail.push(mb);
        });
        return { heights, trail, ok: kids.length === count && heights.every((h) => isFinite(h)) };
      };
      const main = { avail0: room(m0, '.flow'), availN: room(m1, '.flow'), m: measure(mAll.querySelector('.flow'), ctx.blocks.length) };
      const sideOn = ctx.sideBlocks.length > 0;
      const side = sideOn ? { avail0: room(m0, '.sflow'), availN: room(m1, '.sflow'), m: measure(mAll.querySelector('.sflow'), ctx.sideBlocks.length) } : null;
      st.innerHTML = '';

      const good = (x) => x.avail0 > 60 && x.availN > 60 && x.m.ok;
      if (!good(main) || (side && !good(side))) return fallback();

      const mainPages = pack(ctx.blocks, main.m.heights, main.m.trail, main.avail0, main.availN);
      const sidePages = side ? pack(ctx.sideBlocks, side.m.heights, side.m.trail, side.avail0, side.availN) : [[]];
      const count = Math.max(mainPages.length, sidePages.length);
      const pages = [];
      for (let i = 0; i < count; i++) {
        pages.push(frame(ctx, i,
          (mainPages[i] || []).map((b) => blockHtml(ctx.blocks[b])).join(''),
          (sidePages[i] || []).map((b) => blockHtml(ctx.sideBlocks[b])).join('')));
      }
      return { pages, count, fallback: false };
    },

    /** CSS for the print page size, e.g. injected into <style id="rf-page-size"> */
    pageSizeCss(design) {
      return '@page{size:' + (design.page === 'letter' ? '8.5in 11in' : '210mm 297mm') + ';margin:0}';
    }
  };

  root.Templates = Templates;
  if (typeof module !== 'undefined' && module.exports) module.exports = Templates;
})(typeof window !== 'undefined' ? window : globalThis);
