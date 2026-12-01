# ResumeForge: free online resume builder

Build a professional, ATS-friendly resume in your browser. No sign-up, no fees, no watermark. Your resume stays on your device.

**Live site:** https://dream-debugger-dev.github.io/resume-builder/

![ResumeForge templates](image/og-image.png)

## What it does

- **Real page preview.** An actual A4 or US Letter sheet with a page count. The preview and the PDF come from the same layout, so they break across pages in the same place.
- **Six templates:** Modern, Classic, Corporate, Creative, Compact, Timeline. A gallery shows your own details in each one.
- **Design controls:** accent colour, font, text size, spacing, page size, bullet points on or off, and section order and visibility.
- **Resume check:** a score with specific fixes (numbers in bullets, weak wording, length, date formats, missing basics).
- **Job match:** paste a job description, see which keywords your resume covers and which it misses, and add skills in one tap.
- **Editing that forgives mistakes:** reorder entries, collapse cards, duplicate, and undo deletes, imports and "New".
- **Import:** ResumeForge JSON, [JSON Resume](https://jsonresume.org/), loose JSON, and text-based PDFs (best effort). Drag a file onto the page, review it, then apply it.
- **Export:** PDF (selectable text, clickable links), Word (.docx), plain text, copy as text, and a JSON backup.
- **Accessibility:** keyboard navigation, labelled controls, focus-trapped dialogs, dark mode, and a layout that works on a phone.
- **Private by design:** resume content is stored in the browser only. See the [privacy policy](privacy.html) for what third-party services the site uses.

## Run it

No build step. It is plain HTML, CSS and JavaScript.

```bash
git clone https://github.com/Dream-Debugger-Dev/resume-builder.git
cd resume-builder
npx serve .          # or: python -m http.server 8000
```

Then open http://localhost:3000 (or :8000). Opening `index.html` directly also works for most features, but a local server is closer to how GitHub Pages serves it.

## Tests

```bash
npm test             # runs every file in tests/ with plain Node, no dependencies
```

| File | What it covers |
|------|----------------|
| `tests/logic.test.js` | utilities, data sanitising and migration, the normalised model, the page-packing algorithm (including a randomised stress test), the resume analyzer and the job-match keywords |
| `tests/importer.test.js` | JSON import (native, JSON Resume, loose), prototype-pollution safety, and PDF text parsing for several real resume layouts |

Browser behaviour (layout, printing, DOCX output, PDF round trips) was verified with Chrome automation; those scripts are not part of the repo.

## Project structure

```
resume-builder/
├── index.html            Landing page
├── builder.html          The app
├── privacy.html          Privacy policy
├── terms.html            Terms of use
├── 404.html              Not-found page for GitHub Pages
├── css/
│   ├── style.css         App UI (light and dark)
│   ├── templates.css     Resume pages, sized in pt so preview == print
│   ├── responsive.css    Breakpoints and print rules
│   ├── tutorial.css      Guided tour
│   └── landing.css       Landing and legal pages
├── js/
│   ├── util.js           Helpers: safe storage, URL checks, dates, colours, toasts
│   ├── data.js           Data store, validation, versioned storage, snapshots
│   ├── sample.js         Made-up sample resume
│   ├── model.js          One normalised view that every output reads
│   ├── importer.js       JSON and PDF import
│   ├── templates.js      Template registry, block builder, page packer
│   ├── analyzer.js       Resume check and job keyword match
│   ├── suggestions.js    Offline wording and skill ideas by industry
│   ├── export.js         PDF (print), Word and text export
│   ├── ui.js             Dialogs and dropdown menus
│   ├── panels.js         Design, Check, Job match, template gallery
│   ├── app.js            Forms, preview, import, shortcuts
│   ├── tutorial.js       Guided tour
│   └── landing.js        Landing page behaviour
├── image/                Template previews and the social card
├── examples/             Sample JSON files for testing import
└── tests/                Node tests
```

## How the pages work

1. `Model.build()` turns your data into an ordered, filtered list of sections.
2. A template turns sections into small blocks (a heading, one job header, one bullet).
3. A hidden stage measures every block at the real page width.
4. `Templates.pack()` places blocks on pages: headings stay with the next item, a job header stays with its first lines, and the last two bullets of a job are not split apart.
5. The result is rendered as fixed-size sheets for the preview and copied to a hidden print root, so `Ctrl+P` and the Download button print exactly what you see.

PDFs come from the browser's print engine, which keeps text selectable, which is what applicant tracking systems need. Icons in the templates are inline SVG so they never leak stray characters into the PDF text.

## Data format

Backups use `version: 3`. Older ResumeForge files (no `version`) and old saved data are migrated on load. See `examples/` for both the native format and the JSON Resume format.

## Dependencies

Loaded from CDNs, with Subresource Integrity where the file is loaded by script:

- [Font Awesome](https://fontawesome.com/) icons (stylesheet, integrity-pinned)
- Google Fonts: Inter, Poppins, Lora, Source Sans 3
- [docx](https://docx.js.org/) 8.5.0, loaded only when you download a Word file
- [pdf.js](https://mozilla.github.io/pdf.js/) 3.11.174, loaded only when you import a PDF

## License

MIT
