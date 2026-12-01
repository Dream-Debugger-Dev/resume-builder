# Changelog

## 3.0.0 (2026-11-30)

A rebuild of the editor, the page engine and the landing page, plus fixes for bugs found in 2.x.

### New
- **True-size pages.** The preview is a real A4 or US Letter sheet with a page count, zoom, fit-to-width and full screen. Page breaks are computed once and used for both the preview and the PDF.
- **Six templates.** Modern, Classic, Corporate and Creative were rebuilt; Compact and Timeline are new. A gallery renders your own resume in each.
- **Design tab.** Accent colour (presets and custom), five font choices, text size, spacing, A4 / Letter, bullets on or off, and section order and visibility.
- **Check tab.** Resume score with fixes and "Fix" buttons that jump to the field.
- **Job match tab.** Paste a job description to see covered and missing keywords; one tap adds a missing keyword as a skill.
- **Editing.** Move entries up and down, collapse cards, titles that follow what you type, a "currently here" checkbox for dates, bulk skill entry, and Undo for delete, import, "New" and sample.
- **Import.** Drag and drop; JSON Resume skill keywords, ISO dates and references; better PDF reading (two-column layouts, letter-spaced headings, wrapped bullets, several job-header layouts).
- **Export.** Plain text and copy-as-text; Word export now follows the chosen section order, accent colour, font, page size and links, and uses real bullets and tab stops.
- **Welcome and tour.** Non-intrusive welcome card, a rewritten keyboard-friendly tour, "Try a sample", and `?template=` / `?sample=1` links from the landing page.
- **Pages.** Privacy policy, terms of use, and a 404 page. New landing page with real template previews and a social card image.
- **Tests.** `npm test` runs Node tests for the data layer, model, page packer, analyzer, job match and importer.

### Fixed
- Empty dates no longer render as " - Present".
- Duplicating a custom section no longer shares its items with the original.
- A publication or project link could inject HTML attributes or run `javascript:` code (for example from an imported file). Links are now validated and escaped.
- An unknown or hostile `template` value (`"render"`) could crash the page; it is now whitelisted.
- The app stopped working when browser storage was blocked, and a corrupt saved resume could break loading. Both are handled, with a backup kept of anything unreadable.
- Typing within 0.8 s of closing the tab lost the last changes; saving now also happens on page hide.
- `Ctrl + Arrow` moved between sections while editing text. Shortcuts are now `Alt + Shift + Arrow`, and `Ctrl + Arrow` only works outside text fields.
- Suggestions inserted a bullet into the summary.
- Escape did not close dialogs, and dialogs did not trap or restore focus.
- Section tabs were `div`s with no keyboard access; form inputs had no labels.
- PDF: pages 2 and up had no top margin, and the PDF used different font sizes from the preview. The PDF now uses the same layout as the preview.
- PDF: contact icons added private-use characters to the extracted text, which can confuse ATS parsers. Icons are now vector graphics.
- PDF: links were not clickable and the default file name was the page title. It is now "<name> - Resume".
- Word export added bullets to every line while the preview did not, ignored the template and design, and had no error handling.
- Importer: a second job lost its company and the first job's dates were overwritten; the location was guessed from job titles; string skills became broken objects; JSON Resume skill keywords were dropped; non-string values and duplicate ids were kept; `null` JSON crashed; the "skipped" list was always empty.
- Landing: buttons were underlined, section headings hid under the fixed header, Privacy and Terms links went nowhere, and the copy said "no tracking" while Google Analytics was loaded.
- Layout: the step labels overlapped, the sticky stepper covered the form title and the help button covered "Previous".
- Setup: the Word and PDF libraries are now loaded only when used and are pinned with Subresource Integrity.

### Changed
- Resume data is stored under `resumeforge.v3`. Existing data under `resumeData` is migrated automatically and left in place.
- Keyboard shortcut for next and previous section: `Alt + Shift + Left / Right`.
- Template images were regenerated from the real templates.

## 2.0

Earlier releases: three templates, JSON and PDF import, DOCX export, suggestions, tour.
