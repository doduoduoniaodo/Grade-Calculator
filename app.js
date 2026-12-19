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
  const ICON_CHEVRON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6"/></svg>';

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
  const newTerm = (name) => ({ id: uid(), name, collapsed: false });
  // A course's `scale` is null while it follows the app-wide default scale (state.settings.scale).
  const newCourse = (name, termId) => ({ id: uid(), termId, name, credits: 0.5, target: 85, scale: null, categories: [] });
  const cloneScale = (scale) => scale.map((s) => ({ letter: s.letter, min: s.min, points: s.points }));
  const sameScale = (a, b) => a.length === b.length && a.every((s, i) => s.letter.trim() === b[i].letter.trim()
    && num(s.min) === num(b[i].min) && num(s.points) === num(b[i].points));
  // `best`: count only this many of the category's best scores ('' = all of them).
  const newCategory = (name = '', weight = '') => ({ id: uid(), name, weight, equal: false, best: '', items: [] });
  const newItem = (name = '', earned = '', possible = 100) => ({ id: uid(), name, earned, possible });

  function exampleCourse(termId) {
    const course = newCourse('PSYC 101 – Intro to Psychology', termId);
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
    const settings = { scale: normalizeScale(data?.settings?.scale) };
    const terms = (Array.isArray(data?.terms) ? data.terms : [])
      .filter((t) => t && typeof t === 'object')
      .map((t) => ({ id: String(t.id || uid()), name: String(t.name ?? ''), collapsed: Boolean(t.collapsed) }));
    const list = Array.isArray(data?.courses) ? data.courses : [];
    const courses = list.filter((c) => c && typeof c === 'object').map((c) => ({
      id: String(c.id || uid()),
      termId: c.termId == null ? null : String(c.termId),
      name: String(c.name ?? ''),
      credits: c.credits ?? 0.5,
      target: c.target ?? 85,
      scale: Array.isArray(c.scale) && c.scale.length ? normalizeScale(c.scale) : null,
      categories: (Array.isArray(c.categories) ? c.categories : []).map((cat) => ({
        id: String(cat?.id || uid()),
        name: String(cat?.name ?? ''),
        weight: cat?.weight ?? '',
        equal: Boolean(cat?.equal),
        best: cat?.best ?? '',
        items: (Array.isArray(cat?.items) ? cat.items : []).map((it) => ({
          id: String(it?.id || uid()),
          name: String(it?.name ?? ''),
          earned: it?.earned ?? '',
          possible: it?.possible ?? '',
        })),
      })),
    }));

    // Courses saved before terms existed (or pointing at a missing term) are gathered into one term.
    const termIds = new Set(terms.map((t) => t.id));
    let fallback = null;
    for (const c of courses) {
      if (termIds.has(c.termId)) continue;
      if (!fallback) {
        fallback = newTerm(terms.length ? 'Other courses' : 'Term 1');
        terms.push(fallback);
      }
      c.termId = fallback.id;
    }

    // Before the default scale could be customized, every course stored its own copy of it.
    // Courses whose copy matches the default now simply follow the default.
    if (!data?.settings) {
      for (const c of courses) if (c.scale && sameScale(c.scale, settings.scale)) c.scale = null;
    }

    // What's open: the saved selection, the course open in older versions, or the first course/term.
    const saved = data?.selection;
    let selection = null;
    if (saved?.type === 'course' && courses.some((c) => c.id === saved.id)) selection = { type: 'course', id: saved.id };
    else if (saved?.type === 'term' && terms.some((t) => t.id === saved.id)) selection = { type: 'term', id: saved.id };
    else if (saved?.type === 'settings') selection = { type: 'settings' };
    else if (courses.some((c) => c.id === data?.activeId)) selection = { type: 'course', id: data.activeId };
    else if (courses[0]) selection = { type: 'course', id: courses[0].id };
    else if (terms[0]) selection = { type: 'term', id: terms[0].id };
    return { terms, courses, selection, settings };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch { /* storage unavailable or corrupt: start fresh */ }
    return { terms: [], courses: [], selection: null, settings: { scale: defaultScale() } };
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }

  let state = load();
  // Persist right away so data upgraded from an older format (e.g. the auto-created first term) stays stable.
  if (state.terms.length) save();
  let scaleOpen = false;

  const activeCourse = () => (state.selection?.type === 'course' && state.courses.find((c) => c.id === state.selection.id)) || null;
  const activeTerm = () => (state.selection?.type === 'term' && state.terms.find((t) => t.id === state.selection.id)) || null;
  const termOf = (course) => state.terms.find((t) => t.id === course.termId) || null;
  const coursesIn = (term) => state.courses.filter((c) => c.termId === term.id);
  const termName = (term) => term?.name.trim() || 'Untitled term';
  const courseName = (course) => course.name.trim() || 'Untitled course';

  function selectCourse(id) {
    const course = state.courses.find((c) => c.id === id);
    if (!course) return;
    state.selection = { type: 'course', id };
    const term = termOf(course);
    if (term) term.collapsed = false; // keep the open course visible in the sidebar
  }
  const selectTerm = (id) => { state.selection = { type: 'term', id }; };

  const onSettings = () => state.selection?.type === 'settings';
  // The scale a course actually uses: its own, or the app-wide default.
  const scaleOf = (course) => course.scale || state.settings.scale;

  // If the selected course/term no longer exists, fall back to the first term (or nothing).
  function ensureSelection() {
    if (activeCourse() || activeTerm() || onSettings()) return;
    state.selection = state.terms[0] ? { type: 'term', id: state.terms[0].id } : null;
  }

  // ---------- Number fields ----------
  // Allowed values for the number fields outside the grading scale. A value that breaks a rule is
  // highlighted while typing and left out of every calculation (treated as blank) until it's fixed.
  const FIELD_RULES = {
    'item-earned': { label: 'Score', min: 0 },
    'item-possible': { label: '“Out of”', min: 0 },
    'cat-weight': { label: 'Weight', min: 0, max: 100, unit: '%' },
    'course-credits': { label: 'Credits', min: 0 },
    'course-target': { label: 'Target', min: 0, max: 100, unit: '%' },
    'cat-best': { label: '“Count best”', min: 1, whole: true },
  };
  function fieldError(field, value) {
    const rule = FIELD_RULES[field];
    if (!rule || value == null || String(value).trim() === '') return '';
    const n = num(value);
    if (n == null) return `${rule.label} must be a number.`;
    if (rule.whole && !Number.isInteger(n)) return `${rule.label} must be a whole number.`;
    if (n < rule.min) return rule.min === 0 ? `${rule.label} can't be negative.` : `${rule.label} must be at least ${rule.min}.`;
    if (rule.max != null && n > rule.max) return `${rule.label} can't be more than ${rule.max}${rule.unit || ''}.`;
    return '';
  }
  // The value as a number, or null if it's blank or breaks its field's rule.
  const checked = (field, value) => (fieldError(field, value) ? null : num(value));

  // ---------- Calculations ----------
  // How a category is scored:
  //   By points (default): total earned ÷ total possible, so each assignment counts in proportion
  //     to its "Out of". A score with no "Out of" (or 0) is extra credit: it adds to earned points
  //     only, and is never dropped.
  //   Equally (cat.equal): the plain average of each assignment's percentage. Scores without an
  //     "Out of" can't count here.
  //   Best N (cat.best): only the N highest percentages count; the rest are dropped.
  //
  // Besides the current average (graded work only), each category gives valueAt(x): its final
  // score if every assignment not graded yet scores x (0.5 = 50%). A category with nothing to
  // count yet is entirely remaining work, so its final score is just x.
  function categoryStats(cat) {
    const equal = Boolean(cat.equal);
    const graded = [];  // { id, e, p, r } with r = e / p
    const pending = []; // { p } for assignments with an "Out of" but no score yet
    let bonus = 0;
    let scored = 0;     // assignments with a score, extra credit included
    for (const it of cat.items) {
      const e = checked('item-earned', it.earned);
      const p = checked('item-possible', it.possible);
      const hasMax = p != null && p > 0;
      if (e != null) {
        scored++;
        if (hasMax) graded.push({ id: it.id, e, p, r: e / p });
        else if (!equal) bonus += e;
      } else if (hasMax) {
        pending.push({ p });
      }
    }

    const pool = graded.length + pending.length;  // assignments that can count
    const best = checked('cat-best', cat.best);   // null = all of them
    const keep = best != null ? Math.min(best, pool) : pool;

    const score = (list) => {
      if (equal) return list.length ? list.reduce((sum, x) => sum + x.r, 0) / list.length : null;
      const possible = list.reduce((sum, x) => sum + x.p, 0);
      return possible > 0 ? (list.reduce((sum, x) => sum + x.e, 0) + bonus) / possible : null;
    };
    const top = (list, n) => [...list].sort((a, b) => b.r - a.r).slice(0, n);

    // Now: graded work only. Once more than `keep` are graded, the lowest ones are dropped.
    const kept = top(graded, keep);
    const keptIds = new Set(kept.map((x) => x.id));
    const dropped = new Set(graded.filter((x) => !keptIds.has(x.id)).map((x) => x.id));

    return {
      equal, best, keep, pool, dropped,
      graded: equal ? graded.length : scored,
      count: equal ? pool : cat.items.length,
      pct: score(kept),
      valueAt: (x) => (pool
        ? score(top(graded.concat(pending.map((q) => ({ e: x * q.p, p: q.p, r: x }))), keep))
        : x),
    };
  }

  // Smallest x with f(x) ≥ t, for an f that never goes down as x goes up: 0 if t is already
  // reached at x = 0, Infinity if even x = 16 (1600%) falls short.
  function solveFor(f, t) {
    if (f(0) >= t) return 0;
    let hi = 1;
    while (f(hi) < t && hi < 16) hi *= 2;
    if (f(hi) < t) return Infinity;
    let lo = 0;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) >= t) hi = mid; else lo = mid;
    }
    return hi;
  }

  // A course's grade now and where it could end up. finalAt(x) is the final grade if every
  // assignment not graded yet scores x; "What do I need?" finds the x that reaches the target.
  function courseStats(course) {
    const cats = course.categories.map((cat) => ({
      id: cat.id,
      w: checked('cat-weight', cat.weight) ?? 0,
      ...categoryStats(cat),
    }));

    const totalW = cats.reduce((sum, c) => sum + c.w, 0);
    let gradedW = 0, gradedSum = 0;
    for (const c of cats) {
      if (c.pct != null && c.w > 0) { gradedW += c.w; gradedSum += c.w * c.pct; }
    }

    const target = checked('course-target', course.target);
    const has = totalW > 0;
    const finalAt = (x) => cats.reduce((sum, c) => sum + c.w * c.valueAt(x), 0) / totalW;
    const min = has ? finalAt(0) : null;
    const max = has ? finalAt(1) : null;
    // The most the remaining work can still move the grade.
    const remainingShare = has ? Math.max(0, max - min) : 0;
    return {
      cats,
      totalW,
      current: gradedW > 0 ? gradedSum / gradedW : null,
      min,
      max,
      gradedShare: has ? 1 - remainingShare : 0,
      remainingShare,
      needed: has && remainingShare > 1e-9 && target != null ? solveFor(finalAt, target / 100) : null,
      target,
    };
  }

  // A scale's usable rows as numbers, highest starting percentage first.
  const parseScale = (scale) => scale
    .map((s) => ({ letter: s.letter.trim(), min: num(s.min), points: num(s.points) }))
    .filter((s) => s.letter && s.min != null)
    .sort((a, b) => b.min - a.min);

  // Checks a grading scale as listed, top letter first. Returns { ok, errors: [{ row, field, msg }] },
  // where field is 'letter' | 'min' | 'points' (or null for the scale as a whole).
  // Rules: every letter is named once; starting percentages are 0–100 and go strictly down the
  // list, with the last letter starting at 0%; grade points are all given or all blank, never
  // negative, and never go up further down the list (equal is fine, e.g. A+ and A both 4.0).
  function validateScale(rows) {
    const errors = [];
    const add = (row, field, msg) => errors.push({ row, field, msg });
    const has = (row, field) => errors.some((e) => e.row === row && e.field === field);
    const blank = (v) => v == null || String(v).trim() === '';
    const name = (i) => rows[i].letter.trim() || `Row ${i + 1}`;
    if (!rows.length) add(null, null, 'Add at least one letter.');

    const anyPoints = rows.some((r) => !blank(r.points));
    const seen = new Set();
    let above = null;      // { i, min } of the nearest row above with a usable percentage
    let abovePts = null;   // { i, pts } likewise for grade points
    rows.forEach((r, i) => {
      const letter = r.letter.trim();
      if (!letter) add(i, 'letter', `Row ${i + 1}: enter a letter.`);
      else if (seen.has(letter.toLowerCase())) add(i, 'letter', `“${letter}” is listed more than once.`);
      seen.add(letter.toLowerCase());

      const min = num(r.min);
      if (blank(r.min)) add(i, 'min', `${name(i)}: enter the percentage it starts at.`);
      else if (min == null) add(i, 'min', `${name(i)}: the starting percentage must be a number.`);
      else if (min < 0 || min > 100) add(i, 'min', `${name(i)}: the starting percentage must be between 0 and 100.`);
      else if (above && min >= above.min) add(i, 'min', `${name(i)} must start below ${name(above.i)} (${fmtNum(above.min)}%).`);
      else above = { i, min };

      const pts = num(r.points);
      if (blank(r.points)) {
        if (anyPoints) add(i, 'points', `${name(i)}: enter its grade points (or leave grade points blank for every letter).`);
      } else if (pts == null) add(i, 'points', `${name(i)}: grade points must be a number.`);
      else if (pts < 0) add(i, 'points', `${name(i)}: grade points can't be negative.`);
      else if (abovePts && pts > abovePts.pts) add(i, 'points', `${name(i)} can't be worth more grade points than ${name(abovePts.i)} (${fmtGpa(abovePts.pts)}).`);
      else abovePts = { i, pts };
    });

    const last = rows.length - 1;
    if (last >= 0 && !has(last, 'min') && num(rows[last].min) !== 0) {
      add(last, 'min', `${name(last)} is the lowest letter, so it must start at 0%. Otherwise some marks wouldn't get a letter.`);
    }
    return { ok: errors.length === 0, errors };
  }

  // Returns the matching scale row { letter, min, points }, or null.
  function gradeFor(course, frac) {
    if (frac == null) return null;
    const scale = parseScale(scaleOf(course));
    const pct = frac * 100 + 1e-9;
    return scale.find((s) => pct >= s.min) ?? scale.at(-1) ?? null;
  }

  const fmtGpa = (p) => (Math.abs(p * 10 - Math.round(p * 10)) < 1e-9 ? p.toFixed(1) : fmtNum(p, 2));
  const gpaText = (g) => (g?.points != null ? `${fmtGpa(g.points)} GPA` : '');
  // e.g. "A- · 3.7 GPA"
  const gradeLabel = (g) => (g ? [g.letter, gpaText(g)].filter(Boolean).join(' · ') : '');

  // Credit-weighted GPA and percentage across the given courses that have grades and > 0 credits.
  function gpaStats(courses) {
    let counted = 0, credits = 0, pctSum = 0, gpaCredits = 0, gpaSum = 0;
    for (const c of courses) {
      const cr = checked('course-credits', c.credits);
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

  // e.g. "2 of 3 courses · 1.5 credits"
  function coverageText(st, total) {
    const courses = st.counted === total ? `${total} course${total === 1 ? '' : 's'}` : `${st.counted} of ${total} courses`;
    return `${courses} · ${fmtNum(st.credits)} credit${st.credits === 1 ? '' : 's'}`;
  }
  // e.g. "82.1% · 3.45 GPA"
  const statsLine = (st) => [fmtPct(st.pct, 1), st.gpa != null ? `${st.gpa.toFixed(2)} GPA` : ''].filter(Boolean).join(' · ');

  function neededMessage(s, course) {
    if (s.totalW <= 0) return { tone: '', html: 'Add categories with weights to see what you need.' };
    if (s.target == null) {
      return fieldError('course-target', course.target)
        ? { tone: 'bad', html: 'Enter a target between <strong>0</strong> and <strong>100%</strong>.' }
        : { tone: '', html: 'Enter a target grade.' };
    }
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
        html: `You'd need ${Number.isFinite(s.needed) ? `<strong>${fmtPct(s.needed, 1)}</strong>` : 'far more than <strong>100%</strong>'} on ${rest} — not reachable without extra credit. Best possible: ${withGrade(s.max)}.`,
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
    ensureSelection();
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
    if (!state.terms.length) {
      list.innerHTML = '<p class="sidebar-empty">No terms yet.</p>';
      return;
    }
    const isOpen = (type, id) => state.selection?.type === type && state.selection.id === id;
    const current = (type, id) => (isOpen(type, id) ? ' is-active" aria-current="page' : '');
    list.innerHTML = state.terms.map((t) => `
      <div class="term${t.collapsed ? ' is-collapsed' : ''}" data-term="${esc(t.id)}">
        <div class="term-head">
          <button type="button" class="term-toggle" data-action="toggle-term" aria-expanded="${!t.collapsed}" title="${t.collapsed ? 'Show courses' : 'Hide courses'}" aria-label="${t.collapsed ? 'Show courses' : 'Hide courses'}">${ICON_CHEVRON}</button>
          <button type="button" class="term-link${current('term', t.id)}" data-action="select-term" data-id="${esc(t.id)}">
            <span class="term-link-name" data-out="term-name"></span>
            <span class="term-link-stats" data-out="term-stats"></span>
          </button>
        </div>
        <div class="term-courses"${t.collapsed ? ' hidden' : ''}>
          ${coursesIn(t).map((c) => `
            <button type="button" class="course-link${current('course', c.id)}" data-action="select-course" data-id="${esc(c.id)}">
              <span class="course-link-name" data-out="course-name"></span>
              <span class="course-link-grade" data-out="course-grade"></span>
            </button>`).join('')}
          <button type="button" class="add-course-link" data-action="add-course">+ Add course</button>
        </div>
      </div>`).join('');
  }

  function renderMain() {
    const course = activeCourse();
    const term = activeTerm();
    // An unsaved scale draft only lives on the page it was made on.
    const pageScaleKey = onSettings() ? 'default' : course?.scale ? `course:${course.id}` : null;
    if (scaleDraft && scaleDraft.key !== pageScaleKey) scaleDraft = null;
    $('#main').innerHTML = course ? courseView(course)
      : term ? termView(term)
      : onSettings() ? settingsView()
      : emptyView();
    const settingsBtn = $('#settings-btn');
    settingsBtn.classList.toggle('is-active', onSettings());
    if (onSettings()) settingsBtn.setAttribute('aria-current', 'page');
    else settingsBtn.removeAttribute('aria-current');
  }

  function settingsView() {
    const total = state.courses.length;
    const following = state.courses.filter((c) => !c.scale).length;
    return `
      <section class="course-head"><h1 class="page-title">Settings</h1></section>
      <section class="card settings-section" aria-label="Default grading scale">
        <h2>Default grading scale</h2>
        <p class="hint">Turns a course's percentage into a letter grade and grade points. Every course uses this scale unless you give it its own under <b>Grading scale</b> at the bottom of the course page. Changes here apply right away.</p>
        ${total ? `<p class="settings-usage">Used by ${following} of ${total} course${total === 1 ? '' : 's'}.</p>` : ''}
        ${scaleEditor(editorRows('default'), 'default')}
      </section>`;
  }

  // Editable scale table. `owner` is 'default' (the app-wide scale) or 'course' (the open course's own).
  function scaleEditor(scale, owner) {
    return `
      <div class="scale-editor" data-scale-owner="${owner}">
        <div class="scale-errors" data-out="scale-errors" aria-live="polite" hidden></div>
        <div class="scale-grid">
          <div class="scale-row scale-head" aria-hidden="true"><span>Letter</span><span>From (%)</span><span>Grade points</span><span></span></div>
          ${scale.map((s, i) => `
            <div class="scale-row" data-scale="${i}">
              <input data-field="scale-letter" value="${esc(s.letter)}" placeholder="A" maxlength="6" aria-label="Letter grade" autocomplete="off">
              <input type="number" data-field="scale-min" value="${esc(s.min)}" min="0" max="100" step="any" placeholder="0–100" inputmode="decimal" aria-label="Minimum percent">
              <input type="number" data-field="scale-points" value="${esc(s.points)}" min="0" step="any" placeholder="—" inputmode="decimal" aria-label="Grade point value">
              <button type="button" class="icon-btn" data-action="delete-scale" aria-label="Remove letter" title="Remove">${ICON_X}</button>
            </div>`).join('')}
        </div>
        <div class="scale-actions">
          <button type="button" class="btn small" data-action="add-scale">+ Add letter</button>
          ${owner === 'default'
            ? '<button type="button" class="btn small ghost" data-action="reset-scale">Reset to built-in scale</button>'
            : '<button type="button" class="btn small ghost" data-action="reset-scale">Copy my default scale</button>'}
        </div>
      </div>`;
  }

  // Read-only view of a scale, sorted from the top letter down.
  function scaleTable(scale) {
    return `
      <div class="scale-grid scale-readonly">
        <div class="scale-row scale-head" aria-hidden="true"><span>Letter</span><span>From (%)</span><span>Grade points</span><span></span></div>
        ${parseScale(scale).map((s) => `
          <div class="scale-row"><span>${esc(s.letter)}</span><span>${fmtNum(s.min)}%</span><span>${s.points != null ? fmtGpa(s.points) : '—'}</span><span></span></div>`).join('')}
      </div>`;
  }

  function emptyView() {
    return `
      <section class="empty">
        <span class="logo" aria-hidden="true">A+</span>
        <h1>Track your grades, term by term</h1>
        <p>Add a term (like Fall 2026) and its courses, set up each course's grade breakdown (like Homework 20%, Midterm 30%, Final 50%), then enter your scores to see your grades, GPA and what you need on the rest.</p>
        <div class="empty-actions">
          <button type="button" class="btn primary" data-action="add-term">Add a term</button>
          <button type="button" class="btn" data-action="load-example">Try an example</button>
        </div>
      </section>`;
  }

  // Overview of one term: its GPA, average and a table of its courses.
  function termView(term) {
    const courses = coursesIn(term);
    const st = gpaStats(courses);
    const idx = state.terms.indexOf(term);
    const totalCredits = courses.reduce((sum, c) => sum + (checked('course-credits', c.credits) ?? 0), 0);
    const credits = (n) => `${fmtNum(n)} credit${n === 1 ? '' : 's'}`;
    const rows = courses.map((c) => {
      const s = courseStats(c);
      const g = gradeFor(c, s.current);
      const cr = checked('course-credits', c.credits) ?? 0;
      const summary = s.current == null ? 'No grades yet' : [fmtPct(s.current, 1), gradeLabel(g)].filter(Boolean).join(' · ');
      return `
        <button type="button" class="term-row" data-action="select-course" data-id="${esc(c.id)}">
          <span class="term-row-name">${esc(courseName(c))}</span>
          <span class="term-row-cell">${fmtNum(cr)}</span>
          <span class="term-row-cell">${fmtPct(s.current, 1)}</span>
          <span class="term-row-cell">${esc(g?.letter || '—')}</span>
          <span class="term-row-cell">${g?.points != null ? fmtGpa(g.points) : '—'}</span>
          <span class="term-row-sub">${esc(summary)} · ${credits(cr)}</span>
        </button>`;
    }).join('');

    return `
      <section class="course-head">
        <input class="course-title" data-field="term-name" value="${esc(term.name)}" placeholder="Term name (e.g. Fall 2026)" aria-label="Term name" autocomplete="off">
        <div class="page-actions">
          <button type="button" class="btn ghost small" data-action="move-term" data-dir="-1"${idx === 0 ? ' disabled' : ''}>Move up</button>
          <button type="button" class="btn ghost small" data-action="move-term" data-dir="1"${idx === state.terms.length - 1 ? ' disabled' : ''}>Move down</button>
          <button type="button" class="btn ghost danger small" data-action="delete-term">Delete term</button>
        </div>
      </section>

      <section class="summary" aria-label="Term summary">
        <div class="card">
          <div class="eyebrow">Term GPA</div>
          <div class="big">${st.gpa == null ? '—' : st.gpa.toFixed(2)}</div>
          <p class="grade-note">${st.counted ? `Based on ${coverageText(st, courses.length)}` : 'Enter grades in a course to see the term GPA.'}</p>
        </div>
        <div class="card">
          <div class="eyebrow">Term average</div>
          <div class="big">${fmtPct(st.pct, 1)}</div>
          <p class="grade-note">${st.counted ? 'Weighted by credits' : ''}</p>
        </div>
        <div class="card">
          <div class="eyebrow">Courses</div>
          <div class="big">${courses.length}</div>
          <p class="grade-note">${credits(totalCredits)} in total</p>
        </div>
      </section>

      <section aria-label="Courses in this term">
        <div class="section-head spaced"><h2>Courses</h2></div>
        ${courses.length
          ? `<div class="card term-table">
              <div class="term-row term-row-head" aria-hidden="true"><span>Course</span><span>Credits</span><span>Grade</span><span>Letter</span><span>GPA</span></div>
              ${rows}
            </div>`
          : '<div class="empty-cats">No courses in this term yet.</div>'}
        <button type="button" class="btn add-cat" data-action="add-course" data-term="${esc(term.id)}">+ Add course</button>
      </section>`;
  }

  function courseView(course) {
    const term = termOf(course);
    return `
      ${term ? `<button type="button" class="crumb" data-action="select-term" data-id="${esc(term.id)}">‹ ${esc(termName(term))}</button>` : ''}
      <section class="course-head">
        <input class="course-title" data-field="course-name" value="${esc(course.name)}" placeholder="Course name" aria-label="Course name" autocomplete="off">
        <div class="page-actions">
          <label class="weight-field" title="Move this course to another term">
            Term
            <select data-field="course-term" aria-label="Term">
              ${state.terms.map((t) => `<option value="${esc(t.id)}"${t.id === course.termId ? ' selected' : ''}>${esc(termName(t))}</option>`).join('')}
            </select>
          </label>
          <label class="weight-field" title="Weights this course in your term and overall GPA. Set to 0 to leave it out.">
            Credits
            <input type="number" data-field="course-credits" value="${esc(course.credits)}" min="0" step="any" placeholder="0" inputmode="decimal" aria-label="Course credits">
          </label>
          <button type="button" class="btn ghost danger small" data-action="delete-course">Delete course</button>
        </div>
      </section>

      <section class="summary" aria-label="Course summary">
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
            <div class="range-locked" data-out="locked"></div>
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
            <span><i class="lg-locked"></i>Locked in</span>
            <span><i class="lg-band"></i>Possible final</span>
          </div>
        </div>

        <div class="card target-card">
          <div class="eyebrow">What do I need?</div>
          <label class="target-input">
            Target
            <input type="number" data-field="course-target" value="${esc(course.target)}" min="0" max="100" step="any" inputmode="decimal" aria-label="Target grade percent">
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
          <label class="equal-toggle scale-mode">
            <input type="checkbox" data-field="course-custom-scale"${course.scale ? ' checked' : ''}>
            Use a custom scale for this course
          </label>
          ${course.scale
            ? scaleEditor(editorRows('course'), 'course')
            : `<p class="hint">This course uses your default grading scale.</p>
              ${scaleTable(state.settings.scale)}
              <div class="scale-actions">
                <button type="button" class="btn small" data-action="open-settings">Edit default scale</button>
              </div>`}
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
            <input type="number" data-field="cat-weight" value="${esc(cat.weight)}" min="0" max="100" step="any" placeholder="0" inputmode="decimal" aria-label="Category weight percent">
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
          <label class="equal-toggle" title="On: every assignment counts the same, whatever it's out of. Off: assignments count by their points.">
            <input type="checkbox" data-field="cat-equal"${cat.equal ? ' checked' : ''}>
            Count each assignment equally
          </label>
          <label class="best-field" title="Only your best scores count, e.g. best 12 of 14. The lowest are dropped. Leave blank to count every assignment.">
            Count best
            <input type="number" data-field="cat-best" value="${esc(cat.best)}" min="1" step="1" placeholder="all" inputmode="numeric" aria-label="How many of the best assignments count">
            of <span data-out="cat-pool">${cat.items.length}</span>
          </label>
          <span class="cat-info" data-out="cat-info"></span>
        </footer>
      </article>`;
  }

  function renderItem(it) {
    return `
      <div class="item-row" data-item="${esc(it.id)}">
        <input data-field="item-name" value="${esc(it.name)}" placeholder="Assignment name" aria-label="Assignment name" autocomplete="off">
        <input type="number" data-field="item-earned" value="${esc(it.earned)}" placeholder="Score" min="0" step="any" inputmode="decimal" aria-label="Score earned">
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
    const ov = gpaStats(state.courses);
    $('[data-out="overall-gpa"]', el).textContent = ov.gpa == null ? '—' : ov.gpa.toFixed(2);
    $('[data-out="overall-pct"]', el).textContent = fmtPct(ov.pct, 1);
    $('[data-out="overall-note"]', el).textContent = ov.counted
      ? `All terms · ${coverageText(ov, total)}`
      : 'Enter grades in a course to see your overall GPA.';
  }

  // Update every computed value in place.
  function refresh() {
    refreshOverall();
    refreshScaleEditors();
    refreshFieldChecks();
    updateFieldMsg();
    for (const el of $$('#course-list .term')) {
      const t = state.terms.find((x) => x.id === el.dataset.term);
      if (!t) continue;
      const courses = coursesIn(t);
      const st = gpaStats(courses);
      $('[data-out="term-name"]', el).textContent = termName(t);
      $('[data-out="term-stats"]', el).textContent = !courses.length ? 'No courses yet' : st.counted ? statsLine(st) : 'No grades yet';
    }
    for (const link of $$('.course-link')) {
      const c = state.courses.find((x) => x.id === link.dataset.id);
      if (!c) continue;
      const s = courseStats(c);
      $('[data-out="course-name"]', link).textContent = courseName(c);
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

    // Range bar: what's locked in (0% on the rest), then what's still possible (up to 100% on the rest).
    const band = out('band');
    const locked = out('locked');
    band.hidden = locked.hidden = s.min == null;
    if (s.min != null) {
      const l = clamp(s.min * 100, 0, 100);
      const r = clamp(s.max * 100, 0, 100);
      locked.style.width = `${l}%`;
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
      set('cat-pool', String(c.pool), el);
      let info;
      if (!c.count) {
        info = 'No assignments yet — counts as remaining work.';
      } else {
        info = `${c.graded} of ${c.count} graded`;
        if (c.best != null) {
          info += ` · best ${c.best} count`;
          if (c.dropped.size) info += ` (${c.dropped.size} lowest dropped)`;
        }
        if (c.equal && c.keep && c.w > 0) info += ` · ${fmtNum(c.w / c.keep)}% of the grade each`;
        if (c.pct != null && c.w > 0) info += ` · ${fmtNum(c.w * c.pct)} of ${fmtNum(c.w)} pts so far`;
      }
      set('cat-info', info, el);
    }

    // Items
    for (const cat of course.categories) {
      const cs = s.cats.find((c) => c.id === cat.id);
      for (const it of cat.items) {
        const row = $(sel('data-item', it.id), main);
        if (!row) continue;
        const e = checked('item-earned', it.earned);
        const p = checked('item-possible', it.possible);
        let text = '—';
        let tone = '';
        let title = '';
        if (e != null) {
          if (p != null && p > 0) {
            text = fmtPct(e / p, 1);
            if (cs?.dropped.has(it.id)) {
              tone = 'dropped';
              title = `Dropped: only the best ${cs.best} count in this category`;
            }
          } else if (cat.equal) {
            tone = 'ignored';
            title = 'Not counted: when assignments count equally, each one needs an "Out of" value';
          } else {
            text = `+${fmtNum(e)}`;
            tone = 'bonus';
            title = 'Extra credit: added to earned points without adding to possible points';
          }
        }
        const el = set('item-pct', text, row);
        el.dataset.tone = tone;
        el.title = title;
        row.classList.toggle('is-pending', e == null);
      }
    }

    // Scale preview
    set('scale-preview', [
      ...(validateScale(scaleOf(course)).ok ? [] : ['⚠ Needs fixing']),
      course.scale ? 'Custom' : 'Default',
      ...parseScale(scaleOf(course)).map((x) => `${x.letter} ≥ ${fmtNum(x.min)}%${x.points != null ? ` (${fmtGpa(x.points)})` : ''}`),
    ].join(' · '));
  }

  // ---------- Showing validation problems ----------
  // Marks a field as invalid (red) or questionable (amber) and remembers the message for the
  // floating note under the focused field.
  function setFieldState(el, error, warning = '') {
    const msg = error || warning;
    el.classList.toggle('is-invalid', Boolean(error));
    el.classList.toggle('is-warning', !error && Boolean(warning));
    if (error) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
    el.dataset.msg = msg;
    el.title = msg;
  }

  function refreshFieldChecks() {
    for (const el of $$('#main input[data-field]')) {
      const field = el.dataset.field;
      const rule = FIELD_RULES[field];
      if (!rule) continue;
      const error = el.validity?.badInput ? `${rule.label} must be a number.` : fieldError(field, el.value);
      let warning = '';
      if (!error && field === 'item-earned') {
        const e = num(el.value);
        const p = checked('item-possible', el.closest('[data-item]')?.querySelector('[data-field="item-possible"]')?.value);
        if (e != null && p != null && p > 0 && e > p) warning = 'Higher than “Out of”. Fine for bonus marks; otherwise check for a typo.';
      }
      setFieldState(el, error, warning);
    }
  }

  function refreshScaleEditors() {
    for (const editor of $$('#main .scale-editor')) {
      const owner = editor.dataset.scaleOwner;
      const { ok, errors } = validateScale(editorRows(owner) || []);
      for (const input of $$('[data-scale] input', editor)) setFieldState(input, '');
      for (const err of errors) {
        if (err.row == null) continue;
        const input = $(`[data-scale="${err.row}"] [data-field="scale-${err.field}"]`, editor);
        if (input && !input.dataset.msg) setFieldState(input, err.msg); // first problem per field
      }
      const box = $('[data-out="scale-errors"]', editor);
      box.hidden = ok;
      if (!ok) {
        const lead = hasDraft(owner)
          ? '<strong>Not saved yet.</strong> Fix the problems below and your changes save automatically. Until then, grades use the scale as it was before.'
          : '<strong>This scale has problems.</strong> Fix them so letter grades and GPA come out right.';
        box.innerHTML = `<p>${lead}</p><ul>${errors.map((e) => `<li>${esc(e.msg)}</li>`).join('')}</ul>`;
      }
    }
  }

  // One floating note, shown under whichever field has focus and has a problem.
  const fieldMsg = document.createElement('div');
  fieldMsg.className = 'field-msg';
  fieldMsg.setAttribute('aria-live', 'polite');
  fieldMsg.hidden = true;
  document.body.appendChild(fieldMsg);

  function updateFieldMsg() {
    const el = document.activeElement;
    const msg = el?.closest?.('#main') ? el.dataset?.msg : '';
    if (!msg) { fieldMsg.hidden = true; return; }
    fieldMsg.textContent = msg;
    fieldMsg.dataset.tone = el.classList.contains('is-invalid') ? 'error' : 'warning';
    fieldMsg.hidden = false;
    const r = el.getBoundingClientRect();
    const maxLeft = document.documentElement.clientWidth - fieldMsg.offsetWidth - 8;
    fieldMsg.style.left = `${Math.max(8, Math.min(r.left, maxLeft)) + window.scrollX}px`;
    fieldMsg.style.top = `${r.bottom + window.scrollY + 6}px`;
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

  // ---------- Grading scales ----------
  // A scale editor belongs to the app-wide default ('default') or the open course's own ('course').
  // Edits go into a draft that's saved only while it passes validateScale(), so grades never use a
  // broken scale. An unfinished draft is dropped when you leave the page.
  let scaleDraft = null; // { key, rows }
  const scaleOwner = (el) => el.closest('[data-scale-owner]')?.dataset.scaleOwner || null;
  const draftKey = (owner) => (owner === 'default' ? 'default' : `course:${activeCourse()?.id}`);
  const savedScale = (owner) => (owner === 'default' ? state.settings.scale : activeCourse()?.scale || null);
  const hasDraft = (owner) => scaleDraft?.key === draftKey(owner);

  // The rows an editor shows: the unsaved draft if there is one, else the saved scale.
  const editorRows = (owner) => (hasDraft(owner) ? scaleDraft.rows : savedScale(owner));

  // The draft to edit, started from the saved scale if needed.
  function draftRows(owner) {
    if (!hasDraft(owner)) {
      const saved = savedScale(owner);
      if (!saved) return null;
      scaleDraft = { key: draftKey(owner), rows: cloneScale(saved) };
    }
    return scaleDraft.rows;
  }

  // Save the draft if it's valid.
  function applyDraft(owner) {
    if (!hasDraft(owner) || !validateScale(scaleDraft.rows).ok) return;
    const rows = cloneScale(scaleDraft.rows);
    if (owner === 'default') state.settings.scale = rows;
    else if (activeCourse()) activeCourse().scale = rows;
    scaleDraft = null;
    save();
  }

  // Give a course its own scale (starting from a copy of the default), or put it back on the default.
  async function setCustomScale(course, custom) {
    if (custom) {
      course.scale = cloneScale(state.settings.scale);
      scaleDraft = null;
    } else if (course.scale) {
      const changed = hasDraft('course') || !sameScale(course.scale, state.settings.scale);
      if (changed && !(await confirmDialog(`Switch “${courseName(course)}” back to your default grading scale? Its custom scale will be removed.`, 'Use default scale'))) {
        renderMain(); // put the checkbox back
        refresh();
        return;
      }
      course.scale = null;
      scaleDraft = null;
    }
    scaleOpen = true;
    commit();
  }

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
      if (!data.courses.length && !data.terms.length) throw new Error('no terms or courses found in that file.');
      // Add to what's here; give anything whose id is already taken a new one.
      const termIds = new Set(state.terms.map((t) => t.id));
      const courseIds = new Set(state.courses.map((c) => c.id));
      const renamed = new Map();
      for (const t of data.terms) {
        if (termIds.has(t.id)) { const id = uid(); renamed.set(t.id, id); t.id = id; }
        state.terms.push(t);
      }
      // Imported courses that followed the file's default scale keep that scale if it differs from yours.
      const sameDefault = sameScale(data.settings.scale, state.settings.scale);
      for (const c of data.courses) {
        if (!c.scale && !sameDefault) c.scale = cloneScale(data.settings.scale);
        if (renamed.has(c.termId)) c.termId = renamed.get(c.termId);
        if (courseIds.has(c.id)) c.id = uid();
        state.courses.push(c);
      }
      if (data.courses[0]) selectCourse(data.courses[0].id);
      else selectTerm(data.terms[0].id);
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

    const termEl = btn.closest('[data-term]');
    const clickedTerm = termEl ? state.terms.find((t) => t.id === termEl.dataset.term) : null;

    switch (btn.dataset.action) {
      case 'add-term': {
        const t = newTerm(`Term ${state.terms.length + 1}`);
        state.terms.push(t);
        selectTerm(t.id);
        commit();
        focusField('[data-field="term-name"]', true);
        break;
      }
      case 'select-term':
        selectTerm(btn.dataset.id);
        commit();
        window.scrollTo({ top: 0 });
        break;
      case 'toggle-term':
        if (!clickedTerm) break;
        clickedTerm.collapsed = !clickedTerm.collapsed;
        save();
        renderSidebar();
        refresh();
        break;
      case 'move-term': {
        const term = activeTerm();
        if (!term) break;
        const i = state.terms.indexOf(term);
        const j = i + Number(btn.dataset.dir);
        if (j < 0 || j >= state.terms.length) break;
        [state.terms[i], state.terms[j]] = [state.terms[j], state.terms[i]];
        commit();
        break;
      }
      case 'delete-term': {
        const term = activeTerm();
        if (!term) break;
        const n = coursesIn(term).length;
        if (n && !(await confirmDialog(`Delete “${termName(term)}” and its ${n} course${n === 1 ? '' : 's'}? To keep a course, open it and move it to another term first.`, 'Delete term'))) break;
        const idx = state.terms.indexOf(term);
        if (idx < 0) break;
        state.terms.splice(idx, 1);
        state.courses = state.courses.filter((c) => c.termId !== term.id);
        const next = state.terms[Math.min(idx, state.terms.length - 1)];
        state.selection = next ? { type: 'term', id: next.id } : null;
        commit();
        break;
      }
      case 'add-course': {
        // Into the term that was clicked, else the one on screen, else the last term (made if needed).
        let term = clickedTerm || activeTerm() || (course && termOf(course)) || state.terms.at(-1);
        if (!term) {
          term = newTerm('Term 1');
          state.terms.push(term);
        }
        const c = newCourse(`Course ${coursesIn(term).length + 1}`, term.id);
        state.courses.push(c);
        selectCourse(c.id);
        commit();
        focusField('[data-field="course-name"]', true);
        break;
      }
      case 'load-example': {
        const t = newTerm('Example term');
        state.terms.push(t);
        const c = exampleCourse(t.id);
        state.courses.push(c);
        selectCourse(c.id);
        commit();
        break;
      }
      case 'select-course':
        selectCourse(btn.dataset.id);
        commit();
        window.scrollTo({ top: 0 });
        break;
      case 'delete-course': {
        if (!course) break;
        const ok = await confirmDialog(`Delete “${courseName(course)}” and all its grades?`, 'Delete course');
        const idx = state.courses.indexOf(course);
        if (!ok || idx < 0) break;
        state.courses.splice(idx, 1);
        state.selection = { type: 'term', id: course.termId };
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
      case 'open-settings':
        state.selection = { type: 'settings' };
        commit();
        window.scrollTo({ top: 0 });
        break;
      case 'add-scale': {
        const owner = scaleOwner(btn);
        const rows = draftRows(owner);
        if (!rows) break;
        rows.push({ letter: '', min: '', points: '' });
        applyDraft(owner); // a blank row isn't valid yet, so this stays an unsaved draft
        commit();
        focusField(`[data-scale-owner="${owner}"] [data-scale="${rows.length - 1}"] [data-field="scale-letter"]`);
        break;
      }
      case 'delete-scale': {
        const owner = scaleOwner(btn);
        const rows = draftRows(owner);
        const row = btn.closest('[data-scale]');
        if (!rows || !row) break;
        rows.splice(Number(row.dataset.scale), 1);
        applyDraft(owner);
        commit();
        break;
      }
      case 'reset-scale': {
        const owner = scaleOwner(btn);
        if (owner === 'default') {
          if ((hasDraft(owner) || !sameScale(state.settings.scale, defaultScale()))
            && !(await confirmDialog('Reset your default grading scale to the built-in one? Your changes to it will be lost.', 'Reset scale'))) break;
          state.settings.scale = defaultScale();
        } else if (course) {
          course.scale = cloneScale(state.settings.scale);
        }
        scaleDraft = null;
        commit();
        break;
      }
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
    if (!field) return;

    if (field === 'term-name') {
      const term = activeTerm();
      if (!term) return;
      term.name = el.value;
      save();
      refresh();
      return;
    }

    // Grading scale rows, in either the default scale (Settings) or a course's own scale.
    if (field.startsWith('scale-')) {
      const owner = scaleOwner(el);
      const key = { 'scale-letter': 'letter', 'scale-min': 'min', 'scale-points': 'points' }[field];
      const row = key && draftRows(owner)?.[Number(el.closest('[data-scale]')?.dataset.scale)];
      if (!row) return;
      row[key] = el.value;
      applyDraft(owner); // saved only once the whole scale is valid
      refresh();
      return;
    }

    const course = activeCourse();
    if (!course) return;

    if (field === 'course-custom-scale') {
      setCustomScale(course, el.checked);
      return;
    }

    if (field === 'course-term') {
      const term = state.terms.find((t) => t.id === el.value);
      if (!term) return;
      course.termId = term.id;
      term.collapsed = false;
      commit(); // the course moves to a different group in the sidebar
      return;
    }

    const catEl = el.closest('[data-cat]');
    const cat = catEl ? course.categories.find((c) => c.id === catEl.dataset.cat) : null;
    const itemEl = el.closest('[data-item]');
    const item = cat && itemEl ? cat.items.find((it) => it.id === itemEl.dataset.item) : null;
    const v = el.value;

    switch (field) {
      case 'course-name': course.name = v; break;
      case 'course-target': course.target = v; break;
      case 'course-credits': course.credits = v; break;
      case 'cat-name': if (cat) cat.name = v; break;
      case 'cat-weight': if (cat) cat.weight = v; break;
      case 'cat-equal': if (cat) cat.equal = el.checked; break;
      case 'cat-best': if (cat) cat.best = v; break;
      case 'item-name': if (item) item.name = v; break;
      case 'item-earned': if (item) item.earned = v; break;
      case 'item-possible': if (item) item.possible = v; break;
      default: return;
    }
    save();
    refresh();
  });

  // Enter in an assignment row moves down a row, or adds a new one at the end.
  main.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const el = e.target;
    if (el.dataset.field === 'course-name' || el.dataset.field === 'term-name') { el.blur(); return; }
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

  // Move the floating problem note along with focus.
  document.addEventListener('focusin', updateFieldMsg);
  document.addEventListener('focusout', () => requestAnimationFrame(updateFieldMsg));
  window.addEventListener('resize', updateFieldMsg);

  // <details> "toggle" doesn't bubble, so listen in the capture phase.
  main.addEventListener('toggle', (e) => {
    if (e.target.matches?.('.scale')) scaleOpen = e.target.open;
  }, true);

  // In the desktop app, grades live in the app's own storage rather than a browser's.
  if (/\bElectron\//.test(navigator.userAgent)) {
    $('.sidebar-note').textContent = 'Saved automatically on this computer.';
  }
  // The macOS desktop app hides its title bar (see desktop/main.js); leave room for the window buttons.
  if (new URLSearchParams(location.search).get('titlebar') === 'hidden') {
    document.documentElement.classList.add('has-window-buttons');
  }

  renderAll();
})();
