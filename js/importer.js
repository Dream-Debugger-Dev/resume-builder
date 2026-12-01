// ===== Resume importer: JSON (native, JSON Resume, loose JSON) and text-based PDF =====
(function (root) {
  'use strict';
  const U = root.Util || require('./util.js');

  const PDFJS_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const PDFJS_INTEGRITY = 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e';

  // ---------------------------------------------------------------- shared helpers
  const pick = (o, ...keys) => {
    for (const k of keys) { const v = o[k]; if (v !== undefined && v !== null && v !== '') return v; }
    return '';
  };
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const asText = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

  /** String, or array of strings/objects -> bullet text. */
  function descText(v) {
    if (Array.isArray(v)) {
      return v.map((x) => (isObj(x) ? asText(pick(x, 'text', 'description', 'summary', 'name')) : asText(x)).trim())
        .filter(Boolean).map((s) => '\u2022 ' + s).join('\n');
    }
    return asText(v);
  }
  const combine = (summary, highlights) => [asText(summary).trim(), descText(highlights)].filter(Boolean).join('\n');
  const listOf = (v) => (Array.isArray(v) ? v : []);

  function skillLevel(level) {
    if (typeof level === 'number' && isFinite(level)) return U.clamp(Math.round(level), 10, 100);
    const s = String(level || '').toLowerCase();
    if (/expert|master|native|fluent/.test(s)) return 100;
    if (/advanced|senior|proficient/.test(s)) return 80;
    if (/intermediate|mid|competent/.test(s)) return 60;
    if (/beginner|basic|junior|novice|elementary/.test(s)) return 40;
    return 80;
  }

  const KNOWN_NATIVE = ['version', 'personal', 'education', 'experience', 'skills', 'projects', 'certifications',
    'languages', 'awards', 'volunteer', 'publications', 'custom', 'template', 'design'];
  const KNOWN_JSONRESUME = ['basics', 'work', 'volunteer', 'education', 'awards', 'certificates', 'publications',
    'skills', 'languages', 'interests', 'references', 'projects', '$schema', 'meta'];

  function unknownKeys(raw, known) {
    return Object.keys(raw).filter((k) => !known.includes(k));
  }

  const Importer = {
    MAX_JSON_BYTES: 5 * 1024 * 1024,
    MAX_PDF_BYTES: 20 * 1024 * 1024,
    MAX_PDF_PAGES: 6,

    // ---------------------------------------------------------------- public API
    async importFile(file) {
      const name = (file && file.name || '').toLowerCase();
      const isPdf = name.endsWith('.pdf') || (file && file.type === 'application/pdf');
      if (isPdf) {
        if (file.size > this.MAX_PDF_BYTES) throw new Error('This PDF is larger than 20 MB.');
        return this.importPdf(file);
      }
      if (file.size > this.MAX_JSON_BYTES) throw new Error('This file is larger than 5 MB.');
      if (!name.endsWith('.json') && file.type !== 'application/json' && file.type !== 'text/plain') {
        throw new Error('Unsupported file type. Please choose a .json or .pdf file.');
      }
      return this.parseJsonText(await file.text());
    },

    parseJsonText(text) {
      let raw;
      try { raw = JSON.parse(String(text).replace(/^\uFEFF/, '')); }
      catch (e) { throw new Error('This file is not valid JSON: ' + e.message); }
      return this.normalizeJson(raw);
    },

    normalizeJson(raw) {
      if (Array.isArray(raw) && raw.length === 1) raw = raw[0];
      if (!isObj(raw)) throw new Error('This JSON file is not a resume. Expected an object with fields like "personal" or "basics".');
      const report = { source: 'json', format: '', imported: [], skipped: [], warnings: [] };
      let data;
      if (isObj(raw.basics)) { report.format = 'JSON Resume'; data = this._mapJsonResume(raw, report); }
      else if (isObj(raw.personal)) { report.format = 'ResumeForge'; data = this._mapNative(raw, report); }
      else { report.format = 'Custom JSON'; data = this._mapLoose(raw, report); }
      return { data, report };
    },

    // ---------------------------------------------------------------- ResumeForge JSON (v2 and v3)
    _mapNative(raw, report) {
      const out = { personal: isObj(raw.personal) ? raw.personal : {}, template: raw.template, design: raw.design };
      const main = { education: 'institution', experience: 'company', skills: 'name', projects: 'name', certifications: 'name',
        languages: 'name', awards: 'title', volunteer: 'organization', publications: 'title' };
      Object.keys(main).forEach((k) => {
        const list = listOf(raw[k]).map((e) => (typeof e === 'string' ? { [main[k]]: e } : e))
          .filter(isObj).map((e) => (Array.isArray(e.description) ? Object.assign({}, e, { description: descText(e.description) }) : e));
        out[k] = list;
        if (list.length) report.imported.push(k + ' (' + list.length + ')');
      });
      out.custom = listOf(raw.custom).filter(isObj);
      if (out.custom.length) report.imported.push('custom sections (' + out.custom.length + ')');
      if (Object.values(out.personal).some((v) => asText(v).trim())) report.imported.unshift('personal details');
      if (isObj(raw.design)) report.imported.push('design settings');
      report.skipped = unknownKeys(raw, KNOWN_NATIVE);
      return out;
    },

    // ---------------------------------------------------------------- JSON Resume (jsonresume.org)
    _mapJsonResume(raw, report) {
      const b = raw.basics;
      const p = {
        fullName: asText(b.name), jobTitle: asText(b.label), email: asText(b.email), phone: asText(b.phone),
        summary: asText(b.summary), portfolio: asText(pick(b, 'url', 'website')), linkedin: '', location: ''
      };
      if (isObj(b.location)) {
        p.location = [b.location.city, b.location.region, b.location.countryCode || b.location.country]
          .map(asText).filter(Boolean).join(', ');
      } else p.location = asText(b.location);
      const profiles = listOf(b.profiles).filter(isObj);
      const li = profiles.find((x) => /linkedin/i.test(asText(x.network) + asText(x.url)));
      if (li) p.linkedin = asText(li.url) || ('linkedin.com/in/' + asText(li.username));
      const others = profiles.filter((x) => x !== li);
      if (!p.portfolio && others[0]) p.portfolio = asText(others[0].url);
      if (others.length > (p.portfolio ? 0 : 1)) {
        report.warnings.push('Only one website fits the header; extra profiles (' +
          others.map((x) => asText(x.network) || 'link').join(', ') + ') were not imported.');
      }
      report.imported.push('personal details');

      const d = U.fmtIsoDate;
      const out = { personal: p };
      out.experience = listOf(raw.work).filter(isObj).map((w) => ({
        company: asText(pick(w, 'name', 'company')), position: asText(pick(w, 'position', 'title')),
        startDate: d(asText(w.startDate)), endDate: d(asText(w.endDate)) || 'Present',
        description: combine(w.summary, w.highlights)
      }));
      out.education = listOf(raw.education).filter(isObj).map((e) => ({
        institution: asText(pick(e, 'institution', 'school')), degree: asText(pick(e, 'studyType', 'degree')),
        field: asText(pick(e, 'area', 'field')), startDate: d(asText(e.startDate)), endDate: d(asText(e.endDate)),
        gpa: asText(pick(e, 'score', 'gpa'))
      }));
      out.skills = [];
      const seen = new Set();
      listOf(raw.skills).forEach((s) => {
        const items = typeof s === 'string' ? [{ name: s }]
          : isObj(s) ? (listOf(s.keywords).length ? listOf(s.keywords).map((k) => ({ name: asText(k), level: s.level })) : [{ name: asText(s.name), level: s.level }])
            : [];
        items.forEach((i) => {
          const n = i.name.trim();
          if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.skills.push({ name: n, level: skillLevel(i.level) }); }
        });
      });
      out.projects = listOf(raw.projects).filter(isObj).map((x) => ({
        name: asText(x.name), tech: listOf(x.keywords).map(asText).filter(Boolean).join(', '),
        description: combine(x.description, x.highlights), link: asText(x.url)
      }));
      out.certifications = listOf(raw.certificates).filter(isObj).map((c) => ({ name: asText(c.name), issuer: asText(c.issuer), date: d(asText(c.date)) }));
      out.languages = listOf(raw.languages).filter(isObj).map((l) => ({ name: asText(pick(l, 'language', 'name')), proficiency: asText(pick(l, 'fluency', 'proficiency')) || 'Fluent' }));
      out.awards = listOf(raw.awards).filter(isObj).map((a) => ({
        title: asText(a.title), issuer: asText(pick(a, 'awarder', 'issuer')), date: d(asText(a.date)), description: asText(pick(a, 'summary', 'description'))
      }));
      out.volunteer = listOf(raw.volunteer).filter(isObj).map((v) => ({
        organization: asText(v.organization), role: asText(pick(v, 'position', 'role')),
        startDate: d(asText(v.startDate)), endDate: d(asText(v.endDate)) || 'Present', description: combine(v.summary, v.highlights)
      }));
      out.publications = listOf(raw.publications).filter(isObj).map((x) => ({
        title: asText(pick(x, 'name', 'title')), publisher: asText(x.publisher), date: d(asText(pick(x, 'releaseDate', 'date'))),
        link: asText(pick(x, 'url', 'link')), description: asText(pick(x, 'summary', 'description'))
      }));
      out.custom = [];
      const interests = listOf(raw.interests).filter(isObj);
      if (interests.length) {
        out.custom.push({ title: 'Interests', items: interests.map((i) => ({ heading: asText(i.name), description: listOf(i.keywords).map(asText).filter(Boolean).join(', ') })) });
      }
      const refs = listOf(raw.references).filter(isObj);
      if (refs.length) {
        out.custom.push({ title: 'References', items: refs.map((r) => ({ heading: asText(r.name), description: asText(r.reference) })) });
      }
      ['experience', 'education', 'skills', 'projects', 'certifications', 'languages', 'awards', 'volunteer', 'publications'].forEach((k) => {
        if (out[k].length) report.imported.push(k + ' (' + out[k].length + ')');
      });
      if (interests.length) report.imported.push('interests (as a custom section)');
      if (refs.length) report.imported.push('references (as a custom section)');
      report.skipped = unknownKeys(raw, KNOWN_JSONRESUME).filter((k) => k !== '$schema' && k !== 'meta');
      return out;
    },

    // ---------------------------------------------------------------- loose / unknown JSON
    _mapLoose(raw, report) {
      const norm = (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '');
      const flat = {};
      const used = new Set();
      const put = (k, v, top) => { const n = norm(k); if (!(n in flat)) flat[n] = { v, key: top }; };
      Object.keys(raw).forEach((k) => put(k, raw[k], k));
      // one level of nesting for personal info containers (contact, personalInfo, profile, header ...)
      Object.keys(raw).forEach((k) => {
        if (isObj(raw[k]) && /personal|contact|profile|header|basic|about|info/i.test(k)) {
          Object.keys(raw[k]).forEach((kk) => put(kk, raw[k][kk], k));
        }
      });
      const find = (...aliases) => {
        for (const a of aliases) {
          const e = flat[norm(a)];
          if (e && (typeof e.v === 'string' || typeof e.v === 'number') && String(e.v).trim()) { used.add(e.key); return String(e.v).trim(); }
        }
        return '';
      };
      const findList = (...aliases) => {
        for (const a of aliases) {
          const e = flat[norm(a)];
          if (e && Array.isArray(e.v) && e.v.length) { used.add(e.key); return e.v; }
        }
        return [];
      };
      const p = {
        fullName: find('fullname', 'name', 'candidatename'), jobTitle: find('jobtitle', 'title', 'headline', 'label', 'role', 'position'),
        email: find('email', 'emailaddress', 'mail'), phone: find('phone', 'phonenumber', 'mobile', 'tel', 'contactnumber'),
        location: find('location', 'address', 'city'), linkedin: find('linkedin', 'linkedinurl', 'linkedinprofile'),
        portfolio: find('portfolio', 'website', 'url', 'homepage', 'github'), summary: find('summary', 'about', 'bio', 'objective', 'profile', 'aboutme')
      };
      const out = { personal: p };
      if (Object.values(p).some(Boolean)) report.imported.push('personal details');

      out.experience = findList('experience', 'workexperience', 'work', 'jobs', 'employment', 'workhistory').filter(isObj).map((w) => ({
        company: asText(pick(w, 'company', 'employer', 'organization', 'name')), position: asText(pick(w, 'position', 'title', 'role', 'jobTitle')),
        startDate: asText(pick(w, 'startDate', 'start', 'from')), endDate: asText(pick(w, 'endDate', 'end', 'to')),
        description: descText(pick(w, 'description', 'summary', 'details', 'highlights', 'responsibilities', 'achievements'))
      }));
      out.education = findList('education', 'schools', 'academics', 'qualifications').filter(isObj).map((e) => ({
        institution: asText(pick(e, 'institution', 'school', 'university', 'college', 'name')), degree: asText(pick(e, 'degree', 'studyType', 'qualification')),
        field: asText(pick(e, 'field', 'area', 'major', 'fieldOfStudy')), startDate: asText(pick(e, 'startDate', 'start', 'from')),
        endDate: asText(pick(e, 'endDate', 'end', 'to', 'year')), gpa: asText(pick(e, 'gpa', 'score', 'grade', 'cgpa'))
      }));
      out.skills = [];
      findList('skills', 'technicalskills', 'expertise', 'competencies').forEach((s) => {
        if (typeof s === 'string') s.split(/[,;|]/).forEach((n) => n.trim() && out.skills.push({ name: n.trim(), level: 80 }));
        else if (isObj(s)) out.skills.push({ name: asText(pick(s, 'name', 'skill')), level: skillLevel(s.level) });
      });
      out.projects = findList('projects', 'sideprojects', 'portfolioprojects').filter(isObj).map((x) => ({
        name: asText(pick(x, 'name', 'title')), tech: Array.isArray(pick(x, 'tech', 'technologies', 'stack')) ? pick(x, 'tech', 'technologies', 'stack').map(asText).join(', ') : asText(pick(x, 'tech', 'technologies', 'stack')),
        description: descText(pick(x, 'description', 'summary', 'highlights')), link: asText(pick(x, 'link', 'url', 'repo'))
      }));
      out.certifications = findList('certifications', 'certificates', 'certs', 'licenses').map((c) => (typeof c === 'string' ? { name: c } : isObj(c) ? {
        name: asText(pick(c, 'name', 'title')), issuer: asText(pick(c, 'issuer', 'authority', 'awarder')), date: asText(pick(c, 'date', 'issueDate', 'year'))
      } : null)).filter(Boolean);
      out.languages = findList('languages').map((l) => (typeof l === 'string' ? { name: l, proficiency: 'Fluent' } : isObj(l) ? {
        name: asText(pick(l, 'name', 'language')), proficiency: asText(pick(l, 'proficiency', 'fluency', 'level')) || 'Fluent'
      } : null)).filter(Boolean);
      out.awards = findList('awards', 'honors', 'honours', 'achievements').map((a) => (typeof a === 'string' ? { title: a } : isObj(a) ? {
        title: asText(pick(a, 'title', 'name')), issuer: asText(pick(a, 'issuer', 'awarder')), date: asText(pick(a, 'date', 'year')), description: asText(pick(a, 'description', 'summary'))
      } : null)).filter(Boolean);
      out.volunteer = []; out.publications = []; out.custom = [];
      ['experience', 'education', 'skills', 'projects', 'certifications', 'languages', 'awards'].forEach((k) => {
        out[k] = out[k].filter((e) => Object.values(e).some((v) => asText(v).trim()));
        if (out[k].length) report.imported.push(k + ' (' + out[k].length + ')');
      });
      report.skipped = Object.keys(raw).filter((k) => !used.has(k));
      return out;
    },

    // ================================================================ PDF
    async importPdf(file) {
      if (typeof root.pdfjsLib === 'undefined') {
        try { await U.loadScript(PDFJS_SRC, PDFJS_INTEGRITY); } catch (e) { throw new Error('The PDF reader could not be loaded. Check your internet connection and try again.'); }
        root.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      }
      let pdf;
      try { pdf = await root.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; }
      catch (e) { throw new Error('This PDF could not be opened (' + (e && e.name === 'PasswordException' ? 'it is password protected' : 'it may be damaged') + ').'); }
      const lines = [];
      const pages = Math.min(pdf.numPages, this.MAX_PDF_PAGES);
      for (let i = 1; i <= pages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const items = content.items.filter((it) => it.str && it.transform).map((it) => ({
          str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0, h: Math.abs(it.transform[3]) || it.height || 10
        }));
        lines.push(...this.pageToLines(items, vp.width));
      }
      if (lines.filter((l) => l.text.length > 2).length < 4) {
        throw new Error('No readable text was found. This looks like a scanned or image-only PDF, which cannot be imported.');
      }
      const result = this.parsePdfLines(lines);
      result.report.pages = pages;
      if (pdf.numPages > pages) result.report.warnings.push('Only the first ' + pages + ' pages were read.');
      return result;
    },

    /** Turns positioned text fragments of one page into reading-order lines. Pure: easy to test. */
    pageToLines(items, pageWidth) {
      const cols = this._splitColumns(items, pageWidth);
      const lines = [];
      cols.forEach((col, i) => {
        if (i) lines.push({ text: '\u0001', size: 0, x: null, colBreak: true });     // reading restarts at the top of the next column
        lines.push(...this._groupLines(col));
      });
      return lines;
    },

    /** Rows of merged text segments (whitespace-only fragments are gaps, not text). */
    _segments(items) {
      const rows = [];
      items.filter((it) => it.str.trim()).sort((a, b) => (b.y - a.y) || (a.x - b.x)).forEach((it) => {
        const r = rows[rows.length - 1];
        if (r && Math.abs(it.y - r.y) <= Math.max(1.5, 0.45 * Math.min(it.h, r.h))) r.items.push(it);
        else rows.push({ y: it.y, h: it.h, items: [it] });
      });
      return rows.map((r) => {
        const segs = [];
        let cur = null;
        r.items.sort((a, b) => a.x - b.x).forEach((it) => {
          const h = Math.max(it.h, r.h);
          if (cur && it.x - cur.x1 <= 0.9 * h) cur.x1 = Math.max(cur.x1, it.x + it.w);
          else { cur = { x0: it.x, x1: it.x + it.w }; segs.push(cur); }
        });
        return { y: r.y, h: r.h, segs };
      });
    },

    /** Detects a real sidebar layout: a vertical gutter that (almost) no text crosses and that has text on both sides of many rows. */
    _splitColumns(items, W) {
      if (items.length < 20 || !W) return [items];
      const rows = this._segments(items);
      if (rows.length < 8) return [items];
      const bin = 2, n = Math.ceil(W / bin) + 2;
      const cov = new Array(n).fill(0);
      let segCount = 0;
      rows.forEach((r) => r.segs.forEach((s) => {
        segCount++;
        for (let k = Math.max(0, Math.floor(s.x0 / bin)); k <= Math.min(n - 1, Math.floor(s.x1 / bin)); k++) cov[k]++;
      }));
      const tol = Math.max(1, Math.round(rows.length * 0.03));
      const lo = Math.floor(0.15 * W / bin), hi = Math.floor(0.75 * W / bin);
      let best = null, start = -1;
      for (let k = lo; k <= hi + 1; k++) {
        const low = k <= hi && cov[k] <= tol;
        if (low && start < 0) start = k;
        if (!low && start >= 0) { const len = k - start; if (len >= 6 && (!best || len > best.len)) best = { start, len }; start = -1; }
      }
      if (!best) return [items];
      const gx = (best.start + best.len / 2) * bin;
      let both = 0, crossing = 0;
      rows.forEach((r) => {
        const L = r.segs.some((s) => s.x1 <= gx), R = r.segs.some((s) => s.x0 >= gx);
        if (L && R) both++;
        r.segs.forEach((s) => { if (s.x0 < gx && s.x1 > gx) crossing++; });
      });
      if (both < Math.max(5, rows.length * 0.2) || crossing > segCount * 0.05) return [items];
      const left = items.filter((it) => it.x + it.w / 2 < gx), right = items.filter((it) => it.x + it.w / 2 >= gx);
      const maxH = (a) => a.reduce((m, it) => Math.max(m, it.str.trim() ? it.h : 0), 0);
      return maxH(left) >= maxH(right) ? [left, right] : [right, left];
    },

    _groupLines(items) {
      const sorted = items.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x));
      const rows = [];
      sorted.forEach((it) => {
        const row = rows[rows.length - 1];
        if (row && Math.abs(it.y - row.y) <= Math.max(1.5, 0.45 * Math.min(it.h, row.h))) row.items.push(it);
        else rows.push({ y: it.y, h: it.h, items: [it] });
      });
      return rows.map((row) => {
        const its = row.items.sort((a, b) => a.x - b.x);
        let text = '', prevEnd = null, prevH = 0;
        its.forEach((it) => {
          const h = Math.max(it.h, prevH) || 10;
          if (!it.str.trim()) {                       // a wide space is how browsers encode a flex / table gap
            if (it.w > 1.4 * h) text = text.replace(/[ \t]*$/, '') + '\t';
            else if (text && !/[ \t]$/.test(text)) text += ' ';
            prevEnd = it.x + it.w; prevH = it.h;
            return;
          }
          if (prevEnd !== null && text) {
            const gap = it.x - prevEnd;
            const glued = /[ \t]$/.test(text) || /^\s/.test(it.str);
            if (gap > 2.8 * h) text = text.replace(/[ \t]*$/, '') + '\t';
            else if (gap > 0.17 * h && !glued) text += ' ';
          }
          text += it.str;
          prevEnd = it.x + it.w; prevH = it.h;
        });
        const size = its.reduce((m, it) => Math.max(m, it.str.trim() ? it.h : 0), 0);
        const first = its.find((it) => it.str.trim());
        return { text: text.replace(/[ \u00a0]+/g, ' ').replace(/ ?\t[ \t]*/g, '\t').trim(), size, x: first ? first.x : its[0].x };
      }).filter((l) => l.text);
    },
    // ---------------------------------------------------------------- PDF text -> resume
    HEADINGS: [
      ['contact', /^(contact( info(rmation)?| me| details)?|personal (details|information|info)|links?)$/],
      ['summary', /^(summary|professional summary|executive summary|career summary|profile|professional profile|about( me)?|objective|career objective|personal statement)$/],
      ['experience', /^((professional |work |relevant |employment |industry )?experience|employment( history)?|work history|career history|internships?|professional background)$/],
      ['education', /^(education|educational (background|qualifications?)|academic( background| qualifications?)?|academics|qualifications|education (and|&) training)$/],
      ['skills', /^((technical |key |core |professional |soft |hard )?skills|skills? (and|&) (tools|technologies|abilities)|core competencies|competencies|areas of expertise|expertise|technologies|tools (and|&) technologies|tech stack)$/],
      ['projects', /^((personal |selected |academic |key |side |notable )?projects)$/],
      ['certifications', /^((professional )?certifications?|certificates?|licen[sc]es?( (and|&) certifications?)?|certifications? (and|&) (licen[sc]es?|training)|courses|training)$/],
      ['languages', /^(languages?|language skills)$/],
      ['awards', /^(awards?( (and|&) (honou?rs|achievements?))?|honou?rs( (and|&) awards?)?|achievements?|accomplishments)$/],
      ['volunteer', /^(volunteer(ing)?( experience| work)?|community (service|involvement)|extracurricular( activities)?)$/],
      ['publications', /^(publications?|selected publications|papers|research( papers)?)$/],
      ['interests', /^(interests|hobbies|hobbies (and|&) interests|interests (and|&) hobbies)$/],
      ['ignore', /^(references?|declaration|personal (profile|data))$/]
    ],

    _loose(re) {
      this._looseCache = this._looseCache || new Map();
      if (!this._looseCache.has(re)) this._looseCache.set(re, new RegExp(re.source.replace(/ /g, '\\s*'), re.flags));
      return this._looseCache.get(re);
    },

    headingKey(text) {
      let t = text.replace(/\t/g, ' ').replace(/[:\u2013\u2014\-_|.]+$/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!t || t.length > 64) return null;
      const parts = t.split(' ');
      const spaced = parts.length >= 4 && parts.filter((p) => p.length === 1).length / parts.length >= 0.7;   // letter-spaced capitals
      if (spaced) t = t.replace(/\s+/g, '');
      else if (t.length > 40 || parts.length > 5) return null;
      const h = this.HEADINGS.find(([, re]) => (spaced ? this._loose(re) : re).test(t));
      return h ? h[0] : null;
    },
    _EMAIL: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
    _URL: /(?:https?:\/\/|www\.)[^\s|,;]+|(?:[a-z0-9-]+\.)+(?:com|in|io|dev|me|org|net|co|app|tech|design|ai|xyz)(?:\/[^\s|,;]*)?/i,
    _LINKEDIN: /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s|,;]+/i,
    _MON: '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)',
    _JOBWORDS: /\b(engineer|developer|manager|analyst|designer|consultant|intern|internship|lead|director|officer|specialist|associate|assistant|executive|administrator|coordinator|architect|scientist|supervisor|head|guard|technician|teacher|professor|lecturer|nurse|accountant|programmer|tester|qa|sde|trainee|representative|advisor|agent|clerk|operator|president|founder|owner|freelancer|researcher|writer|editor|strategist|recruiter|generalist|principal|partner|fellow|apprentice|devops|sre|volunteer|mentor|member|secretary|treasurer)\b/i,
    _INST: /\b(university|college|institute|school|academy|polytechnic|iit|nit|iiit|vidyalaya|campus)\b/i,
    _DEGREE: /\b(bachelor|master|ph\.?d|doctorate|diploma|mba|b\.?\s?tech|m\.?\s?tech|b\.?\s?e|m\.?\s?e|b\.?\s?sc|m\.?\s?sc|b\.?\s?a|m\.?\s?a|b\.?\s?com|m\.?\s?com|bca|mca|bba|b\.?\s?s|m\.?\s?s|associate|high school|secondary|higher secondary|hsc|ssc|12th|10th)\b\.?/i,

    _dateRe() {
      const y = '(?:19[7-9]\\d|20\\d{2})';
      const date = '(?:' + this._MON + '\\.?,?\\s+' + y + '|\\d{1,2}\\/' + y + '|' + y + '-\\d{2}|' + y + ')';
      const now = '(?:present|current|now|till date|to date|ongoing|today)';
      return new RegExp('(' + date + ')\\s*(?:-|\u2013|\u2014|to|until)\\s*(' + date + '|' + now + ')', 'i');
    },

    /** lines: array of strings or {text,size,x}. Returns {data, report}. */
    parsePdfLines(input) {
      const withBreaks = input.map((l) => (typeof l === 'string' ? { text: l, size: 0, x: null } : l))
        .map((l) => Object.assign({}, l, { text: l.text.replace(/[ \u00a0]+/g, ' ').trim() })).filter((l) => l.text);
      const lines = withBreaks.filter((l) => !l.colBreak);          // everything except the column markers
      const flat = (s) => s.replace(/\t+/g, ' ');
      const report = { source: 'pdf', format: 'PDF', imported: [], skipped: [], warnings: [] };
      const out = {
        personal: { fullName: '', jobTitle: '', email: '', phone: '', location: '', linkedin: '', portfolio: '', summary: '' },
        experience: [], education: [], skills: [], projects: [], certifications: [], languages: [], awards: [], volunteer: [],
        publications: [], custom: []
      };

      // ---- split into buckets
      const top = [];
      const buckets = {};
      let cur = null;
      let seenHeading = false;
      const headless = [];                 // text that follows a column break before any heading
      withBreaks.forEach((l) => {
        if (l.colBreak) { cur = null; return; }
        const key = this.headingKey(l.text);
        if (key) { cur = key; seenHeading = true; buckets[key] = buckets[key] || []; return; }
        if (!seenHeading) top.push(l); else if (cur) buckets[cur].push(l); else headless.push(l);
      });
      // header rows can hold several cells (name on the left, contact on the right): treat each cell as its own line
      const splitCells = (arr) => [].concat(...arr.map((l) => (l.text.includes('\t')
        ? l.text.split('\t').map((t) => t.trim()).filter(Boolean).map((t) => Object.assign({}, l, { text: t, x: null }))
        : [l])));
      const headTop = splitCells(seenHeading ? top : lines.slice(0, 8));

      // ---- personal details
      const personalLines = headTop.concat(buckets.contact || []);
      this._parsePersonal(personalLines, out.personal, lines);
      if (out.personal.fullName || out.personal.email) report.imported.push('name and contact details');

      if (buckets.summary && buckets.summary.length) {
        out.personal.summary = buckets.summary.map((l) => flat(l.text)).join(' ').trim();
        report.imported.push('summary');
      } else if (seenHeading) {
        // many resumes print the summary under the header without a title: take the prose lines of the header block
        const used = new Set([out.personal.fullName, out.personal.jobTitle, out.personal.location]);
        const prose = headTop.concat(headless).filter((l) => !used.has(l.text) && !this._isContactLine(l.text) && l.text.split(/\s+/).length >= 6);
        if (prose.length) { out.personal.summary = prose.map((l) => l.text).join(' ').trim(); report.imported.push('summary'); }
      }

      const take = (key, fn, label) => {
        if (!buckets[key]) return;
        out[key] = fn.call(this, buckets[key]);
        if (out[key].length) report.imported.push(label + ' (' + out[key].length + ')');
      };
      take('experience', this._parseJobs, 'experience');
      take('education', this._parseEducation, 'education');
      take('skills', this._parseSkills, 'skills');
      take('projects', this._parseProjects, 'projects');
      take('certifications', this._parseCerts, 'certifications');
      take('languages', this._parseLanguages, 'languages');
      take('awards', this._parseAwards, 'awards');
      if (buckets.volunteer) {
        out.volunteer = this._parseJobs(buckets.volunteer).map((e) => ({
          organization: e.company, role: e.position, startDate: e.startDate, endDate: e.endDate, description: e.description
        }));
        if (out.volunteer.length) report.imported.push('volunteer (' + out.volunteer.length + ')');
      }
      if (buckets.publications) {
        out.publications = this._parseAwards(buckets.publications).map((a) => ({
          title: a.title, publisher: a.issuer, date: a.date, link: '', description: a.description
        }));
        if (out.publications.length) report.imported.push('publications (' + out.publications.length + ')');
      }
      if (buckets.interests && buckets.interests.length) {
        out.custom.push({ title: 'Interests', items: [{ heading: '', description: buckets.interests.map((l) => flat(l.text)).join(', ').replace(/[\u2022\u00b7\u25cf]\s*/g, '') }] });
        report.imported.push('interests (as a custom section)');
      }
      if (buckets.ignore) report.skipped.push('references / declaration');
      ['experience', 'education', 'skills'].forEach((k) => {
        if (!out[k].length) report.warnings.push('No ' + k + ' section was detected. Add it by hand if your PDF has one.');
      });
      return { data: out, report };
    },

    _parsePersonal(topLines, p, allLines) {
      const joined = allLines.map((l) => l.text.replace(/\t/g, ' ')).join('\n');
      const em = joined.match(this._EMAIL);
      if (em) p.email = em[0];
      const li = joined.match(this._LINKEDIN);
      if (li) p.linkedin = li[0].replace(/[).,]+$/, '');
      // phone: first plausible number in the header block, else anywhere
      const phoneIn = (txt) => {
        const re = /(\+?\d[\d\s().-]{7,}\d)/g;
        let m;
        while ((m = re.exec(txt))) {
          const digits = m[1].replace(/\D/g, '');
          if (digits.length < 9 || digits.length > 15) continue;
          if (/\b(19|20)\d{2}\s*[-\u2013\u2014]\s*(19|20)\d{2}\b/.test(m[1])) continue;
          return m[1].trim();
        }
        return '';
      };
      p.phone = phoneIn(topLines.map((l) => l.text.replace(/\t/g, ' ')).join('\n')) || phoneIn(joined);

      const isContactish = (t) => this._EMAIL.test(t) || this._LINKEDIN.test(t) || /https?:\/\/|www\./i.test(t) || phoneIn(t);
      // website: first URL that is not LinkedIn / email domain
      for (const l of topLines.concat(allLines.slice(0, 12))) {
        for (const tok of l.text.split(/[\t|\u2022\u00b7,;]+|\s{2,}/)) {
          const t = tok.trim();
          if (!t || this._EMAIL.test(t) || this._LINKEDIN.test(t)) continue;
          const m = t.match(/^(?:https?:\/\/|www\.)\S+$|^(?:[a-z0-9-]+\.)+(?:com|in|io|dev|me|org|net|co|app|tech|design|ai|xyz)(?:\/\S*)?$/i);
          if (m) { p.portfolio = m[0].replace(/[).,]+$/, ''); break; }
        }
        if (p.portfolio) break;
      }

      // name / title
      const cands = topLines.filter((l) => !isContactish(l.text) && l.text.length <= 70 && !this.headingKey(l.text)).slice(0, 8);
      const nameLike = (t) => {
        const w = t.replace(/\t/g, ' ').split(/\s+/);
        return w.length >= 1 && w.length <= 5 && /^[\p{L}][\p{L}.'\u2019-]*$/u.test(w[0]) && w.every((x) => /^[\p{L}][\p{L}.'\u2019-]*$/u.test(x)) && !this._JOBWORDS.test(t);
      };
      const sized = cands.filter((l) => l.size > 0);
      let nameLine = null;
      if (sized.length) {
        const maxS = Math.max(...sized.map((l) => l.size));
        nameLine = sized.find((l) => l.size >= maxS - 0.5 && nameLike(l.text));
      }
      if (!nameLine) nameLine = cands.find((l) => nameLike(l.text)) || cands[0] || null;
      if (nameLine) {
        p.fullName = nameLine.text.replace(/\t/g, ' ');
        const after = cands.slice(cands.indexOf(nameLine) + 1);
        const t = after.find((l) => l.text.split(/\s+/).length <= 9 && !/\d{3}/.test(l.text) && !/^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(l.text));
        if (t) p.jobTitle = t.text.replace(/\t/g, ' ');
      }

      // location: "City, Country" token from a contact-like line or a short line right under the name/title
      const placeRe = /^[\p{L}][\p{L} .'-]{1,30}(?:,\s*[\p{L}][\p{L} .'-]{1,30}){1,2}(?:\s*[-\u2013]?\s*\d{5,6})?$/u;
      const plainPlace = /^[\p{L}][\p{L} .'-]{2,25}$/u;
      const header = topLines.slice(0, 10);
      for (const l of header) {
        if (l === nameLine || l.text === p.jobTitle) continue;
        const toks = l.text.split(/\t+|\s\|\s|\s[\u2022\u00b7\u2014]\s|\s{3,}/).map((x) => x.replace(/^[|\u2022\u00b7\s]+|[|\u2022\u00b7\s]+$/g, '')).filter(Boolean);
        const hit = toks.find((tok) => !isContactish(tok) && !this._JOBWORDS.test(tok) && (placeRe.test(tok) || (isContactish(l.text) && plainPlace.test(tok) && tok !== p.fullName)));
        if (hit) { p.location = hit; break; }
      }
      if (!p.location) {
        // "email  phone  City, Country  linkedin  site" joined by single spaces: remove the known tokens, see what is left
        const siteTok = /^(?:[a-z0-9-]+\.)+(?:com|in|io|dev|me|org|net|co|app|tech|design|ai|xyz)(?:\/\S*)?$/i;
        for (const l of header) {
          if (l === nameLine || l.text === p.jobTitle) continue;
          const rest = l.text.replace(this._EMAIL, ' ').replace(this._LINKEDIN, ' ').replace(/(https?:\/\/|www\.)\S+/gi, ' ')
            .replace(/(\+?\d[\d\s().-]{7,}\d)/g, ' ').split(/\s+/).filter((tok) => tok && !siteTok.test(tok)).join(' ').trim();
          if (rest && rest !== l.text.trim() && placeRe.test(rest)) { p.location = rest; break; }
        }
      }
    },

    _isContactLine(t) {
      return this._EMAIL.test(t) || this._LINKEDIN.test(t) || /https?:\/\/|www\./i.test(t) || /(\+?\d[\d\s().-]{7,}\d)/.test(t);
    },

    _isBullet(t) { return /^[\u2022\u00b7\u25cf\u25aa\u25a0\u25e6\u25b8\u25ba\u2023\-\u2013*]\s*\S/.test(t); },
    _unbullet(t) { return t.replace(/^[\u2022\u00b7\u25cf\u25aa\u25a0\u25e6\u25b8\u25ba\u2023\-\u2013*]\s*/, '').trim(); },

    _parseJobs(lines) {
      const dateRe = this._dateRe();
      const jobs = [];
      let job = null;
      const flat = (s) => s.replace(/\t+/g, ' ').trim();
      const mkJob = () => ({ company: '', position: '', startDate: '', endDate: '', description: '', _desc: [], _bullets: 0 });
      const closeJob = () => {
        if (!job) return;
        job.description = job._desc.map((d) => (d.bullet ? '\u2022 ' : '') + d.text).join('\n');
        if (job.company || job.position || job.description) jobs.push(job);
        job = null;
      };
      const fillHeader = (text) => {
        const t = flat(text).replace(/^[|,\-\u2013\u2014\s]+|[|,\-\u2013\u2014\s]+$/g, '');
        if (!t) return;
        // "Software Engineer at Acme" / "Software Engineer, Acme" / "Acme | Pune"
        const parts = t.split(/\s+(?:at|@)\s+|\s+[|\u2013\u2014]\s+|\s+-\s+|,\s+/).map((x) => x.trim()).filter(Boolean);
        parts.forEach((part) => {
          const isTitle = this._JOBWORDS.test(part);
          if (isTitle && !job.position) job.position = part;
          else if (!job.company) job.company = part;
          else if (!job.position && isTitle) job.position = part;
        });
      };

      const items = lines.map((l) => ({ text: l.text, x: l.x }));
      const baseX = items.reduce((m, l) => (l.x == null ? m : Math.min(m, l.x)), Infinity);
      for (let i = 0; i < items.length; i++) {
        const text = items[i].text;
        const range = text.match(dateRe);
        const bullet = this._isBullet(text);
        const indented = items[i].x != null && isFinite(baseX) && items[i].x > baseX + 6;

        if (range && !bullet) {
          const rest = flat(text.replace(range[0], ' '));
          const fresh = !job || job._desc.length > 0 || (job.startDate && job.startDate !== '');
          if (fresh) {
            // pull trailing un-bulleted header lines of the previous job into this one (title above the date line)
            const carry = [];
            if (job) {
              while (job._desc.length && !job._desc[job._desc.length - 1].bullet && job._desc[job._desc.length - 1].text.length < 70 &&
                     carry.length < 2 && !/[.!?;]$/.test(job._desc[job._desc.length - 1].text) && job._bullets > 0) {
                carry.unshift(job._desc.pop().text);
              }
            }
            closeJob();
            job = mkJob();
            carry.forEach(fillHeader);
          }
          job.startDate = flat(range[1]);
          job.endDate = flat(range[2]).replace(/^(present|current|now|ongoing|today|till date|to date)$/i, 'Present');
          fillHeader(rest);
          continue;
        }
        if (bullet) {
          if (!job) job = mkJob();
          job._desc.push({ text: this._unbullet(text), bullet: true });
          job._bullets++;
          continue;
        }
        // plain text line
        if (!job) { job = mkJob(); fillHeader(text); continue; }
        const headerOpen = job._desc.length === 0 && (!job.company || !job.position) && text.length <= 90 && !/[.!?]$/.test(text);
        if (headerOpen) { fillHeader(text); continue; }
        const last = job._desc[job._desc.length - 1];
        const wraps = last && (indented || (last.text.length > 55 && !/[.!?:;]$/.test(last.text)) || /^[a-z(]/.test(text));
        if (last && wraps) last.text += ' ' + flat(text);
        else job._desc.push({ text: flat(text), bullet: false });
      }
      closeJob();
      jobs.forEach((j) => { delete j._desc; delete j._bullets; });
      return jobs.map((j) => Object.assign({ id: U.uid() }, j));
    },

    _parseEducation(lines) {
      const out = [];
      let cur = null;
      const yearRe = /\b(?:19[7-9]\d|20\d{2})\b/g;
      const flat = (s) => s.replace(/\t+/g, ' ').trim();
      const push = () => { if (cur && (cur.institution || cur.degree)) out.push(cur); cur = null; };
      const mk = () => ({ id: U.uid(), institution: '', degree: '', field: '', startDate: '', endDate: '', gpa: '' });
      lines.forEach((l) => {
        let t = flat(l.text);
        if (!t) return;
        if (this._isBullet(t)) t = this._unbullet(t);
        const gpa = t.match(/\b(?:c?gpa|grade|percentage|score)\s*[:\-]?\s*([\d.]+\s*(?:\/\s*[\d.]+|%)?)/i);
        const years = t.match(yearRe) || [];
        const hasInst = this._INST.test(t), hasDeg = this._DEGREE.test(t);
        if (gpa && !hasInst && !hasDeg) { if (cur) cur.gpa = gpa[1].replace(/\s+/g, ''); return; }
        if ((hasInst && cur && cur.institution) || (hasDeg && cur && cur.degree)) push();
        if (!cur) cur = mk();
        if (years.length) {
          if (years.length >= 2) { cur.startDate = years[0]; cur.endDate = years[1]; }
          else if (!cur.endDate) cur.endDate = years[0];
          if (/\b(present|current|ongoing)\b/i.test(t) && years.length === 1) { cur.startDate = years[0]; cur.endDate = 'Present'; }
        }
        let body = t.replace(yearRe, ' ').replace(/\b(present|current|ongoing)\b/gi, ' ').replace(gpa ? gpa[0] : /$^/, ' ')
          .replace(/[()|]|\s[-\u2013\u2014]\s*$/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[-\u2013\u2014,\s]+|[-\u2013\u2014,\s]+$/g, '');
        if (gpa && !cur.gpa) cur.gpa = gpa[1].replace(/\s+/g, '');
        if (!body) return;
        const parts = body.split(/\s*,\s*|\s+[|\u2013\u2014]\s+|\s+at\s+/).map((x) => x.trim()).filter(Boolean);
        parts.forEach((part) => {
          if (this._INST.test(part) && !cur.institution) cur.institution = part;
          else if (this._DEGREE.test(part) && !cur.degree) {
            const m = part.match(/^(.*?)\s+in\s+(.+)$/i);          // "Bachelor of Engineering in Computer Science"
            if (m && this._DEGREE.test(m[1])) { cur.degree = m[1].trim(); if (!cur.field) cur.field = m[2].trim(); }
            else cur.degree = part;
          } else if (!cur.institution && !hasDeg) cur.institution = part;
          else if (!cur.field && part.length < 60) cur.field = part;
        });
      });
      push();
      return out;
    },

    _parseSkills(lines) {
      const seen = new Set();
      const out = [];
      lines.forEach((l) => {
        let t = l.text.replace(/\t+/g, ', ');
        const colon = t.match(/^([^:]{2,28}):\s*(.+)$/);
        if (colon) t = colon[2];
        t.replace(/[\u2022\u00b7\u25cf\u25aa\u25a0\u25e6\u25b8]/g, ',').split(/[,;|]|\s{2,}/).forEach((raw) => {
          const n = raw.replace(/^[-\u2013*\s]+|[\s.]+$/g, '').trim();
          if (n.length < 2 || n.length > 40 || seen.has(n.toLowerCase())) return;
          seen.add(n.toLowerCase());
          out.push({ id: U.uid(), name: n, level: 80 });
        });
      });
      return out.slice(0, 40);
    },

    _parseProjects(lines) {
      const out = [];
      let cur = null;
      lines.forEach((l) => {
        const t = l.text.replace(/\t+/g, ' ').trim();
        const tech = t.match(/^(?:tech(?:nologies)?|stack|tools|built with)\s*[:\-]\s*(.+)$/i);
        if (tech) { if (!cur) cur = { id: U.uid(), name: '', tech: '', description: '', link: '' }; cur.tech = tech[1]; return; }
        const url = t.match(/^(?:link|url|github|demo)\s*[:\-]\s*(\S+)$/i) || (/^(https?:\/\/|www\.)\S+$/i.test(t) ? [t, t] : null);
        if (url && cur) { cur.link = url[1]; return; }
        if (this._isBullet(t)) {
          if (!cur) cur = { id: U.uid(), name: '', tech: '', description: '', link: '' };
          cur.description += (cur.description ? '\n' : '') + '\u2022 ' + this._unbullet(t);
          return;
        }
        const looksTitle = t.length <= 70 && !/[.!?]$/.test(t);
        if (looksTitle && (!cur || cur.description)) {
          if (cur) out.push(cur);
          cur = { id: U.uid(), name: t.replace(/\s*[|\u2013\u2014-]\s*.*$/, '').trim() || t, tech: '', description: '', link: '' };
          const rest = t.match(/\s[|\u2013\u2014-]\s(.+)$/);
          if (rest && rest[1].length < 60) cur.tech = rest[1];
        } else if (cur) {
          cur.description += (cur.description ? ' ' : '') + t;
        }
      });
      if (cur) out.push(cur);
      return out.filter((p) => p.name || p.description);
    },

    _parseCerts(lines) {
      return lines.map((l) => l.text.replace(/\t+/g, ' ').trim()).filter((t) => t.length > 3).map((t) => {
        const clean = this._isBullet(t) ? this._unbullet(t) : t;
        const y = clean.match(/\b(?:19[7-9]\d|20\d{2})\b/);
        const body = clean.replace(/\(?\b(?:19[7-9]\d|20\d{2})\b\)?/, '').replace(/\s*[,|\u2013\u2014-]\s*$/, '').trim();
        const parts = body.split(/\s+[|\u2013\u2014]\s+|\s+-\s+|,\s+(?=[A-Z])/);
        return { id: U.uid(), name: (parts[0] || body).trim(), issuer: (parts[1] || '').trim(), date: y ? y[0] : '' };
      }).filter((c) => c.name);
    },

    _parseLanguages(lines) {
      const out = [];
      const raw = lines.map((l) => l.text.replace(/\t+/g, ', ')).join(', ').replace(/[\u2022\u00b7\u25cf]/g, ',');
      raw.split(/,(?![^(]*\))|;|\|/).forEach((item) => {
        const t = item.trim();
        if (!t) return;
        const m = t.match(/^([\p{L} .'-]+?)\s*(?:[-\u2013:(]\s*([\p{L} /]+?)\)?)?$/u);
        if (m && m[1].length < 30) out.push({ id: U.uid(), name: m[1].trim(), proficiency: (m[2] || 'Fluent').trim() });
      });
      return out.slice(0, 12);
    },

    _parseAwards(lines) {
      const out = [];
      let cur = null;
      lines.forEach((l) => {
        const t = l.text.replace(/\t+/g, ' ').trim();
        if (!t) return;
        const bullet = this._isBullet(t);
        const body = bullet ? this._unbullet(t) : t;
        const y = body.match(/\b(?:19[7-9]\d|20\d{2})\b/);
        const isTitle = body.length <= 90 && (!cur || cur.description) && !/[.!?]$/.test(body);
        if (bullet || !isTitle) {
          if (!cur) cur = { id: U.uid(), title: body, issuer: '', date: y ? y[0] : '', description: '' };
          else cur.description += (cur.description ? ' ' : '') + body;
        } else {
          if (cur) out.push(cur);
          const parts = body.replace(/\(?\b(?:19[7-9]\d|20\d{2})\b\)?/, '').split(/\s+[|\u2013\u2014]\s+|\s+-\s+/);
          cur = { id: U.uid(), title: (parts[0] || body).trim(), issuer: (parts[1] || '').trim(), date: y ? y[0] : '', description: '' };
        }
      });
      if (cur) out.push(cur);
      return out.filter((a) => a.title);
    }
  };

  root.Importer = Importer;
  if (typeof module !== 'undefined' && module.exports) module.exports = Importer;
})(typeof window !== 'undefined' ? window : globalThis);
