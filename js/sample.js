// ===== Sample resume (fictional person) used for the empty-state preview, "Try a sample" and template thumbnails =====
(function (root) {
  'use strict';
  root.SampleResume = {
    version: 3,
    personal: {
      fullName: 'Maya Rao',
      jobTitle: 'Senior Full-Stack Developer',
      email: 'maya.rao@example.com',
      phone: '+91 98765 43210',
      location: 'Bengaluru, India',
      linkedin: 'linkedin.com/in/mayarao',
      portfolio: 'mayarao.dev',
      summary: 'Full-stack developer with 7 years of experience shipping payment and analytics products used by 2M+ people. ' +
        'Strong in Node.js, React and cloud infrastructure, with a record of cutting latency, raising conversion and mentoring engineers.'
    },
    experience: [
      {
        id: 's-exp-1', company: 'Northwind Payments', position: 'Senior Full-Stack Developer', startDate: 'Jan 2022', endDate: 'Present',
        description: '\u2022 Led a team of 5 to rebuild the checkout flow, lifting conversion by 18%\n' +
          '\u2022 Cut p95 API latency from 820 ms to 310 ms by introducing caching and query tuning\n' +
          '\u2022 Moved 40 services to Kubernetes, reducing hosting cost by 22%\n' +
          '\u2022 Mentored 4 junior engineers; two were promoted within a year'
      },
      {
        id: 's-exp-2', company: 'Bluepeak Analytics', position: 'Full-Stack Developer', startDate: 'Jun 2019', endDate: 'Dec 2021',
        description: '\u2022 Built a self-serve reporting dashboard used by 1,200 customers\n' +
          '\u2022 Automated release pipelines, shrinking deploy time from 45 to 8 minutes\n' +
          '\u2022 Introduced end-to-end tests that caught 60+ regressions before release'
      },
      {
        id: 's-exp-3', company: 'Cedar Labs', position: 'Software Engineer', startDate: 'Jul 2017', endDate: 'May 2019',
        description: '\u2022 Developed REST APIs and admin tools for a logistics platform handling 50K orders a day\n' +
          '\u2022 Reduced support tickets by 30% by redesigning the order-tracking screens'
      }
    ],
    education: [
      { id: 's-edu-1', institution: 'Pune Institute of Technology', degree: 'B.E.', field: 'Computer Engineering', startDate: '2013', endDate: '2017', gpa: '8.7/10' }
    ],
    skills: [
      { id: 's-sk-1', name: 'JavaScript / TypeScript', level: 100 }, { id: 's-sk-2', name: 'React', level: 100 },
      { id: 's-sk-3', name: 'Node.js', level: 80 }, { id: 's-sk-4', name: 'PostgreSQL', level: 80 },
      { id: 's-sk-5', name: 'AWS', level: 80 }, { id: 's-sk-6', name: 'Docker & Kubernetes', level: 80 },
      { id: 's-sk-7', name: 'GraphQL', level: 60 }, { id: 's-sk-8', name: 'System Design', level: 80 },
      { id: 's-sk-9', name: 'CI/CD', level: 80 }, { id: 's-sk-10', name: 'Python', level: 60 }
    ],
    projects: [
      {
        id: 's-pr-1', name: 'OpenInvoice', tech: 'TypeScript, React, Node.js, PostgreSQL', link: 'github.com/mayarao/openinvoice',
        description: '\u2022 Open-source invoicing app with 1.4K GitHub stars and 30 contributors\n\u2022 Supports multi-currency billing and PDF export'
      }
    ],
    certifications: [
      { id: 's-ce-1', name: 'AWS Certified Solutions Architect \u2013 Associate', issuer: 'Amazon Web Services', date: '2023' },
      { id: 's-ce-2', name: 'Certified Kubernetes Application Developer', issuer: 'CNCF', date: '2022' }
    ],
    languages: [
      { id: 's-la-1', name: 'English', proficiency: 'Fluent' }, { id: 's-la-2', name: 'Hindi', proficiency: 'Native' },
      { id: 's-la-3', name: 'Kannada', proficiency: 'Conversational' }
    ],
    awards: [
      { id: 's-aw-1', title: 'Engineering Excellence Award', issuer: 'Northwind Payments', date: '2023', description: 'For leading the checkout rebuild.' }
    ],
    volunteer: [
      { id: 's-vo-1', organization: 'CodeForGood Bengaluru', role: 'Mentor', startDate: '2020', endDate: 'Present', description: '\u2022 Teach web development to 30+ students each year' }
    ],
    publications: [
      { id: 's-pu-1', title: 'Scaling Checkout Without Rewrites', publisher: 'Dev Engineering Blog', date: '2023', link: '', description: '' }
    ],
    custom: [
      { id: 's-cu-1', title: 'Interests', items: [{ id: 's-cui-1', heading: '', description: 'Open-source, trail running, board games' }] }
    ],
    template: 'modern'
  };
})(typeof window !== 'undefined' ? window : globalThis);
