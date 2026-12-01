// Zero-dependency logic tests. Run:  node tests/logic.test.js
'use strict';
const path = require('path');
const assert = require('assert');
const js = (f) => path.join(__dirname, '..', 'js', f);

let passed = 0, failed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failed++; failures.push(name + '\n    ' + (e && e.message || e).split('\n')[0]); }
}
async function testAsync(name, fn) {
  try { await fn(); passed++; } catch (e) { failed++; failures.push(name + '\n    ' + (e && e.message || e).split('\n')[0]); }
}

const Util = require(js('util.js'));
const ResumeData = require(js('data.js'));

// ---------------------------------------------------------------- Util
test('esc escapes quotes and angle brackets', () => {
  assert.strictEqual(Util.esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});
test('str coerces non-strings to empty and caps length', () => {
  assert.strictEqual(Util.str({ a: 1 }), '');
  assert.strictEqual(Util.str(null), '');
  assert.strictEqual(Util.str(5), '5');
  assert.strictEqual(Util.str('abcdef', 3), 'abc');
});
test('normalizeUrl accepts web links and rejects script URLs', () => {
  assert.strictEqual(Util.normalizeUrl('linkedin.com/in/me'), 'https://linkedin.com/in/me');
  assert.strictEqual(Util.normalizeUrl('http://a.io/x'), 'http://a.io/x');
  assert.strictEqual(Util.normalizeUrl('javascript:alert(1)'), '');
  assert.strictEqual(Util.normalizeUrl('data:text/html,<b>'), '');
  assert.strictEqual(Util.normalizeUrl('" onmouseover="x'), '');
  assert.strictEqual(Util.normalizeUrl('localhost'), '');
  assert.strictEqual(Util.normalizeUrl(''), '');
});
test('displayUrl strips protocol, www and trailing slash', () => {
  assert.strictEqual(Util.displayUrl('https://www.site.dev/'), 'site.dev');
});
test('fmtRange: no dates -> empty, start only -> Present, both -> range', () => {
  assert.strictEqual(Util.fmtRange('', ''), '');
  assert.strictEqual(Util.fmtRange('2020', ''), '2020 \u2013 Present');
  assert.strictEqual(Util.fmtRange('2020', '2022'), '2020 \u2013 2022');
  assert.strictEqual(Util.fmtRange('', '2022'), '2022');
  assert.strictEqual(Util.fmtRange('Jan 2020', 'Present'), 'Jan 2020 \u2013 Present');
});
test('fmtIsoDate converts ISO months only', () => {
  assert.strictEqual(Util.fmtIsoDate('2022-05'), 'May 2022');
  assert.strictEqual(Util.fmtIsoDate('2022-05-14'), 'May 2022');
  assert.strictEqual(Util.fmtIsoDate('2022'), '2022');
  assert.strictEqual(Util.fmtIsoDate('Spring 2022'), 'Spring 2022');
});
test('splitLines strips markers but keeps negative numbers and hyphenated words', () => {
  const l = Util.splitLines('\u2022 Led team\n- Cut cost\n-5% churn\nWell-known tool\n\n* Star');
  assert.deepStrictEqual(l.map((x) => x.text), ['Led team', 'Cut cost', '-5% churn', 'Well-known tool', 'Star']);
  assert.deepStrictEqual(l.map((x) => x.marker), [true, true, false, false, true]);
});
test('colour helpers', () => {
  assert.strictEqual(Util.shade('#ffffff', -1), '#000000');
  assert.strictEqual(Util.mix('#000000', '#ffffff', 0.5), '#808080');
  assert.strictEqual(Util.inkOn('#ffffff'), '#111827');
  assert.strictEqual(Util.inkOn('#1b1940'), '#ffffff');
  assert.ok(Util.contrast('#000000', '#ffffff') > 20);
});
test('slug removes characters Windows rejects', () => {
  assert.strictEqual(Util.slug('A/B:C*?"<>| Name'), 'ABC_Name');
  assert.strictEqual(Util.slug('', 'x'), 'x');
});
test('store never throws without localStorage', () => {
  assert.strictEqual(Util.store.get('k'), null);
  assert.strictEqual(Util.store.set('k', 'v'), false);
});
test('debounce flush runs pending call once', () => {
  let n = 0; const d = Util.debounce(() => n++, 1000);
  d(); d(); d.flush(); d.flush();
  assert.strictEqual(n, 1);
});

// ---------------------------------------------------------------- ResumeData.sanitize
test('sanitize coerces junk and whitelists template', () => {
  const s = ResumeData.sanitize({ personal: { fullName: { a: 1 }, email: 5 }, template: 'render', skills: ['JS', { name: 'Go', level: 'x' }] });
  assert.strictEqual(s.personal.fullName, '');
  assert.strictEqual(s.personal.email, '5');
  assert.strictEqual(s.template, 'modern');
  assert.strictEqual(s.skills.length, 1);          // the bare string is dropped, not spread into characters
  assert.strictEqual(s.skills[0].name, 'Go');
  assert.strictEqual(s.skills[0].level, 80);
});
test('sanitize makes ids unique', () => {
  const s = ResumeData.sanitize({ experience: [{ id: 1, company: 'X' }, { id: 1, company: 'Y' }, { id: '1', company: 'Z' }] });
  const ids = s.experience.map((e) => e.id);
  assert.strictEqual(new Set(ids).size, 3);
});
test('sanitize clamps design values and repairs order/hidden', () => {
  const s = ResumeData.sanitize({ design: { accent: 'red', font: 'comic', size: 'xl', page: 'legal', order: ['education', 'nope', 'education'], hidden: ['skills', 'zzz'] } });
  assert.strictEqual(s.design.accent, '#6c63ff');
  assert.strictEqual(s.design.font, 'auto');
  assert.strictEqual(s.design.size, 'm');
  assert.strictEqual(s.design.page, 'a4');
  assert.strictEqual(s.design.order[0], 'education');
  assert.strictEqual(s.design.order.length, ResumeData.DEFAULT_ORDER.length);
  assert.deepStrictEqual(s.design.hidden, ['skills']);
});
test('sanitize survives null, arrays and primitives', () => {
  [null, undefined, [], 5, 'x', true].forEach((v) => assert.strictEqual(ResumeData.sanitize(v).version, 3));
});
test('sanitize does not allow __proto__ pollution', () => {
  const raw = JSON.parse('{"personal":{"__proto__":{"polluted":1},"fullName":"A"}}');
  const s = ResumeData.sanitize(raw);
  assert.strictEqual(s.personal.fullName, 'A');
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(s.personal.polluted, undefined);
});
test('sanitize keeps custom sections and caps item counts', () => {
  const items = Array.from({ length: 100 }, (_, i) => ({ heading: 'h' + i }));
  const s = ResumeData.sanitize({ custom: [{ title: 'Interests', items }] });
  assert.strictEqual(s.custom[0].items.length, 40);
});
test('toJSON is a deep copy', () => {
  ResumeData._assign(ResumeData.sanitize({ custom: [{ title: 'A', items: [{ heading: 'x' }] }] }));
  const j = ResumeData.toJSON();
  j.custom[0].items[0].heading = 'changed';
  assert.strictEqual(ResumeData.custom[0].items[0].heading, 'x');
});
test('isEmpty / reset keep template and design', () => {
  ResumeData._assign(ResumeData.sanitize({ personal: { fullName: 'A' }, template: 'classic', design: { accent: '#2563eb' } }));
  assert.strictEqual(ResumeData.isEmpty(), false);
  ResumeData.reset();
  assert.strictEqual(ResumeData.isEmpty(), true);
  assert.strictEqual(ResumeData.template, 'classic');
  assert.strictEqual(ResumeData.design.accent, '#2563eb');
});
test('snapshot / restore round-trips', () => {
  ResumeData._assign(ResumeData.sanitize({ personal: { fullName: 'Snap' }, skills: [{ name: 'Go', level: 60 }] }));
  const snap = ResumeData.snapshot();
  ResumeData.reset();
  ResumeData.restore(snap);
  assert.strictEqual(ResumeData.personal.fullName, 'Snap');
  assert.strictEqual(ResumeData.skills[0].level, 60);
});

// ---------------------------------------------------------------- Model
const Model = require(js('model.js'));
require(js('sample.js'));
const fs = require('fs');

test('Model: sample builds all expected sections in default order', () => {
  const m = Model.build(ResumeData.sanitize(globalThis.SampleResume));
  assert.deepStrictEqual(m.sections.map((s) => s.key),
    ['experience', 'education', 'skills', 'projects', 'certifications', 'languages', 'awards', 'volunteer', 'publications', 'custom']);
  assert.strictEqual(m.personal.contacts.length, 5);
  assert.strictEqual(m.personal.contacts[3].href, 'https://linkedin.com/in/mayarao');
});
test('Model: empty entries and sections are dropped; no dates -> no date text', () => {
  const d = ResumeData.sanitize({ education: [{ institution: '' }], experience: [{ company: 'X' }], custom: [{ title: 'T', items: [] }] });
  const m = Model.build(d);
  assert.deepStrictEqual(m.sections.map((s) => s.key), ['experience']);
  assert.strictEqual(m.sections[0].items[0].date, '');
});
test('Model: hidden sections and custom order are honoured', () => {
  const d = ResumeData.sanitize(Object.assign({}, globalThis.SampleResume, { design: { order: ['skills', 'experience'], hidden: ['education', 'custom'] } }));
  const keys = Model.build(d).sections.map((s) => s.key);
  assert.strictEqual(keys[0], 'skills');
  assert.strictEqual(keys[1], 'experience');
  assert.ok(!keys.includes('education') && !keys.includes('custom'));
});
test('Model: bullets option controls experience bullets, never awards', () => {
  const base = Object.assign({}, globalThis.SampleResume);
  const on = Model.build(ResumeData.sanitize(Object.assign({}, base, { design: { bullets: true } })));
  const off = Model.build(ResumeData.sanitize(Object.assign({}, base, { design: { bullets: false } })));
  assert.ok(on.sections[0].items[0].lines.every((l) => l.bullet));
  assert.ok(off.sections[0].items[0].lines.every((l) => !l.bullet));
  assert.ok(on.sections.find((s) => s.key === 'awards').items[0].lines.every((l) => !l.bullet));
});
test('Model: unsafe project link yields text but no href', () => {
  const d = ResumeData.sanitize({ projects: [{ name: 'P', link: 'javascript:alert(1)' }], publications: [{ title: 'T', link: '" onmouseover="x' }] });
  const m = Model.build(d);
  const proj = m.sections.find((s) => s.key === 'projects').items[0];
  assert.ok(proj.meta, 'link text is still shown');
  assert.strictEqual(proj.meta.href, '', 'but it is never clickable');
  assert.strictEqual(m.sections.find((s) => s.key === 'publications').items[0].href, '');
});
test('Model.toText has name, sections and bullets', () => {
  const txt = Model.toText(Model.build(ResumeData.sanitize(globalThis.SampleResume)));
  assert.ok(txt.startsWith('MAYA RAO\nSenior Full-Stack Developer\nmaya.rao@example.com | +91'));
  assert.ok(/WORK EXPERIENCE\nNorthwind Payments - Senior Full-Stack Developer {2}\(Jan 2022 \u2013 Present\)\n- Led a team/.test(txt));
});
test('Model: existing example files sanitize cleanly', () => {
  const file = path.join(__dirname, '..', 'examples', 'sample-resume.json');
  if (!fs.existsSync(file)) return;
  const s = ResumeData.sanitize(JSON.parse(fs.readFileSync(file, 'utf8')));
  assert.strictEqual(s.personal.fullName, 'Maya Rao');
  assert.strictEqual(s.experience.length, 3);
  assert.strictEqual(s.custom.length, 1);
  assert.strictEqual(s.version, 3);
  assert.strictEqual(new Set(s.experience.map((e) => e.id)).size, s.experience.length);
});

// ---------------------------------------------------------------- Templates.pack (page layout)
const Templates = require(js('templates.js'));
const mk = (n, keepAt) => Array.from({ length: n }, (_, i) => ({ keep: (keepAt || []).includes(i) }));
const flat = (pages) => [].concat(...pages);

test('pack: every block appears exactly once, in order', () => {
  const n = 60;
  const pages = Templates.pack(mk(n, [0, 3, 4, 10]), Array(n).fill(30), Array(n).fill(5), 200, 300);
  assert.deepStrictEqual(flat(pages), Array.from({ length: n }, (_, i) => i));
});
test('pack: respects page capacity (first page smaller than the rest)', () => {
  const pages = Templates.pack(mk(20), Array(20).fill(50), Array(20).fill(0), 120, 250);
  assert.deepStrictEqual(pages.map((p) => p.length), [2, 5, 5, 5, 3]);
});
test('pack: trailing margin of the last block on a page does not count', () => {
  // 3 blocks of 40 + margin 10 = 150 raw, 140 without the last margin -> fits in 140
  const pages = Templates.pack(mk(3), [50, 50, 50], [10, 10, 10], 140, 140);
  assert.strictEqual(pages.length, 1);
});
test('pack: a keep chain moves to the next page as a whole', () => {
  const blocks = mk(5, [2, 3]);                       // blocks 2,3,4 form a chain
  const pages = Templates.pack(blocks, [60, 60, 40, 40, 40], Array(5).fill(0), 200, 200);
  assert.deepStrictEqual(pages, [[0, 1], [2, 3, 4]]);
});
test('pack: a chain taller than a page is split instead of lost or looping', () => {
  const blocks = mk(10, [0, 1, 2, 3, 4, 5, 6, 7, 8]);   // one chain of 10
  const pages = Templates.pack(blocks, Array(10).fill(100), Array(10).fill(0), 250, 250);
  assert.deepStrictEqual(flat(pages), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(pages.length >= 4);
});
test('pack: a single block taller than the page still gets placed (progress is forced)', () => {
  const pages = Templates.pack(mk(3), [500, 40, 40], [0, 0, 0], 200, 200);
  assert.deepStrictEqual(flat(pages), [0, 1, 2]);
});
test('pack: no empty trailing page; empty input gives one empty page', () => {
  const pages = Templates.pack(mk(4), Array(4).fill(100), Array(4).fill(0), 200, 200);
  assert.ok(pages.every((p) => p.length));
  assert.deepStrictEqual(Templates.pack([], [], [], 200, 200), [[]]);
});
test('pack: first page never left empty when the first chain is large', () => {
  const pages = Templates.pack(mk(4, [0, 1, 2]), [100, 100, 100, 50], [0, 0, 0, 0], 150, 400);
  assert.ok(pages[0].length > 0);
  assert.deepStrictEqual(flat(pages), [0, 1, 2, 3]);
});
test('pack: randomised stress keeps order and capacity', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 200; r++) {
    const n = 1 + Math.floor(rnd() * 80);
    const blocks = Array.from({ length: n }, () => ({ keep: rnd() < 0.4 }));
    const h = Array.from({ length: n }, () => 10 + Math.floor(rnd() * 120));
    const t = h.map((x) => Math.floor(x * rnd() * 0.3));
    const a0 = 100 + Math.floor(rnd() * 300), aN = 150 + Math.floor(rnd() * 500);
    const pages = Templates.pack(blocks, h, t, a0, aN);
    assert.deepStrictEqual(flat(pages), Array.from({ length: n }, (_, i) => i), 'order/loss, run ' + r);
    pages.forEach((p, pi) => {
      const cap = pi === 0 ? a0 : aN;
      const used = p.reduce((s, i) => s + h[i], 0) - (p.length ? t[p[p.length - 1]] : 0);
      if (p.length > 1) assert.ok(used <= cap + 0.02, `overflow on page ${pi} run ${r}: ${used} > ${cap}`);
    });
  }
});

