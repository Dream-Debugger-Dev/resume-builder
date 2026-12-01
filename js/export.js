// ===== Exports: PDF (print), Word, plain text =====
(function (root) {
  'use strict';
  const U = root.Util || require('./util.js');
  const RD = root.ResumeData || require('./data.js');
  const M = root.Model || require('./model.js');

  const DOCX_SRC = 'https://unpkg.com/docx@8.5.0/build/index.umd.js';

  const Export = {
    DOCX_SRC,
    DOCX_INTEGRITY: 'sha384-4xaIisuLEy2lo2HkB2C4rEf7v8jbTb2kuogX6TkuEt9feTWKBSFSOzsqNNbV+sKh',   // Subresource Integrity: a changed file is refused

    baseName(model) { return U.slug((model.personal.name || 'My') + ' Resume', 'Resume'); },

    // ---------------------------------------------------------------- PDF through the browser's print engine
    // The browser uses document.title as the default PDF file name. Both handlers are idempotent: the
    // original title is captured once, however many times beforeprint fires (Ctrl+P, our button, headless print).
    initPrint(getTitle) {
      let saved = null;
      this._before = () => { if (saved === null) saved = root.document.title; root.document.title = getTitle(); };
      this._after = () => { if (saved !== null) { root.document.title = saved; saved = null; } };
      root.addEventListener('beforeprint', this._before);
      root.addEventListener('afterprint', this._after);
    },

    pdf() {
      // the hidden #print-root always holds the latest pages
      if (this._before) this._before();
      try { root.print(); } finally { setTimeout(() => { if (this._after) this._after(); }, 1500); }
    },

    // ---------------------------------------------------------------- plain text
    text(model) {
      U.download(new Blob([M.toText(model)], { type: 'text/plain;charset=utf-8' }), this.baseName(model) + '.txt');
    },
    copy(model) { return U.copyText(M.toText(model)); },

    // ---------------------------------------------------------------- Word
    async docx(model) {
      if (typeof root.docx === 'undefined') await U.loadScript(this.DOCX_SRC, this.DOCX_INTEGRITY || undefined);
      const blob = await this.buildDocx(model);
      U.download(blob, this.baseName(model) + '.docx');
    },

    async buildDocx(model) {
      const d = root.docx;
      const { Document, Packer, Paragraph, TextRun, Tab, AlignmentType, BorderStyle, TabStopType, ExternalHyperlink, LevelFormat } = d;
      const design = model.design;
      const tplFont = (root.Templates ? root.Templates.get(model.template).font : 'inter');
      const font = (RD.FONTS[design.font === 'auto' ? tplFont : design.font] || RD.FONTS.inter).docx;
      const accent = design.accent.replace('#', '').toUpperCase();
      const scale = { s: 0.92, m: 1, l: 1.08 }[design.size] || 1;
      const sz = (pt) => Math.round(pt * 2 * scale);                    // half-points
      const gap = { compact: 0.7, normal: 1, relaxed: 1.4 }[design.spacing] || 1;
      const letter = design.page === 'letter';
      const pageW = letter ? 12240 : 11906, pageH = letter ? 15840 : 16838;
      const mX = 850, mY = 720;
      const contentW = pageW - mX * 2;
      const GREY = '6B7280', INK = '1F2937', DARK = '111827';
      const children = [];

      const run = (text, o) => new TextRun(Object.assign({ text, font, size: sz(10), color: INK }, o || {}));
      const link = (text, href, o) => (href
        ? new ExternalHyperlink({ link: href, children: [run(text, Object.assign({ color: INK }, o || {}))] })
        : run(text, o));

      // ---- header
      const p = model.personal;
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 20 }, children: [run(p.name || 'Your Name', { bold: true, size: sz(22), color: DARK })] }));
      if (p.title) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [run(p.title, { size: sz(12), color: accent })] }));
      if (p.contacts.length) {
        const parts = [];
        p.contacts.forEach((c, i) => {
          if (i) parts.push(run('  |  ', { size: sz(9), color: GREY }));
          parts.push(link(c.text, c.href, { size: sz(9), color: '374151' }));
        });
        children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: Math.round(140 * gap) }, children: parts }));
      }
      if (p.summary) {
        children.push(new Paragraph({ spacing: { after: Math.round(140 * gap), line: 276 }, children: [run(p.summary, { color: '374151' })] }));
      }

      // ---- sections
      const heading = (title) => new Paragraph({
        keepNext: true,
        spacing: { before: Math.round(160 * gap), after: Math.round(80 * gap) },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: accent, space: 2 } },
        children: [run(title.toUpperCase(), { bold: true, size: sz(11), color: DARK, characterSpacing: 20 })]
      });
      const bullet = (text, isBullet) => new Paragraph(Object.assign({
        spacing: { after: Math.round(30 * gap), line: 264 }, children: [run(text, { color: '374151' })]
      }, isBullet && design.bullets !== false ? { numbering: { reference: 'rf-bullets', level: 0 } } : {}));

      model.sections.forEach((sec) => {
        children.push(heading(sec.title));
        if (sec.kind === 'skills') {
          children.push(new Paragraph({ spacing: { after: Math.round(60 * gap), line: 276 }, children: [run(sec.items.map((s) => s.name).join(', '), { color: '374151' })] }));
          return;
        }
        if (sec.kind === 'languages') {
          children.push(new Paragraph({ spacing: { after: Math.round(60 * gap) }, children: [run(sec.items.map((l) => l.name + (l.proficiency ? ' (' + l.proficiency + ')' : '')).join(', '), { color: '374151' })] }));
          return;
        }
        const roleFirst = root.Templates && root.Templates.get(model.template).roleFirst && ['experience', 'education', 'volunteer'].includes(sec.key);
        sec.items.forEach((it, idx) => {
          const first = roleFirst ? it.secondary : it.primary;
          const second = roleFirst ? it.primary : it.secondary;
          const name = first || second;
          const sub = first ? second : '';
          const right = it.date || (it.meta ? it.meta.text : '');
          if (name || right) {
            children.push(new Paragraph({
              keepNext: true,
              tabStops: [{ type: TabStopType.RIGHT, position: contentW }],
              spacing: { before: idx ? Math.round(100 * gap) : Math.round(40 * gap), after: 10 },
              children: [it.href ? link(name, it.href, { bold: true, size: sz(10.5), color: DARK }) : run(name, { bold: true, size: sz(10.5), color: DARK })]
                .concat(right ? [new TextRun({ children: [new Tab(), right], font, size: sz(9), color: GREY, italics: true })] : [])
            }));
          }
          if (sub) children.push(new Paragraph({ keepNext: it.lines.length > 0, spacing: { after: 30 }, children: [run(sub, { italics: true, color: accent, size: sz(10) })] }));
          it.lines.forEach((l) => children.push(bullet(l.text, l.bullet)));
        });
      });

      const doc = new Document({
        creator: p.name || 'ResumeForge', title: (p.name ? p.name + ' - ' : '') + 'Resume', description: 'Created with ResumeForge',
        styles: { default: { document: { run: { font, size: sz(10), color: INK } } } },
        numbering: {
          config: [{
            reference: 'rf-bullets',
            levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }]
          }]
        },
        sections: [{
          properties: { page: { size: { width: pageW, height: pageH }, margin: { top: mY, bottom: mY, left: mX, right: mX } } },
          children
        }]
      });
      return d.Packer.toBlob(doc);
    }
  };

  root.Export = Export;
  if (typeof module !== 'undefined' && module.exports) module.exports = Export;
})(typeof window !== 'undefined' ? window : globalThis);
