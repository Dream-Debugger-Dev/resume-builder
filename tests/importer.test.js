// Importer v3 checks (JSON + PDF text parsing). Mirrors importer_baseline.js plus more layouts.
const path = require('path');
const assert = require('assert');
const REPO = path.join(__dirname, '..');
const Util = require(path.join(REPO, 'js', 'util.js'));
const RD = require(path.join(REPO, 'js', 'data.js'));
const Importer = require(path.join(REPO, 'js', 'importer.js'));
const fs = require('fs');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n       ' + String(e.message).split('\n').slice(0, 6).join('\n       ')); }
}
const S = (raw) => RD.sanitize(Importer.normalizeJson(raw).data);
const parse = (lines) => Importer.parsePdfLines(lines);

// ---------------- JSON
t('plain-string skills in native format keep their names', () => {
  const d = S({ personal: { fullName: 'A' }, skills: ['JS', 'Python'] });
  assert.deepStrictEqual(d.skills.map((s) => s.name), ['JS', 'Python']);
});
t('JSON Resume skill keywords imported, group name dropped, deduped', () => {
  const d = S({ basics: { name: 'B' }, skills: [{ name: 'Web', level: 'Master', keywords: ['HTML', 'CSS', 'html'] }, { name: 'Go' }] });
  assert.deepStrictEqual(d.skills.map((s) => s.name), ['HTML', 'CSS', 'Go']);
  assert.strictEqual(d.skills[0].level, 100);
});
t('non-string personal values coerced', () => {
  const d = S({ personal: { fullName: { a: 1 }, email: 5 } });
  assert.strictEqual(d.personal.fullName, '');
  assert.strictEqual(d.personal.email, '5');
});
t('imported template is whitelisted', () => assert.strictEqual(S({ personal: { fullName: 'A' }, template: 'render' }).template, 'modern'));
t('null / primitive JSON gives a friendly error', () => {
  [null, 5, 'x', true].forEach((v) => assert.throws(() => Importer.normalizeJson(v), /not a resume/));
  assert.throws(() => Importer.parseJsonText('{oops'), /not valid JSON/);
});
t('single-element array is unwrapped', () => assert.strictEqual(S([{ personal: { fullName: 'Z' } }]).personal.fullName, 'Z'));
t('duplicate ids made unique', () => {
  const d = S({ personal: { fullName: 'A' }, experience: [{ id: 1, company: 'X' }, { id: 1, company: 'Y' }] });
  assert.notStrictEqual(d.experience[0].id, d.experience[1].id);
});
t('JSON Resume job without endDate imports as Present; ISO dates formatted', () => {
  const d = S({ basics: { name: 'B' }, work: [{ name: 'Co', position: 'Dev', startDate: '2020-01' }] });
  assert.strictEqual(d.experience[0].endDate, 'Present');
  assert.strictEqual(d.experience[0].startDate, 'Jan 2020');
});
t('skipped keys reported', () => {
  const r = Importer.normalizeJson({ personal: { fullName: 'A' }, hobbies: ['x'], zzz: 1 }).report;
  assert.deepStrictEqual(r.skipped, ['hobbies', 'zzz']);
});
t('description arrays become bullets', () => {
  const d = S({ personal: { fullName: 'A' }, experience: [{ company: 'X', description: ['one', 'two'] }] });
  assert.strictEqual(d.experience[0].description, '\u2022 one\n\u2022 two');
});
t('loose JSON: nested contact object + string skills + array bullets', () => {
  const r = Importer.normalizeJson({ name: 'Kim', contact: { email: 'k@x.io', phone: '+1 555 123 4567' }, skills: 'ignored', work: [{ employer: 'Acme', title: 'Dev', from: '2020', to: '2022', highlights: ['a', 'b'] }], technicalSkills: ['Go, Rust'] });
  const d = RD.sanitize(r.data);
  assert.strictEqual(d.personal.fullName, 'Kim');
  assert.strictEqual(d.personal.email, 'k@x.io');
  assert.strictEqual(d.experience[0].company, 'Acme');
  assert.strictEqual(d.experience[0].description, '\u2022 a\n\u2022 b');
  assert.deepStrictEqual(d.skills.map((s) => s.name), ['Go', 'Rust']);
});
t('prototype-pollution keys are inert', () => {
  const r = Importer.parseJsonText('{"personal":{"__proto__":{"x":1},"fullName":"A"},"__proto__":{"y":2}}');
  RD.sanitize(r.data);
  assert.strictEqual(({}).x, undefined); assert.strictEqual(({}).y, undefined);
});
t('example files import: native + JSON Resume', () => {
  const a = Importer.parseJsonText(fs.readFileSync(path.join(REPO, 'examples', 'sample-resume.json'), 'utf8'));
  assert.strictEqual(a.report.format, 'ResumeForge');
  assert.strictEqual(a.report.skipped.length, 0);
  const b = Importer.parseJsonText(fs.readFileSync(path.join(REPO, 'examples', 'sample-resume-jsonresume-standard.json'), 'utf8'));
  assert.strictEqual(b.report.format, 'JSON Resume');
  const d = RD.sanitize(b.data);
  assert.strictEqual(d.personal.fullName, 'Jane Doe');
  assert.strictEqual(d.personal.location, 'Bengaluru, Karnataka, IN');
  assert.strictEqual(d.experience[0].startDate, 'May 2022');
  assert.strictEqual(d.experience[0].endDate, 'Present');
  assert.ok(d.experience[0].description.includes('\u2022 Redesigned the redemption flow'));
  assert.strictEqual(d.publications.length, 1);
  assert.strictEqual(d.custom.length, 0);
});