// ---------------------------------------------------------------- Analyzer
const Analyzer = require(js('analyzer.js'));
const modelOf = (raw) => Model.build(ResumeData.sanitize(raw));
const analyzeOf = (raw, pages) => { const d = ResumeData.sanitize(raw); return Analyzer.analyze(Model.build(d), { pageCount: pages || 1, data: d }); };
const ids = (list) => list.map((x) => x.id);

test('Analyzer: the sample resume scores well with few problems', () => {
  const r = analyzeOf(globalThis.SampleResume, 2);
  assert.ok(r.score >= 85, 'score ' + r.score);
  assert.ok(r.fix.length === 0, 'fix: ' + ids(r.fix));
});
test('Analyzer: an empty resume scores low and asks for the basics', () => {
  const r = analyzeOf({}, 1);
  assert.ok(r.score < 25, 'score ' + r.score);
  ['name', 'email', 'experience', 'education', 'skills'].forEach((id) => assert.ok(ids(r.fix).includes(id), 'missing fix ' + id));
});
test('Analyzer: weak and first-person wording is flagged; numbers and verbs are measured', () => {
  const r = analyzeOf({ personal: { fullName: 'A B', email: 'a@b.co' }, experience: [{ company: 'X', position: 'Dev', startDate: '2020', description: '\u2022 Responsible for the website\n\u2022 I worked on bugs\n\u2022 Helped with releases' }] });
  assert.ok(ids(r.fix.concat(r.improve)).includes('wording'));
  const nums = r.fix.concat(r.improve).find((x) => x.id === 'numbers');
  assert.ok(nums && /0 of 3/.test(nums.title), nums && nums.title);
  const verbs = r.fix.concat(r.improve).find((x) => x.id === 'verbs');
  assert.ok(verbs && /0 of 3/.test(verbs.title), verbs && verbs.title);
});
test('Analyzer: pages > 2, mixed date formats, bad email and placeholder text are flagged', () => {
  const r = analyzeOf({ personal: { fullName: 'Jo', email: 'not-an-email', summary: 'Lorem ipsum dolor' }, experience: [{ company: 'A', startDate: 'Jan 2020', endDate: '2021' }, { company: 'B', startDate: '03/2018', endDate: '2019' }] }, 4);
  const all = ids(r.fix.concat(r.improve));
  ['pages', 'dates', 'email', 'placeholders'].forEach((id) => assert.ok(all.includes(id), 'expected ' + id + ' in ' + all));
});
test('Analyzer: decorative layouts get an ATS note', () => {
  const r = analyzeOf(Object.assign({}, globalThis.SampleResume, { template: 'creative' }), 1);
  assert.strictEqual(r.info.length, 1);
});
test('Analyzer: score is deterministic and between 0 and 100 for random junk', () => {
  for (let i = 0; i < 50; i++) {
    const r = analyzeOf({ personal: { fullName: 'x'.repeat(i), summary: 'word '.repeat(i * 9) }, skills: Array.from({ length: i }, (_, k) => ({ name: 's' + k })) }, 1 + (i % 4));
    assert.ok(r.score >= 0 && r.score <= 100);
  }
});

