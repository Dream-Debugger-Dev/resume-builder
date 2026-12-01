// ===== Resume check (ATS + quality) and job-description keyword matcher =====
(function (root) {
  'use strict';
  const U = root.Util || require('./util.js');

  // step numbers match the order of the section tabs in the builder
  const STEP = { personal: 0, education: 1, experience: 2, skills: 3, projects: 4, certifications: 5, languages: 6, awards: 7, volunteer: 8, publications: 9, custom: 10 };

  const STRONG = new Set(('accelerated achieved acquired adapted administered advised analyzed architected assembled assessed audited authored automated ' +
    'boosted brought budgeted built calculated captured chaired championed clarified coached collaborated compiled completed composed conceived conducted ' +
    'configured consolidated constructed consulted contributed controlled converted coordinated created cut debugged decreased defined delivered demonstrated ' +
    'deployed designed detected developed devised directed discovered documented doubled drafted drove earned edited eliminated enabled encouraged engineered ' +
    'enhanced established estimated evaluated examined exceeded executed expanded expedited facilitated finalized forecasted formulated founded generated ' +
    'grew guided handled headed identified implemented improved increased influenced initiated innovated inspected installed instructed integrated introduced ' +
    'invented investigated launched led leveraged maintained managed marketed maximized measured mediated mentored migrated minimized modeled modernized ' +
    'monitored motivated negotiated operated optimized orchestrated organized originated overhauled oversaw partnered performed pioneered planned prepared ' +
    'presented prioritized processed produced programmed promoted proposed prototyped provided published raised ran rebuilt recommended reconciled recruited ' +
    'redesigned reduced refactored refined rejuvenated released reorganized replaced reported researched resolved restructured retained revamped reviewed ' +
    'revised saved scaled scheduled secured selected served shaped shipped simplified sold solved sourced spearheaded standardized streamlined strengthened ' +
    'structured succeeded summarized supervised supported surpassed synthesized systematized tailored taught tested tracked trained transformed translated ' +
    'tripled troubleshot unified upgraded validated verified visualized won wrote').split(' '));
  const IRREGULAR = new Set(['led', 'ran', 'built', 'wrote', 'grew', 'won', 'drove', 'sold', 'taught', 'cut', 'set', 'made', 'began', 'brought', 'oversaw', 'spearheaded']);
  const WEAK_START = new Set(['responsible', 'worked', 'helped', 'assisted', 'tasked', 'duties', 'involved', 'participated', 'various', 'familiar', 'knowledge', 'experience', 'exposure', 'handled', 'did', 'was', 'were', 'am', 'is']);
  const WEAK_PHRASES = [/responsible for/i, /duties (included|include)/i, /worked on\b/i, /helped (with|to)\b/i, /assisted (with|in)\b/i, /in charge of/i, /participated in/i, /tasked with/i, /\betc\.?(\s|$)/i];
  const CLICHES = ['team player', 'hard worker', 'hard-working', 'hardworking', 'go-getter', 'think outside the box', 'synergy', 'results-driven', 'self-motivated', 'people person', 'fast learner', 'detail-oriented', 'passionate about'];
  const PLACEHOLDER = /lorem ipsum|your name|@example\.(com|org)|\bx{4,}\b|john doe|jane doe|\bTBD\b|\[.*?\]/i;

  const firstWord = (s) => (s.match(/[A-Za-z]+/) || [''])[0].toLowerCase();
  const hasNumber = (s) => /\d|%|[$\u20ac\u00a3\u20b9]/.test(s);
  const isStrongStart = (s) => {
    const w = firstWord(s);
    if (!w || WEAK_START.has(w)) return false;
    if (STRONG.has(w) || IRREGULAR.has(w)) return true;
    return w.length > 4 && /ed$/.test(w);
  };

  function dateFormat(s) {
    const t = U.str(s).trim();
    if (!t || U.isPresent(t)) return null;
    if (/^[A-Za-z]{3,9}\.?,?\s+\d{4}$/.test(t)) return 'Mon YYYY';
    if (/^\d{4}$/.test(t)) return 'YYYY';
    if (/^\d{1,2}\/\d{4}$/.test(t)) return 'MM/YYYY';
    if (/^\d{4}-\d{2}/.test(t)) return 'YYYY-MM';
    return 'other';
  }

  const Analyzer = {
    STEP,

    /** @param ctx {pageCount, data} data = raw ResumeData for date fields */
    analyze(model, ctx) {
      const c = ctx || {};
      const p = model.personal;
      const secs = {};
      model.sections.forEach((s) => { secs[s.key] = (secs[s.key] || []).concat(s.items); });
      const checks = [];
      const add = (id, weight, earned, title, detail, step, field) => checks.push({ id, weight, earned: Math.max(0, Math.min(weight, earned)), title, detail, step, field });

      // ---- contact basics
      add('name', 4, p.name ? 4 : 0, p.name ? 'Name is on the resume' : 'Add your full name', p.name ? '' : 'Recruiters look for it first.', 0, '#fullName');
      const emailOk = U.isEmail(p.email);
      add('email', 5, emailOk ? 5 : p.email ? 2 : 0, emailOk ? 'Valid email address' : p.email ? 'Email address looks invalid' : 'Add an email address',
        emailOk ? '' : p.email ? '"' + p.email + '" is not a valid email.' : 'Employers need a way to reach you.', 0, '#email');
      const digits = p.phone.replace(/\D/g, '').length;
      add('phone', 3, digits >= 8 ? 3 : p.phone ? 1 : 0, digits >= 8 ? 'Phone number included' : p.phone ? 'Phone number looks too short' : 'Add a phone number', '', 0, '#phone');
      add('location', 2, p.location ? 2 : 0, p.location ? 'Location included' : 'Add your city and country', 'Many employers filter by location.', 0, '#location');
      const linkOk = U.normalizeUrl(p.linkedin) || U.normalizeUrl(p.portfolio);
      add('links', 3, linkOk ? 3 : (p.linkedin || p.portfolio) ? 1 : 0, linkOk ? 'LinkedIn or portfolio link included' : (p.linkedin || p.portfolio) ? 'Your profile link does not look like a web address' : 'Add a LinkedIn or portfolio link',
        linkOk ? '' : 'Links are clickable in the PDF.', 0, '#linkedin');
      add('headline', 3, p.title ? 3 : 0, p.title ? 'Job title included' : 'Add a job title under your name', 'It tells the reader what role you want.', 0, '#jobTitle');

      // ---- summary
      const sl = p.summary.length;
      add('summary', 7, sl >= 120 && sl <= 600 ? 7 : sl >= 40 && sl < 120 ? 4 : sl > 600 && sl <= 900 ? 4 : sl > 900 ? 2 : 0,
        sl >= 120 && sl <= 600 ? 'Summary has a good length' : sl === 0 ? 'Write a short professional summary' : sl < 120 ? 'Summary is short (' + sl + ' characters)' : 'Summary is long (' + sl + ' characters)',
        sl === 0 ? '2 to 4 sentences about who you are and what you offer.' : sl < 120 ? 'Aim for 120 to 600 characters.' : sl > 600 ? 'Trim it to the strongest 3 or 4 sentences.' : '', 0, '#summary');

      // ---- experience
      const jobs = secs.experience || [];
      const sideWork = (secs.projects || []).length + (secs.volunteer || []).length;
      add('experience', 10, jobs.length ? 10 : sideWork ? 5 : 0,
        jobs.length ? 'Work experience included' : sideWork ? 'No work experience yet' : 'Add your work experience',
        jobs.length ? '' : sideWork ? 'Projects and volunteering help. Add internships or freelance work if you have any.' : 'This is the first thing most employers read.', STEP.experience);

      const bullets = [];
      ['experience', 'projects', 'volunteer'].forEach((k) => (secs[k] || []).forEach((it) => it.lines.forEach((l) => bullets.push(l.text))));
      if (jobs.length) {
        const avg = jobs.reduce((s, j) => s + j.lines.length, 0) / jobs.length;
        const thin = jobs.filter((j) => j.lines.length < 2).length;
        add('bullets', 6, avg >= 3 && avg <= 7 ? 6 : avg >= 2 ? 4 : avg >= 1 ? 2 : avg > 7 ? 4 : 0,
          avg >= 3 && avg <= 7 ? 'Each role has enough detail' : avg > 7 ? 'Some roles have a lot of bullets' : thin ? thin + ' of ' + jobs.length + ' roles have fewer than 2 bullets' : 'Add more detail to your roles',
          avg > 7 ? 'Keep 3 to 6 of the strongest bullets per role.' : avg < 3 ? 'Aim for 3 to 6 bullets that show results, not duties.' : '', STEP.experience);
      }
      if (bullets.length >= 2) {
        const q = bullets.filter(hasNumber).length;
        const ratio = q / bullets.length;
        add('numbers', 8, Math.round(8 * Math.min(1, ratio / 0.5)),
          ratio >= 0.5 ? 'Bullets include numbers' : q + ' of ' + bullets.length + ' bullets include numbers',
          ratio >= 0.5 ? '' : 'Add figures: %, money, team size, time saved, users. Example: "Cut load time by 40%".', STEP.experience);
        const s = bullets.filter(isStrongStart).length;
        const sr = s / bullets.length;
        add('verbs', 5, Math.round(5 * Math.min(1, sr / 0.7)),
          sr >= 0.7 ? 'Bullets start with action verbs' : s + ' of ' + bullets.length + ' bullets start with an action verb',
          sr >= 0.7 ? '' : 'Start each bullet with a verb like Led, Built, Reduced or Launched.', STEP.experience);
        const avgWords = bullets.reduce((t, b) => t + U.wordCount(b), 0) / bullets.length;
        const longOnes = bullets.filter((b) => U.wordCount(b) > 38).length;
        add('length', 3, avgWords >= 8 && avgWords <= 28 && !longOnes ? 3 : avgWords <= 34 ? 2 : 1,
          avgWords >= 8 && avgWords <= 28 && !longOnes ? 'Bullets are easy to scan' : longOnes ? longOnes + ' bullet' + (longOnes > 1 ? 's are' : ' is') + ' very long' : avgWords < 8 ? 'Bullets are very short' : 'Bullets are on the long side',
          'Aim for one or two lines (10 to 25 words) each.', STEP.experience);
      }

      // ---- wording
      const prose = bullets.concat(p.summary ? [p.summary] : []);
      if (prose.length) {
        let weak = 0, first = 0;
        const examples = [];
        prose.forEach((t) => {
          WEAK_PHRASES.forEach((re) => { if (re.test(t)) { weak++; if (examples.length < 2) examples.push((t.match(re) || [''])[0].trim()); } });
          if (/(^|[^\w])(I|my|me|myself)(?![\w'])/.test(t.replace(/\bI\./g, ''))) first++;
        });
        add('wording', 4, 4 - Math.min(4, weak + first),
          weak + first === 0 ? 'No weak phrases or first-person wording' : 'Weak or first-person wording found (' + (weak + first) + ')',
          weak + first === 0 ? '' : (examples.length ? 'Found: "' + examples.join('", "') + '". ' : '') + 'Replace "responsible for" with what you achieved, and drop "I" and "my".', STEP.experience);
      }
      const all = (U.str(p.summary) + ' ' + bullets.join(' ')).toLowerCase();
      const cl = CLICHES.filter((x) => all.includes(x));
      add('cliches', 2, cl.length === 0 ? 2 : cl.length === 1 ? 1 : 0, cl.length ? 'Overused phrases: ' + cl.slice(0, 3).join(', ') : 'No cliche phrases', cl.length ? 'Show it with results instead of claiming it.' : '', 0, '#summary');

      // ---- other sections
      add('education', 6, (secs.education || []).length ? 6 : 0, (secs.education || []).length ? 'Education included' : 'Add your education', 'Even if you are experienced, list your highest qualification.', STEP.education);
      const nSk = (secs.skills || []).length;
      add('skills', 8, nSk >= 5 && nSk <= 20 ? 8 : nSk >= 3 && nSk < 5 ? 5 : nSk > 20 && nSk <= 30 ? 5 : nSk > 30 ? 2 : nSk ? 2 : 0,
        nSk >= 5 && nSk <= 20 ? nSk + ' skills listed' : nSk === 0 ? 'Add your key skills' : nSk < 5 ? 'Only ' + nSk + ' skill' + (nSk > 1 ? 's' : '') + ' listed' : nSk + ' skills is too many',
        nSk === 0 ? 'ATS software matches skills against the job post.' : nSk < 5 ? 'Aim for 6 to 15 relevant skills.' : nSk > 20 ? 'Keep the ones that match the jobs you want.' : '', STEP.skills);
      const extras = ['projects', 'certifications', 'awards', 'languages', 'volunteer', 'publications'].filter((k) => (secs[k] || []).length);
      add('extras', 3, extras.length ? 3 : 0, extras.length ? 'Extra sections add depth' : 'Consider adding projects or certifications', 'They help when you have little experience or want to stand out.', STEP.projects);

      // ---- format
      if (c.pageCount) {
        add('pages', 5, c.pageCount <= 2 ? 5 : c.pageCount === 3 ? 2 : 0,
          c.pageCount === 1 ? 'Fits on one page' : c.pageCount === 2 ? 'Two pages' : 'Resume runs to ' + c.pageCount + ' pages',
          c.pageCount > 2 ? 'Most recruiters prefer one or two pages. Remove older or minor items, or try the Compact template.' : '', 0);
      }
      const d = c.data;
      if (d) {
        // dates only need to be consistent inside a section (jobs "Jan 2022", school years "2018" is fine)
        let used = 0, mixed = null;
        ['experience', 'education', 'volunteer'].forEach((k) => {
          const fm = new Set();
          (d[k] || []).forEach((e) => { fm.add(dateFormat(e.startDate)); fm.add(dateFormat(e.endDate)); });
          fm.delete(null);
          if (fm.size) used++;
          if (fm.size > 1 && !mixed) mixed = { key: k, list: Array.from(fm) };
        });
        if (used) {
          add('dates', 3, mixed ? 1 : 3, mixed ? 'Dates in ' + mixed.key + ' use mixed formats (' + mixed.list.join(', ') + ')' : 'Dates use a consistent format',
            mixed ? 'Pick one style, such as "Jan 2023", and use it throughout the section.' : '', STEP[mixed ? mixed.key : 'experience']);
        }
      }
      const raw = Model_text(model);
      add('placeholders', 2, PLACEHOLDER.test(raw) ? 0 : 2, PLACEHOLDER.test(raw) ? 'Placeholder text found' : 'No placeholder text',
        PLACEHOLDER.test(raw) ? 'Replace sample values such as "@example.com" or "XXXXX" before sending.' : '', 0);

      // ---- score + grouping
      const possible = checks.reduce((s, x) => s + x.weight, 0);
      const earned = checks.reduce((s, x) => s + x.earned, 0);
      const score = possible ? Math.round(100 * earned / possible) : 0;
      const items = checks.map((x) => Object.assign({}, x, { level: x.earned >= x.weight ? 'good' : x.earned >= x.weight * 0.5 ? 'improve' : 'fix' }));
      const info = [];
      if (['creative', 'timeline'].includes(model.template)) {
        info.push({ id: 'ats-layout', level: 'info', title: 'Decorative layout', detail: 'Sidebars and timelines look great to people, but some older ATS software reads them out of order. Modern, Classic and Compact are the safest for online applications.', step: null });
      }
      const byWeight = (a, b) => (b.weight - b.earned) - (a.weight - a.earned);
      return {
        score,
        fix: items.filter((x) => x.level === 'fix').sort(byWeight),
        improve: items.filter((x) => x.level === 'improve').sort(byWeight),
        good: items.filter((x) => x.level === 'good'),
        info,
        stats: { bullets: bullets.length, quantified: bullets.filter(hasNumber).length, words: U.wordCount(raw), pages: c.pageCount || 0 }
      };
    },

    // ======================================================== job match
    STOP: new Set(('a an the and or but if then else when while of at by for with without within about against between into through during before after above below to from up down in out on off over under ' +
      'again further once here there all any both each few more most other some such no nor not only own same so than too very can will just should now is are was were be been being have has had having do does ' +
      'did doing i you he she it we they them their our your his her its this that these those who whom which what where why how also per via us').split(' ')),
    GENERIC: new Set(('experience experienced work working works team teams strong ability abilities skills skill knowledge years year plus preferred required requirements requirement responsibilities responsibility ' +
      'role roles job position candidate candidates ideal looking seeking join company business new including include includes related relevant excellent good great well understanding using use used ensure ' +
      'ensuring support supporting provide providing help helping across able must may high level highly passion passionate opportunity opportunities environment day days time full part benefits salary apply ' +
      'application qualification qualifications education degree bachelor master equivalent minimum least overall various multiple like make making take taking need needs needed based existing key best ' +
      'etc eg ie e.g i.e looking want wanted will would could one two three four five six seven eight nine ten able ability etc week month months age gender race religion disability status veteran equal ' +
      'employer employment opportunity work location remote hybrid onsite office hours').split(' ')),
    TERMS: [].concat(
      ('javascript typescript python java c++ c# golang rust ruby php swift kotlin scala sql nosql mysql postgresql postgres mongodb redis elasticsearch graphql rest restful api apis ' +
        'react angular vue svelte nextjs node.js nodejs express django flask fastapi spring dotnet html css sass tailwind bootstrap aws azure gcp docker kubernetes terraform ansible jenkins ' +
        'ci/cd git github gitlab linux bash agile scrum kanban jira devops microservices serverless tableau excel etl spark hadoop kafka airflow tensorflow pytorch nlp cybersecurity networking ' +
        'selenium cypress jest qa gaap ifrs taxation payroll reconciliation compliance procurement lean crm salesforce hubspot negotiation marketing seo sem copywriting ppc figma sketch photoshop ' +
        'illustrator indesign branding recruitment onboarding hris clinical ehr hipaa nursing triage phlebotomy cpr bls tutoring leadership communication collaboration mentoring coaching ' +
        'presentation analytical stakeholder scalability automation monitoring debugging architecture security testing deployment optimization reporting analytics dashboards strategy budget ' +
        'planning training documentation').split(' '),
      ['machine learning', 'deep learning', 'data science', 'data analysis', 'data engineering', 'data visualization', 'power bi', 'computer vision', 'penetration testing', 'cloud computing',
        'system design', 'unit testing', 'test automation', 'performance testing', 'project management', 'product management', 'program management', 'stakeholder management', 'change management',
        'risk management', 'financial analysis', 'financial modeling', 'financial reporting', 'accounts payable', 'accounts receivable', 'supply chain', 'inventory management', 'six sigma',
        'process improvement', 'operations management', 'customer service', 'customer success', 'customer support', 'lead generation', 'account management', 'business development',
        'content marketing', 'social media', 'email marketing', 'google analytics', 'brand management', 'market research', 'campaign management', 'public relations', 'adobe photoshop',
        'ui design', 'ux design', 'user research', 'design systems', 'talent acquisition', 'employee relations', 'performance management', 'training and development',
        'compensation and benefits', 'patient care', 'medical coding', 'curriculum development', 'lesson planning', 'classroom management', 'problem solving', 'time management',
        'critical thinking', 'project planning', 'cross-functional', 'code review', 'version control', 'rest api', 'object oriented', 'continuous integration', 'continuous delivery']
    ),

    _tokens(text) {
      const t = U.str(text).replace(/\.net\b/gi, ' dotnet ').replace(/[\u2018\u2019]/g, "'").toLowerCase();
      return (t.match(/[a-z0-9][a-z0-9+#./'-]*[a-z0-9+#]|[a-z0-9]/g) || []).map((w) => w.replace(/'s$/, '').replace(/^[.'-]+|[.'-]+$/g, '')).filter(Boolean);
    },
    _stem(w) {
      if (w.length <= 3) return w;
      let s = w.replace(/ies$/, 'y').replace(/sses$/, 'ss');
      if (/[^s]s$/.test(s) && s.length > 3) s = s.slice(0, -1);
      if (s.length > 5) s = s.replace(/(ing|ed)$/, '');
      return s;
    },

    /** @returns {{percent, matched:[{term,count}], missing:[{term,count,skill}], total}} */
    matchJob(jdText, model) {
      const jd = U.str(jdText).slice(0, 20000);
      const toks = this._tokens(jd);
      if (toks.length < 8) return { percent: 0, matched: [], missing: [], total: 0, tooShort: true };
      const stem = (w) => this._stem(w);
      const termSet = new Set(this.TERMS.map((t) => t.split(' ').map(stem).join(' ')));
      const termsRaw = new Set(this.TERMS);
      const cand = new Map();     // key (stemmed phrase) -> {term, count, weight, skill}
      const bump = (words, weight, skill) => {
        const key = words.map(stem).join(' ');
        const e = cand.get(key) || { term: words.join(' '), count: 0, weight, skill };
        e.count++;
        e.weight = Math.max(e.weight, weight);
        e.skill = e.skill || skill;
        cand.set(key, e);
      };
      const isStop = (w) => this.STOP.has(w) || w.length < 2 || /^\d+$/.test(w);
      // unigrams
      toks.forEach((w) => {
        if (isStop(w) || this.GENERIC.has(w)) return;
        const known = termSet.has(stem(w)) || termsRaw.has(w);
        bump([w], known ? 3 : 1, known);
      });
      // acronyms written in capitals in the original text (AWS, SQL, SAP, HIPAA ...)
      // (no lookbehind: it is a syntax error in Safari before 16.4 and would stop the whole script)
      const acr = /(^|[^\w/.-])([A-Z][A-Z0-9+#&]{1,6})(?![\w/.-])/g;
      let am;
      const acronyms = [];
      while ((am = acr.exec(jd))) acronyms.push(am[2]);
      acronyms.forEach((a) => {
        const w = a.toLowerCase();
        if (!this.STOP.has(w) && !this.GENERIC.has(w) && !/^(us|uk|eu|ok|am|pm|it|hr)$/.test(w)) bump([w], 2, true);
      });
      // phrases
      for (let n = 2; n <= 3; n++) {
        for (let i = 0; i + n <= toks.length; i++) {
          const g = toks.slice(i, i + n);
          if (g.some(isStop) || this.GENERIC.has(g[0]) || this.GENERIC.has(g[n - 1])) continue;
          const key = g.map(stem).join(' ');
          const known = termSet.has(key);
          if (known) bump(g, 4, true);
          else bump(g, 1, false);
        }
      }
      // keep dictionary terms, acronyms and repeated words/phrases only
      let list = Array.from(cand.entries()).filter(([, e]) => e.skill || e.weight >= 2 || e.count >= 2);
      // drop single words already covered by a longer chosen phrase of the same weight class
      const phrases = list.filter(([k]) => k.includes(' ')).map(([k]) => k);
      list = list.filter(([k, e]) => k.includes(' ') || !(e.weight === 1 && phrases.some((p) => p.split(' ').includes(k))));
      list.sort((a, b) => (b[1].weight * (1 + Math.min(b[1].count, 5) / 5)) - (a[1].weight * (1 + Math.min(a[1].count, 5) / 5)));
      list = list.slice(0, 40);

      const resumeToks = this._tokens(Model_text(model)).map(stem);
      const rset = new Set(resumeToks);
      const rjoined = ' ' + resumeToks.join(' ') + ' ';
      const matched = [], missing = [];
      let got = 0, all = 0;
      list.forEach(([key, e]) => {
        const w = e.weight * (1 + Math.min(e.count, 4) / 4);
        all += w;
        const present = key.includes(' ') ? rjoined.includes(' ' + key + ' ') : rset.has(key);
        const row = { term: e.term, count: e.count, skill: !!e.skill };
        if (present) { got += w; matched.push(row); } else missing.push(row);
      });
      return { percent: all ? Math.round(100 * got / all) : 0, matched, missing, total: list.length };
    }
  };

  // Model.text lives in model.js; resolve lazily so this file can be loaded on its own in tests.
  function Model_text(model) {
    const M = root.Model || require('./model.js');
    return M.text(model);
  }

  root.Analyzer = Analyzer;
  if (typeof module !== 'undefined' && module.exports) module.exports = Analyzer;
})(typeof window !== 'undefined' ? window : globalThis);
