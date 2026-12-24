/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — HOMEPAGE, REGISTRATION & BOOTSTRAPPER (Part 7/8)
 * ============================================================================
 * Responsibilities:
 *  1. App startup & automatic #exam/<sessionId> accidental-refresh interception
 *  2. Live server-synced IST clock across all views + auto-unlocking countdowns
 *  3. Live Permanent Question Bank overview strip + Scheduled Random Tests grid
 *  4. Unified Candidate Registration for BOTH Scheduled Tests & Fixed Chapter Sets
 *  5. Auto-links active RAM Profile with Top-Bar Profile button & CBT engine
 * ============================================================================
 */

'use strict';

(function (global) {
  const U = global.PortalUtils;
  const API = global.PortalAPI;
  const CFG = global.PORTAL_CONFIG || {};

  // --------------------------------------------------------------------------
  // 1. IN-RAM STATE (ZERO DEVICE STORAGE)
  // --------------------------------------------------------------------------
  const state = {
    catalog: {
      totalBankQuestions: 0,
      subjectTotals: { Physics: 0, Chemistry: 0, Biology: 0 },
      chapters: [],
      fixedSets: [],
      tests: []
    },
    activeFilter: 'all',           // 'all' | 'live' | 'upcoming' | 'closed'
    renderedCategories: {},        // { [testId]: 'live' | 'upcoming' | 'closed' }

    // Unified Registration target ('scheduled' | 'fixed')
    selectedTarget: null,          // { sourceType, sourceId, data }
    registrationOrigin: 'home',    // 'home' | 'profile'

    clockTimerId: null,
    isLoadingCatalog: false,
    pendingResumeSessionId: ''
  };

  // --------------------------------------------------------------------------
  // 2. TAB URL FRAGMENT HELPERS (ZERO DEVICE STORAGE)
  // --------------------------------------------------------------------------
  function extractExamSessionFromHash() {
    const hash = String(window.location.hash || '').trim();
    const match = /^#exam\/([a-zA-Z0-9_-]{16,128})$/.exec(hash);
    return match ? match[1] : '';
  }

  function clearUrlHash() {
    if (window.location.hash) {
      const cleanUrl = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', cleanUrl);
    }
  }

  // --------------------------------------------------------------------------
  // 3. PORTAL BRANDING & LIVE SERVER-SYNCED IST CLOCK
  // --------------------------------------------------------------------------
  function applyBranding() {
    const name = CFG.PORTAL_NAME || 'NEET CBT Practice Portal';
    const sub = CFG.PORTAL_SUBTITLE || 'NEET 2027 Mastery Question Bank & Realistic NTA CBT Practice';

    document.title = name;
    const titleEl = U.byId('portal-title-home');
    const subEl = U.byId('portal-subtitle-home');
    if (titleEl) titleEl.textContent = name;
    if (subEl) subEl.textContent = sub;
  }

  function startGlobalISTClock() {
    if (state.clockTimerId !== null) {
      window.clearInterval(state.clockTimerId);
    }

    const tick = function () {
      const now = U.nowMs();
      const istText = U.formatISTClock(now);

      const ids = ['home-ist-clock', 'profile-ist-clock', 'reg-ist-clock', 'admin-ist-clock'];
      ids.forEach(function (id) {
        const node = U.byId(id);
        if (node) node.textContent = istText;
      });

      updateLiveCountdownsAndAutoUnlock(now);
    };

    tick();
    state.clockTimerId = window.setInterval(tick, 1000);
  }

  function updateLiveCountdownsAndAutoUnlock(now) {
    const tests = state.catalog.tests || [];
    if (tests.length === 0) return;

    const homeView = U.byId('view-home');
    const isHomeVisible = homeView && !homeView.classList.contains('hidden');
    let statusChanged = false;

    for (let i = 0; i < tests.length; i++) {
      const test = tests[i];
      const sched = U.computeTestScheduleState(test, now);

      if (
        state.renderedCategories[test.testId] &&
        state.renderedCategories[test.testId] !== sched.category
      ) {
        statusChanged = true;
      }

      if (isHomeVisible && sched.countdownMs > 0) {
        const cdNode = document.querySelector('[data-countdown-test="' + test.testId + '"]');
        if (cdNode) {
          cdNode.textContent = 'Starts in ' + U.formatCountdown(sched.countdownMs);
        }
      }
    }

    if (statusChanged && isHomeVisible) {
      renderTestsGrid();
    }

    // Lock Start button live if a scheduled test expires while user is on Registration screen
    const regView = U.byId('view-register');
    if (
      regView &&
      !regView.classList.contains('hidden') &&
      state.selectedTarget &&
      state.selectedTarget.sourceType === 'scheduled'
    ) {
      const regSched = U.computeTestScheduleState(state.selectedTarget.data, now);
      if (!regSched.canStart) {
        showRegError('This test is currently unavailable: ' + regSched.scheduleText);
        const startBtn = U.byId('btn-start-exam');
        if (startBtn) startBtn.disabled = true;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. HOME BANNER, SERVER STATUS & BANK OVERVIEW STRIP
  // --------------------------------------------------------------------------
  function setServerStatus(text, kind) {
    const pill = U.byId('home-server-status');
    if (!pill) return;
    pill.textContent = text;
    pill.className = 'status-pill ' + (
      kind === 'ok' ? 'status-ok' : (kind === 'err' ? 'status-err' : 'status-neutral')
    );
  }

  function showHomeBanner(message, kind, actionConfig) {
    const banner = U.byId('home-banner');
    if (!banner) return;
    U.clearNode(banner);

    banner.className = 'alert-banner' + (
      kind === 'error' ? ' alert-error' :
        kind === 'info' ? ' alert-info' :
          kind === 'success' ? ' alert-success' : ''
    );

    banner.appendChild(U.el('span', { text: message }));

    if (actionConfig && actionConfig.label && typeof actionConfig.onClick === 'function') {
      banner.appendChild(document.createTextNode('  '));
      banner.appendChild(U.el('button', {
        type: 'button',
        className: 'btn btn-primary btn-xs',
        text: actionConfig.label,
        onClick: actionConfig.onClick
      }));
    }

    banner.classList.remove('hidden');
  }

  function hideHomeBanner() {
    const banner = U.byId('home-banner');
    if (!banner) return;
    U.clearNode(banner);
    banner.classList.add('hidden');
  }

  function renderBankOverviewStrip() {
    const totalEl = U.byId('home-bank-total');
    const subjEl = U.byId('home-bank-subjects');
    const total = Number(state.catalog.totalBankQuestions || 0);
    const st = state.catalog.subjectTotals || { Physics: 0, Chemistry: 0, Biology: 0 };

    if (totalEl) {
      totalEl.textContent = U.formatNumber(total) + ' Question' + (total === 1 ? '' : 's');
    }
    if (subjEl) {
      subjEl.textContent =
        'Physics ' + U.formatNumber(st.Physics || 0) +
        ' | Chemistry ' + U.formatNumber(st.Chemistry || 0) +
        ' | Biology ' + U.formatNumber(st.Biology || 0);
    }
  }

  // --------------------------------------------------------------------------
  // 5. SEAMLESS ACCIDENTAL-REFRESH RESTORE (#exam/<sessionId>)
  // --------------------------------------------------------------------------
  async function attemptSeamlessExamRestore(sessionId) {
    state.pendingResumeSessionId = sessionId;
    U.showLoader('Restoring your live exam session from server...');

    try {
      const res = await API.resumeSession(sessionId);
      U.hideLoader();
      state.pendingResumeSessionId = '';

      if (res.profileId && res.profileName && global.PortalProfile) {
        global.PortalProfile.setActiveProfileSummary(
          res.profileId,
          res.profileName,
          res.session && res.session.student ? res.session.student.age : 0,
          res.session && res.session.student ? res.session.student.exam : ''
        );
      }

      if (res.alreadySubmitted && res.scorecard) {
        clearUrlHash();
        if (res.autoSubmittedOnExpiry) {
          U.toast('Your exam time ended. Your last server-saved answers have been automatically graded.', 'warning', 6000);
        } else {
          U.toast('This exam session was already submitted. Showing your official scorecard.', 'info', 4500);
        }

        U.renderScorecardView(res.scorecard, {
          backLabel: 'Back to Schedule',
          onBack: function () {
            openHome({ refresh: true });
          },
          onOpenProfile: res.profileId && global.PortalProfile
            ? function () {
                global.PortalProfile.open({
                  refresh: true,
                  tab: 'chapters',
                  expandChapterId: res.scorecard.chapterId || ''
                });
              }
            : null
        });
        return true;
      }

      if (res.session && global.PortalCBT && typeof global.PortalCBT.startFromSession === 'function') {
        global.PortalCBT.startFromSession(res.session, {
          isResumed: true,
          liveTakers: res.liveTakers || [],
          liveTakersCount: Number(res.liveTakersCount || 1),
          returnToProfile: res.session.sourceType === 'fixed'
        });
        return true;
      }

      clearUrlHash();
      await openHome({ refresh: true });
      return false;
    } catch (err) {
      U.hideLoader();

      if (err && err.isNetworkError) {
        U.switchView('view-home');
        setServerStatus('Offline / Retry', 'err');
        showHomeBanner(
          'Your exam session is still active on the server, but your internet connection was interrupted during reload. Reconnect and click Retry to continue right where you left off.',
          'error',
          {
            label: 'Retry Restoring Exam',
            onClick: function () {
              if (state.pendingResumeSessionId) {
                attemptSeamlessExamRestore(state.pendingResumeSessionId);
              }
            }
          }
        );
        return false;
      }

      state.pendingResumeSessionId = '';
      clearUrlHash();
      U.toast((err && err.message) || 'Exam session link is no longer active.', 'warning', 5000);
      await openHome({ refresh: true });
      return false;
    }
  }

  // --------------------------------------------------------------------------
  // 6. FETCH PUBLIC CATALOG & RENDER SCHEDULED RANDOM TESTS GRID
  // --------------------------------------------------------------------------
  async function loadPublicCatalog(showToastOnSuccess) {
    if (state.isLoadingCatalog) return;

    if (!API.isConfigured()) {
      setServerStatus('Setup Needed', 'err');
      showHomeBanner(
        'Portal backend is not connected yet. Paste your Google Apps Script Web App URL (ending in /exec) into js/config.js and reload this page.',
        'warning'
      );
      renderBankOverviewStrip();
      renderTestsGrid();
      return;
    }

    state.isLoadingCatalog = true;
    setServerStatus('Syncing...', 'neutral');
    const refreshBtn = U.byId('btn-refresh-tests');
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const res = await API.getPublicCatalog();
      state.catalog = {
        totalBankQuestions: Number(res.totalBankQuestions || 0),
        subjectTotals: res.subjectTotals || { Physics: 0, Chemistry: 0, Biology: 0 },
        chapters: Array.isArray(res.chapters) ? res.chapters : [],
        fixedSets: Array.isArray(res.fixedSets) ? res.fixedSets : [],
        tests: Array.isArray(res.tests) ? res.tests : []
      };

      if (global.PortalProfile && typeof global.PortalProfile.updateCatalogCache === 'function') {
        global.PortalProfile.updateCatalogCache(state.catalog);
      }

      hideHomeBanner();
      setServerStatus('Server IST Synced', 'ok');
      renderBankOverviewStrip();
      renderTestsGrid();

      if (showToastOnSuccess) {
        U.toast('Schedule and Question Bank counts refreshed.', 'success', 2400);
      }
    } catch (err) {
      setServerStatus('Connection Error', 'err');
      showHomeBanner(
        (err && err.message) || 'Could not reach the exam backend. Check your internet connection and click Refresh.',
        'error',
        {
          label: 'Retry',
          onClick: function () { loadPublicCatalog(false); }
        }
      );
      renderTestsGrid();
    } finally {
      state.isLoadingCatalog = false;
      if (refreshBtn) refreshBtn.disabled = false;
    }
  }

  function sortTestsForDisplay(tests, now) {
    const rankMap = { live: 0, upcoming: 1, closed: 2, draft: 3 };

    return tests.slice().sort(function (a, b) {
      const sa = U.computeTestScheduleState(a, now);
      const sb = U.computeTestScheduleState(b, now);
      const ra = rankMap[sa.category] !== undefined ? rankMap[sa.category] : 9;
      const rb = rankMap[sb.category] !== undefined ? rankMap[sb.category] : 9;
      if (ra !== rb) return ra - rb;

      if (sa.category === 'upcoming') {
        return (a.startTimeMs || Infinity) - (b.startTimeMs || Infinity);
      }
      if (sa.category === 'live') {
        const aAny = a.scheduleMode === 'anytime' ? 1 : 0;
        const bAny = b.scheduleMode === 'anytime' ? 1 : 0;
        if (aAny !== bAny) return aAny - bAny;
      }
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
  }

  function renderTestsGrid() {
    const grid = U.byId('home-tests-grid');
    const emptyBox = U.byId('home-empty-state');
    const emptyDesc = U.byId('home-empty-state-desc');
    if (!grid || !emptyBox) return;

    U.clearNode(grid);
    state.renderedCategories = {};

    const now = U.nowMs();
    const tests = state.catalog.tests || [];
    const sorted = sortTestsForDisplay(tests, now);

    const visibleTests = sorted.filter(function (test) {
      const sched = U.computeTestScheduleState(test, now);
      state.renderedCategories[test.testId] = sched.category;
      if (state.activeFilter === 'all') return true;
      return sched.category === state.activeFilter;
    });

    if (visibleTests.length === 0) {
      emptyBox.classList.remove('hidden');
      if (emptyDesc) {
        if (!API.isConfigured()) {
          emptyDesc.textContent = 'Connect your Google Sheets Web App URL in js/config.js to load scheduled practice tests.';
        } else if (tests.length === 0) {
          emptyDesc.textContent = 'Open your Profile to attempt Permanent Fixed Chapter Tests and 3-Stage Revision Sections, or ask the administrator to schedule a random test.';
        } else {
          emptyDesc.textContent = 'No scheduled tests match this filter right now.';
        }
      }
      return;
    }

    emptyBox.classList.add('hidden');
    const frag = document.createDocumentFragment();
    visibleTests.forEach(function (test) {
      frag.appendChild(buildScheduledTestCard(test, now));
    });
    grid.appendChild(frag);
  }

  function buildScheduledTestCard(test, now) {
    const sched = U.computeTestScheduleState(test, now);
    const card = U.el('article', { className: 'test-card' });

    card.appendChild(U.el('div', { className: 'test-card-header' }, [
      U.el('h3', { className: 'test-card-title', text: test.title || 'Untitled Practice Test' }),
      U.el('span', { className: 'badge ' + sched.badgeClass, text: sched.badgeText })
    ]));

    if (test.chapterName || test.subject) {
      const chips = [];
      if (test.subject) chips.push(U.el('span', { className: 'badge badge-section', text: test.subject }));
      if (test.chapterName) chips.push(U.el('span', { className: 'badge badge-topic', text: test.chapterName }));
      card.appendChild(U.el('div', { className: 'badge-row' }, chips));
    }

    card.appendChild(U.el('div', { className: 'test-card-meta' }, [
      U.el('div', { className: 'test-card-meta-item' }, [
        U.el('span', { text: 'Questions' }),
        U.el('strong', { text: String(test.totalQuestions || 0) })
      ]),
      U.el('div', { className: 'test-card-meta-item' }, [
        U.el('span', { text: 'Max Marks' }),
        U.el('strong', { text: String(test.maxMarks || 0) })
      ]),
      U.el('div', { className: 'test-card-meta-item' }, [
        U.el('span', { text: 'Time / Marks' }),
        U.el('strong', {
          text: String(test.durationMinutes || 0) + 'm (' + U.formatMarkingScheme(test.positiveMarks, test.negativeMarks) + ')'
        })
      ])
    ]));

    card.appendChild(U.el('div', {
      className: 'test-card-schedule',
      text: sched.scheduleText
    }));

    if (sched.countdownMs > 0) {
      card.appendChild(U.el('div', {
        className: 'test-card-countdown',
        dataset: { countdownTest: test.testId },
        text: 'Starts in ' + U.formatCountdown(sched.countdownMs)
      }));
    }

    card.appendChild(U.el('div', { className: 'test-card-footer' }, [
      U.el('button', {
        type: 'button',
        className: sched.canStart ? 'btn btn-primary btn-block' : 'btn btn-outline btn-block',
        disabled: !sched.canStart,
        text: sched.buttonLabel,
        onClick: function () {
          if (sched.canStart) {
            openRegistrationForScheduledTest(test);
          }
        }
      })
    ]));

    return card;
  }

  // --------------------------------------------------------------------------
  // 7. VIEW 3: UNIFIED CANDIDATE REGISTRATION (SCHEDULED TESTS & FIXED SETS)
  // --------------------------------------------------------------------------
  function openRegistrationForScheduledTest(test) {
    state.selectedTarget = {
      sourceType: 'scheduled',
      sourceId: test.testId,
      data: test
    };
    state.registrationOrigin = 'home';

    const sched = U.computeTestScheduleState(test, U.nowMs());
    populateRegistrationView({
      badgeClass: sched.badgeClass,
      badgeText: sched.badgeText,
      chapterLabel: (test.subject ? (test.subject + ' • ') : '') + (test.chapterName || 'NEET Practice'),
      title: test.title || 'Practice Test',
      durationMinutes: test.durationMinutes,
      totalQuestions: test.totalQuestions,
      maxMarks: test.maxMarks,
      positiveMarks: test.positiveMarks,
      negativeMarks: test.negativeMarks,
      strictNtaSave: Boolean(test.strictNtaSave),
      sections: test.sections || [{ name: test.chapterName || 'Practice', questionCount: test.totalQuestions }]
    });
  }

  function openRegistrationForFixedSet(fixedSet) {
    state.selectedTarget = {
      sourceType: 'fixed',
      sourceId: fixedSet.setId,
      data: fixedSet
    };
    state.registrationOrigin = 'profile';

    populateRegistrationView({
      badgeClass: 'badge-anytime',
      badgeText: 'Permanent Fixed Chapter Test',
      chapterLabel: (fixedSet.subject ? (fixedSet.subject + ' • ') : '') + (fixedSet.chapterName || 'NEET Chapter'),
      title: fixedSet.title || 'Fixed Chapter Test',
      durationMinutes: fixedSet.durationMinutes,
      totalQuestions: fixedSet.questionCount,
      maxMarks: fixedSet.maxMarks || (Number(fixedSet.questionCount || 0) * Number(fixedSet.positiveMarks || 4)),
      positiveMarks: fixedSet.positiveMarks,
      negativeMarks: fixedSet.negativeMarks,
      strictNtaSave: Boolean(fixedSet.strictNtaSave),
      sections: [{ name: fixedSet.chapterName || fixedSet.subject || 'Chapter', questionCount: fixedSet.questionCount }]
    });
  }

  function populateRegistrationView(info) {
    const modeBadge = U.byId('reg-test-mode-badge');
    if (modeBadge) {
      modeBadge.className = 'badge ' + (info.badgeClass || 'badge-live');
      modeBadge.textContent = info.badgeText || 'Live Now';
    }

    const chapBadge = U.byId('reg-test-chapter-badge');
    if (chapBadge) {
      chapBadge.textContent = info.chapterLabel || 'NEET 2027 Chapter';
    }

    U.byId('reg-test-title').textContent = info.title;
    U.byId('reg-meta-duration').textContent = String(info.durationMinutes || 0) + ' Minutes';
    U.byId('reg-meta-questions').textContent = String(info.totalQuestions || 0) + ' Questions';
    U.byId('reg-meta-max-marks').textContent = String(info.maxMarks || 0) + ' Marks';
    U.byId('reg-meta-marking').textContent = U.formatMarkingScheme(info.positiveMarks, info.negativeMarks);

    const secRow = U.byId('reg-meta-sections');
    U.clearNode(secRow);
    (info.sections || []).forEach(function (sec) {
      secRow.appendChild(U.el('span', {
        className: 'section-chip',
        text: sec.name + (sec.questionCount ? (' • ' + sec.questionCount + ' Qs') : '')
      }));
    });

    // Dynamic NTA Instructions lines
    const instMarking = U.byId('inst-marking-line');
    if (instMarking) {
      U.clearNode(instMarking);
      const negText = Number(info.negativeMarks) > 0
        ? ('deducts -' + info.negativeMarks + ' mark(s)')
        : 'carries NO negative marking (0 deducted)';
      instMarking.appendChild(U.el('strong', { text: 'Marking Scheme: ' }));
      instMarking.appendChild(document.createTextNode(
        'Each correct answer awards +' + info.positiveMarks + ' mark(s), each incorrect answer ' +
        negText + ', and unattempted questions carry 0 marks.'
      ));
    }

    const instSaveMode = U.byId('inst-save-mode-line');
    if (instSaveMode) {
      U.clearNode(instSaveMode);
      instSaveMode.appendChild(U.el('strong', { text: 'Navigation & Saving: ' }));
      if (info.strictNtaSave) {
        instSaveMode.appendChild(document.createTextNode(
          'Strict NTA Save Mode is enabled — click "Save & Next" or "Save & Mark" to save your selected option before jumping to another question.'
        ));
      } else {
        instSaveMode.appendChild(document.createTextNode(
          'Selecting an option saves it automatically as you navigate using "Save & Next" or by tapping any question number in the palette.'
        ));
      }
    }

    // Reset form & pre-fill cleanly from active RAM Profile if signed in
    const form = U.byId('form-candidate-register');
    if (form) form.reset();

    const otherGroup = U.byId('group-student-exam-other');
    const otherInput = U.byId('input-student-exam-other');
    if (otherGroup) otherGroup.classList.add('hidden');
    if (otherInput) otherInput.required = false;

    const activeProf = (global.PortalProfile && typeof global.PortalProfile.getActiveProfile === 'function')
      ? global.PortalProfile.getActiveProfile()
      : null;

    if (activeProf) {
      if (activeProf.profileName) {
        U.byId('input-student-name').value = activeProf.profileName;
      }
      if (activeProf.age && Number(activeProf.age) >= 10) {
        U.byId('input-student-age').value = String(activeProf.age);
      }
      if (activeProf.targetExam) {
        const examSel = U.byId('select-student-exam');
        let matched = false;
        for (let i = 0; i < examSel.options.length; i++) {
          if (examSel.options[i].value === activeProf.targetExam) {
            examSel.value = activeProf.targetExam;
            matched = true;
            break;
          }
        }
        if (!matched) {
          examSel.value = 'OTHER';
          otherGroup.classList.remove('hidden');
          otherInput.required = true;
          otherInput.value = activeProf.targetExam;
        }
      }
    }

    clearRegError();
    U.byId('checkbox-agree-instructions').checked = false;
    U.byId('btn-start-exam').disabled = true;

    const backBtn = U.byId('btn-reg-back');
    if (backBtn) {
      backBtn.textContent = state.registrationOrigin === 'profile' ? 'Back to Profile' : 'Back to Schedule';
    }

    U.switchView('view-register');

    const nameEl = U.byId('input-student-name');
    if (nameEl && !nameEl.value) nameEl.focus();
  }

  function showRegError(msg) {
    const errBox = U.byId('reg-error-msg');
    if (!errBox) return;
    errBox.textContent = msg;
    errBox.classList.remove('hidden');
  }

  function clearRegError() {
    const errBox = U.byId('reg-error-msg');
    if (!errBox) return;
    errBox.textContent = '';
    errBox.classList.add('hidden');
  }

  async function handleRegistrationSubmit(ev) {
    ev.preventDefault();
    clearRegError();

    if (!state.selectedTarget) {
      showRegError('No test selected. Please go back and select a test.');
      return;
    }

    const nameVal = String(U.byId('input-student-name').value || '').replace(/\s+/g, ' ').trim();
    const ageRaw = String(U.byId('input-student-age').value || '').trim();
    const ageVal = Number(ageRaw);
    const examSelectVal = String(U.byId('select-student-exam').value || '').trim();
    const examOtherVal = String(U.byId('input-student-exam-other').value || '').replace(/\s+/g, ' ').trim();
    const agreed = Boolean(U.byId('checkbox-agree-instructions').checked);

    if (nameVal.length < 2 || nameVal.length > 80) {
      showRegError('Please enter your full name (2 to 80 characters).');
      U.byId('input-student-name').focus();
      return;
    }

    if (!ageRaw || !Number.isInteger(ageVal) || ageVal < 10 || ageVal > 99) {
      showRegError('Please enter a valid whole-number age between 10 and 99.');
      U.byId('input-student-age').focus();
      return;
    }

    let finalExam = examSelectVal;
    if (!examSelectVal) {
      showRegError('Please select your target exam.');
      U.byId('select-student-exam').focus();
      return;
    }

    if (examSelectVal === 'OTHER') {
      if (examOtherVal.length < 2 || examOtherVal.length > 80) {
        showRegError('Please enter your target exam name (2 to 80 characters).');
        U.byId('input-student-exam-other').focus();
        return;
      }
      finalExam = examOtherVal;
    }

    if (!agreed) {
      showRegError('Please tick the instructions declaration box before starting.');
      return;
    }

    if (state.selectedTarget.sourceType === 'scheduled') {
      const sched = U.computeTestScheduleState(state.selectedTarget.data, U.nowMs());
      if (!sched.canStart) {
        showRegError('Cannot start: ' + sched.scheduleText);
        return;
      }
    }

    const startBtn = U.byId('btn-start-exam');
    if (startBtn) startBtn.disabled = true;
    U.showLoader('Preparing your timed CBT exam paper...');

    try {
      const res = await API.startSession(
        state.selectedTarget.sourceType,
        state.selectedTarget.sourceId,
        nameVal,
        ageVal,
        finalExam
      );
      U.hideLoader();

      if (!res.session) {
        throw new Error('Server did not return exam session data. Please try again.');
      }

      if (res.profileId && res.profileName && global.PortalProfile) {
        global.PortalProfile.setActiveProfileSummary(res.profileId, res.profileName, ageVal, finalExam);
      }

      if (res.resumed) {
        U.toast('Unfinished exam session detected — resuming right where you left off.', 'info', 4200);
      }

      if (global.PortalCBT && typeof global.PortalCBT.startFromSession === 'function') {
        global.PortalCBT.startFromSession(res.session, {
          isResumed: Boolean(res.resumed),
          liveTakers: res.liveTakers || [],
          liveTakersCount: Number(res.liveTakersCount || 1),
          returnToProfile: state.registrationOrigin === 'profile'
        });
      } else {
        throw new Error('CBT exam engine is not loaded yet.');
      }
    } catch (err) {
      U.hideLoader();
      if (startBtn) startBtn.disabled = !U.byId('checkbox-agree-instructions').checked;
      const msg = (err && err.message) || 'Could not start the practice test. Please try again.';
      showRegError(msg);
      U.toast(msg, 'error', 5000);
    }
  }

  // --------------------------------------------------------------------------
  // 8. PUBLIC NAVIGATION
  // --------------------------------------------------------------------------
  async function openHome(options) {
    const opts = options || {};
    state.selectedTarget = null;
    if (!state.pendingResumeSessionId) {
      clearUrlHash();
    }
    U.switchView('view-home');

    if (opts.refresh) {
      await loadPublicCatalog(false);
    } else {
      renderBankOverviewStrip();
      renderTestsGrid();
    }
  }

  // --------------------------------------------------------------------------
  // 9. EVENT BINDINGS & APPLICATION BOOTSTRAP
  // --------------------------------------------------------------------------
  function bindHomeEvents() {
    // Filter tabs (All / Live / Upcoming / Completed)
    const tabsWrap = U.byId('home-filter-tabs');
    if (tabsWrap) {
      tabsWrap.addEventListener('click', function (ev) {
        const btn = ev.target.closest('[data-filter]');
        if (!btn) return;
        state.activeFilter = btn.dataset.filter || 'all';
        tabsWrap.querySelectorAll('.filter-tab').forEach(function (tab) {
          const active = tab === btn;
          tab.classList.toggle('active', active);
          tab.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderTestsGrid();
      });
    }

    const btnRefresh = U.byId('btn-refresh-tests');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', function () {
        loadPublicCatalog(true);
      });
    }

    // Top-Bar Profile button & Home overview Chapter Tree button
    const openProfileHandler = function () {
      if (global.PortalProfile && typeof global.PortalProfile.open === 'function') {
        global.PortalProfile.open({ refresh: false });
      } else {
        U.toast('Profile module is not loaded yet.', 'warning');
      }
    };

    const btnProfileTop = U.byId('btn-open-profile');
    const btnHomeChapters = U.byId('btn-home-open-chapters');
    if (btnProfileTop) btnProfileTop.addEventListener('click', openProfileHandler);
    if (btnHomeChapters) btnHomeChapters.addEventListener('click', openProfileHandler);

    // Top-Bar Admin button
    const btnAdmin = U.byId('btn-open-admin');
    if (btnAdmin) {
      btnAdmin.addEventListener('click', function () {
        if (global.PortalAdmin && typeof global.PortalAdmin.open === 'function') {
          global.PortalAdmin.open();
        } else {
          U.toast('Admin module is not loaded yet.', 'warning');
        }
      });
    }

    // Back from Registration -> Origin (Profile or Homepage)
    const btnRegBack = U.byId('btn-reg-back');
    if (btnRegBack) {
      btnRegBack.addEventListener('click', function () {
        if (state.registrationOrigin === 'profile' && global.PortalProfile) {
          global.PortalProfile.open({ refresh: false });
        } else {
          openHome({ refresh: false });
        }
      });
    }

    // Toggle "Other Exam" input
    const selectExam = U.byId('select-student-exam');
    const otherGroup = U.byId('group-student-exam-other');
    const otherInput = U.byId('input-student-exam-other');
    if (selectExam && otherGroup) {
      selectExam.addEventListener('change', function () {
        const isOther = selectExam.value === 'OTHER';
        otherGroup.classList.toggle('hidden', !isOther);
        if (otherInput) {
          otherInput.required = isOther;
          if (!isOther) otherInput.value = '';
        }
      });
    }

    const agreeCheckbox = U.byId('checkbox-agree-instructions');
    const startBtn = U.byId('btn-start-exam');
    if (agreeCheckbox && startBtn) {
      agreeCheckbox.addEventListener('change', function () {
        startBtn.disabled = !agreeCheckbox.checked;
      });
    }

    const regForm = U.byId('form-candidate-register');
    if (regForm) regForm.addEventListener('submit', handleRegistrationSubmit);
  }

  async function bootstrapApplication() {
    applyBranding();
    bindHomeEvents();
    startGlobalISTClock();

    if (global.PortalProfile && typeof global.PortalProfile.init === 'function') {
      global.PortalProfile.init();
    }
    if (global.PortalCBT && typeof global.PortalCBT.init === 'function') {
      global.PortalCBT.init();
    }
    if (global.PortalAdmin && typeof global.PortalAdmin.init === 'function') {
      global.PortalAdmin.init();
    }

    // CRITICAL: Check for accidental-refresh #exam/<sessionId> BEFORE showing Homepage
    const activeSessionId = extractExamSessionFromHash();
    if (activeSessionId && API.isConfigured()) {
      await attemptSeamlessExamRestore(activeSessionId);
      return;
    }

    U.switchView('view-home');
    await loadPublicCatalog(false);
  }

  document.addEventListener('DOMContentLoaded', bootstrapApplication);

  // --------------------------------------------------------------------------
  // 10. EXPORT PUBLIC NAMESPACE
  // --------------------------------------------------------------------------
  global.PortalHome = Object.freeze({
    openHome: openHome,
    refreshCatalog: function () { return loadPublicCatalog(false); },
    openRegistrationForScheduledTest: openRegistrationForScheduledTest,
    openRegistrationForFixedSet: openRegistrationForFixedSet,
    clearUrlHash: clearUrlHash
  });
})(window);