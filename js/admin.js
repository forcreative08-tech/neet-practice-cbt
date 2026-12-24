/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — 4-TAB ADMIN DASHBOARD (Part 8 of 8)
 * ============================================================================
 * - 100% RAM-only auth token (zero localStorage, zero sessionStorage, zero cookies)
 * - Zero innerHTML (100% safe DOM rendering + Zero-CDN Science Formula preview)
 * - Zero emojis, zero clipboard permissions, zero external libraries
 * - Tab 1: Permanent Question Bank (Searchable NEET 2027 Combobox + JSON Bulk
 *          Importer + Non-Destructive Visual Editor & Local Diagram Compressor)
 * - Tab 2: Permanent Fixed Chapter Tests (Auto-Split or Custom Ranges)
 * - Tab 3: Topic-Balanced Random Test Scheduler (Anytime/Window/Strict IST,
 *          Deletable without affecting Permanent Bank or Student Results)
 * - Tab 4: Student Results, Individual 2-Stage PDF Scorecards & Safe CSV Export
 * ============================================================================
 */

'use strict';

(function (global) {
  const U = global.PortalUtils;
  const API = global.PortalAPI;
  const SYL = global.NEET_SYLLABUS;

  // --------------------------------------------------------------------------
  // 1. IN-RAM ADMIN STATE (CLEARED ON LOGOUT OR TAB CLOSE)
  // --------------------------------------------------------------------------
  const state = {
    initialized: false,
    adminToken: '',
    activeTab: 'bank',             // 'bank' | 'fixed' | 'random' | 'results'
    activeBankMode: 'json',        // 'json' | 'visual'

    stats: {
      totalBankQuestions: 0,
      subjectTotals: { Physics: 0, Chemistry: 0, Biology: 0 },
      totalFixedSets: 0,
      totalRandomTests: 0,
      totalProfiles: 0,
      totalSubmissions: 0,
      activeSessions: 0,
      expiredPendingSessions: 0
    },

    chapters: [],
    chaptersById: {},
    fixedSets: [],
    tests: [],

    // Searchable NEET 2027 Chapter Combobox Instances
    comboBank: null,
    comboFixed: null,
    comboRandom: null,

    // Tab 1: Permanent Bank Working State
    selectedBankChapterId: '',
    validatedBankQuestions: null,  // Populated after passing "1. Validate & Preview"
    visualBankQuestions: [],       // Loaded chapter questions for non-destructive editing
    pendingDiagramQNum: 0,

    // Tab 2: Fixed Sets Working State
    selectedFixedChapterId: '',

    // Tab 3: Random Scheduler Working State
    selectedRandomChapterId: '',

    // Tab 4: Submissions Working State
    submissions: [],
    filteredSubmissions: []
  };

  // --------------------------------------------------------------------------
  // 2. PHOTO-TO-BANK-JSON PROMPT & SAMPLE PAYLOAD
  // --------------------------------------------------------------------------
  const AI_PHOTO_TO_BANK_JSON_PROMPT = [
    'Convert ALL NEET MCQ questions from the attached book page photo(s) into a single valid JSON object for my Permanent Chapter Question Bank (output ONLY raw JSON, no extra notes):',
    '',
    '{',
    '  "questions": [',
    '    {',
    '      "topic": "Exact sub-topic name inside the chapter (e.g., Prokaryotic Cells, Endomembrane System, C4 Pathway)",',
    '      "text": "Exact question text. Use ^{sup} for superscripts, _{sub} for subscripts, frac(num, den) for fractions, sqrt(expr) for square roots, and Unicode symbols (α β γ Δ θ λ μ π Ω ° ± × ÷ ≤ ≥ → ⇌).",',
    '      "diagram": "",',
    '      "options": {',
    '        "A": "Option A text",',
    '        "B": "Option B text",',
    '        "C": "Option C text",',
    '        "D": "Option D text"',
    '      },',
    '      "correct": "A",',
    '      "explanation": "Brief solution or empty string"',
    '    }',
    '  ]',
    '}',
    '',
    'STRICT RULES:',
    '1. Keep exact question wording, numbers, units, and line breaks (use \\n for Assertion/Reason or Match-List lines).',
    '2. Assign an accurate "topic" label to every question so topic-balanced random tests cover all topics fairly.',
    '3. "correct" MUST be strictly "A", "B", "C", or "D".',
    '4. For simple diagrams (circuits, ray diagrams, graphs, vectors, organic rings), you may place clean self-contained inline "<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 320 180\'>...</svg>" (NO scripts, NO external URLs) inside "diagram". Otherwise leave "diagram": "" and I will attach the cropped photo in the Visual Editor.'
  ].join('\n');

  const SAMPLE_BANK_JSON = {
    questions: [
      {
        topic: 'Electrostatics — Point Charge',
        text: 'Find the electric field intensity at distance r = 2 m from a point charge q = 4 × 10^{-6} C in vacuum. (Take k = 9 × 10^{9} N·m^{2}/C^{2})',
        diagram: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 90"><rect width="320" height="90" fill="#ffffff"/><circle cx="60" cy="45" r="14" fill="#eef4fb" stroke="#0f172a" stroke-width="2"/><text x="60" y="50" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f172a">+q</text><line x1="76" y1="45" x2="250" y2="45" stroke="#0f172a" stroke-width="2" stroke-dasharray="5,4"/><circle cx="255" cy="45" r="5" fill="#dc2626"/><text x="255" y="30" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#dc2626">P</text><text x="165" y="68" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#334155">r = 2 m</text></svg>',
        options: {
          A: '9 × 10^{3} N/C',
          B: '18 × 10^{3} N/C',
          C: 'frac(9, 2) × 10^{3} N/C',
          D: '36 × 10^{3} N/C'
        },
        correct: 'A',
        explanation: 'E = frac(kq, r^{2}) = frac(9 × 10^{9} × 4 × 10^{-6}, 2^{2}) = 9 × 10^{3} N/C.'
      },
      {
        topic: 'Chemical Bonding & Oxidation State',
        text: 'The hybridization of sulfur in H_{2}SO_{4} and the oxidation state of S in SO_{4}^{2-} are respectively:',
        diagram: '',
        options: {
          A: 'sp^{3}, +6',
          B: 'sp^{2}, +4',
          C: 'sp^{3}d, +6',
          D: 'sp^{3}, +4'
        },
        correct: 'A',
        explanation: 'Sulfur forms 4 sigma bonds with 0 lone pairs (sp^{3}) and has +6 oxidation state.'
      }
    ]
  };

  // --------------------------------------------------------------------------
  // 3. AUTHENTICATION & VIEW CONTROL
  // --------------------------------------------------------------------------
  function open() {
    U.switchView('view-admin');
    if (state.adminToken) {
      showAuthenticatedUI();
      loadDashboard(false);
    } else {
      showLoginUI();
    }
  }

  function showLoginUI() {
    U.byId('admin-login-box').classList.remove('hidden');
    U.byId('admin-workspace').classList.add('hidden');
    U.byId('btn-admin-logout').classList.add('hidden');

    const errBox = U.byId('admin-login-error');
    if (errBox) {
      errBox.textContent = '';
      errBox.classList.add('hidden');
    }
    const pwdInput = U.byId('input-admin-password');
    if (pwdInput) {
      pwdInput.value = '';
      pwdInput.focus();
    }
  }

  function showAuthenticatedUI() {
    U.byId('admin-login-box').classList.add('hidden');
    U.byId('admin-workspace').classList.remove('hidden');
    U.byId('btn-admin-logout').classList.remove('hidden');
  }

  function handleAdminError(err, fallbackMsg) {
    if (err && err.code === 'UNAUTHORIZED') {
      state.adminToken = '';
      showLoginUI();
      U.toast('Admin session expired. Please sign in again.', 'warning', 4500);
      return true;
    }
    U.toast((err && err.message) || fallbackMsg || 'Action failed.', 'error', 5000);
    return false;
  }

  async function handleLoginSubmit(ev) {
    ev.preventDefault();
    const errBox = U.byId('admin-login-error');
    const pwdInput = U.byId('input-admin-password');
    const submitBtn = U.byId('btn-admin-login-submit');

    errBox.textContent = '';
    errBox.classList.add('hidden');

    const password = String((pwdInput && pwdInput.value) || '');
    if (!password) {
      errBox.textContent = 'Please enter your admin passphrase.';
      errBox.classList.remove('hidden');
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    U.showLoader('Verifying admin credentials...');

    try {
      const res = await API.adminLogin(password);
      state.adminToken = String(res.adminToken || '');
      if (pwdInput) pwdInput.value = '';
      U.hideLoader();
      showAuthenticatedUI();
      U.toast('Signed in to Administrator Dashboard.', 'success', 2600);
      await loadDashboard(false);
    } catch (err) {
      U.hideLoader();
      errBox.textContent = (err && err.message) || 'Login failed.';
      errBox.classList.remove('hidden');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleLogout() {
    const token = state.adminToken;
    state.adminToken = '';
    state.chapters = [];
    state.chaptersById = {};
    state.fixedSets = [];
    state.tests = [];
    state.visualBankQuestions = [];
    state.validatedBankQuestions = null;
    state.submissions = [];
    state.filteredSubmissions = [];

    showLoginUI();
    U.toast('Logged out securely. RAM session cleared.', 'info', 2600);

    if (token) {
      try {
        await API.adminLogout(token);
      } catch (e) {
        // Silent token invalidation
      }
    }
  }

  function switchAdminTab(tabName) {
    state.activeTab = tabName;

    const tabsWrap = U.byId('admin-nav-tabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('.admin-tab').forEach(function (btn) {
        const isActive = btn.dataset.adminTab === tabName;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }

    U.byId('admin-panel-bank').classList.toggle('hidden', tabName !== 'bank');
    U.byId('admin-panel-fixed').classList.toggle('hidden', tabName !== 'fixed');
    U.byId('admin-panel-random').classList.toggle('hidden', tabName !== 'random');
    U.byId('admin-panel-results').classList.toggle('hidden', tabName !== 'results');

    if (tabName === 'bank') {
      if (state.selectedBankChapterId && state.activeBankMode === 'visual') {
        loadBankQuestionsForVisual(state.selectedBankChapterId);
      }
    } else if (tabName === 'fixed') {
      renderFixedSetsList();
    } else if (tabName === 'random') {
      renderRandomTestsList();
    } else if (tabName === 'results') {
      populateResultsChapterFilter();
      loadSubmissions();
    }
  }

  // --------------------------------------------------------------------------
  // 4. DASHBOARD DATA & KPI STRIP
  // --------------------------------------------------------------------------
  async function loadDashboard(showToastMsg) {
    if (!state.adminToken) return;
    U.showLoader('Loading Administrator Dashboard...');

    try {
      const res = await API.adminGetDashboard(state.adminToken);
      state.stats = res.stats || state.stats;
      state.chapters = Array.isArray(res.chapters) ? res.chapters : [];
      state.fixedSets = Array.isArray(res.fixedSets) ? res.fixedSets : [];
      state.tests = Array.isArray(res.tests) ? res.tests : [];

      const byId = {};
      state.chapters.forEach(function (c) { byId[c.chapterId] = c; });
      state.chaptersById = byId;

      renderAdminStats();
      refreshAllChapterComboboxes();
      updateBankChapterMeta();
      updateFixedChapterMeta();
      updateRandomChapterMeta();
      renderFixedSetsList();
      renderRandomTestsList();
      populateResultsChapterFilter();

      U.hideLoader();
      if (showToastMsg) U.toast('Dashboard synced with Google Sheets.', 'success', 2200);
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Could not load Administrator Dashboard.');
    }
  }

  function renderAdminStats() {
    const s = state.stats || {};
    const st = s.subjectTotals || { Physics: 0, Chemistry: 0, Biology: 0 };

    U.byId('admin-stat-bank-total').textContent = U.formatNumber(s.totalBankQuestions || 0);
    U.byId('admin-stat-bank-subjects').textContent =
      'PHY ' + U.formatNumber(st.Physics || 0) +
      ' | CHE ' + U.formatNumber(st.Chemistry || 0) +
      ' | BIO ' + U.formatNumber(st.Biology || 0);

    U.byId('admin-stat-fixed-sets').textContent = String(s.totalFixedSets || 0);
    U.byId('admin-stat-random-tests').textContent = String(s.totalRandomTests || 0);
    U.byId('admin-stat-submissions').textContent = String(s.totalSubmissions || 0);
    U.byId('admin-stat-profiles').textContent = String(s.totalProfiles || 0) + ' Profile(s)';
    U.byId('admin-stat-active').textContent = String(s.activeSessions || 0);
    U.byId('admin-stat-expired').textContent = String(s.expiredPendingSessions || 0);

    const finBtn = U.byId('btn-admin-finalize-expired');
    if (finBtn) {
      finBtn.disabled = Number(s.expiredPendingSessions || 0) <= 0;
    }
  }

  function refreshAllChapterComboboxes() {
    if (state.comboBank) state.comboBank.refresh();
    if (state.comboFixed) state.comboFixed.refresh();
    if (state.comboRandom) state.comboRandom.refresh();
  }

  async function handleFinalizeExpiredSessions() {
    const ok = await U.openConfirmModal({
      title: 'Finalize Expired Sessions?',
      message: 'This will grade all timed-out unfinished exam sessions using each candidate\'s last server-saved answers, update their chapter mastery and 3-stage revision buckets, and save immutable scorecards.',
      confirmLabel: 'Finalize Now',
      confirmClass: 'btn-primary'
    });
    if (!ok) return;

    U.showLoader('Finalizing expired exam sessions...');
    try {
      const res = await API.adminFinalizeExpiredSessions(state.adminToken);
      U.hideLoader();
      U.toast('Finalized ' + (res.finalizedCount || 0) + ' expired session(s).', 'success', 3800);
      await loadDashboard(false);
      if (state.activeTab === 'results') await loadSubmissions();
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Failed to finalize expired sessions.');
    }
  }

  // --------------------------------------------------------------------------
  // 5. TAB 1: PERMANENT QUESTION BANK (JSON BULK IMPORTER + VISUAL EDITOR)
  // --------------------------------------------------------------------------
  function updateBankChapterMeta() {
    const metaEl = U.byId('admin-bank-chapter-meta');
    const topicsRow = U.byId('admin-bank-topics-row');
    if (!metaEl || !topicsRow) return;

    U.clearNode(topicsRow);

    if (!state.selectedBankChapterId) {
      metaEl.textContent = 'Select any official NEET 2027 chapter above to append questions to its permanent bank or attach diagrams.';
      return;
    }

    const chMeta = state.chaptersById[state.selectedBankChapterId];
    const sylCh = SYL ? SYL.getChapterById(state.selectedBankChapterId) : null;
    const chName = (sylCh && sylCh.name) || (chMeta && chMeta.chapterName) || state.selectedBankChapterId;
    const subj = (sylCh && sylCh.subject) || (chMeta && chMeta.subject) || '';
    const totalQ = chMeta ? Number(chMeta.totalQuestions || 0) : 0;
    const fixedCnt = chMeta ? Number(chMeta.fixedSetsCount || 0) : 0;
    const topics = (chMeta && Array.isArray(chMeta.topics)) ? chMeta.topics : [];

    metaEl.textContent =
      subj + ' • ' + chName +
      ' — Permanent Bank: ' + U.formatNumber(totalQ) + ' Question(s)' +
      ' • Topics: ' + topics.length +
      ' • Fixed Sets: ' + fixedCnt;

    topics.forEach(function (t) {
      topicsRow.appendChild(U.el('span', {
        className: 'section-chip',
        text: t.name + ' (' + t.count + ')'
      }));
    });
  }

  function switchBankEditorMode(mode) {
    state.activeBankMode = mode;
    const isJson = mode === 'json';

    U.byId('admin-bank-json-panel').classList.toggle('hidden', !isJson);
    U.byId('admin-bank-visual-panel').classList.toggle('hidden', isJson);

    U.byId('btn-bank-mode-json').className = 'btn btn-sm ' + (isJson ? 'btn-primary' : 'btn-outline');
    U.byId('btn-bank-mode-visual').className = 'btn btn-sm ' + (!isJson ? 'btn-primary' : 'btn-outline');

    if (!isJson && state.selectedBankChapterId) {
      loadBankQuestionsForVisual(state.selectedBankChapterId);
    }
  }

  function clearJsonValidationState() {
    state.validatedBankQuestions = null;
    U.byId('btn-commit-json').disabled = true;
    const errBox = U.byId('admin-json-errors');
    errBox.textContent = '';
    errBox.classList.add('hidden');
    const preview = U.byId('admin-json-preview');
    U.clearNode(preview);
    preview.classList.add('hidden');
  }

  /**
   * Accepts ALL three JSON shapes cleanly:
   *  1. { "questions": [ { topic, text, options, correct, diagram, explanation }, ... ] }
   *  2. [ { topic, text, ... }, ... ]
   *  3. { "sections": [ { "name": "...", "questions": [ ... ] } ] }
   */
  function parseAndValidateBankJson(rawText) {
    const errors = [];
    const trimmed = String(rawText || '').trim();
    if (!trimmed) {
      return { ok: false, errors: ['Paste a JSON payload or upload a .json file first.'] };
    }

    const unfenced = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(unfenced);
    } catch (e) {
      return { ok: false, errors: ['Invalid JSON syntax: ' + e.message] };
    }

    let rawQuestions = [];
    if (Array.isArray(parsed)) {
      rawQuestions = parsed;
    } else if (parsed && Array.isArray(parsed.questions)) {
      rawQuestions = parsed.questions;
    } else if (parsed && Array.isArray(parsed.sections)) {
      parsed.sections.forEach(function (sec) {
        if (sec && Array.isArray(sec.questions)) {
          sec.questions.forEach(function (q) {
            rawQuestions.push(q);
          });
        }
      });
    } else {
      return {
        ok: false,
        errors: ['JSON must be an array of questions, {"questions": [...]}, or {"sections": [{"questions": [...]}]}.']
      };
    }

    if (rawQuestions.length === 0) {
      return { ok: false, errors: ['No questions found inside the JSON payload.'] };
    }
    if (rawQuestions.length > 500) {
      return { ok: false, errors: ['Maximum 500 questions allowed per import batch (found ' + rawQuestions.length + '). Split into smaller batches.'] };
    }

    const normalized = [];
    const topicSummary = {};

    rawQuestions.forEach(function (q, idx) {
      const tag = 'Question #' + (idx + 1);
      if (!q || typeof q !== 'object') {
        errors.push(tag + ': Invalid question object.');
        return;
      }

      const topic = String(q.topic !== undefined ? q.topic : (q.topicName || 'General')).trim() || 'General';
      const qText = String(q.text !== undefined ? q.text : (q.questionText || '')).trim();
      if (!qText) errors.push(tag + ': Missing question "text".');

      const opts = q.options || {};
      const optA = String(opts.A !== undefined ? opts.A : (q.optionA || '')).trim();
      const optB = String(opts.B !== undefined ? opts.B : (q.optionB || '')).trim();
      const optC = String(opts.C !== undefined ? opts.C : (q.optionC || '')).trim();
      const optD = String(opts.D !== undefined ? opts.D : (q.optionD || '')).trim();
      if (!optA || !optB || !optC || !optD) {
        errors.push(tag + ': All four options (A, B, C, D) must be non-empty.');
      }

      const correct = String(q.correct !== undefined ? q.correct : (q.correctOption || '')).trim().toUpperCase();
      if (['A', 'B', 'C', 'D'].indexOf(correct) === -1) {
        errors.push(tag + ': "correct" must be A, B, C, or D (got "' + correct + '").');
      }

      const diagCheck = U.normalizeAndValidateDiagram(q.diagram !== undefined ? q.diagram : (q.diagramData || ''));
      if (!diagCheck.ok) {
        errors.push(tag + ': ' + diagCheck.error);
      }

      const explanation = String(q.explanation || '').trim();

      topicSummary[topic] = (topicSummary[topic] || 0) + 1;
      normalized.push({
        topic: topic,
        text: qText,
        diagram: diagCheck.ok ? diagCheck.value : '',
        options: { A: optA, B: optB, C: optC, D: optD },
        correct: correct,
        explanation: explanation
      });
    });

    if (errors.length > 0) {
      return { ok: false, errors: errors };
    }

    return { ok: true, questions: normalized, topicSummary: topicSummary };
  }

  function handleValidateBankJson() {
    clearJsonValidationState();

    const raw = U.byId('admin-json-input').value;
    const result = parseAndValidateBankJson(raw);

    if (!result.ok) {
      const errBox = U.byId('admin-json-errors');
      const shown = result.errors.slice(0, 12);
      if (result.errors.length > 12) {
        shown.push('...and ' + (result.errors.length - 12) + ' more error(s).');
      }
      errBox.textContent = shown.join('\n');
      errBox.classList.remove('hidden');
      return;
    }

    state.validatedBankQuestions = result.questions;
    U.byId('btn-commit-json').disabled = false;

    const preview = U.byId('admin-json-preview');
    U.clearNode(preview);

    const topicsText = Object.keys(result.topicSummary)
      .map(function (t) { return t + ' (' + result.topicSummary[t] + ')'; })
      .join(', ');

    preview.appendChild(U.el('div', {
      className: 'json-preview-summary',
      text: 'Validated ' + result.questions.length + ' question(s) • Topics: ' + topicsText + '. Review preview below, then click "2. Append to Permanent Bank".'
    }));

    const list = U.el('div', { className: 'json-preview-list' });
    result.questions.forEach(function (q, idx) {
      const card = U.el('div', { className: 'json-preview-item' });

      card.appendChild(U.el('div', { className: 'sc-q-head' }, [
        U.el('div', { className: 'badge-row' }, [
          U.el('span', { className: 'badge badge-section', text: 'Q' + (idx + 1) }),
          U.el('span', { className: 'badge badge-topic', text: q.topic })
        ]),
        U.el('span', { className: 'badge badge-correct', text: 'Correct: ' + q.correct })
      ]));

      const body = U.el('div', { className: 'sc-q-body' });
      U.renderScienceText(body, q.text);
      card.appendChild(body);

      if (q.diagram) {
        card.appendChild(U.el('img', {
          className: 'visual-q-diagram-thumb',
          src: q.diagram,
          alt: 'Preview diagram'
        }));
      }

      const optsGrid = U.el('div', { className: 'sc-q-options' });
      ['A', 'B', 'C', 'D'].forEach(function (key) {
        const span = U.el('span');
        U.renderScienceText(span, q.options[key]);
        optsGrid.appendChild(U.el('div', {
          className: 'sc-opt-row' + (key === q.correct ? ' sc-opt-correct' : '')
        }, [
          U.el('strong', { text: '(' + key + ')' }),
          span
        ]));
      });
      card.appendChild(optsGrid);

      if (q.explanation) {
        const exp = U.el('div', { className: 'sc-q-explanation' });
        exp.appendChild(U.el('strong', { text: 'Explanation: ' }));
        exp.appendChild(U.parseScienceNodes(q.explanation, 0));
        card.appendChild(exp);
      }

      list.appendChild(card);
    });

    preview.appendChild(list);
    preview.classList.remove('hidden');
    U.toast('JSON validated cleanly. Ready to append to Permanent Bank.', 'success', 2800);
  }

  async function handleCommitBankJson() {
    if (!state.selectedBankChapterId) {
      U.toast('Select an official NEET 2027 chapter first.', 'warning', 3200);
      return;
    }
    if (!state.validatedBankQuestions || state.validatedBankQuestions.length === 0) {
      U.toast('Click "1. Validate & Preview" first.', 'warning');
      return;
    }

    const chObj = SYL ? SYL.getChapterById(state.selectedBankChapterId) : null;
    const chLabel = chObj ? chObj.name : state.selectedBankChapterId;

    const ok = await U.openConfirmModal({
      title: 'Append to Permanent Question Bank?',
      message: 'Append ' + state.validatedBankQuestions.length + ' validated question(s) permanently into "' + chLabel + '"? Permanent bank questions cannot be deleted later (only edited).',
      confirmLabel: 'Append Permanently',
      confirmClass: 'btn-success'
    });
    if (!ok) return;

    U.showLoader('Appending questions to Permanent Bank in Google Sheets...');
    try {
      const res = await API.adminAddBankQuestions(
        state.adminToken,
        state.selectedBankChapterId,
        state.validatedBankQuestions
      );
      U.hideLoader();
      U.toast(
        'Appended ' + res.addedCount + ' question(s)! "' + chLabel + '" now has ' + res.chapterTotalQuestions + ' permanent questions.',
        'success',
        4500
      );
      clearJsonValidationState();
      U.byId('admin-json-input').value = '';
      await loadDashboard(false);
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Failed to append questions to Permanent Bank.');
    }
  }

  function handleBankJsonFileUpload(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function () {
      U.byId('admin-json-input').value = String(reader.result || '');
      handleValidateBankJson();
    };
    reader.onerror = function () {
      U.toast('Failed to read the selected .json file.', 'error');
    };
    reader.readAsText(file);
  }

  // ----- SUB-PANEL B: VISUAL PERMANENT BANK EDITOR & LOCAL DIAGRAM COMPRESSOR -----
  async function loadBankQuestionsForVisual(chapterId) {
    if (!chapterId || !state.adminToken) return;

    U.showLoader('Loading chapter permanent questions...');
    try {
      const res = await API.adminGetBankQuestions(state.adminToken, chapterId, '');
      state.visualBankQuestions = Array.isArray(res.questions) ? res.questions : [];
      U.hideLoader();
      populateVisualTopicFilter();
      renderVisualBankList();
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Could not load chapter bank questions.');
    }
  }

  function populateVisualTopicFilter() {
    const sel = U.byId('admin-bank-topic-filter');
    if (!sel) return;
    const prev = sel.value;
    U.clearNode(sel);
    sel.appendChild(U.el('option', { value: '', text: 'All Topics' }));

    const topicsMap = {};
    state.visualBankQuestions.forEach(function (q) {
      const t = String(q.topicName || 'General');
      topicsMap[t] = (topicsMap[t] || 0) + 1;
    });

    Object.keys(topicsMap).sort().forEach(function (t) {
      sel.appendChild(U.el('option', { value: t, text: t + ' (' + topicsMap[t] + ')' }));
    });

    if (prev && topicsMap[prev]) sel.value = prev;
  }

  function renderVisualBankList() {
    const container = U.byId('admin-visual-questions-list');
    if (!container) return;
    U.clearNode(container);

    if (!state.selectedBankChapterId) {
      container.appendChild(U.el('div', { className: 'empty-state' }, [
        U.el('p', { text: 'Select a NEET 2027 chapter above to inspect or attach diagrams to its permanent questions.' })
      ]));
      return;
    }

    const topicFilter = String((U.byId('admin-bank-topic-filter') && U.byId('admin-bank-topic-filter').value) || '');
    const searchQ = String((U.byId('admin-bank-q-search') && U.byId('admin-bank-q-search').value) || '').trim().toLowerCase();

    const filtered = state.visualBankQuestions.filter(function (q) {
      if (topicFilter && String(q.topicName || 'General') !== topicFilter) return false;
      if (searchQ) {
        const hay = ('q' + q.qNum + ' ' + q.questionId + ' ' + q.topicName + ' ' + q.questionText).toLowerCase();
        if (hay.indexOf(searchQ) === -1) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.appendChild(U.el('div', { className: 'empty-state' }, [
        U.el('p', {
          text: state.visualBankQuestions.length === 0
            ? 'No questions in this chapter\'s permanent bank yet. Switch to JSON Bulk Importer to add questions.'
            : 'No questions match the current topic/search filter.'
        })
      ]));
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach(function (q) {
      frag.appendChild(buildVisualBankQuestionCard(q));
    });
    container.appendChild(frag);
  }

  function buildVisualBankQuestionCard(q) {
    const card = U.el('div', { className: 'visual-q-card' });

    const saveBtn = U.el('button', {
      type: 'button',
      className: 'btn btn-success btn-xs',
      text: 'Save Q' + q.qNum,
      onClick: function () { saveSingleBankQuestion(q, saveBtn); }
    });

    // Header: Permanent Q# ID + Save Button (STRICTLY NO DELETE BUTTON)
    card.appendChild(U.el('div', { className: 'visual-q-card-head' }, [
      U.el('div', { className: 'badge-row' }, [
        U.el('strong', { text: 'Q' + q.qNum }),
        U.el('span', { className: 'badge badge-section', text: q.questionId }),
        U.el('span', { className: 'badge badge-topic', text: 'Permanent Bank' })
      ]),
      saveBtn
    ]));

    // Topic & Correct Answer row
    const topicInput = U.el('input', {
      type: 'text',
      className: 'form-input',
      value: q.topicName || 'General',
      placeholder: 'Sub-topic name',
      onInput: function (ev) { q.topicName = ev.target.value; }
    });

    const correctSel = U.el('select', {
      className: 'form-select',
      onChange: function (ev) { q.correctOption = ev.target.value; }
    }, ['A', 'B', 'C', 'D'].map(function (opt) {
      return U.el('option', { value: opt, text: 'Correct Option: ' + opt, selected: q.correctOption === opt });
    }));

    card.appendChild(U.el('div', { className: 'form-row-2' }, [
      U.el('div', { className: 'form-group' }, [
        U.el('label', { className: 'form-label', text: 'Topic' }),
        topicInput
      ]),
      U.el('div', { className: 'form-group' }, [
        U.el('label', { className: 'form-label', text: 'Correct Option' }),
        correctSel
      ])
    ]));

    // Question Text
    const textArea = U.el('textarea', {
      className: 'form-textarea',
      rows: '3',
      value: q.questionText || '',
      onInput: function (ev) { q.questionText = ev.target.value; }
    });
    card.appendChild(U.el('div', { className: 'form-group' }, [
      U.el('label', { className: 'form-label', text: 'Question Text' }),
      textArea
    ]));

    // Local Canvas Diagram Attach / Replace / Remove Bar
    const diagBar = U.el('div', { className: 'visual-q-diagram-bar' });
    if (q.diagramData) {
      const kb = Math.round((q.diagramData.length / 1024) * 10) / 10;
      diagBar.appendChild(U.el('img', {
        className: 'visual-q-diagram-thumb',
        src: q.diagramData,
        alt: 'Diagram for Q' + q.qNum
      }));
      diagBar.appendChild(U.el('span', { className: 'text-muted', text: 'Diagram (' + kb + ' KB)' }));
      diagBar.appendChild(U.el('button', {
        type: 'button',
        className: 'btn btn-outline btn-xs',
        text: 'Replace Diagram',
        onClick: function () { triggerBankDiagramPicker(q.qNum); }
      }));
      diagBar.appendChild(U.el('button', {
        type: 'button',
        className: 'btn btn-outline btn-xs',
        text: 'Remove Diagram',
        onClick: function () {
          q.diagramData = '';
          renderVisualBankList();
        }
      }));
    } else {
      diagBar.appendChild(U.el('span', { className: 'text-muted', text: 'No diagram attached.' }));
      diagBar.appendChild(U.el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-xs',
        text: 'Attach Diagram (Auto-Compress)',
        onClick: function () { triggerBankDiagramPicker(q.qNum); }
      }));
    }
    card.appendChild(diagBar);

    // 4 Options
    const optsGrid = U.el('div', { className: 'form-row-2' });
    ['A', 'B', 'C', 'D'].forEach(function (key) {
      const inp = U.el('input', {
        type: 'text',
        className: 'form-input',
        value: (q.options && q.options[key]) || '',
        onInput: function (ev) {
          if (!q.options) q.options = { A: '', B: '', C: '', D: '' };
          q.options[key] = ev.target.value;
        }
      });
      optsGrid.appendChild(U.el('div', { className: 'form-group' }, [
        U.el('label', { className: 'form-label', text: 'Option ' + key }),
        inp
      ]));
    });
    card.appendChild(optsGrid);

    // Explanation
    const expInp = U.el('input', {
      type: 'text',
      className: 'form-input',
      placeholder: 'Optional explanation shown on scorecard',
      value: q.explanation || '',
      onInput: function (ev) { q.explanation = ev.target.value; }
    });
    card.appendChild(U.el('div', { className: 'form-group' }, [
      U.el('label', { className: 'form-label', text: 'Explanation (Optional)' }),
      expInp
    ]));

    return card;
  }

  function triggerBankDiagramPicker(qNum) {
    state.pendingDiagramQNum = qNum;
    const inp = U.byId('input-diagram-file');
    if (inp) inp.click();
  }

  async function handleBankDiagramFileSelected(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    const targetQNum = state.pendingDiagramQNum;
    state.pendingDiagramQNum = 0;

    if (!file || !targetQNum) return;
    const qObj = state.visualBankQuestions.find(function (item) {
      return Number(item.qNum) === Number(targetQNum);
    });
    if (!qObj) return;

    U.showLoader('Compressing diagram locally in browser RAM...');
    try {
      const dataUri = await U.compressImageFileToDataUri(file);
      qObj.diagramData = dataUri;
      U.hideLoader();
      renderVisualBankList();
      U.toast('Diagram attached to Q' + targetQNum + ' (' + Math.round(dataUri.length / 1024) + ' KB). Click "Save Q' + targetQNum + '" to commit.', 'success', 3800);
    } catch (err) {
      U.hideLoader();
      U.toast((err && err.message) || 'Could not process diagram image.', 'error', 5000);
    }
  }

  async function saveSingleBankQuestion(q, btnEl) {
    if (!state.selectedBankChapterId) return;
    if (!String(q.questionText || '').trim()) {
      U.toast('Q' + q.qNum + ': Question text cannot be empty.', 'error');
      return;
    }
    const opts = q.options || {};
    if (!String(opts.A || '').trim() || !String(opts.B || '').trim() || !String(opts.C || '').trim() || !String(opts.D || '').trim()) {
      U.toast('Q' + q.qNum + ': All 4 options (A, B, C, D) must be filled.', 'error');
      return;
    }

    if (btnEl) btnEl.disabled = true;
    U.showLoader('Saving edits to Q' + q.qNum + '...');

    try {
      await API.adminUpdateBankQuestion(state.adminToken, state.selectedBankChapterId, q.qNum, {
        topic: String(q.topicName || 'General').trim() || 'General',
        text: String(q.questionText).trim(),
        diagram: q.diagramData || '',
        options: {
          A: String(opts.A).trim(),
          B: String(opts.B).trim(),
          C: String(opts.C).trim(),
          D: String(opts.D).trim()
        },
        correct: q.correctOption || 'A',
        explanation: String(q.explanation || '').trim()
      });
      U.hideLoader();
      U.toast('Saved Q' + q.qNum + ' cleanly to Permanent Bank.', 'success', 2800);
      await loadDashboard(false);
      populateVisualTopicFilter();
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Failed to save question edits.');
    } finally {
      if (btnEl) btnEl.disabled = false;
    }
  }

  // --------------------------------------------------------------------------
  // 6. TAB 2: PERMANENT FIXED CHAPTER TESTS (ChapterSets)
  // --------------------------------------------------------------------------
  function updateFixedChapterMeta() {
    const metaEl = U.byId('admin-fixed-chapter-meta');
    if (!metaEl) return;

    if (!state.selectedFixedChapterId) {
      metaEl.textContent = 'Select a NEET 2027 chapter to view its Permanent Bank size and configure Fixed Chapter Tests.';
      return;
    }

    const chMeta = state.chaptersById[state.selectedFixedChapterId];
    const sylCh = SYL ? SYL.getChapterById(state.selectedFixedChapterId) : null;
    const chName = (sylCh && sylCh.name) || (chMeta && chMeta.chapterName) || state.selectedFixedChapterId;
    const totalQ = chMeta ? Number(chMeta.totalQuestions || 0) : 0;
    const existingSets = state.fixedSets.filter(function (s) {
      return s.chapterId === state.selectedFixedChapterId;
    });

    metaEl.textContent =
      chName + ' — Bank Questions Available: ' + U.formatNumber(totalQ) +
      ' • Existing Fixed Sets: ' + existingSets.length;
  }

  function updateFixedModeVisibility() {
    const mode = String(U.byId('admin-fixed-mode').value || 'auto_split');
    const isCustom = mode === 'custom';
    U.byId('admin-fixed-autosplit-box').classList.toggle('hidden', isCustom);
    U.byId('admin-fixed-custom-box').classList.toggle('hidden', !isCustom);

    const rowsBox = U.byId('admin-fixed-custom-rows');
    if (isCustom && rowsBox && rowsBox.children.length === 0) {
      rowsBox.appendChild(createFixedCustomRangeRow('Fixed Test 1', 1, 100, 90));
      rowsBox.appendChild(createFixedCustomRangeRow('Fixed Test 2', 101, 200, 90));
      rowsBox.appendChild(createFixedCustomRangeRow('Fixed Test 3', 201, 250, 45));
    }
  }

  function createFixedCustomRangeRow(titleVal, startQ, endQ, durMin) {
    const row = U.el('div', { className: 'fixed-custom-row' });

    row.appendChild(U.el('input', {
      type: 'text',
      className: 'form-input fx-title',
      placeholder: 'Set Title',
      maxlength: '150',
      value: String(titleVal || '')
    }));
    row.appendChild(U.el('input', {
      type: 'number',
      className: 'form-input fx-start',
      placeholder: 'From Q',
      min: '1',
      value: String(startQ || 1),
      title: 'Starting question number'
    }));
    row.appendChild(U.el('input', {
      type: 'number',
      className: 'form-input fx-end',
      placeholder: 'To Q',
      min: '1',
      value: String(endQ || 50),
      title: 'Ending question number'
    }));
    row.appendChild(U.el('input', {
      type: 'number',
      className: 'form-input fx-dur',
      placeholder: 'Min',
      min: '1',
      max: '600',
      value: String(durMin || 60),
      title: 'Duration in minutes'
    }));
    row.appendChild(U.el('button', {
      type: 'button',
      className: 'btn btn-outline btn-xs',
      text: 'Remove',
      onClick: function () {
        const list = U.byId('admin-fixed-custom-rows');
        if (list && list.children.length <= 1) {
          U.toast('At least one fixed set row is required.', 'warning', 2200);
          return;
        }
        row.remove();
      }
    }));

    return row;
  }

  async function handleSaveFixedSetsSubmit(ev) {
    ev.preventDefault();
    const errBox = U.byId('admin-fixed-error');
    errBox.textContent = '';
    errBox.classList.add('hidden');

    const showErr = function (msg) {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
    };

    if (!state.selectedFixedChapterId) {
      showErr('Please select an official NEET 2027 chapter.');
      return;
    }

    const chMeta = state.chaptersById[state.selectedFixedChapterId];
    if (!chMeta || Number(chMeta.totalQuestions || 0) <= 0) {
      showErr('This chapter has 0 questions in its Permanent Bank. Import questions in Tab 1 first.');
      return;
    }

    const mode = String(U.byId('admin-fixed-mode').value || 'auto_split');
    const durationMinutes = parseInt(U.byId('admin-fixed-duration').value, 10);
    const positiveMarks = parseFloat(U.byId('admin-fixed-pos-marks').value);
    const negativeMarks = parseFloat(U.byId('admin-fixed-neg-marks').value);

    if (isNaN(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) {
      showErr('Duration must be between 1 and 600 minutes.');
      return;
    }
    if (isNaN(positiveMarks) || positiveMarks <= 0) {
      showErr('Marks per correct answer must be greater than 0.');
      return;
    }
    if (isNaN(negativeMarks) || negativeMarks < 0) {
      showErr('Negative marks must be 0 or greater.');
      return;
    }

    const payload = {
      chapterId: state.selectedFixedChapterId,
      mode: mode,
      durationMinutes: durationMinutes,
      positiveMarks: positiveMarks,
      negativeMarks: negativeMarks,
      allowReview: Boolean(U.byId('admin-fixed-allow-review').checked),
      strictNtaSave: Boolean(U.byId('admin-fixed-strict-nta').checked)
    };

    if (mode === 'auto_split') {
      const rawSplits = String(U.byId('admin-fixed-splits').value || '').split(',');
      const splits = rawSplits
        .map(function (s) { return parseInt(s.trim(), 10); })
        .filter(function (n) { return Number.isInteger(n) && n > 0; });
      if (splits.length === 0) {
        showErr('Enter comma-separated positive question counts (e.g., 100, 100, 50).');
        return;
      }
      payload.splits = splits;
    } else {
      const rows = document.querySelectorAll('#admin-fixed-custom-rows .fixed-custom-row');
      const sets = [];
      for (let i = 0; i < rows.length; i++) {
        const title = String(rows[i].querySelector('.fx-title').value || '').trim();
        const startQ = parseInt(rows[i].querySelector('.fx-start').value, 10);
        const endQ = parseInt(rows[i].querySelector('.fx-end').value, 10);
        const dur = parseInt(rows[i].querySelector('.fx-dur').value, 10);
        if (!Number.isInteger(startQ) || !Number.isInteger(endQ) || startQ < 1 || endQ < startQ) {
          showErr('Custom Set #' + (i + 1) + ': Enter a valid question range (Start Q <= End Q).');
          return;
        }
        sets.push({
          title: title || (chMeta.chapterName + ' — Fixed Test ' + (i + 1)),
          startQ: startQ,
          endQ: endQ,
          durationMinutes: (Number.isInteger(dur) && dur > 0) ? dur : durationMinutes
        });
      }
      payload.sets = sets;
    }

    U.showLoader('Saving Permanent Fixed Chapter Tests...');
    try {
      const res = await API.adminSaveChapterSets(state.adminToken, payload);
      U.hideLoader();
      U.toast('Saved ' + res.fixedSetsCount + ' permanent Fixed Test(s) for ' + chMeta.chapterName + '.', 'success', 3800);
      await loadDashboard(false);
    } catch (err) {
      U.hideLoader();
      if (!handleAdminError(err, 'Failed to save Fixed Chapter Tests.')) {
        showErr((err && err.message) || 'Failed to save Fixed Chapter Tests.');
      }
    }
  }

  function renderFixedSetsList() {
    const container = U.byId('admin-fixed-sets-list');
    if (!container) return;
    U.clearNode(container);

    if (state.fixedSets.length === 0) {
      container.appendChild(U.el('div', { className: 'empty-state' }, [
        U.el('p', { text: 'No permanent Fixed Chapter Tests configured yet. Select a chapter with Bank questions on the left and save its split.' })
      ]));
      return;
    }

    const frag = document.createDocumentFragment();
    state.fixedSets.forEach(function (fs) {
      const item = U.el('div', { className: 'admin-test-item' }, [
        U.el('div', { className: 'admin-test-item-top' }, [
          U.el('h4', { className: 'admin-test-item-title', text: fs.title }),
          U.el('span', { className: 'badge badge-section', text: fs.subject + ' • ' + fs.chapterId })
        ]),
        U.el('div', {
          className: 'admin-test-item-meta',
          text:
            'Chapter: ' + fs.chapterName +
            ' | Questions: ' + fs.questionCount +
            ' | Time: ' + fs.durationMinutes + 'm' +
            ' | Scheme: ' + U.formatMarkingScheme(fs.positiveMarks, fs.negativeMarks) +
            ' | Attempts: ' + (fs.submissionCount || 0)
        })
      ]);
      frag.appendChild(item);
    });
    container.appendChild(frag);
  }

  // --------------------------------------------------------------------------
  // 7. TAB 3: TOPIC-BALANCED RANDOM TEST GENERATOR & SCHEDULER (DELETABLE)
  // --------------------------------------------------------------------------
  function updateRandomChapterMeta() {
    const metaEl = U.byId('admin-random-chapter-meta');
    if (!metaEl) return;

    if (!state.selectedRandomChapterId) {
      metaEl.textContent = 'Select a NEET 2027 chapter to see available questions and topics in its Permanent Bank.';
      return;
    }

    const chMeta = state.chaptersById[state.selectedRandomChapterId];
    const sylCh = SYL ? SYL.getChapterById(state.selectedRandomChapterId) : null;
    const chName = (sylCh && sylCh.name) || (chMeta && chMeta.chapterName) || state.selectedRandomChapterId;
    const totalQ = chMeta ? Number(chMeta.totalQuestions || 0) : 0;
    const topics = (chMeta && Array.isArray(chMeta.topics)) ? chMeta.topics : [];

    metaEl.textContent =
      chName + ' — Available Pool: ' + U.formatNumber(totalQ) + ' Question(s) across ' +
      topics.length + ' Topic(s). Randomizer guarantees proportional coverage across every topic.';

    const qCountInp = U.byId('admin-random-qcount');
    if (qCountInp && totalQ > 0) {
      qCountInp.max = String(totalQ);
      if (parseInt(qCountInp.value, 10) > totalQ) {
        qCountInp.value = String(totalQ);
      }
    }
  }

  function updateRandomScheduleInputsVisibility() {
    const mode = String(U.byId('admin-random-mode').value || 'anytime');
    const row = U.byId('admin-schedule-time-row');
    const endGroup = U.byId('admin-end-time-group');

    if (mode === 'anytime') {
      row.classList.add('hidden');
    } else if (mode === 'window') {
      row.classList.remove('hidden');
      endGroup.classList.remove('hidden');
    } else {
      row.classList.remove('hidden');
      endGroup.classList.add('hidden');
    }
  }

  function resetRandomTestForm() {
    U.byId('admin-random-test-id').value = '';
    U.byId('admin-random-form-heading').textContent = 'Schedule Topic-Balanced Random Test';
    U.byId('btn-save-random-test').textContent = 'Generate & Schedule Random Test';

    state.selectedRandomChapterId = '';
    if (state.comboRandom) state.comboRandom.clear();
    updateRandomChapterMeta();

    U.byId('admin-random-title').value = '';
    U.byId('admin-random-qcount').value = '50';
    U.byId('admin-random-status').value = 'active';
    U.byId('admin-random-mode').value = 'anytime';
    U.byId('admin-random-start-ist').value = '';
    U.byId('admin-random-end-ist').value = '';
    U.byId('admin-random-duration').value = '60';
    U.byId('admin-random-pos-marks').value = '4';
    U.byId('admin-random-neg-marks').value = '1';
    U.byId('admin-random-allow-review').checked = true;
    U.byId('admin-random-strict-nta').checked = false;
    U.byId('admin-random-reselect').checked = false;
    U.byId('admin-random-reselect-wrap').classList.add('hidden');

    const errBox = U.byId('admin-random-error');
    errBox.textContent = '';
    errBox.classList.add('hidden');

    updateRandomScheduleInputsVisibility();
  }

  function populateRandomFormForEdit(test) {
    U.byId('admin-random-test-id').value = test.testId;
    U.byId('admin-random-form-heading').textContent = 'Edit Random Test: ' + test.title;
    U.byId('btn-save-random-test').textContent = 'Update Scheduled Random Test';

    state.selectedRandomChapterId = test.chapterId || '';
    if (state.comboRandom) state.comboRandom.setValue(test.chapterId || '', false);
    updateRandomChapterMeta();

    U.byId('admin-random-title').value = test.title || '';
    U.byId('admin-random-qcount').value = String(test.totalQuestions || 50);
    U.byId('admin-random-status').value = test.status || 'active';
    U.byId('admin-random-mode').value = test.scheduleMode || 'anytime';
    U.byId('admin-random-start-ist').value = test.startTimeMs ? U.msToIstInput(test.startTimeMs) : '';
    U.byId('admin-random-end-ist').value = test.endTimeMs ? U.msToIstInput(test.endTimeMs) : '';
    U.byId('admin-random-duration').value = String(test.durationMinutes || 60);
    U.byId('admin-random-pos-marks').value = String(test.positiveMarks || 4);
    U.byId('admin-random-neg-marks').value = String(test.negativeMarks !== undefined ? test.negativeMarks : 1);
    U.byId('admin-random-allow-review').checked = test.allowReview !== false;
    U.byId('admin-random-strict-nta').checked = Boolean(test.strictNtaSave);
    U.byId('admin-random-reselect').checked = false;
    U.byId('admin-random-reselect-wrap').classList.remove('hidden');

    const errBox = U.byId('admin-random-error');
    errBox.textContent = '';
    errBox.classList.add('hidden');

    updateRandomScheduleInputsVisibility();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSaveRandomTestSubmit(ev) {
    ev.preventDefault();
    const errBox = U.byId('admin-random-error');
    errBox.textContent = '';
    errBox.classList.add('hidden');

    const showErr = function (msg) {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
    };

    if (!state.selectedRandomChapterId) {
      showErr('Please select an official NEET 2027 chapter.');
      return;
    }

    const chMeta = state.chaptersById[state.selectedRandomChapterId];
    const poolSize = chMeta ? Number(chMeta.totalQuestions || 0) : 0;
    if (poolSize <= 0) {
      showErr('This chapter has 0 questions in its Permanent Bank. Import questions in Tab 1 first.');
      return;
    }

    const existingId = String(U.byId('admin-random-test-id').value || '').trim();
    const title = String(U.byId('admin-random-title').value || '').trim();
    const questionCount = parseInt(U.byId('admin-random-qcount').value, 10);
    const status = String(U.byId('admin-random-status').value || 'active');
    const scheduleMode = String(U.byId('admin-random-mode').value || 'anytime');
    const durationMinutes = parseInt(U.byId('admin-random-duration').value, 10);
    const positiveMarks = parseFloat(U.byId('admin-random-pos-marks').value);
    const negativeMarks = parseFloat(U.byId('admin-random-neg-marks').value);

    if (title.length < 2) {
      showErr('Please enter a test title (at least 2 characters).');
      return;
    }
    if (isNaN(questionCount) || questionCount < 1 || questionCount > poolSize) {
      showErr('Question count must be between 1 and ' + poolSize + ' (current Bank size for this chapter).');
      return;
    }
    if (isNaN(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) {
      showErr('Time limit must be between 1 and 600 minutes.');
      return;
    }
    if (isNaN(positiveMarks) || positiveMarks <= 0) {
      showErr('Marks per correct answer must be greater than 0.');
      return;
    }
    if (isNaN(negativeMarks) || negativeMarks < 0) {
      showErr('Negative marks must be 0 or greater.');
      return;
    }

    let startTimeIST = '';
    let endTimeIST = '';
    if (scheduleMode === 'window' || scheduleMode === 'strict') {
      startTimeIST = U.istInputToIso(U.byId('admin-random-start-ist').value);
      if (!startTimeIST) {
        showErr('Please select a Start Date & Time (IST).');
        return;
      }
      if (scheduleMode === 'window') {
        endTimeIST = U.istInputToIso(U.byId('admin-random-end-ist').value);
        if (!endTimeIST || Date.parse(endTimeIST) <= Date.parse(startTimeIST)) {
          showErr('Window Close Time (IST) must be later than Start Time (IST).');
          return;
        }
      }
    }

    const testPayload = {
      testId: existingId,
      chapterId: state.selectedRandomChapterId,
      title: title,
      questionCount: questionCount,
      status: status,
      scheduleMode: scheduleMode,
      startTimeIST: startTimeIST,
      endTimeIST: endTimeIST,
      durationMinutes: durationMinutes,
      positiveMarks: positiveMarks,
      negativeMarks: negativeMarks,
      allowReview: Boolean(U.byId('admin-random-allow-review').checked),
      strictNtaSave: Boolean(U.byId('admin-random-strict-nta').checked),
      reselectQuestions: existingId ? Boolean(U.byId('admin-random-reselect').checked) : true
    };

    U.showLoader(existingId ? 'Updating scheduled random test...' : 'Generating topic-balanced random test...');
    try {
      const res = await API.adminCreateRandomTest(state.adminToken, testPayload);
      U.hideLoader();
      const saved = res.test;
      U.toast(
        (existingId ? 'Updated' : 'Scheduled') + ' "' + (saved ? saved.title : title) + '" (' + (saved ? saved.totalQuestions : questionCount) + ' Qs).',
        'success',
        3600
      );
      resetRandomTestForm();
      await loadDashboard(false);
    } catch (err) {
      U.hideLoader();
      if (!handleAdminError(err, 'Failed to schedule random test.')) {
        showErr((err && err.message) || 'Failed to schedule random test.');
      }
    }
  }

  function renderRandomTestsList() {
    const container = U.byId('admin-random-tests-list');
    if (!container) return;
    U.clearNode(container);

    if (state.tests.length === 0) {
      container.appendChild(U.el('div', { className: 'empty-state' }, [
        U.el('p', { text: 'No scheduled random tests yet. Pick any NEET 2027 chapter on the left to generate a topic-balanced random quiz.' })
      ]));
      return;
    }

    const now = U.nowMs();
    const frag = document.createDocumentFragment();

    state.tests.slice().reverse().forEach(function (test) {
      const sched = U.computeTestScheduleState(test, now);
      const item = U.el('div', { className: 'admin-test-item' }, [
        U.el('div', { className: 'admin-test-item-top' }, [
          U.el('h4', { className: 'admin-test-item-title', text: test.title }),
          U.el('span', { className: 'badge ' + sched.badgeClass, text: sched.badgeText })
        ]),
        U.el('div', {
          className: 'admin-test-item-meta',
          text:
            'Chapter: ' + (test.subject ? (test.subject + ' • ') : '') + (test.chapterName || '--') +
            ' | Qs: ' + (test.totalQuestions || 0) +
            ' | Time: ' + test.durationMinutes + 'm' +
            ' | Scheme: ' + U.formatMarkingScheme(test.positiveMarks, test.negativeMarks) +
            ' | Submissions: ' + (test.submissionCount || 0)
        }),
        U.el('div', { className: 'admin-test-item-meta', text: sched.scheduleText }),
        U.el('div', { className: 'admin-test-item-actions' }, [
          U.el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-xs',
            text: 'Edit Settings',
            onClick: function () { populateRandomFormForEdit(test); }
          }),
          U.el('button', {
            type: 'button',
            className: 'btn btn-outline btn-xs',
            text: 'Results (' + (test.submissionCount || 0) + ')',
            onClick: function () {
              switchAdminTab('results');
              const chapSel = U.byId('admin-res-chapter-filter');
              if (chapSel && test.chapterId) chapSel.value = test.chapterId;
              loadSubmissions();
            }
          }),
          U.el('button', {
            type: 'button',
            className: 'btn btn-danger btn-xs',
            text: 'Delete Test',
            onClick: function () { handleDeleteRandomTest(test); }
          })
        ])
      ]);
      frag.appendChild(item);
    });

    container.appendChild(frag);
  }

  async function handleDeleteRandomTest(test) {
    const ok = await U.openConfirmModal({
      title: 'Delete Scheduled Random Test?',
      message: 'Delete "' + test.title + '" from the homepage schedule? Your permanent Question Bank and all historical student results/scorecards will remain 100% preserved.',
      confirmLabel: 'Delete Scheduled Test',
      confirmClass: 'btn-danger'
    });
    if (!ok) return;

    U.showLoader('Deleting scheduled test...');
    try {
      await API.adminDeleteRandomTest(state.adminToken, test.testId);
      U.hideLoader();
      U.toast('Scheduled random test deleted. Bank questions and student results preserved.', 'success', 3500);
      await loadDashboard(false);
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Failed to delete scheduled test.');
    }
  }

  // --------------------------------------------------------------------------
  // 8. TAB 4: PRESERVED STUDENT RESULTS, PDF SCORECARDS & SAFE CSV EXPORT
  // --------------------------------------------------------------------------
  function populateResultsChapterFilter() {
    const sel = U.byId('admin-res-chapter-filter');
    if (!sel || !SYL) return;

    const prev = sel.value;
    U.clearNode(sel);
    sel.appendChild(U.el('option', { value: '', text: 'All NEET 2027 Chapters' }));

    SYL.getAllChapters().forEach(function (ch) {
      sel.appendChild(U.el('option', {
        value: ch.id,
        text: ch.subject + ' — ' + ch.name
      }));
    });

    if (prev && SYL.isValidChapterId(prev)) {
      sel.value = prev;
    }
  }

  async function loadSubmissions() {
    if (!state.adminToken) return;
    const chapId = String((U.byId('admin-res-chapter-filter') && U.byId('admin-res-chapter-filter').value) || '');

    U.showLoader('Fetching preserved student submissions...');
    try {
      const res = await API.adminGetSubmissions(state.adminToken, { chapterId: chapId });
      state.submissions = Array.isArray(res.submissions) ? res.submissions : [];
      U.hideLoader();
      applyResultsFilters();
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Could not fetch student submissions.');
    }
  }

  function applyResultsFilters() {
    const typeFilter = String((U.byId('admin-res-type-filter') && U.byId('admin-res-type-filter').value) || '');
    const searchQ = String((U.byId('admin-res-search') && U.byId('admin-res-search').value) || '').trim().toLowerCase();

    state.filteredSubmissions = state.submissions.filter(function (s) {
      if (typeFilter && s.sourceType !== typeFilter) return false;
      if (searchQ) {
        const hay = (
          String(s.studentName || '') + ' ' +
          String(s.studentExam || '') + ' ' +
          String(s.chapterName || '') + ' ' +
          String(s.testTitle || '') + ' ' +
          String(s.submissionId || '')
        ).toLowerCase();
        if (hay.indexOf(searchQ) === -1) return false;
      }
      return true;
    });

    renderSubmissionsTable();
  }

  function renderSubmissionsTable() {
    const tbody = U.byId('admin-results-table-body');
    const emptyBox = U.byId('admin-results-empty');
    if (!tbody || !emptyBox) return;

    U.clearNode(tbody);

    if (state.filteredSubmissions.length === 0) {
      emptyBox.classList.remove('hidden');
      return;
    }

    emptyBox.classList.add('hidden');
    const frag = document.createDocumentFragment();

    state.filteredSubmissions.forEach(function (sub) {
      const studentSub = (sub.studentAge ? (sub.studentAge + 'y • ') : '') + (sub.studentExam || '');
      frag.appendChild(U.el('tr', null, [
        U.el('td', { text: sub.submittedAtIST || '--' }),
        U.el('td', null, [
          U.el('strong', { text: sub.studentName || '--' }),
          studentSub ? U.el('div', { className: 'text-muted', text: studentSub }) : null
        ]),
        U.el('td', { text: sub.chapterName || '--' }),
        U.el('td', null, [
          U.el('div', { text: sub.testTitle || '--' }),
          U.el('span', { className: 'badge badge-topic', text: U.formatSourceTypeLabel(sub.sourceType) })
        ]),
        U.el('td', { text: sub.attempted + '/' + sub.totalQuestions }),
        U.el('td', { className: 'text-green', text: String(sub.correct) }),
        U.el('td', { className: 'text-red', text: String(sub.wrong) }),
        U.el('td', { text: String(sub.unattempted) }),
        U.el('td', null, [U.el('strong', { text: sub.marksObtained + '/' + sub.maxMarks })]),
        U.el('td', { text: sub.accuracyPercent + '%' }),
        U.el('td', null, [
          U.el('button', {
            type: 'button',
            className: 'btn btn-primary btn-xs',
            text: 'View / Print PDF',
            onClick: function () { openStudentScorecardFromAdmin(sub.submissionId); }
          })
        ])
      ]));
    });

    tbody.appendChild(frag);
  }

  async function openStudentScorecardFromAdmin(submissionId) {
    U.showLoader('Loading immutable Green/Red answer sheet...');
    try {
      const res = await API.adminGetSubmissionDetail(state.adminToken, submissionId);
      U.hideLoader();
      if (!res.scorecard) {
        U.toast('Scorecard unavailable.', 'error');
        return;
      }

      U.renderScorecardView(res.scorecard, {
        backLabel: 'Back to Admin Results',
        onBack: function () {
          U.switchView('view-admin');
          switchAdminTab('results');
        }
      });
    } catch (err) {
      U.hideLoader();
      handleAdminError(err, 'Could not load student scorecard.');
    }
  }

  function handleExportResultsCsv() {
    if (state.filteredSubmissions.length === 0) {
      U.toast('No submissions to export.', 'warning');
      return;
    }

    const headers = [
      'Submission ID', 'Submitted (IST)', 'Subject', 'Chapter',
      'Test Type', 'Test Title', 'Student Name', 'Age', 'Target Exam',
      'Total Questions', 'Attempted', 'Correct', 'Wrong', 'Left',
      'Marks Obtained', 'Max Marks', 'Accuracy %', 'Newly Mastered', 'Time Taken (sec)'
    ];

    const rows = state.filteredSubmissions.map(function (s) {
      return [
        s.submissionId, s.submittedAtIST, s.subject, s.chapterName,
        U.formatSourceTypeLabel(s.sourceType), s.testTitle,
        s.studentName, s.studentAge, s.studentExam,
        s.totalQuestions, s.attempted, s.correct, s.wrong, s.unattempted,
        s.marksObtained, s.maxMarks, s.accuracyPercent, s.newlyMasteredCount, s.timeTakenSeconds
      ];
    });

    const stamp = new Date().toISOString().slice(0, 10);
    U.downloadCsv('NEET_CBT_Results_' + stamp + '.csv', headers, rows);
    U.toast('Exported ' + rows.length + ' student result(s) to CSV.', 'success', 2800);
  }

  // --------------------------------------------------------------------------
  // 9. PHOTO-TO-JSON PROMPT MODAL (ZERO CLIPBOARD PERMISSIONS)
  // --------------------------------------------------------------------------
  function openAiPromptModal() {
    const ta = U.byId('textarea-ai-prompt');
    if (ta) ta.value = AI_PHOTO_TO_BANK_JSON_PROMPT;
    const modal = U.byId('modal-ai-prompt');
    if (modal) modal.classList.remove('hidden');
  }

  function closeAiPromptModal() {
    const modal = U.byId('modal-ai-prompt');
    if (modal) modal.classList.add('hidden');
  }

  // --------------------------------------------------------------------------
  // 10. EVENT BINDINGS & COMBOBOX INITIALIZATION
  // --------------------------------------------------------------------------
  function init() {
    if (state.initialized) return;
    state.initialized = true;

    const getChapterMetaFn = function (cid) {
      return state.chaptersById[cid] || null;
    };

    // Initialize the 3 Searchable NEET 2027 Chapter Comboboxes
    state.comboBank = U.createChapterCombobox({
      wrapId: 'combo-bank-chapter',
      inputId: 'input-combo-bank-chapter',
      hiddenId: 'val-combo-bank-chapter',
      listId: 'list-combo-bank-chapter',
      getChapterMeta: getChapterMetaFn,
      onSelect: function (ch) {
        state.selectedBankChapterId = ch ? ch.id : '';
        updateBankChapterMeta();
        clearJsonValidationState();
        if (state.activeBankMode === 'visual' && state.selectedBankChapterId) {
          loadBankQuestionsForVisual(state.selectedBankChapterId);
        } else {
          state.visualBankQuestions = [];
          renderVisualBankList();
        }
      }
    });

    state.comboFixed = U.createChapterCombobox({
      wrapId: 'combo-fixed-chapter',
      inputId: 'input-combo-fixed-chapter',
      hiddenId: 'val-combo-fixed-chapter',
      listId: 'list-combo-fixed-chapter',
      getChapterMeta: getChapterMetaFn,
      onSelect: function (ch) {
        state.selectedFixedChapterId = ch ? ch.id : '';
        updateFixedChapterMeta();
      }
    });

    state.comboRandom = U.createChapterCombobox({
      wrapId: 'combo-random-chapter',
      inputId: 'input-combo-random-chapter',
      hiddenId: 'val-combo-random-chapter',
      listId: 'list-combo-random-chapter',
      getChapterMeta: getChapterMetaFn,
      onSelect: function (ch) {
        state.selectedRandomChapterId = ch ? ch.id : '';
        updateRandomChapterMeta();
        const titleInput = U.byId('admin-random-title');
        if (ch && titleInput && !titleInput.value.trim()) {
          titleInput.value = ch.name + ' — Practice Test';
        }
      }
    });

    // Header & Auth Controls
    const btnHome = U.byId('btn-admin-home');
    if (btnHome) {
      btnHome.addEventListener('click', function () {
        if (global.PortalHome) global.PortalHome.openHome({ refresh: true });
      });
    }

    const btnLogout = U.byId('btn-admin-logout');
    if (btnLogout) btnLogout.addEventListener('click', handleLogout);

    const loginForm = U.byId('form-admin-login');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);

    const btnFinalize = U.byId('btn-admin-finalize-expired');
    if (btnFinalize) btnFinalize.addEventListener('click', handleFinalizeExpiredSessions);

    // 4-Tab Navigation
    const navTabs = U.byId('admin-nav-tabs');
    if (navTabs) {
      navTabs.addEventListener('click', function (ev) {
        const btn = ev.target.closest('[data-admin-tab]');
        if (!btn) return;
        switchAdminTab(btn.dataset.adminTab);
      });
    }

    // Tab 1: Permanent Bank Controls
    const btnBankJson = U.byId('btn-bank-mode-json');
    const btnBankVisual = U.byId('btn-bank-mode-visual');
    if (btnBankJson) btnBankJson.addEventListener('click', function () { switchBankEditorMode('json'); });
    if (btnBankVisual) btnBankVisual.addEventListener('click', function () { switchBankEditorMode('visual'); });

    const btnAiPrompt = U.byId('btn-open-ai-prompt');
    if (btnAiPrompt) btnAiPrompt.addEventListener('click', openAiPromptModal);

    const btnSample = U.byId('btn-load-sample-json');
    if (btnSample) {
      btnSample.addEventListener('click', function () {
        U.byId('admin-json-input').value = JSON.stringify(SAMPLE_BANK_JSON, null, 2);
        handleValidateBankJson();
      });
    }

    const jsonFile = U.byId('input-json-file');
    if (jsonFile) jsonFile.addEventListener('change', handleBankJsonFileUpload);

    const jsonTa = U.byId('admin-json-input');
    if (jsonTa) {
      jsonTa.addEventListener('input', function () {
        if (state.validatedBankQuestions) {
          state.validatedBankQuestions = null;
          U.byId('btn-commit-json').disabled = true;
        }
      });
    }

    const btnValidate = U.byId('btn-validate-json');
    const btnCommit = U.byId('btn-commit-json');
    if (btnValidate) btnValidate.addEventListener('click', handleValidateBankJson);
    if (btnCommit) btnCommit.addEventListener('click', handleCommitBankJson);

    const btnReloadVisual = U.byId('btn-bank-reload-visual');
    const visualTopicFilter = U.byId('admin-bank-topic-filter');
    const visualSearch = U.byId('admin-bank-q-search');
    const diagFile = U.byId('input-diagram-file');

    if (btnReloadVisual) {
      btnReloadVisual.addEventListener('click', function () {
        if (state.selectedBankChapterId) loadBankQuestionsForVisual(state.selectedBankChapterId);
      });
    }
    if (visualTopicFilter) visualTopicFilter.addEventListener('change', renderVisualBankList);
    if (visualSearch) visualSearch.addEventListener('input', renderVisualBankList);
    if (diagFile) diagFile.addEventListener('change', handleBankDiagramFileSelected);

    // Tab 2: Fixed Chapter Tests Controls
    const fixedModeSel = U.byId('admin-fixed-mode');
    const btnAddCustom = U.byId('btn-fixed-add-custom-row');
    const fixedForm = U.byId('form-admin-fixed-sets');
    const btnRefreshFixed = U.byId('btn-admin-refresh-fixed');

    if (fixedModeSel) fixedModeSel.addEventListener('change', updateFixedModeVisibility);
    if (btnAddCustom) {
      btnAddCustom.addEventListener('click', function () {
        const list = U.byId('admin-fixed-custom-rows');
        const nextIdx = list ? list.children.length + 1 : 1;
        if (list) list.appendChild(createFixedCustomRangeRow('Fixed Test ' + nextIdx, 1, 50, 60));
      });
    }
    if (fixedForm) fixedForm.addEventListener('submit', handleSaveFixedSetsSubmit);
    if (btnRefreshFixed) btnRefreshFixed.addEventListener('click', function () { loadDashboard(true); });
    updateFixedModeVisibility();

    // Tab 3: Topic-Balanced Random Test Scheduler Controls
    const randomModeSel = U.byId('admin-random-mode');
    const btnResetRandom = U.byId('btn-reset-random-form');
    const randomForm = U.byId('form-admin-random-test');
    const btnRefreshDash = U.byId('btn-admin-refresh-dashboard');

    if (randomModeSel) randomModeSel.addEventListener('change', updateRandomScheduleInputsVisibility);
    if (btnResetRandom) btnResetRandom.addEventListener('click', resetRandomTestForm);
    if (randomForm) randomForm.addEventListener('submit', handleSaveRandomTestSubmit);
    if (btnRefreshDash) btnRefreshDash.addEventListener('click', function () { loadDashboard(true); });

    document.querySelectorAll('[data-qcount-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const preset = btn.dataset.qcountPreset;
        const inp = U.byId('admin-random-qcount');
        if (!inp) return;
        const chMeta = state.selectedRandomChapterId ? state.chaptersById[state.selectedRandomChapterId] : null;
        const pool = chMeta ? Number(chMeta.totalQuestions || 0) : 0;

        if (preset === 'all') {
          if (pool > 0) inp.value = String(pool);
          else U.toast('Select a chapter with Bank questions first.', 'info', 2200);
        } else {
          const num = parseInt(preset, 10);
          inp.value = String(pool > 0 ? Math.min(num, pool) : num);
        }
      });
    });

    resetRandomTestForm();

    // Tab 4: Student Results Controls
    const resChapFilter = U.byId('admin-res-chapter-filter');
    const resTypeFilter = U.byId('admin-res-type-filter');
    const resSearch = U.byId('admin-res-search');
    const btnResRefresh = U.byId('btn-admin-res-refresh');
    const btnExportCsv = U.byId('btn-admin-export-csv');

    if (resChapFilter) resChapFilter.addEventListener('change', loadSubmissions);
    if (resTypeFilter) resTypeFilter.addEventListener('change', applyResultsFilters);
    if (resSearch) resSearch.addEventListener('input', applyResultsFilters);
    if (btnResRefresh) btnResRefresh.addEventListener('click', loadSubmissions);
    if (btnExportCsv) btnExportCsv.addEventListener('click', handleExportResultsCsv);

    // Photo-to-JSON Prompt Modal Controls (Zero Clipboard Permission Required)
    const btnPromptClose = U.byId('btn-modal-prompt-close');
    const btnPromptDone = U.byId('btn-modal-prompt-done');
    const btnPromptSelect = U.byId('btn-modal-prompt-select');
    if (btnPromptClose) btnPromptClose.addEventListener('click', closeAiPromptModal);
    if (btnPromptDone) btnPromptDone.addEventListener('click', closeAiPromptModal);
    if (btnPromptSelect) {
      btnPromptSelect.addEventListener('click', function () {
        const ta = U.byId('textarea-ai-prompt');
        if (ta) {
          ta.focus();
          ta.select();
          U.toast('Prompt selected — press Ctrl+C (or tap Copy).', 'info', 2600);
        }
      });
    }
  }

  // --------------------------------------------------------------------------
  // 11. EXPORT PUBLIC NAMESPACE
  // --------------------------------------------------------------------------
  global.PortalAdmin = Object.freeze({
    init: init,
    open: open
  });
})(window);