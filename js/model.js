// ===== Normalised resume model =====
// One ordered, filtered, display-ready view of the data. Templates, DOCX, TXT, the analyzer and the
// job matcher all read this, so every output shows exactly the same content.
(function (root) {
  'use strict';
  const U = root.Util || require('./util.js');
  const RD = root.ResumeData || require('./data.js');

  const TITLES = {
    experience: 'Work Experience', education: 'Education', skills: 'Skills', projects: 'Projects',
    certifications: 'Certifications', languages: 'Languages', awards: 'Awards & Honors',
    volunteer: 'Volunteer Experience', publications: 'Publications'
  };

  const LEVELS = [[90, 'Expert'], [70, 'Advanced'], [50, 'Intermediate'], [30, 'Beginner'], [0, 'Novice']];
  const levelText = (n) => { const v = Number(n) || 50; return (LEVELS.find((l) => v >= l[0]) || LEVELS[4])[1]; };

  const filled = (o, fields) => fields.some((f) => U.str(o[f]).trim());
  const t = (v) => U.str(v).trim();

  /** @param bulletMode 'all' every line is a bullet, 'typed' only lines the user marked, 'none' plain lines */
  function lines(text, bulletMode) {
    return U.splitLines(text).map((l) => ({
      text: l.text,
      bullet: bulletMode === 'all' ? true : bulletMode === 'typed' ? l.marker : false
    }));
  }

  function link(raw) {
    const href = U.normalizeUrl(raw);
    const text = U.displayUrl(raw);
    return text ? { text, href } : null;
  }

  function contacts(p) {
    const out = [];
    const email = t(p.email), phone = t(p.phone), loc = t(p.location), li = t(p.linkedin), site = t(p.portfolio);
    if (email) out.push({ type: 'email', text: email, href: U.mailHref(email) });
    if (phone) out.push({ type: 'phone', text: phone, href: U.telHref(phone) });
    if (loc) out.push({ type: 'location', text: loc, href: '' });
    if (li) out.push({ type: 'linkedin', text: U.displayUrl(li), href: U.normalizeUrl(li) });
    if (site) out.push({ type: 'web', text: U.displayUrl(site), href: U.normalizeUrl(site) });
    return out;
  }

  function buildSection(key, data, bulletsOn) {
    const mode = bulletsOn ? 'all' : 'none';
    switch (key) {
      case 'experience':
        return data.experience.filter((e) => filled(e, ['company', 'position', 'startDate', 'endDate', 'description'])).map((e) => ({
          primary: t(e.company), secondary: t(e.position), date: U.fmtRange(e.startDate, e.endDate),
          lines: lines(e.description, mode)
        }));
      case 'education':
        return data.education.filter((e) => filled(e, ['institution', 'degree', 'field', 'startDate', 'endDate', 'gpa'])).map((e) => ({
          primary: t(e.institution),
          secondary: [t(e.degree), t(e.field)].filter(Boolean).join(t(e.degree) && t(e.field) ? ' in ' : ''),
          date: U.fmtRange(e.startDate, e.endDate),
          lines: t(e.gpa) ? [{ text: 'GPA: ' + t(e.gpa), bullet: false }] : []
        }));
      case 'projects':
        return data.projects.filter((e) => filled(e, ['name', 'tech', 'description', 'link'])).map((e) => ({
          primary: t(e.name), secondary: t(e.tech), date: '', meta: link(e.link), lines: lines(e.description, mode)
        }));
      case 'certifications':
        return data.certifications.filter((e) => filled(e, ['name', 'issuer', 'date'])).map((e) => ({
          primary: t(e.name), secondary: t(e.issuer), date: t(e.date), lines: []
        }));
      case 'awards':
        return data.awards.filter((e) => filled(e, ['title', 'issuer', 'date', 'description'])).map((e) => ({
          primary: t(e.title), secondary: t(e.issuer), date: t(e.date), lines: lines(e.description, 'none')
        }));
      case 'volunteer':
        return data.volunteer.filter((e) => filled(e, ['organization', 'role', 'startDate', 'endDate', 'description'])).map((e) => ({
          primary: t(e.organization), secondary: t(e.role), date: U.fmtRange(e.startDate, e.endDate),
          lines: lines(e.description, mode)
        }));
      case 'publications':
        return data.publications.filter((e) => filled(e, ['title', 'publisher', 'date', 'link', 'description'])).map((e) => ({
          primary: t(e.title), secondary: t(e.publisher), date: t(e.date), href: U.normalizeUrl(e.link), lines: lines(e.description, 'none')
        }));
      case 'skills':
        return data.skills.filter((s) => t(s.name)).map((s) => ({ name: t(s.name), level: Number(s.level) || 60, levelText: levelText(s.level) }));
      case 'languages':
        return data.languages.filter((l) => t(l.name)).map((l) => ({ name: t(l.name), proficiency: t(l.proficiency) }));
      default:
        return [];
    }
  }

  const KIND = { skills: 'skills', languages: 'languages' };

  const Model = {
    TITLES, levelText,

    build(data) {
      const p = data.personal || {};
      const design = data.design || RD.DEFAULT_DESIGN;
      const hidden = new Set(design.hidden || []);
      const sections = [];
      (design.order || RD.DEFAULT_ORDER).forEach((key) => {
        if (hidden.has(key)) return;
        if (key === 'custom') {
          (data.custom || []).forEach((sec) => {
            const items = (sec.items || []).filter((i) => filled(i, ['heading', 'description'])).map((i) => ({
              primary: t(i.heading), secondary: '', date: '',
              lines: lines(i.description, t(i.heading) ? 'none' : (design.bullets ? 'all' : 'none'))
            }));
            if (!items.length) return;
            sections.push({ key: 'custom', id: sec.id, title: t(sec.title) || 'Additional', kind: 'entries', items });
          });
          return;
        }
        const items = buildSection(key, data, design.bullets !== false);
        if (items.length) sections.push({ key, title: TITLES[key], kind: KIND[key] || 'entries', items });
      });
      return {
        personal: {
          name: t(p.fullName), title: t(p.jobTitle), summary: t(p.summary),
          email: t(p.email), phone: t(p.phone), location: t(p.location), linkedin: t(p.linkedin), portfolio: t(p.portfolio),
          contacts: contacts(p)
        },
        sections,
        design,
        template: data.template
      };
    },

    /** All visible text, used by the job matcher and the analyzer. */
    text(model) {
      const parts = [model.personal.name, model.personal.title, model.personal.summary];
      model.sections.forEach((s) => {
        parts.push(s.title);
        s.items.forEach((i) => {
          if (s.kind === 'skills') parts.push(i.name);
          else if (s.kind === 'languages') parts.push(i.name, i.proficiency);
          else { parts.push(i.primary, i.secondary); i.lines.forEach((l) => parts.push(l.text)); }
        });
      });
      return parts.filter(Boolean).join('\n');
    },

    /** Plain-text (.txt) rendering, handy for pasting into application forms. */
    toText(model) {
      const p = model.personal;
      const out = [];
      if (p.name) out.push(p.name.toUpperCase());
      if (p.title) out.push(p.title);
      const contact = p.contacts.map((c) => c.text).join(' | ');
      if (contact) out.push(contact);
      if (p.summary) out.push('', 'SUMMARY', p.summary);
      model.sections.forEach((s) => {
        out.push('', s.title.toUpperCase());
        if (s.kind === 'skills') { out.push(s.items.map((i) => i.name).join(', ')); return; }
        if (s.kind === 'languages') { out.push(s.items.map((i) => i.name + (i.proficiency ? ' (' + i.proficiency + ')' : '')).join(', ')); return; }
        s.items.forEach((i, idx) => {
          const head = [i.primary, i.secondary].filter(Boolean).join(' - ');
          out.push((head + (i.date ? '  (' + i.date + ')' : '')).trim());
          i.lines.forEach((l) => out.push((l.bullet ? '- ' : '') + l.text));
          if (idx < s.items.length - 1) out.push('');
        });
      });
      return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
    }
  };

  root.Model = Model;
  if (typeof module !== 'undefined' && module.exports) module.exports = Model;
})(typeof window !== 'undefined' ? window : globalThis);
