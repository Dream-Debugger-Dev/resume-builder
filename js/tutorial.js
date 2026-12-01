// ===== Guided tour =====
(function (root) {
  'use strict';
  const doc = root.document;
  const KEY = 'tutorialCompleted';

  const STEPS = [
    { target: '.logo', title: 'Welcome to ResumeForge 3', text: 'Build a professional resume in minutes. Everything happens in your browser. Here is a one-minute tour.', side: 'bottom' },
    { target: '#main-tabs', title: 'Four workspaces', text: 'Content is where you type. Design changes colours, fonts and layout. Check scores your resume. Job match compares it with a job post.', side: 'bottom', before: () => root.ResumeApp && root.ResumeApp.switchTab('content') },
    { target: '#step-chips', title: 'Eleven sections, any order', text: 'Jump to any section. A number shows how many entries it has. Skip what you do not need.', side: 'bottom' },
    { target: '.form-step.active', title: 'Fill in your details', text: 'Changes save automatically in this browser and appear in the preview straight away.', side: 'right' },
    { target: '#form-nav', title: 'Move through the sections', text: 'Use Previous and Next, or Alt+Shift with the arrow keys.', side: 'top' },
    { target: '.pv-toolbar', title: 'A real page preview', text: 'This is the actual A4 or Letter sheet. The page count shows if it spills onto a second page. Zoom with the buttons or Ctrl and the mouse wheel.', side: 'bottom', needsPreview: true },
    { target: '#btn-templates', title: 'Six templates', text: 'Switch templates any time. The gallery shows your own details in each one, and nothing you typed is lost.', side: 'bottom', needsPreview: true },
    { target: '#tab-design', title: 'Make it yours', text: 'Pick an accent colour and font, change spacing and page size, reorder sections or hide ones you do not want.', side: 'bottom', before: () => root.ResumeApp && root.ResumeApp.switchTab('design') },
    { target: '#tab-check', title: 'Resume check', text: 'Get a score with specific fixes: numbers in your bullets, weak wording, length, dates and more.', side: 'bottom', before: () => root.ResumeApp && root.ResumeApp.switchTab('check') },
    { target: '#tab-match', title: 'Match a job post', text: 'Paste a job description to see which keywords your resume covers and which it misses. Do this for each application.', side: 'bottom', before: () => root.ResumeApp && root.ResumeApp.switchTab('match') },
    { target: '#btn-import-main', title: 'Bring a resume in', text: 'Import a JSON backup or a text-based PDF. You can also drag a file anywhere onto the page. You review everything before it is applied.', side: 'bottom', before: () => root.ResumeApp && root.ResumeApp.switchTab('content') },
    { target: '#btn-download-main', title: 'Download', text: 'PDF keeps your text selectable, which is what applicant tracking systems need. Word is there if you want to keep editing offline.', side: 'bottom' },
    { target: null, title: 'You are ready', text: 'Tip: the Sample option under Import fills in a made-up resume so you can explore. Good luck with the applications.', side: 'center' }
  ];

  const T = {
    active: false, index: 0, steps: [], overlay: null, spot: null, tip: null, prevFocus: null, onResize: null, onKey: null,

    completed() { try { return !!root.localStorage.getItem(KEY); } catch (e) { return true; } },

    start() {
      if (this.active) return;
      this.active = true;
      this.prevFocus = doc.activeElement;
      doc.getElementById('btn-tutorial').classList.remove('pulse');
      doc.getElementById('btn-tutorial-h').classList.remove('pulse-h');
      this.build();
      this.steps = STEPS;
      this.show(0, 1);
      this.onResize = () => this.place();
      this.onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.end(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this.next(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); this.prev(); }
      };
      root.addEventListener('resize', this.onResize);
      doc.addEventListener('keydown', this.onKey, true);
    },

    build() {
      this.overlay = doc.createElement('div');
      this.overlay.className = 'tutorial-overlay';
      this.spot = doc.createElement('div');
      this.spot.className = 'tutorial-spotlight';
      this.overlay.appendChild(this.spot);
      this.tip = doc.createElement('div');
      this.tip.className = 'tutorial-tooltip';
      this.tip.setAttribute('role', 'dialog');
      this.tip.setAttribute('aria-modal', 'true');
      this.tip.setAttribute('aria-labelledby', 'tt-title');
      this.tip.innerHTML = '<div class="tutorial-tooltip-header"><span class="tutorial-step-counter"></span>' +
        '<button type="button" class="tutorial-skip-btn" aria-label="Close tour">\u2715</button></div>' +
        '<h4 class="tutorial-tooltip-title" id="tt-title"></h4><p class="tutorial-tooltip-text" id="tt-text"></p>' +
        '<div class="tutorial-tooltip-footer"><button type="button" class="tutorial-btn tutorial-btn-prev">Back</button>' +
        '<button type="button" class="tutorial-btn tutorial-btn-next">Next</button></div>';
      doc.body.appendChild(this.overlay);
      doc.body.appendChild(this.tip);
      this.tip.querySelector('.tutorial-btn-next').addEventListener('click', () => this.next());
      this.tip.querySelector('.tutorial-btn-prev').addEventListener('click', () => this.prev());
      this.tip.querySelector('.tutorial-skip-btn').addEventListener('click', () => this.end());
    },

    isVisible(el) {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && root.getComputedStyle(el).visibility !== 'hidden';
    },

    /** step index (skipping steps whose target is not on screen), dir = +1 / -1 */
    show(i, dir) {
      let n = i;
      while (n >= 0 && n < this.steps.length) {
        const s = this.steps[n];
        if (s.before) s.before();
        if (!s.target || this.isVisible(doc.querySelector(s.target))) break;
        n += dir;
      }
      if (n < 0) { n = 0; }
      if (n >= this.steps.length) { this.end(); return; }
      this.index = n;
      const s = this.steps[n];
      const visibleSteps = this.steps.length;
      this.tip.querySelector('.tutorial-step-counter').textContent = (n + 1) + ' / ' + visibleSteps;
      this.tip.querySelector('.tutorial-tooltip-title').textContent = s.title;
      this.tip.querySelector('.tutorial-tooltip-text').textContent = s.text;
      this.tip.querySelector('.tutorial-btn-prev').style.visibility = n === 0 ? 'hidden' : 'visible';
      const next = this.tip.querySelector('.tutorial-btn-next');
      next.textContent = n === this.steps.length - 1 ? 'Finish' : 'Next';
      const el = s.target ? doc.querySelector(s.target) : null;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', inline: 'nearest' });
      this.tip.classList.remove('tutorial-tooltip-animate');
      root.requestAnimationFrame(() => { this.place(); void this.tip.offsetHeight; this.tip.classList.add('tutorial-tooltip-animate'); next.focus({ preventScroll: true }); });
    },

    place() {
      if (!this.active) return;
      const s = this.steps[this.index];
      const el = s.target ? doc.querySelector(s.target) : null;
      const tip = this.tip;
      const vw = root.innerWidth, vh = root.innerHeight;
      tip.style.cssText = '';
      if (!el || !this.isVisible(el)) {
        this.spot.style.cssText = 'display:none';
        this.overlay.classList.add('dim');
        tip.style.cssText = 'left:50%;top:50%;transform:translate(-50%,-50%)';
        return;
      }
      this.overlay.classList.remove('dim');
      const r = el.getBoundingClientRect();
      const pad = 6;
      const top = Math.max(0, r.top - pad), left = Math.max(0, r.left - pad);
      const width = Math.min(vw - left, r.width + pad * 2), height = Math.min(vh - top, r.height + pad * 2);
      this.spot.style.cssText = 'display:block;top:' + top + 'px;left:' + left + 'px;width:' + width + 'px;height:' + height + 'px';
      if (vw < 640) {                       // phones: dock the card at the bottom or the top, whichever is free
        const dockTop = r.top > vh / 2;
        tip.style.cssText = 'left:12px;right:12px;width:auto;max-width:none;' + (dockTop ? 'top:12px' : 'bottom:12px');
        return;
      }
      const tw = tip.offsetWidth, th = tip.offsetHeight, gap = 14;
      const room = { bottom: vh - r.bottom, top: r.top, right: vw - r.right, left: r.left };
      let side = s.side;
      const need = { bottom: th + gap, top: th + gap, right: tw + gap, left: tw + gap };
      if (room[side] < need[side]) side = ['bottom', 'top', 'right', 'left'].filter((k) => room[k] >= need[k])[0] || (room.bottom >= room.top ? 'bottom' : 'top');
      let x, y;
      if (side === 'bottom') { x = r.left + r.width / 2 - tw / 2; y = r.bottom + gap; }
      else if (side === 'top') { x = r.left + r.width / 2 - tw / 2; y = r.top - th - gap; }
      else if (side === 'right') { x = r.right + gap; y = r.top + r.height / 2 - th / 2; }
      else { x = r.left - tw - gap; y = r.top + r.height / 2 - th / 2; }
      x = Math.max(10, Math.min(x, vw - tw - 10));
      y = Math.max(10, Math.min(y, vh - th - 10));
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    },

    next() { if (this.index < this.steps.length - 1) this.show(this.index + 1, 1); else this.end(); },
    prev() { if (this.index > 0) this.show(this.index - 1, -1); },

    end() {
      if (!this.active) return;
      this.active = false;
      if (this.overlay) this.overlay.remove();
      if (this.tip) this.tip.remove();
      this.overlay = this.tip = this.spot = null;
      root.removeEventListener('resize', this.onResize);
      doc.removeEventListener('keydown', this.onKey, true);
      try { root.localStorage.setItem(KEY, 'true'); } catch (e) { /* storage blocked */ }
      if (root.ResumeApp) root.ResumeApp.switchTab('content');
      if (this.prevFocus && this.prevFocus.focus) this.prevFocus.focus();
    }
  };

  root.Tutorial = T;
})(window);