const JD_SWE = 'We are hiring a Senior Full-Stack Engineer. You will build React and Node.js services on AWS, run them on Kubernetes and Docker, ' +
  'and own CI/CD pipelines with Terraform. Strong SQL and PostgreSQL skills required; experience with Kafka and GraphQL is a plus. ' +
  'You will mentor engineers, review code, and work in an agile team. Experience with microservices and system design is required. ' +
  'Excellent communication skills. Equal opportunity employer.';
test('Job match: finds present and missing skills in a software job post', () => {
  const r = Analyzer.matchJob(JD_SWE, modelOf(globalThis.SampleResume));
  const m = r.matched.map((x) => x.term), x = r.missing.map((y) => y.term);
  console.log('      matched:', m.join(', '));
  console.log('      missing:', x.join(', '));
  ['react', 'node.js', 'aws', 'kubernetes', 'docker', 'postgresql', 'graphql'].forEach((t) => assert.ok(m.includes(t), 'matched should include ' + t));
  ['terraform', 'kafka'].forEach((t) => assert.ok(x.includes(t), 'missing should include ' + t));
  assert.ok(!m.concat(x).some((t) => ['equal', 'opportunity', 'employer', 'required', 'experience', 'you', 'will'].includes(t)), 'boilerplate words must not be keywords');
  assert.ok(r.percent >= 50 && r.percent < 100, 'percent ' + r.percent);
});
test('Job match: a marketing post scores low against a developer resume', () => {
  const jd = 'Marketing Manager needed to lead content marketing, SEO and email marketing campaigns. You will manage social media, run Google Analytics reports, ' +
    'own the marketing budget, and build brand strategy with the sales team. Experience with HubSpot and campaign management is essential.';
  const r = Analyzer.matchJob(jd, modelOf(globalThis.SampleResume));
  assert.ok(r.percent < 35, 'percent ' + r.percent);
  assert.ok(r.missing.some((x) => x.term === 'content marketing'), 'phrase kept together');
  assert.ok(r.missing.some((x) => x.term === 'seo' || x.term === 'hubspot'));
});
test('Job match: too-short text and empty resume are handled', () => {
  assert.strictEqual(Analyzer.matchJob('react dev', modelOf({})).tooShort, true);
  const r = Analyzer.matchJob(JD_SWE, modelOf({}));
  assert.strictEqual(r.percent, 0);
  assert.ok(r.missing.length > 5);
});
test('Job match: simple plural / tense variants still match', () => {
  const m = modelOf({ personal: { fullName: 'A' }, experience: [{ company: 'X', description: '\u2022 Managed three microservices and mentored engineers' }] });
  const r = Analyzer.matchJob('You will mentor engineers and own microservices. Mentoring is part of the job. Microservice design matters. Engineers mentor others daily. More text here to pass the minimum.', m);
  const got = r.matched.map((x) => x.term);
  assert.ok(got.includes('mentor') || got.includes('mentoring'), got.join(','));
  assert.ok(got.some((t) => /microservice/.test(t)), got.join(','));
});

// ---------------------------------------------------------------- report
process.on('exit', () => {
  if (failures.length) console.log('\nFAILURES:\n- ' + failures.join('\n- '));
  console.log(`\n${passed} passed, ${failed} failed`);
});
module.exports = { test, testAsync };
if (require.main === module && failed) process.exitCode = 1;