// ---------------- PDF text parsing: several real-world layouts
const dates = (j) => j.map((e) => e.startDate + '|' + e.endDate);

t('A: company + dates on one line, title below', () => {
  const r = parse([
    'Priya Sharma', 'Senior Software Engineer', 'priya.sharma@example.com | +91 98765 43210 | Pune, India', 'linkedin.com/in/priyasharma',
    'Summary', 'Engineer with 8 years of experience building payment platforms.',
    'Experience',
    'Acme Payments\tJan 2020 - Present', 'Senior Software Engineer', '\u2022 Led migration of 40 services to Kubernetes', '\u2022 Cut p99 latency by 35%',
    'Globex Systems\tJun 2016 - Dec 2019', 'Software Engineer', '\u2022 Built the billing API used by 2M users', '\u2022 Mentored 4 junior engineers',
    'Education', 'Pune University', 'Bachelor of Engineering 2012 - 2016', 'Skills', 'Java, Kotlin, Kubernetes, PostgreSQL'
  ]);
  const d = r.data;
  assert.strictEqual(d.personal.fullName, 'Priya Sharma');
  assert.strictEqual(d.personal.jobTitle, 'Senior Software Engineer');
  assert.strictEqual(d.personal.email, 'priya.sharma@example.com');
  assert.strictEqual(d.personal.phone, '+91 98765 43210');
  assert.strictEqual(d.personal.location, 'Pune, India');
  assert.strictEqual(d.personal.linkedin, 'linkedin.com/in/priyasharma');
  assert.strictEqual(d.experience.length, 2);
  assert.deepStrictEqual(d.experience.map((e) => [e.company, e.position]), [['Acme Payments', 'Senior Software Engineer'], ['Globex Systems', 'Software Engineer']]);
  assert.deepStrictEqual(dates(d.experience), ['Jan 2020|Present', 'Jun 2016|Dec 2019']);
  assert.strictEqual(d.experience[0].description.split('\n').length, 2);
  assert.strictEqual(d.education[0].institution, 'Pune University');
  assert.strictEqual(d.education[0].degree, 'Bachelor of Engineering');
  assert.strictEqual(d.education[0].field, '');
  assert.deepStrictEqual([d.education[0].startDate, d.education[0].endDate], ['2012', '2016']);
  assert.deepStrictEqual(d.skills.map((s) => s.name), ['Java', 'Kotlin', 'Kubernetes', 'PostgreSQL']);
  assert.ok(d.personal.summary.startsWith('Engineer with 8 years'));
});
t('B: job title on the line above the company + dates', () => {
  const r = parse([
    'Rahul Verma', 'rahul@verma.dev  +91 90000 11111', 'Experience',
    'Backend Developer', 'Initech | Mumbai\tMar 2021 - Present', '\u2022 Built REST APIs in Go', '\u2022 Reduced costs by 20%',
    'Junior Developer', 'Hooli\tJul 2018 - Feb 2021', '\u2022 Fixed 200+ bugs'
  ]);
  const e = r.data.experience;
  assert.strictEqual(e.length, 2);
  assert.deepStrictEqual(e.map((x) => [x.position, x.company]), [['Backend Developer', 'Initech'], ['Junior Developer', 'Hooli']]);
  assert.deepStrictEqual(dates(e), ['Mar 2021|Present', 'Jul 2018|Feb 2021']);
  assert.strictEqual(e[1].description, '\u2022 Fixed 200+ bugs');
});
t('C: "Title, Company" and date on the next line', () => {
  const r = parse([
    'Sara Khan', 'Experience',
    'Data Analyst, Globex Corp', 'Jan 2022 - Dec 2023', '\u2022 Built dashboards in Power BI', '\u2022 Automated weekly reports',
    'Analyst Intern, Soylent', 'Jun 2021 - Aug 2021', '\u2022 Cleaned survey data'
  ]);
  const e = r.data.experience;
  assert.strictEqual(e.length, 2);
  assert.deepStrictEqual(e.map((x) => [x.position, x.company]), [['Data Analyst', 'Globex Corp'], ['Analyst Intern', 'Soylent']]);
  assert.deepStrictEqual(dates(e), ['Jan 2022|Dec 2023', 'Jun 2021|Aug 2021']);
});
t('D: wrapped bullet lines are re-joined', () => {
  const r = parse([
    'Lee Chen', 'Experience', 'Acme\t2020 - 2022', 'Developer',
    '\u2022 Designed and implemented a distributed caching layer that reduced database load by', 'forty percent across all regions',
    '\u2022 Wrote docs'
  ]);
  const d = r.data.experience[0].description.split('\n');
  assert.strictEqual(d.length, 2);
  assert.ok(d[0].endsWith('by forty percent across all regions'));
});
t('E: date-less location guess does not grab "Product Designer, Acme"', () => {
  const r = parse(['Jane Doe', 'Designer', 'jane@x.com', 'Experience', 'Product Designer, Acme Corp  2020 - 2023', '\u2022 did things']);
  assert.strictEqual(r.data.personal.location, '');
  assert.strictEqual(r.data.experience[0].position, 'Product Designer');
  assert.strictEqual(r.data.experience[0].company, 'Acme Corp');
});
t('F: headings in caps / with colon, skills with category labels, languages, certs', () => {
  const r = parse([
    'MAYA RAO', 'maya@x.com', 'WORK EXPERIENCE:', 'Northwind\tJan 2022 - Present', 'Developer', '\u2022 Did stuff',
    'TECHNICAL SKILLS', 'Languages: JavaScript, Python', 'Tools: Docker \u2022 Git', 'LANGUAGES', 'English (Fluent), Hindi - Native',
    'CERTIFICATIONS', 'AWS Solutions Architect - Amazon Web Services 2023', 'AWARDS', 'Engineering Excellence Award 2023', 'For the checkout rebuild.'
  ]);
  const d = r.data;
  assert.strictEqual(d.experience.length, 1);
  assert.deepStrictEqual(d.skills.map((s) => s.name), ['JavaScript', 'Python', 'Docker', 'Git']);
  assert.deepStrictEqual(d.languages.map((l) => [l.name, l.proficiency]), [['English', 'Fluent'], ['Hindi', 'Native']]);
  assert.deepStrictEqual([d.certifications[0].name, d.certifications[0].issuer, d.certifications[0].date], ['AWS Solutions Architect', 'Amazon Web Services', '2023']);
  assert.strictEqual(d.awards[0].title, 'Engineering Excellence Award');
  assert.strictEqual(d.awards[0].description, 'For the checkout rebuild.');
});
t('G: name chosen by font size when contact line comes first', () => {
  const r = parse([{ text: 'a@b.co | 555 123 4567', size: 9, x: 40 }, { text: 'Tomas Novak', size: 24, x: 40 }, { text: 'Chef', size: 12, x: 40 }, { text: 'Experience', size: 12, x: 40 }, { text: 'Cafe Roma\t2019 - 2023', size: 10, x: 40 }]);
  assert.strictEqual(r.data.personal.fullName, 'Tomas Novak');
  assert.strictEqual(r.data.personal.jobTitle, 'Chef');
  assert.strictEqual(r.data.experience[0].company, 'Cafe Roma');
});
t('H: phone is not confused with a year range', () => {
  const r = parse(['Al Smith', 'Experience', 'Acme\t2019 - 2023 2024', 'Dev']);
  assert.strictEqual(r.data.personal.phone, '');
});
t('I: education variants', () => {
  const r = parse(['Z Z', 'Education',
    'B.Tech in Computer Science, IIT Delhi\t2012 - 2016', 'CGPA: 8.7/10',
    'Delhi Public School', 'Higher Secondary 2010 - 2012']);
  const e = r.data.education;
  assert.strictEqual(e.length, 2);
  assert.strictEqual(e[0].institution, 'IIT Delhi');
  assert.strictEqual(e[0].degree, 'B.Tech');
  assert.strictEqual(e[0].field, 'Computer Science');
  assert.strictEqual(e[0].gpa, '8.7/10');
  assert.strictEqual(e[1].institution, 'Delhi Public School');
});
t('J: output always survives sanitize()', () => {
  const r = parse(['Q', 'Experience', 'x']);
  RD.sanitize(r.data);
});

