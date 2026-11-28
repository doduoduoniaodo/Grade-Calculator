(() => {
  'use strict';

  const STORAGE_KEY = 'grade-calculator:v1';

  // [letter, minimum %, grade point value]
  const DEFAULT_SCALE = [
    ['A+', 90, 4.0], ['A', 85, 4.0], ['A-', 80, 3.7],
    ['B+', 77, 3.3], ['B', 73, 3.0], ['B-', 70, 2.7],
    ['C+', 67, 2.3], ['C', 63, 2.0], ['C-', 60, 1.7],
    ['D+', 57, 1.3], ['D', 53, 1.0], ['D-', 50, 0.7],
    ['F', 0, 0.0],
  ];
  // The scale the first version shipped with; saved courses still using it get the new default.
  const OLD_DEFAULT_SCALE = 'A:93,A-:90,B+:87,B:83,B-:80,C+:77,C:73,C-:70,D+:67,D:63,D-:60,F:0';

  const ICON_TRASH = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const num = (v) => {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const trimZeros = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
  const fmtNum = (n, digits = 2) => trimZeros(n.toFixed(digits));
  const fmtPct = (f, digits = 2) => (f == null ? '—' : `${fmtNum(f * 100, digits)}%`);
  const sel = (attr, id) => `[${attr}="${CSS.escape(id)}"]`;

  // ---------- Model ----------
  const defaultScale = () => DEFAULT_SCALE.map(([letter, min, points]) => ({ letter, min, points: points.toFixed(1) }));
  const newCourse = (name) => ({ id: uid(), name, credits: 0.5, target: 85, scale: defaultScale(), categories: [] });
  const newCategory = (name = '', weight = '') => ({ id: uid(), name, weight, items: [] });
  const newItem = (name = '', earned = '', possible = 100) => ({ id: uid(), name, earned, possible });

  function exampleCourse() {
    const course = newCourse('PSYC 101 – Intro to Psychology');
    const cat = (name, weight, rows) => {
      const c = newCategory(name, weight);
      c.items = rows.map(([n, e, p]) => newItem(n, e, p));
      return c;
    };
    course.categories = [
      cat('Homework', 20, [['Homework 1', 9, 10], ['Homework 2', 10, 10], ['Homework 3', 8, 10], ['Homework 4', '', 10], ['Homework 5', '', 10]]),
      cat('Quizzes', 15, [['Quiz 1', 18, 20], ['Quiz 2', 16, 20], ['Quiz 3', '', 20]]),
      cat('Midterm', 25, [['Midterm exam', 84, 100]]),
      cat('Final exam', 40, [['Final exam', '', 100]]),
    ];
    return course;
  }

  function normalizeScale(scale) {
    if (!Array.isArray(scale) || !scale.length) return defaultScale();
    const rows = scale.map((s) => ({ letter: String(s?.letter ?? ''), min: s?.min ?? '', points: s?.points ?? '' }));
    const isOldDefault = rows.every((s) => s.points === '')
      && rows.map((s) => `${s.letter}:${s.min}`).join(',') === OLD_DEFAULT_SCALE;
    return isOldDefault ? defaultScale() : rows;
  }

  // Coerce anything loaded from storage or an imported file into a safe shape.
  function normalize(data) {
    const list = Array.isArray(data?.courses) ? data.courses : [];
    const courses = list.filter((c) => c && typeof c === 'object').map((c) => ({
      id: String(c.id || uid()),
      name: String(c.name ?? ''),
      credits: c.credits ?? 0.5,
      target: c.target ?? 85,
      scale: normalizeScale(c.scale),
      categories: (Array.isArray(c.categories) ? c.categories : []).map((cat) => ({
        id: String(cat?.id || uid()),
        name: String(cat?.name ?? ''),
        weight: cat?.weight ?? '',
        items: (Array.isArray(cat?.items) ? cat.items : []).map((it) => ({
          id: String(it?.id || uid()),
          name: String(it?.name ?? ''),
          earned: it?.earned ?? '',
          possible: it?.possible ?? '',
        })),
      })),
    }));
    const activeId = courses.some((c) => c.id === data?.activeId) ? data.activeId : courses[0]?.id ?? null;
    return { courses, activeId };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch { /* storage unavailable or corrupt: start fresh */ }
    return { courses: [], activeId: null };
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }

  let state = load();
  let scaleOpen = false;
  const activeCourse = () => state.courses.find((c) => c.id === state.activeId) || null;

  // ---------- Calculations ----------
  // Points-based: a category's average is total earned / total possible over graded items.
  // A score with no "out of" (or 0) counts as extra credit: it adds to earned points only.
  function categoryStats(cat) {
    let earned = 0, possible = 0, remaining = 0, graded = 0;
    for (const it of cat.items) {
      const e = num(it.earned);
      const p = num(it.possible);
      if (e != null) {
        earned += e;
        if (p != null && p > 0) possible += p;
        graded++;
      } else if (p != null && p > 0) {
        remaining += p;
      }
    }
    return { earned, possible, remaining, graded, count: cat.items.length, pct: possible > 0 ? earned / possible : null };
  }

  // The final grade is linear in x, the average score on all not-yet-graded work:
  //   final(x) = (A + B·x) / totalWeight
  // A category with no assignments yet counts entirely as remaining work.
  function courseStats(course) {
    const cats = course.categories.map((cat) => {
      const st = categoryStats(cat);
      const w = Math.max(0, num(cat.weight) ?? 0);
      const total = st.possible + st.remaining;
      return {
        id: cat.id, w, ...st,
        f0: total > 0 ? st.earned / total : 0,
        slope: total > 0 ? st.remaining / total : 1,
        done: total > 0 ? st.possible / total : 0,
      };
    });

    const totalW = cats.reduce((sum, c) => sum + c.w, 0);
    let gradedW = 0, gradedSum = 0, A = 0, B = 0, doneW = 0;
    for (const c of cats) {
      if (c.pct != null && c.w > 0) { gradedW += c.w; gradedSum += c.w * c.pct; }
      A += c.w * c.f0;
      B += c.w * c.slope;
      doneW += c.w * c.done;
    }

    const target = num(course.target);
    const has = totalW > 0;
    return {
      cats,
      totalW,
      current: gradedW > 0 ? gradedSum / gradedW : null,
      min: has ? A / totalW : null,
      max: has ? (A + B) / totalW : null,
      gradedShare: has ? doneW / totalW : 0,
      remainingShare: has ? B / totalW : 0,
      needed: has && B > 1e-9 && target != null ? ((target / 100) * totalW - A) / B : null,
      target,
    };
  }

  // Returns the matching scale row { letter, min, points }, or null.
  function gradeFor(course, frac) {
    if (frac == null) return null;
    const scale = course.scale
      .map((s) => ({ letter: s.letter.trim(), min: num(s.min), points: num(s.points) }))
      .filter((s) => s.letter && s.min != null)
      .sort((a, b) => b.min - a.min);
    const pct = frac * 100 + 1e-9;
    return scale.find((s) => pct >= s.min) ?? scale.at(-1) ?? null;
  }

  const fmtGpa = (p) => (Math.abs(p * 10 - Math.round(p * 10)) < 1e-9 ? p.toFixed(1) : fmtNum(p, 2));
  const gpaText = (g) => (g?.points != null ? `${fmtGpa(g.points)} GPA` : '');
  // e.g. "A- · 3.7 GPA"
  const gradeLabel = (g) => (g ? [g.letter, gpaText(g)].filter(Boolean).join(' · ') : '');

  // Credit-weighted GPA and percentage across every course that has grades and > 0 credits.
  function overallStats() {
    let counted = 0, credits = 0, pctSum = 0, gpaCredits = 0, gpaSum = 0;
    for (const c of state.courses) {
      const cr = num(c.credits);
      if (cr == null || cr <= 0) continue;
      const s = courseStats(c);
      if (s.current == null) continue;
      counted++;
      credits += cr;
      pctSum += cr * s.current;
      const pts = gradeFor(c, s.current)?.points;
      if (pts != null) { gpaCredits += cr; gpaSum += cr * pts; }
    }
    return {
      counted,
      credits,
      pct: credits > 0 ? pctSum / credits : null,
      gpa: gpaCredits > 0 ? gpaSum / gpaCredits : null,
    };
  }

  function neededMessage(s, course) {
    if (s.totalW <= 0) return { tone: '', html: 'Add categories with weights to see what you need.' };
    if (s.target == null) return { tone: '', html: 'Enter a target grade.' };
    const withGrade = (frac) => {
      const label = gradeLabel(gradeFor(course, frac));
      return `<strong>${fmtPct(frac, 1)}</strong>${label ? ` (${esc(label)})` : ''}`;
    };
    if (s.remainingShare <= 1e-9) {
      const met = s.min + 1e-9 >= s.target / 100;
      return {
        tone: met ? 'good' : 'bad',
        html: `Everything is graded. Final grade: ${withGrade(s.min)} — target ${met ? 'met' : 'not met'}.`,
      };
    }
    const rest = `the remaining work (<strong>${fmtPct(s.remainingShare, 1)}</strong> of your grade)`;
    if (s.needed <= 0) {
      return { tone: 'good', html: `Target locked in — you'll reach it even with <strong>0%</strong> on ${rest}.` };
    }
    if (s.needed > 1) {
      return {
        tone: 'bad',
        html: `You'd need <strong>${fmtPct(s.needed, 1)}</strong> on ${rest} — not reachable without extra credit. Best possible: ${withGrade(s.max)}.`,
      };
    }
    return {
      tone: s.needed > 0.9 ? 'warn' : '',
      html: `You need an average of <strong>${fmtPct(s.needed, 1)}</strong> on ${rest}.`,
    };
  }

  // ---------- Rendering ----------
  // Structural changes (add/remove/switch) re-render; typing only calls refresh(),
  // which updates computed text in place so inputs keep focus.
  function renderAll() {
    renderSidebar();
    renderMain();
    refresh();
  }

  function commit() {
    save();
    renderAll();
  }

  function renderSidebar() {
    const list = $('#course-list');
    if (!state.courses.length) {
      list.innerHTML = '<p class="sidebar-empty">No courses yet.</p>';
      return;
    }
    list.innerHTML = state.courses.map((c) => {
      const active = c.id === state.activeId;
      return `
        <button type="button" class="course-link${active ? ' is-active' : ''}" data-action="select-course" data-id="${esc(c.id)}"${active ? ' aria-current="page"' : ''}>
          <span class="course-link-name" data-out="course-name"></span>
          <span class="course-link-grade" data-out="course-grade"></span>
        </button>`;
    }).join('');
  }

  function renderMain() {
    const main = $('#main');
    const course = activeCourse();
    if (!course) {
      main.innerHTML = `
        <section class="empty">
          <span class="logo" aria-hidden="true">A+</span>
          <h1>Track your grades, course by course</h1>
          <p>Add a course, set up its grade breakdown (like Homework 20%, Midterm 30%, Final 50%), then enter your scores to see your current grade and what you need on the rest.</p>
          <div class="empty-actions">
            <button type="button" class="btn primary" data-action="add-course">Add a course</button>
            <button type="button" class="btn" data-action="load-example">Try an example</button>
          </div>
        </section>`;
      return;
    }

    main.innerHTML = `
      <section class="course-head">
        <input class="course-title" data-field="course-name" value="${esc(course.name)}" placeholder="Course name" aria-label="Course name" autocomplete="off">
        <label class="weight-field" title="Weights this course in your overall GPA. Set to 0 to leave it out.">
          Credits
          <input type="number" data-field="course-credits" value="${esc(course.credits)}" min="0" step="any" placeholder="0" inputmode="decimal" aria-label="Course credits">
        </label>
        <button type="button" class="btn ghost danger small" data-action="delete-course">Delete course</button>
      </section>

      <section class="summary" aria-label="Summary">
        <div class="card grade-card">
          <div class="eyebrow">Current grade</div>
          <div class="big" data-out="current">—</div>
          <div class="grade-badges">
            <span class="letter-badge" data-out="letter" title="Letter grade"></span>
            <span class="gpa-badge" data-out="gpa" title="Grade point value"></span>
          </div>
          <p class="grade-note" data-out="graded-share"></p>
        </div>

        <div class="card range-card">
          <div class="eyebrow">Where you could finish</div>
          <div class="range-track" aria-hidden="true">
            <div class="range-band" data-out="band"></div>
            <div class="range-target" data-out="target-mark"></div>
            <div class="range-current" data-out="current-mark"></div>
          </div>
          <div class="range-labels" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
          <dl class="range-stats">
            <div><dt>0% on the rest</dt><dd><span data-out="min">—</span><small data-out="min-grade"></small></dd></div>
            <div><dt>100% on the rest</dt><dd><span data-out="max">—</span><small data-out="max-grade"></small></dd></div>
          </dl>
          <div class="range-legend" aria-hidden="true">
            <span><i class="lg-dot"></i>Current</span>
            <span><i class="lg-tick"></i>Target</span>
            <span><i class="lg-band"></i>Possible final</span>
          </div>
        </div>

        <div class="card target-card">
          <div class="eyebrow">What do I need?</div>
          <label class="target-input">
            Target
            <input type="number" data-field="course-target" value="${esc(course.target)}" min="0" step="any" inputmode="decimal" aria-label="Target grade percent">
            %
            <span class="muted" data-out="target-grade"></span>
          </label>
          <p class="target-msg" data-out="needed"></p>
        </div>
      </section>

      <section class="breakdown" aria-label="Grade breakdown">
        <div class="section-head">
          <h2>Grade breakdown</h2>
          <span class="pill" data-out="weight-total"></span>
        </div>
        <p class="hint">Leave a score blank for work you haven't gotten back yet — it counts as remaining work in “What do I need?”.</p>
        <div class="cats">
          ${course.categories.length
            ? course.categories.map(renderCategory).join('')
            : '<div class="empty-cats">No categories yet. Add one for each part of the grade, e.g. Homework 20%, Exams 50%.</div>'}
        </div>
        <button type="button" class="btn add-cat" data-action="add-category">+ Add category</button>
      </section>

      <details class="card scale"${scaleOpen ? ' open' : ''}>
        <summary>Grading scale <span class="scale-preview" data-out="scale-preview"></span></summary>
        <div class="scale-body">
          <div class="scale-grid">
            <div class="scale-row scale-head" aria-hidden="true"><span>Letter</span><span>From (%)</span><span>Grade points</span><span></span></div>
            ${course.scale.map((s, i) => `
              <div class="scale-row" data-scale="${i}">
                <input data-field="scale-letter" value="${esc(s.letter)}" placeholder="A" aria-label="Letter grade" autocomplete="off">
                <input type="number" data-field="scale-min" value="${esc(s.min)}" step="any" inputmode="decimal" aria-label="Minimum percent">
                <input type="number" data-field="scale-points" value="${esc(s.points)}" min="0" step="any" placeholder="—" inputmode="decimal" aria-label="Grade point value">
                <button type="button" class="icon-btn" data-action="delete-scale" aria-label="Remove letter" title="Remove">${ICON_X}</button>
              </div>`).join('')}
          </div>
          <div class="scale-actions">
            <button type="button" class="btn small" data-action="add-scale">+ Add letter</button>
            <button type="button" class="btn small ghost" data-action="reset-scale">Reset to default</button>
          </div>
        </div>
      </details>`;
  }

  function renderCategory(cat) {
    return `
      <article class="card cat" data-cat="${esc(cat.id)}">
        <header class="cat-head">
          <input class="cat-name" data-field="cat-name" value="${esc(cat.name)}" placeholder="Category name (e.g. Homework)" aria-label="Category name" autocomplete="off">
          <label class="weight-field">
            Weight
            <input type="number" data-field="cat-weight" value="${esc(cat.weight)}" min="0" step="any" placeholder="0" inputmode="decimal" aria-label="Category weight percent">
            %
          </label>
          <div class="cat-score"><strong data-out="cat-pct">—</strong><small>average</small></div>
          <button type="button" class="icon-btn" data-action="delete-category" aria-label="Delete category" title="Delete category">${ICON_TRASH}</button>
        </header>
        <div class="items">
          ${cat.items.length ? '<div class="item-row item-head" aria-hidden="true"><span>Assignment</span><span>Score</span><span>Out of</span><span>%</span><span></span></div>' : ''}
          ${cat.items.map(renderItem).join('')}
        </div>
        <footer class="cat-foot">
          <button type="button" class="btn small ghost" data-action="add-item">+ Add assignment</button>
          <span class="cat-info" data-out="cat-info"></span>
        </footer>
      </article>`;
  }

  function renderItem(it) {
    return `
      <div class="item-row" data-item="${esc(it.id)}">
        <input data-field="item-name" value="${esc(it.name)}" placeholder="Assignment name" aria-label="Assignment name" autocomplete="off">
        <input type="number" data-field="item-earned" value="${esc(it.earned)}" placeholder="Score" step="any" inputmode="decimal" aria-label="Score earned">
        <input type="number" data-field="item-possible" value="${esc(it.possible)}" placeholder="Out of" min="0" step="any" inputmode="decimal" aria-label="Points possible">
        <span class="item-pct" data-out="item-pct">—</span>
        <button type="button" class="icon-btn" data-action="delete-item" aria-label="Delete assignment" title="Delete assignment">${ICON_X}</button>
      </div>`;
  }

  function refreshOverall() {
    const el = $('#overall');
    const total = state.courses.length;
    el.hidden = !total;
    if (!total) return;
    const ov = overallStats();
    $('[data-out="overall-gpa"]', el).textContent = ov.gpa == null ? '—' : ov.gpa.toFixed(2);
    $('[data-out="overall-pct"]', el).textContent = fmtPct(ov.pct, 1);
    const courses = ov.counted === total ? `${total} course${total === 1 ? '' : 's'}` : `${ov.counted} of ${total} courses`;
    $('[data-out="overall-note"]', el).textContent = ov.counted
      ? `${courses} · ${fmtNum(ov.credits)} credit${ov.credits === 1 ? '' : 's'}, weighted by credits`
      : 'Enter grades in a course to see your overall GPA.';
  }

  // Update every computed value in place.
  function refresh() {
    refreshOverall();
    for (const link of $$('.course-link')) {
      const c = state.courses.find((x) => x.id === link.dataset.id);
      if (!c) continue;
      const s = courseStats(c);
      $('[data-out="course-name"]', link).textContent = c.name.trim() || 'Untitled course';
      $('[data-out="course-grade"]', link).textContent = s.current == null
        ? 'No grades yet'
        : [fmtPct(s.current, 1), gradeLabel(gradeFor(c, s.current))].filter(Boolean).join(' · ');
    }

    const course = activeCourse();
    if (!course) return;
    const main = $('#main');
    const s = courseStats(course);
    const out = (name, root = main) => $(`[data-out="${name}"]`, root);
    const set = (name, text, root = main) => {
      const el = out(name, root);
      if (el) el.textContent = text;
      return el;
    };

    // Current grade
    set('current', fmtPct(s.current));
    const grade = gradeFor(course, s.current);
    set('letter', grade?.letter ?? '').hidden = !grade?.letter;
    const gpa = gpaText(grade);
    set('gpa', gpa).hidden = !gpa;
    set('graded-share', s.current == null
      ? 'Enter scores below to see your grade.'
      : `Based on the ${fmtPct(s.gradedShare, 1)} of the course graded so far.`);

    // Range bar
    const band = out('band');
    band.hidden = s.min == null;
    if (s.min != null) {
      const l = clamp(s.min * 100, 0, 100);
      const r = clamp(s.max * 100, 0, 100);
      band.style.left = `${l}%`;
      band.style.width = `${Math.max(r - l, 0)}%`;
    }
    const cur = out('current-mark');
    cur.hidden = s.current == null;
    if (s.current != null) cur.style.left = `${clamp(s.current * 100, 0, 100)}%`;
    const tgt = out('target-mark');
    tgt.hidden = s.target == null;
    if (s.target != null) tgt.style.left = `${clamp(s.target, 0, 100)}%`;
    set('min', fmtPct(s.min));
    set('max', fmtPct(s.max));
    set('min-grade', gradeLabel(gradeFor(course, s.min)));
    set('max-grade', gradeLabel(gradeFor(course, s.max)));

    // Target
    const tl = s.target == null ? '' : gradeLabel(gradeFor(course, s.target / 100));
    set('target-grade', tl ? `(${tl})` : '');
    const msg = neededMessage(s, course);
    const msgEl = out('needed');
    msgEl.innerHTML = msg.html;
    msgEl.dataset.tone = msg.tone;

    // Weight total
    const wt = out('weight-total');
    const ok = Math.abs(s.totalW - 100) < 0.005;
    wt.hidden = !course.categories.length;
    wt.textContent = ok ? 'Weights total 100%' : `Weights total ${fmtNum(s.totalW)}% — should be 100%`;
    wt.dataset.tone = ok ? 'good' : 'warn';

    // Categories
    for (const c of s.cats) {
      const el = $(sel('data-cat', c.id), main);
      if (!el) continue;
      set('cat-pct', c.pct == null ? '—' : fmtPct(c.pct, 1), el);
      let info;
      if (!c.count) {
        info = 'No assignments yet — counts as remaining work.';
      } else {
        info = `${c.graded} of ${c.count} graded`;
        if (c.pct != null && c.w > 0) info += ` · ${fmtNum(c.w * c.pct)} of ${fmtNum(c.w)} pts so far`;
      }
      set('cat-info', info, el);
    }

    // Items
    for (const cat of course.categories) {
      for (const it of cat.items) {
        const row = $(sel('data-item', it.id), main);
        if (!row) continue;
        const e = num(it.earned);
        const p = num(it.possible);
        let text = '—';
        let tone = '';
        if (e != null) {
          if (p != null && p > 0) text = fmtPct(e / p, 1);
          else { text = `+${fmtNum(e)}`; tone = 'bonus'; }
        }
        const el = set('item-pct', text, row);
        el.dataset.tone = tone;
        el.title = tone ? 'Extra credit: added to earned points without adding to possible points' : '';
        row.classList.toggle('is-pending', e == null);
      }
    }

    // Scale preview
    set('scale-preview', course.scale
      .filter((x) => x.letter.trim() && num(x.min) != null)
      .map((x) => {
        const pts = num(x.points);
        return `${x.letter.trim()} ≥ ${fmtNum(num(x.min))}%${pts != null ? ` (${fmtGpa(pts)})` : ''}`;
      })
      .join(' · '));
  }

  function focusField(selector, select = false) {
    const el = $(selector);
    if (!el) return;
    el.focus();
    if (select) el.select();
  }

  // ---------- Dialogs ----------
  // In-page replacement for confirm()/alert(). Behaves the same in the browser and the desktop
  // app (native pop-ups there can leave text fields unable to take focus on Windows).
  function showDialog({ message, confirmLabel = 'OK', danger = false, alertOnly = false }) {
    return new Promise((resolve) => {
      const dlg = document.createElement('dialog');
      dlg.className = 'modal';
      dlg.innerHTML = `
        <form method="dialog">
          <p class="modal-msg"></p>
          <div class="modal-actions">
            ${alertOnly ? '' : '<button type="submit" class="btn" value="cancel" autofocus>Cancel</button>'}
            <button type="submit" class="btn ${danger ? 'danger-solid' : 'primary'}" value="ok"${alertOnly ? ' autofocus' : ''}>${esc(confirmLabel)}</button>
          </div>
        </form>`;
      $('.modal-msg', dlg).textContent = message;
      dlg.addEventListener('close', () => {
        resolve(dlg.returnValue === 'ok');
        dlg.remove();
      });
      document.body.appendChild(dlg);
      dlg.showModal();
    });
  }
  const confirmDialog = (message, confirmLabel) => showDialog({ message, confirmLabel, danger: true });
  const alertDialog = (message) => showDialog({ message, alertOnly: true });

  // ---------- Import / export ----------
  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `grades-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = normalize(JSON.parse(await file.text()));
      if (!data.courses.length) throw new Error('no courses found in that file.');
      const existing = new Set(state.courses.map((c) => c.id));
      for (const c of data.courses) {
        if (existing.has(c.id)) c.id = uid();
        state.courses.push(c);
      }
      state.activeId = data.courses[0].id;
      commit();
    } catch (err) {
      alertDialog(`Couldn't import: ${err.message}`);
    }
  });

  // ---------- Events ----------
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const course = activeCourse();
    const catEl = btn.closest('[data-cat]');
    const cat = catEl && course ? course.categories.find((c) => c.id === catEl.dataset.cat) : null;
    const itemEl = btn.closest('[data-item]');

    switch (btn.dataset.action) {
      case 'add-course': {
        const c = newCourse(`Course ${state.courses.length + 1}`);
        state.courses.push(c);
        state.activeId = c.id;
        commit();
        focusField('[data-field="course-name"]', true);
        break;
      }
      case 'load-example': {
        const c = exampleCourse();
        state.courses.push(c);
        state.activeId = c.id;
        commit();
        break;
      }
      case 'select-course':
        state.activeId = btn.dataset.id;
        commit();
        window.scrollTo({ top: 0 });
        break;
      case 'delete-course': {
        if (!course) break;
        const ok = await confirmDialog(`Delete “${course.name.trim() || 'Untitled course'}” and all its grades?`, 'Delete course');
        const idx = state.courses.indexOf(course);
        if (!ok || idx < 0) break;
        state.courses.splice(idx, 1);
        state.activeId = state.courses[Math.min(idx, state.courses.length - 1)]?.id ?? null;
        commit();
        break;
      }
      case 'add-category': {
        if (!course) break;
        const used = courseStats(course).totalW;
        const c = newCategory('', used < 100 ? fmtNum(100 - used) : '');
        course.categories.push(c);
        commit();
        focusField(`${sel('data-cat', c.id)} [data-field="cat-name"]`);
        break;
      }
      case 'delete-category': {
        if (!cat) break;
        if (cat.items.length && !(await confirmDialog(`Delete “${cat.name.trim() || 'this category'}” and its ${cat.items.length} assignment(s)?`, 'Delete category'))) break;
        const idx = course.categories.indexOf(cat);
        if (idx < 0) break;
        course.categories.splice(idx, 1);
        commit();
        break;
      }
      case 'add-item': {
        if (!cat) break;
        const it = newItem(`${cat.name.trim() || 'Assignment'} ${cat.items.length + 1}`);
        cat.items.push(it);
        commit();
        focusField(`${sel('data-item', it.id)} [data-field="item-name"]`, true);
        break;
      }
      case 'delete-item':
        if (!cat || !itemEl) break;
        cat.items = cat.items.filter((it) => it.id !== itemEl.dataset.item);
        commit();
        break;
      case 'add-scale':
        if (!course) break;
        course.scale.push({ letter: '', min: '', points: '' });
        commit();
        focusField(`[data-scale="${course.scale.length - 1}"] [data-field="scale-letter"]`);
        break;
      case 'delete-scale': {
        const row = btn.closest('[data-scale]');
        if (!course || !row) break;
        course.scale.splice(Number(row.dataset.scale), 1);
        commit();
        break;
      }
      case 'reset-scale':
        if (!course) break;
        course.scale = defaultScale();
        commit();
        break;
      case 'export':
        exportData();
        break;
      case 'import':
        $('#import-file').click();
        break;
    }
  });

  const main = $('#main');

  main.addEventListener('input', (e) => {
    const el = e.target;
    const field = el.dataset.field;
    const course = activeCourse();
    if (!field || !course) return;

    const catEl = el.closest('[data-cat]');
    const cat = catEl ? course.categories.find((c) => c.id === catEl.dataset.cat) : null;
    const itemEl = el.closest('[data-item]');
    const item = cat && itemEl ? cat.items.find((it) => it.id === itemEl.dataset.item) : null;
    const scaleEl = el.closest('[data-scale]');
    const scale = scaleEl ? course.scale[Number(scaleEl.dataset.scale)] : null;
    const v = el.value;

    switch (field) {
      case 'course-name': course.name = v; break;
      case 'course-target': course.target = v; break;
      case 'course-credits': course.credits = v; break;
      case 'cat-name': if (cat) cat.name = v; break;
      case 'cat-weight': if (cat) cat.weight = v; break;
      case 'item-name': if (item) item.name = v; break;
      case 'item-earned': if (item) item.earned = v; break;
      case 'item-possible': if (item) item.possible = v; break;
      case 'scale-letter': if (scale) scale.letter = v; break;
      case 'scale-min': if (scale) scale.min = v; break;
      case 'scale-points': if (scale) scale.points = v; break;
      default: return;
    }
    save();
    refresh();
  });

  // Enter in an assignment row moves down a row, or adds a new one at the end.
  main.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const el = e.target;
    if (el.dataset.field === 'course-name') { el.blur(); return; }
    const row = el.closest('[data-item]');
    if (!row || !el.dataset.field) return;
    e.preventDefault();
    const next = row.nextElementSibling;
    if (next?.matches('[data-item]')) {
      focusField(`${sel('data-item', next.dataset.item)} [data-field="${el.dataset.field}"]`, true);
    } else {
      row.closest('[data-cat]').querySelector('[data-action="add-item"]').click();
    }
  });

  // <details> "toggle" doesn't bubble, so listen in the capture phase.
  main.addEventListener('toggle', (e) => {
    if (e.target.matches?.('.scale')) scaleOpen = e.target.open;
  }, true);

  // In the desktop app, grades live in the app's own storage rather than a browser's.
  if (/\bElectron\//.test(navigator.userAgent)) {
    $('.sidebar-note').textContent = 'Saved automatically on this computer.';
  }

  renderAll();
})();