// ---------------- page -> lines (pure geometry)
t('pageToLines joins fragments of one word without a space and keeps cells apart', () => {
  const it = (str, x, y, w, h = 10) => ({ str, x, y, w, h });
  const lines = Importer.pageToLines([
    it('Soft', 40, 700, 20), it('ware', 60.2, 700, 22), it('Engineer', 100, 700, 40),   // "Software Engineer"
    it('Acme', 40, 680, 24), it('Jan 2020 - Present', 400, 680, 80)                      // far apart -> tab
  ], 595);
  assert.strictEqual(lines[0].text, 'Software Engineer');
  assert.strictEqual(lines[1].text, 'Acme\tJan 2020 - Present');
});
t('pageToLines splits a sidebar layout into two reading columns', () => {
  const items = [];
  for (let i = 0; i < 14; i++) {
    items.push({ str: 'Side line ' + i, x: 30, y: 800 - i * 20, w: 90, h: 10 });
    items.push({ str: 'Main body text number ' + i, x: 230, y: 800 - i * 20, w: 200, h: 10 });
  }
  items.push({ str: 'BIG NAME', x: 30, y: 830, w: 100, h: 24 });
  const lines = Importer.pageToLines(items, 595).map((l) => l.text);
  assert.strictEqual(lines[0], 'BIG NAME');
  assert.strictEqual(lines[1], 'Side line 0');
  assert.strictEqual(lines[14], 'Side line 13');
  assert.strictEqual(lines[15], '\u0001');                         // column-break marker\n  assert.strictEqual(lines[16], 'Main body text number 0');
});
t('pageToLines keeps a single column intact', () => {
  const items = [];
  for (let i = 0; i < 30; i++) items.push({ str: 'Line number ' + i + ' with plenty of words to span the page', x: 40, y: 800 - i * 14, w: 400, h: 10 });
  assert.strictEqual(Importer.pageToLines(items, 595).length, 30);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
