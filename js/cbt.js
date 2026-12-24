/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — CBT EXAM & REVISION ENGINE (Part 7 of 8)
 * ============================================================================
 * Supports TWO seamless modes in the exact Desktop & Mobile CBT interface:
 *  1. Timed CBT Mode (Fixed Chapter Tests & Scheduled/Random Tests):
 *     - Authoritative server-synced countdown & auto-submit at 00:00:00
 *     - Live debounced server auto-sync + #exam/<sessionId> refresh recovery
 *     - Live Accountability Pill ("N Live") + Non-Exiting Live Takers Modal
 *     - Persistent "Wrong: Nx" counter displayed in front of questions
 *  2. 3-Stage Chapter Revision Evaluation Mode:
 *     - Wrong ( Revision 1 ), Weak ( Revision 2 ), Last Before Correct ( Revision 3 )
 *     - Persistent "Wrong: Nx" counter displayed in front of every question
 *     - Partial or full "Evaluate" button (unattempted questions stay untouched)
 *
 * Security: 100% RAM-only, zero device storage, zero innerHTML, zero permissions.
 * ============================================================================
 */

'use strict';

(function (global) {
  const U = global.PortalUtils;
  const API = global.PortalAPI;
  const CFG = global.PORTAL_CONFIG || {};

  // --------------------------------------------------------------------------
  // 1. IN-RAM EXAM & REVISION STATE (CLEARED ON FINISH)
  // --------------------------------------------------------------------------
  const state = {
    initialized: false,
    active: false,
    submitting: false,

    // Mode Flags
    isRevisionMode: false,
    returnToProfile: false,

    // Timed Exam Identifiers
    sessionId: '',
    sourceType: 'scheduled',       // 'scheduled' | 'fixed' | 'revision'
    sourceId: '',
    profileId: '',
    serverStartMs: 0,
    serverDeadlineMs: 0,

    // Revision Mode Metadata
    revisionStage: '',             // 'wrong' | 'weak' | 'last'
    revisionStageLabel: '',
    revisionChapterId: '',
    revisionStartedAtMs: 0,

    student: null,
    test: null,
    sections: [],                  // [{ name, questions: [...] }]
    allQuestions: [],

    currentSectionIdx: 0,
    currentQuestionIdx: 0,

    // Committed in-RAM maps
    answers: {},                   // { [questionId]: 'A' | 'B' | 'C' | 'D' }
    states: {},                    // { [questionId]: 'not_visited' | 'not_answered' | 'answered' | 'marked' | 'answered_marked' }
    pendingSelection: '',          // Used only when test.strictNtaSave === true

    // Live Server Sync (Timed Mode)
    dirty: false,
    syncInFlight: false,
    syncQueued: false,
    debounceTimerId: null,
    heartbeatTimerId: null,

    // Live Takers Accountability (Timed Mode)
    liveTakers: [],
    liveTakersCount: 1,
    livePollTimerId: null,

    // Timer
    countdownTimerId: null,
    autoSubmitTriggered: false
  };

  // --------------------------------------------------------------------------
  // 2. LIFECYCLE GUARDS (ACCIDENTAL REFRESH & BACKGROUND SYNC)
  // --------------------------------------------------------------------------
  function handleBeforeUnload(ev) {
    if (!state.active || state.submitting) return;
    if (state.isRevisionMode && Object.keys(state.answers).length === 0) return;
    ev.preventDefault();
    ev.returnValue = '';
  }

  function handleVisibilityChange() {
    if (!state.active || state.submitting || state.isRevisionMode) return;
    if (document.visibilityState === 'hidden' && state.dirty) {
      triggerServerSync(true);
    }
  }

  function setActiveExamHash(sessionId) {
    if (!sessionId) return;
    const targetHash = '#exam/' + sessionId;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }

  function clearActiveExamHash() {
    if (global.PortalHome && typeof global.PortalHome.clearUrlHash === 'function') {
      global.PortalHome.clearUrlHash();
    } else if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function stopAllTimers() {
    if (state.countdownTimerId !== null) {
      window.clearInterval(state.countdownTimerId);
      state.countdownTimerId = null;
    }
    if (state.debounceTimerId !== null) {
      window.clearTimeout(state.debounceTimerId);
      state.debounceTimerId = null;
    }
    if (state.heartbeatTimerId !== null) {
      window.clearInterval(state.heartbeatTimerId);
      state.heartbeatTimerId = null;
    }
    if (state.livePollTimerId !== null) {
      window.clearInterval(state.livePollTimerId);
      state.livePollTimerId = null;
    }
  }

  function cleanupExamSession() {
    state.active = false;
    state.submitting = false;
    state.dirty = false;
    state.syncQueued = false;
    state.pendingSelection = '';
    stopAllTimers();
    closeMobileDrawer();
    closeSubmitConfirmModal();
    closeSubmitRetryModal();
    closeLiveTakersModal();
    if (!state.isRevisionMode) {
      clearActiveExamHash();
    }
  }

  // --------------------------------------------------------------------------
  // 3. DATA NORMALIZATION & SECTION GROUPING
  // --------------------------------------------------------------------------
  function groupQuestionsBySection(questions, configuredSections) {
    const groups = [];
    const groupMap = {};

    if (Array.isArray(configuredSections)) {
      configuredSections.forEach(function (sec) {
        const name = String(sec && sec.name ? sec.name : '').trim();
        if (name && !groupMap[name]) {
          const entry = { name: name, questions: [] };
          groupMap[name] = entry;
          groups.push(entry);
        }
      });
    }

    (questions || []).forEach(function (q) {
      const name = String(q.sectionName || 'General').trim() || 'General';
      if (!groupMap[name]) {
        const entry = { name: name, questions: [] };
        groupMap[name] = entry;
        groups.push(entry);
      }
      groupMap[name].questions.push(q);
    });

    return groups.filter(function (g) { return g.questions.length > 0; });
  }

  function getCurrentSection() {
    return state.sections[state.currentSectionIdx] || null;
  }

  function getCurrentQuestion() {
    const sec = getCurrentSection();
    return sec ? (sec.questions[state.currentQuestionIdx] || null) : null;
  }

  function getQuestionState(qId) {
    return state.states[qId] || 'not_visited';
  }

  function ensureCurrentQuestionVisited() {
    const q = getCurrentQuestion();
    if (!q) return;
    if (!state.states[q.questionId] || state.states[q.questionId] === 'not_visited') {
      state.states[q.questionId] = state.answers[q.questionId] ? 'answered' : 'not_answered';
    }
  }

  // --------------------------------------------------------------------------
  // 4A. START TIMED CBT EXAM (FIXED CHAPTER TEST OR SCHEDULED RANDOM TEST)
  // --------------------------------------------------------------------------
  function startFromSession(sessionPayload, options) {
    const opts = options || {};
    if (!sessionPayload || !sessionPayload.sessionId) {
      U.toast('Invalid exam session payload.', 'error');
      return;
    }

    stopAllTimers();

    const questions = Array.isArray(sessionPayload.questions) ? sessionPayload.questions : [];
    const test = sessionPayload.test || {};
    const sections = groupQuestionsBySection(questions, test.sections);

    if (sections.length === 0) {
      U.toast('This test contains no questions.', 'error');
      if (global.PortalHome) global.PortalHome.openHome({ refresh: true });
      return;
    }

    state.active = true;
    state.submitting = false;
    state.isRevisionMode = false;
    state.returnToProfile = Boolean(opts.returnToProfile || sessionPayload.sourceType === 'fixed');
    state.autoSubmitTriggered = false;

    state.sessionId = String(sessionPayload.sessionId);
    state.sourceType = String(sessionPayload.sourceType || test.sourceType || 'scheduled');
    state.sourceId = String(sessionPayload.sourceId || test.sourceId || test.testId || '');
    state.profileId = String(sessionPayload.profileId || '');
    state.serverStartMs = Number(sessionPayload.serverStartMs || U.nowMs());
    state.serverDeadlineMs = Number(sessionPayload.serverDeadlineMs || (U.nowMs() + 60000));

    state.revisionStage = '';
    state.revisionStageLabel = '';
    state.revisionChapterId = '';
    state.revisionStartedAtMs = 0;

    state.student = sessionPayload.student || { name: 'Candidate', age: 0, exam: '' };
    state.test = test;
    state.sections = sections;
    state.allQuestions = questions;

    state.answers = Object.assign({}, sessionPayload.answers || {});
    state.states = Object.assign({}, sessionPayload.states || {});

    state.allQuestions.forEach(function (q) {
      if (!state.states[q.questionId]) {
        state.states[q.questionId] = state.answers[q.questionId] ? 'answered' : 'not_visited';
      }
    });

    const secIdx = Number(sessionPayload.lastSectionIndex || 0);
    state.currentSectionIdx = Math.max(0, Math.min(sections.length - 1, Number.isInteger(secIdx) ? secIdx : 0));
    const activeSec = sections[state.currentSectionIdx];
    const qIdx = Number(sessionPayload.lastQuestionIndex || 0);
    state.currentQuestionIdx = Math.max(0, Math.min(activeSec.questions.length - 1, Number.isInteger(qIdx) ? qIdx : 0));

    state.pendingSelection = '';
    state.dirty = false;
    state.syncInFlight = false;
    state.syncQueued = false;

    state.liveTakers = Array.isArray(opts.liveTakers) ? opts.liveTakers : [];
    state.liveTakersCount = Math.max(1, Number(opts.liveTakersCount || state.liveTakers.length || 1));

    ensureCurrentQuestionVisited();

    // Lock active tab URL fragment so accidental refresh stays inside this exact test
    setActiveExamHash(state.sessionId);

    // Header chrome for Timed Exam Mode
    U.byId('exam-test-title').textContent = test.title || 'NEET Practice Test';
    U.byId('exam-student-pill').textContent = state.student.name + (state.student.exam ? (' • ' + state.student.exam) : '');
    U.byId('exam-q-marks-badge').textContent = U.formatMarkingScheme(test.positiveMarks, test.negativeMarks);
    U.byId('exam-timer-label').textContent = 'Time Left';
    U.byId('btn-exam-submit-open').textContent = 'Submit';
    U.byId('btn-exam-submit-sidebar').textContent = 'Submit Final Test';

    // Show Live Takers accountability pill
    U.byId('btn-exam-live-takers').classList.remove('hidden');
    updateLiveTakersBadge(state.liveTakersCount);

    setSyncBadge('Saved', 'saved');

    U.switchView('view-exam');
    renderFullExamUI();

    startExamCountdown();
    startSyncHeartbeat();
    startLiveTakersPolling();

    if (opts.isResumed) {
      U.toast('Restored your live exam session right where you left off.', 'info', 3400);
    }
  }

  // --------------------------------------------------------------------------
  // 4B. START 3-STAGE CHAPTER REVISION MODE (WRONG / WEAK / LAST -> CORRECT)
  // --------------------------------------------------------------------------
  function startFromRevisionSession(revPayload) {
    if (!revPayload || !Array.isArray(revPayload.questions) || revPayload.questions.length === 0) {
      U.toast('No questions available in this revision section.', 'warning');
      return;
    }

    stopAllTimers();

    const test = revPayload.test || {};
    const questions = revPayload.questions;
    const sections = groupQuestionsBySection(questions, test.sections);

    state.active = true;
    state.submitting = false;
    state.isRevisionMode = true;
    state.returnToProfile = true;
    state.autoSubmitTriggered = false;

    state.sessionId = '';
    state.sourceType = 'revision';
    state.sourceId = String(test.sourceId || '');
    state.profileId = String(revPayload.profileId || '');
    state.serverStartMs = 0;
    state.serverDeadlineMs = 0;

    state.revisionStage = String(revPayload.stage || 'wrong');
    state.revisionStageLabel = String(revPayload.stageLabel || 'Revision');
    state.revisionChapterId = String(revPayload.chapterId || '');
    state.revisionStartedAtMs = Date.now();

    state.student = revPayload.student || { name: 'Candidate', age: 0, exam: '' };
    state.test = test;
    state.sections = sections;
    state.allQuestions = questions;

    state.answers = {};
    state.states = {};
    state.allQuestions.forEach(function (q) {
      state.states[q.questionId] = 'not_visited';
    });

    state.currentSectionIdx = 0;
    state.currentQuestionIdx = 0;
    state.pendingSelection = '';
    state.dirty = false;
    state.liveTakers = [];
    state.liveTakersCount = 0;

    ensureCurrentQuestionVisited();

    // Header chrome tailored cleanly for Revision Evaluation Mode
    U.byId('exam-test-title').textContent = (revPayload.chapterName || 'Chapter') + ' — ' + state.revisionStageLabel;
    U.byId('exam-student-pill').textContent = state.student.name;
    U.byId('exam-q-marks-badge').textContent = 'Revision • +4 / -1';
    U.byId('exam-timer-label').textContent = 'Elapsed';
    U.byId('btn-exam-submit-open').textContent = 'Evaluate';
    U.byId('btn-exam-submit-sidebar').textContent = 'Evaluate Attempted';

    // Hide Live Takers pill in personal revision mode
    U.byId('btn-exam-live-takers').classList.add('hidden');
    setSyncBadge('Revision Mode', 'saved');

    U.switchView('view-exam');
    renderFullExamUI();
    startRevisionElapsedTimer();

    U.toast(
      'Attempt any number of questions and tap Evaluate — unattempted questions remain untouched.',
      'info',
      4500
    );
  }

  // --------------------------------------------------------------------------
  // 5. LIVE ACCOUNTABILITY PILL & NON-EXITING LIVE TAKERS MODAL
  // --------------------------------------------------------------------------
  function updateLiveTakersBadge(count) {
    state.liveTakersCount = Math.max(1, Number(count || 1));
    const elCount = U.byId('exam-live-count');
    if (elCount) {
      elCount.textContent = state.liveTakersCount + ' Live';
    }
  }

  function startLiveTakersPolling() {
    if (state.livePollTimerId !== null) {
      window.clearInterval(state.livePollTimerId);
    }
    const pollMs = Number(CFG.LIVE_TAKERS_POLL_MS) || 25000;
    state.livePollTimerId = window.setInterval(function () {
      if (!state.active || state.submitting || state.isRevisionMode) return;
      if (document.visibilityState === 'hidden') return;
      fetchLiveTakers(false);
    }, pollMs);
  }

  async function fetchLiveTakers(renderModalIfOpen) {
    if (!state.active || state.isRevisionMode || !state.sessionId) return;
    try {
      const res = await API.getLiveTakers(state.sessionId, state.sourceType, state.sourceId);
      state.liveTakers = Array.isArray(res.liveTakers) ? res.liveTakers : [];
      updateLiveTakersBadge(res.liveTakersCount || state.liveTakers.length || 1);

      const modal = U.byId('modal-live-takers');
      if (renderModalIfOpen || (modal && !modal.classList.contains('hidden'))) {
        renderLiveTakersModalList();
      }
    } catch (e) {
      // Non-blocking background poll
    }
  }

  function openLiveTakersModal() {
    if (!state.active || state.isRevisionMode) return;
    renderLiveTakersModalList();
    const modal = U.byId('modal-live-takers');
    if (modal) modal.classList.remove('hidden');
    fetchLiveTakers(true);
  }

  function closeLiveTakersModal() {
    const modal = U.byId('modal-live-takers');
    if (modal) modal.classList.add('hidden');
  }

  function renderLiveTakersModalList() {
    const container = U.byId('modal-live-takers-list');
    const titleEl = U.byId('modal-live-title');
    if (!container) return;

    U.clearNode(container);

    const list = state.liveTakers.length > 0
      ? state.liveTakers
      : [{
          studentName: state.student ? state.student.name : 'You',
          answeredCount: Object.keys(state.answers).length,
          totalQuestions: state.allQuestions.length,
          startedAtIST: U.formatISTDateTime(state.serverStartMs),
          isSelf: true
        }];

    if (titleEl) {
      titleEl.textContent = 'Live Exam Takers (' + list.length + ')';
    }

    const frag = document.createDocumentFragment();
    list.forEach(function (taker) {
      const nameText = taker.studentName + (taker.isSelf ? ' (You)' : '');
      const progText = 'Answered: ' + taker.answeredCount + (taker.totalQuestions ? (' / ' + taker.totalQuestions) : '');

      frag.appendChild(U.el('div', {
        className: 'live-taker-row' + (taker.isSelf ? ' live-taker-self' : '')
      }, [
        U.el('div', null, [
          U.el('div', { className: 'live-taker-name', text: nameText }),
          U.el('div', { className: 'badge badge-live', text: 'Live Now' })
        ]),
        U.el('div', { className: 'live-taker-meta' }, [
          U.el('div', null, [U.el('strong', { text: progText })]),
          U.el('div', { text: 'Started: ' + (taker.startedAtIST || '--') })
        ])
      ]));
    });

    container.appendChild(frag);
  }

  // --------------------------------------------------------------------------
  // 6. LIVE SERVER AUTO-SAVE ENGINE (TIMED MODE ONLY)
  // --------------------------------------------------------------------------
  function setSyncBadge(text, mode) {
    const pill = U.byId('exam-sync-status');
    if (!pill) return;
    pill.textContent = text;
    pill.className = 'sync-pill ' + (
      mode === 'syncing' ? 'sync-syncing' : (mode === 'error' ? 'sync-error' : 'sync-saved')
    );
  }

  function scheduleServerSync(immediate) {
    if (!state.active || state.submitting || state.isRevisionMode) return;
    state.dirty = true;

    if (state.debounceTimerId !== null) {
      window.clearTimeout(state.debounceTimerId);
      state.debounceTimerId = null;
    }

    if (immediate) {
      triggerServerSync(false);
      return;
    }

    setSyncBadge('Saving...', 'syncing');
    const delay = Number(CFG.AUTO_SYNC_DEBOUNCE_MS) || 3500;
    state.debounceTimerId = window.setTimeout(function () {
      state.debounceTimerId = null;
      triggerServerSync(false);
    }, delay);
  }

  async function triggerServerSync(silentOnError) {
    if (!state.active || state.submitting || state.isRevisionMode || !state.sessionId) return;
    if (!state.dirty) return;

    if (state.syncInFlight) {
      state.syncQueued = true;
      return;
    }

    state.syncInFlight = true;
    state.syncQueued = false;
    state.dirty = false;
    setSyncBadge('Syncing...', 'syncing');

    const answersSnapshot = Object.assign({}, state.answers);
    const statesSnapshot = Object.assign({}, state.states);
    const secIdxSnapshot = state.currentSectionIdx;
    const qIdxSnapshot = state.currentQuestionIdx;

    try {
      const res = await API.syncSession(
        state.sessionId,
        answersSnapshot,
        statesSnapshot,
        secIdxSnapshot,
        qIdxSnapshot
      );

      state.syncInFlight = false;
      if (!state.active || state.submitting) return;

      if (res.liveTakersCount) {
        updateLiveTakersBadge(res.liveTakersCount);
      }

      if (res.alreadySubmitted) {
        handleExternalAutoFinalize('This exam session was already submitted on the server.');
        return;
      }

      if (res.timeExpired) {
        triggerAutoSubmitOnTimeUp();
        return;
      }

      if (state.dirty || state.syncQueued) {
        state.dirty = true;
        state.syncQueued = false;
        scheduleServerSync(false);
      } else {
        setSyncBadge('Saved', 'saved');
      }
    } catch (err) {
      state.syncInFlight = false;
      state.dirty = true;
      setSyncBadge('Sync Pending', 'error');

      if (!silentOnError && err && err.isAppError) {
        U.toast(err.message || 'Server sync issue.', 'warning', 3500);
      }
    }
  }

  function startSyncHeartbeat() {
    if (state.heartbeatTimerId !== null) {
      window.clearInterval(state.heartbeatTimerId);
    }
    const interval = Number(CFG.AUTO_SYNC_HEARTBEAT_MS) || 45000;
    state.heartbeatTimerId = window.setInterval(function () {
      if (state.active && !state.submitting && !state.isRevisionMode && state.dirty && !state.syncInFlight) {
        triggerServerSync(true);
      }
    }, interval);
  }

  // --------------------------------------------------------------------------
  // 7. TIMERS (SERVER COUNTDOWN IN EXAM MODE | ELAPSED CLOCK IN REVISION MODE)
  // --------------------------------------------------------------------------
  function startExamCountdown() {
    if (state.countdownTimerId !== null) {
      window.clearInterval(state.countdownTimerId);
    }

    const updateTimer = function () {
      if (!state.active || state.isRevisionMode) return;

      const remainingMs = state.serverDeadlineMs - U.nowMs();
      const timerEl = U.byId('exam-timer');
      const boxEl = U.byId('exam-timer-box');

      if (timerEl) timerEl.textContent = U.formatCountdown(Math.max(0, remainingMs));

      if (boxEl) {
        boxEl.classList.remove('timer-warning', 'timer-danger', 'timer-revision');
        if (remainingMs <= 5 * 60 * 1000) {
          boxEl.classList.add('timer-danger');
        } else if (remainingMs <= 15 * 60 * 1000) {
          boxEl.classList.add('timer-warning');
        }
      }

      if (remainingMs <= 0 && !state.autoSubmitTriggered) {
        triggerAutoSubmitOnTimeUp();
      }
    };

    updateTimer();
    state.countdownTimerId = window.setInterval(updateTimer, 500);
  }

  function startRevisionElapsedTimer() {
    if (state.countdownTimerId !== null) {
      window.clearInterval(state.countdownTimerId);
    }

    const boxEl = U.byId('exam-timer-box');
    if (boxEl) {
      boxEl.classList.remove('timer-warning', 'timer-danger');
      boxEl.classList.add('timer-revision');
    }

    const updateElapsed = function () {
      if (!state.active || !state.isRevisionMode) return;
      const elapsedMs = Math.max(0, Date.now() - state.revisionStartedAtMs);
      const timerEl = U.byId('exam-timer');
      if (timerEl) timerEl.textContent = U.formatCountdown(elapsedMs);
    };

    updateElapsed();
    state.countdownTimerId = window.setInterval(updateElapsed, 1000);
  }

  function triggerAutoSubmitOnTimeUp() {
    if (state.autoSubmitTriggered || state.submitting || state.isRevisionMode) return;
    state.autoSubmitTriggered = true;

    commitPendingSelectionIfAny();
    closeSubmitConfirmModal();
    closeMobileDrawer();
    closeLiveTakersModal();

    U.toast('Time is up! Automatically submitting your exam...', 'warning', 4500);
    executeFinalSubmission(true);
  }

  async function handleExternalAutoFinalize(msg) {
    if (state.submitting) return;
    state.submitting = true;
    stopAllTimers();
    U.showLoader(msg || 'Fetching official scorecard...');
    try {
      const res = await API.resumeSession(state.sessionId);
      U.hideLoader();
      cleanupExamSession();
      if (res.scorecard) {
        openPostExamScorecard(res.scorecard);
      } else if (global.PortalHome) {
        global.PortalHome.openHome({ refresh: true });
      }
    } catch (e) {
      U.hideLoader();
      cleanupExamSession();
      if (global.PortalHome) global.PortalHome.openHome({ refresh: true });
    }
  }

  // --------------------------------------------------------------------------
  // 8. QUESTION SELECTION, 5-STATE NTA PALETTE LOGIC & NAVIGATION
  // --------------------------------------------------------------------------
  function getEffectiveSelectedOption(qId) {
    if (!state.isRevisionMode && state.test && state.test.strictNtaSave && state.pendingSelection) {
      return state.pendingSelection;
    }
    return state.answers[qId] || '';
  }

  function commitPendingSelectionIfAny() {
    const q = getCurrentQuestion();
    if (!q || state.isRevisionMode || !state.test || !state.test.strictNtaSave) return;
    if (state.pendingSelection) {
      state.answers[q.questionId] = state.pendingSelection;
      const curState = getQuestionState(q.questionId);
      state.states[q.questionId] = (curState === 'marked' || curState === 'answered_marked')
        ? 'answered_marked'
        : 'answered';
      state.pendingSelection = '';
      state.dirty = true;
    }
  }

  function handleOptionClick(optKey) {
    const q = getCurrentQuestion();
    if (!q || !state.active || state.submitting) return;

    if (!state.isRevisionMode && state.test && state.test.strictNtaSave) {
      state.pendingSelection = optKey;
      renderOptionsOnly();
      return;
    }

    state.answers[q.questionId] = optKey;
    const prevState = getQuestionState(q.questionId);
    state.states[q.questionId] = (prevState === 'marked' || prevState === 'answered_marked')
      ? 'answered_marked'
      : 'answered';

    renderOptionsOnly();
    renderSectionTabs();
    renderPalettesAndCounts();
    scheduleServerSync(false);
  }

  function handleClearResponse() {
    const q = getCurrentQuestion();
    if (!q || !state.active || state.submitting) return;

    const hadSaved = Boolean(state.answers[q.questionId]);
    const hadPending = Boolean(state.pendingSelection);
    const prevState = getQuestionState(q.questionId);

    delete state.answers[q.questionId];
    state.pendingSelection = '';
    state.states[q.questionId] = 'not_answered';

    renderOptionsOnly();
    renderSectionTabs();
    renderPalettesAndCounts();

    if (hadSaved || prevState !== 'not_answered') {
      scheduleServerSync(false);
    } else if (!hadPending) {
      U.toast('No option selected to clear.', 'info', 1800);
    }
  }

  function handleSaveAndNext() {
    const q = getCurrentQuestion();
    if (!q || !state.active || state.submitting) return;

    const chosen = getEffectiveSelectedOption(q.questionId);
    if (chosen) {
      state.answers[q.questionId] = chosen;
      state.states[q.questionId] = 'answered';
    } else if (getQuestionState(q.questionId) !== 'marked') {
      state.states[q.questionId] = 'not_answered';
    }
    state.pendingSelection = '';

    const movedToNewSection = advanceToNextQuestion();
    renderFullExamUI();
    scheduleServerSync(movedToNewSection);
  }

  function handleSaveAndMark() {
    const q = getCurrentQuestion();
    if (!q || !state.active || state.submitting) return;

    const chosen = getEffectiveSelectedOption(q.questionId);
    if (!chosen) {
      U.toast('Select an option first to Save & Mark, or tap Mark Review.', 'warning', 2800);
      return;
    }

    state.answers[q.questionId] = chosen;
    state.states[q.questionId] = 'answered_marked';
    state.pendingSelection = '';

    const movedToNewSection = advanceToNextQuestion();
    renderFullExamUI();
    scheduleServerSync(movedToNewSection);
  }

  function handleMarkForReview() {
    const q = getCurrentQuestion();
    if (!q || !state.active || state.submitting) return;

    if (state.answers[q.questionId]) {
      state.states[q.questionId] = 'answered_marked';
    } else {
      state.states[q.questionId] = 'marked';
    }
    state.pendingSelection = '';

    const movedToNewSection = advanceToNextQuestion();
    renderFullExamUI();
    scheduleServerSync(movedToNewSection);
  }

  function advanceToNextQuestion() {
    const sec = getCurrentSection();
    if (!sec) return false;

    if (state.currentQuestionIdx < sec.questions.length - 1) {
      state.currentQuestionIdx += 1;
      ensureCurrentQuestionVisited();
      return false;
    }

    if (state.currentSectionIdx < state.sections.length - 1) {
      state.currentSectionIdx += 1;
      state.currentQuestionIdx = 0;
      ensureCurrentQuestionVisited();
      return true;
    }

    U.toast(
      state.isRevisionMode
        ? 'Reached the last question. Tap Evaluate whenever you are ready.'
        : 'Reached the final question. Tap Submit when you are ready.',
      'info',
      2600
    );
    return true;
  }

  function handlePreviousQuestion() {
    if (!state.active || state.submitting) return;
    state.pendingSelection = '';

    let sectionChanged = false;
    if (state.currentQuestionIdx > 0) {
      state.currentQuestionIdx -= 1;
    } else if (state.currentSectionIdx > 0) {
      state.currentSectionIdx -= 1;
      const prevSec = getCurrentSection();
      state.currentQuestionIdx = Math.max(0, prevSec.questions.length - 1);
      sectionChanged = true;
    } else {
      return;
    }

    ensureCurrentQuestionVisited();
    renderFullExamUI();
    scheduleServerSync(sectionChanged && state.dirty);
  }

  function jumpToSection(targetSecIdx) {
    if (!state.active || state.submitting) return;
    if (targetSecIdx < 0 || targetSecIdx >= state.sections.length) return;
    if (targetSecIdx === state.currentSectionIdx) return;

    state.pendingSelection = '';
    state.currentSectionIdx = targetSecIdx;
    state.currentQuestionIdx = 0;
    ensureCurrentQuestionVisited();
    closeMobileDrawer();

    renderFullExamUI();
    scheduleServerSync(true);
  }

  function jumpToQuestionInCurrentSection(targetQIdx) {
    const sec = getCurrentSection();
    if (!sec || !state.active || state.submitting) return;
    if (targetQIdx < 0 || targetQIdx >= sec.questions.length) return;

    state.pendingSelection = '';
    state.currentQuestionIdx = targetQIdx;
    ensureCurrentQuestionVisited();
    closeMobileDrawer();

    renderFullExamUI();
    scheduleServerSync(false);
  }

  // --------------------------------------------------------------------------
  // 9. DOM RENDERERS (DESKTOP SPLIT-GRID + MOBILE SINGLE-LINE & BOTTOM STRIP)
  // --------------------------------------------------------------------------
  function renderFullExamUI() {
    renderSectionTabs();
    renderActiveQuestion();
    renderPalettesAndCounts();
    updateNavButtonsState();
  }

  function renderSectionTabs() {
    const tabsContainer = U.byId('exam-section-tabs');
    if (!tabsContainer) return;
    U.clearNode(tabsContainer);

    const frag = document.createDocumentFragment();
    state.sections.forEach(function (sec, idx) {
      let answeredCount = 0;
      sec.questions.forEach(function (q) {
        if (state.answers[q.questionId]) answeredCount += 1;
      });

      const isActive = idx === state.currentSectionIdx;
      const tabBtn = U.el('button', {
        type: 'button',
        className: 'exam-section-tab' + (isActive ? ' active' : ''),
        role: 'tab',
        'aria-selected': isActive ? 'true' : 'false',
        onClick: function () { jumpToSection(idx); }
      }, [
        document.createTextNode(sec.name),
        U.el('span', {
          className: 'sec-tab-count',
          text: answeredCount + '/' + sec.questions.length
        })
      ]);

      frag.appendChild(tabBtn);
    });

    tabsContainer.appendChild(frag);

    const activeTab = tabsContainer.querySelector('.exam-section-tab.active');
    if (activeTab && typeof tabsContainer.scrollTo === 'function') {
      const targetLeft = activeTab.offsetLeft - (tabsContainer.clientWidth / 2) + (activeTab.offsetWidth / 2);
      tabsContainer.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }

  function renderActiveQuestion() {
    const sec = getCurrentSection();
    const q = getCurrentQuestion();
    if (!sec || !q) return;

    const displayNum = state.currentQuestionIdx + 1;
    U.byId('exam-q-number').textContent = 'Question ' + displayNum + ' of ' + sec.questions.length;
    U.byId('exam-q-section-tag').textContent = sec.name;

    // Optional Topic badge
    const topicEl = U.byId('exam-q-topic-tag');
    if (topicEl) {
      if (q.topicName && q.topicName !== 'General') {
        topicEl.textContent = q.topicName;
        topicEl.classList.remove('hidden');
      } else {
        topicEl.classList.add('hidden');
      }
    }

    // Persistent Wrong Counter Badge displayed directly in front of the question
    const wrongEl = U.byId('exam-q-wrong-count');
    if (wrongEl) {
      const wc = Number(q.wrongCount || 0);
      if (state.isRevisionMode || wc > 0) {
        wrongEl.textContent = 'Wrong: ' + wc + 'x';
        wrongEl.classList.remove('hidden');
      } else {
        wrongEl.classList.add('hidden');
      }
    }

    // Question text via Zero-CDN Science Parser
    U.renderScienceText(U.byId('exam-q-text'), q.questionText || '');

    // Optional Diagram (strictly validated sealed data URI or assets/diagrams/)
    const diagWrap = U.byId('exam-q-diagram-wrap');
    const diagImg = U.byId('exam-q-diagram-img');
    if (q.diagramData) {
      const check = U.normalizeAndValidateDiagram(q.diagramData);
      if (check.ok && check.value) {
        diagImg.src = check.value;
        diagImg.alt = 'Diagram for Question ' + displayNum;
        diagWrap.classList.remove('hidden');
      } else {
        diagImg.removeAttribute('src');
        diagWrap.classList.add('hidden');
      }
    } else {
      diagImg.removeAttribute('src');
      diagWrap.classList.add('hidden');
    }

    renderOptionsOnly();

    const scrollBox = U.byId('exam-q-scroll');
    if (scrollBox) scrollBox.scrollTop = 0;
  }

  function renderOptionsOnly() {
    const q = getCurrentQuestion();
    const list = U.byId('exam-options-list');
    if (!q || !list) return;

    U.clearNode(list);
    const selectedOpt = getEffectiveSelectedOption(q.questionId);
    const opts = q.options || {};
    const frag = document.createDocumentFragment();

    ['A', 'B', 'C', 'D'].forEach(function (key) {
      const isSelected = selectedOpt === key;
      const textSpan = U.el('span', { className: 'option-text' });
      U.renderScienceText(textSpan, opts[key] || '');

      frag.appendChild(U.el('button', {
        type: 'button',
        className: 'option-card' + (isSelected ? ' selected' : ''),
        role: 'radio',
        'aria-checked': isSelected ? 'true' : 'false',
        onClick: function () { handleOptionClick(key); }
      }, [
        U.el('span', { className: 'option-key', text: key }),
        textSpan
      ]));
    });

    list.appendChild(frag);
  }

  function computeOverallPaletteCounts() {
    const counts = {
      answered: 0,
      not_answered: 0,
      not_visited: 0,
      marked: 0,
      answered_marked: 0
    };
    state.allQuestions.forEach(function (q) {
      const st = getQuestionState(q.questionId);
      if (counts[st] !== undefined) counts[st] += 1;
      else counts.not_visited += 1;
    });
    return counts;
  }

  function buildPalettePill(q, idxInSection, isCurrent) {
    const st = getQuestionState(q.questionId);
    return U.el('button', {
      type: 'button',
      className: 'q-pill state-' + st + (isCurrent ? ' is-current' : ''),
      'aria-label': 'Question ' + (idxInSection + 1) + ', ' + st.replace('_', ' '),
      'aria-current': isCurrent ? 'step' : null,
      text: String(idxInSection + 1),
      onClick: function () { jumpToQuestionInCurrentSection(idxInSection); }
    });
  }

  function renderPalettesAndCounts() {
    const sec = getCurrentSection();
    if (!sec) return;

    const counts = computeOverallPaletteCounts();
    U.byId('palette-count-answered').textContent = String(counts.answered);
    U.byId('palette-count-not-answered').textContent = String(counts.not_answered);
    U.byId('palette-count-not-visited').textContent = String(counts.not_visited);
    U.byId('palette-count-marked').textContent = String(counts.marked);
    U.byId('palette-count-answered-marked').textContent = String(counts.answered_marked);

    const sidebarHeader = U.byId('exam-sidebar-section-title');
    if (sidebarHeader) {
      sidebarHeader.textContent = sec.name + ' (' + sec.questions.length + ')';
    }

    const desktopGrid = U.byId('exam-desktop-palette-grid');
    if (desktopGrid) {
      U.clearNode(desktopGrid);
      const dFrag = document.createDocumentFragment();
      sec.questions.forEach(function (q, idx) {
        dFrag.appendChild(buildPalettePill(q, idx, idx === state.currentQuestionIdx));
      });
      desktopGrid.appendChild(dFrag);
    }

    const mobileStrip = U.byId('exam-mobile-palette-strip');
    if (mobileStrip) {
      U.clearNode(mobileStrip);
      const mFrag = document.createDocumentFragment();
      let activeMobilePill = null;

      sec.questions.forEach(function (q, idx) {
        const isCurrent = idx === state.currentQuestionIdx;
        const pill = buildPalettePill(q, idx, isCurrent);
        if (isCurrent) activeMobilePill = pill;
        mFrag.appendChild(pill);
      });
      mobileStrip.appendChild(mFrag);

      if (activeMobilePill && typeof mobileStrip.scrollTo === 'function') {
        const targetLeft = activeMobilePill.offsetLeft - (mobileStrip.clientWidth / 2) + (activeMobilePill.offsetWidth / 2);
        mobileStrip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
      }
    }

    const drawer = U.byId('exam-mobile-grid-drawer');
    if (drawer && !drawer.classList.contains('hidden')) {
      renderMobileDrawerContent();
    }
  }

  function renderMobileDrawerContent() {
    const sec = getCurrentSection();
    if (!sec) return;

    U.byId('mobile-drawer-title').textContent = sec.name + ' (' + sec.questions.length + ' Questions)';

    let ans = 0;
    let notAns = 0;
    let marked = 0;
    let notVis = 0;
    sec.questions.forEach(function (q) {
      const st = getQuestionState(q.questionId);
      if (st === 'answered' || st === 'answered_marked') ans += 1;
      else if (st === 'marked') marked += 1;
      else if (st === 'not_answered') notAns += 1;
      else notVis += 1;
    });

    const countsRow = U.byId('mobile-drawer-counts');
    U.clearNode(countsRow);
    countsRow.appendChild(U.el('span', { className: 'text-green', text: 'Answered: ' + ans }));
    countsRow.appendChild(U.el('span', { className: 'text-red', text: 'Not Answered: ' + notAns }));
    countsRow.appendChild(U.el('span', { text: 'Marked Only: ' + marked }));
    countsRow.appendChild(U.el('span', { className: 'text-muted', text: 'Not Visited: ' + notVis }));

    const drawerGrid = U.byId('exam-mobile-drawer-grid');
    U.clearNode(drawerGrid);
    const frag = document.createDocumentFragment();
    sec.questions.forEach(function (q, idx) {
      frag.appendChild(buildPalettePill(q, idx, idx === state.currentQuestionIdx));
    });
    drawerGrid.appendChild(frag);
  }

  function openMobileDrawer() {
    const drawer = U.byId('exam-mobile-grid-drawer');
    const toggleBtn = U.byId('btn-mobile-grid-toggle');
    if (!drawer) return;
    renderMobileDrawerContent();
    drawer.classList.remove('hidden');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileDrawer() {
    const drawer = U.byId('exam-mobile-grid-drawer');
    const toggleBtn = U.byId('btn-mobile-grid-toggle');
    if (drawer) drawer.classList.add('hidden');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
  }

  function updateNavButtonsState() {
    const prevBtn = U.byId('btn-q-prev');
    if (prevBtn) {
      prevBtn.disabled = (state.currentSectionIdx === 0 && state.currentQuestionIdx === 0);
    }
  }

  // --------------------------------------------------------------------------
  // 10. SUBMIT / EVALUATE CONFIRMATION, GRADING & WEAK-SIGNAL RETRY HANDLING
  // --------------------------------------------------------------------------
  function openSubmitConfirmModal() {
    if (!state.active || state.submitting) return;

    commitPendingSelectionIfAny();
    renderPalettesAndCounts();

    const answeredTotal = Object.keys(state.answers).length;

    if (state.isRevisionMode && answeredTotal === 0) {
      U.toast('Attempt at least 1 question before clicking Evaluate, or click Back to Profile.', 'warning', 3600);
      // Offer clean exit if they opened revision just to look
      U.openConfirmModal({
        title: 'Exit Revision Without Evaluating?',
        message: 'You have not attempted any questions yet. Exit back to your Profile without changing any question stages or wrong counts?',
        confirmLabel: 'Back to Profile',
        confirmClass: 'btn-primary'
      }).then(function (ok) {
        if (ok) {
          const chapId = state.revisionChapterId;
          cleanupExamSession();
          if (global.PortalProfile) {
            global.PortalProfile.open({ refresh: false, tab: 'chapters', expandChapterId: chapId });
          }
        }
      });
      return;
    }

    const titleEl = U.byId('modal-submit-title');
    const descEl = U.byId('modal-submit-desc');
    const confirmBtn = U.byId('btn-modal-submit-confirm');

    if (state.isRevisionMode) {
      const untouched = Math.max(0, state.allQuestions.length - answeredTotal);
      if (titleEl) titleEl.textContent = 'Evaluate ' + state.revisionStageLabel + '?';
      if (descEl) {
        descEl.textContent =
          'Only the ' + answeredTotal + ' attempted question(s) will be graded and have their revision stage or wrong count updated. ' +
          'The remaining ' + untouched + ' unattempted question(s) will stay completely untouched.';
      }
      if (confirmBtn) confirmBtn.textContent = 'Confirm Evaluate (' + answeredTotal + ' Qs)';
    } else {
      if (titleEl) titleEl.textContent = 'Submit Practice Test?';
      if (descEl) descEl.textContent = 'Review your section-wise question status before final submission. Once submitted, responses are locked and graded.';
      if (confirmBtn) confirmBtn.textContent = 'Confirm Final Submit';
    }

    const tbody = U.byId('modal-submit-summary-body');
    if (tbody) {
      U.clearNode(tbody);
      let grandTotal = 0;
      let grandAnswered = 0;
      let grandNotAns = 0;
      let grandMarkedOnly = 0;
      let grandNotVis = 0;

      state.sections.forEach(function (sec) {
        let total = sec.questions.length;
        let answered = 0;
        let notAns = 0;
        let markedOnly = 0;
        let notVis = 0;

        sec.questions.forEach(function (q) {
          const st = getQuestionState(q.questionId);
          if (st === 'answered' || st === 'answered_marked') answered += 1;
          else if (st === 'marked') markedOnly += 1;
          else if (st === 'not_answered') notAns += 1;
          else notVis += 1;
        });

        grandTotal += total;
        grandAnswered += answered;
        grandNotAns += notAns;
        grandMarkedOnly += markedOnly;
        grandNotVis += notVis;

        tbody.appendChild(U.el('tr', null, [
          U.el('td', null, [U.el('strong', { text: sec.name })]),
          U.el('td', { text: String(total) }),
          U.el('td', { className: 'text-green', text: String(answered) }),
          U.el('td', { className: 'text-red', text: String(notAns) }),
          U.el('td', { text: String(markedOnly) }),
          U.el('td', { text: String(notVis) })
        ]));
      });

      tbody.appendChild(U.el('tr', null, [
        U.el('td', null, [U.el('strong', { text: 'Total' })]),
        U.el('td', null, [U.el('strong', { text: String(grandTotal) })]),
        U.el('td', { className: 'text-green' }, [U.el('strong', { text: String(grandAnswered) })]),
        U.el('td', { className: 'text-red' }, [U.el('strong', { text: String(grandNotAns) })]),
        U.el('td', null, [U.el('strong', { text: String(grandMarkedOnly) })]),
        U.el('td', null, [U.el('strong', { text: String(grandNotVis) })])
      ]));
    }

    const modal = U.byId('modal-submit-confirm');
    if (modal) modal.classList.remove('hidden');
  }

  function closeSubmitConfirmModal() {
    const modal = U.byId('modal-submit-confirm');
    if (modal) modal.classList.add('hidden');
  }

  function openSubmitRetryModal(errorMessage) {
    const msgEl = U.byId('modal-retry-msg');
    if (msgEl) {
      msgEl.textContent = (errorMessage ? (errorMessage + ' ') : '') +
        'All your answers are safely held on this screen. Check your internet connection and tap Retry Now.';
    }
    const modal = U.byId('modal-submit-retry');
    if (modal) modal.classList.remove('hidden');
  }

  function closeSubmitRetryModal() {
    const modal = U.byId('modal-submit-retry');
    if (modal) modal.classList.add('hidden');
  }

  async function executeFinalSubmission(isAutoSubmit) {
    if (state.submitting) return;
    if (!state.isRevisionMode && !state.sessionId) return;

    state.submitting = true;
    closeSubmitConfirmModal();
    closeSubmitRetryModal();
    closeLiveTakersModal();
    stopAllTimers();

    if (state.isRevisionMode) {
      U.showLoader('Evaluating attempted revision questions & updating chapter stages...');
      try {
        const elapsedSec = Math.max(1, Math.round((Date.now() - state.revisionStartedAtMs) / 1000));
        const res = await API.evaluateRevisionSession(
          state.profileId,
          state.revisionChapterId,
          state.revisionStage,
          Object.assign({}, state.answers),
          elapsedSec
        );
        U.hideLoader();

        if (!res.scorecard) {
          throw new Error('Server did not return an evaluation scorecard. Tap Retry.');
        }

        const chapId = state.revisionChapterId;
        cleanupExamSession();

        U.toast('Revision evaluated! Question stages and mastery updated.', 'success', 4000);
        openPostExamScorecard(res.scorecard, chapId, true);
      } catch (err) {
        U.hideLoader();
        state.submitting = false;
        openSubmitRetryModal((err && err.message) || 'Could not reach the server.');
      }
      return;
    }

    // Standard Timed Exam Submission
    U.showLoader(
      isAutoSubmit
        ? 'Time ended — submitting & grading your official scorecard...'
        : 'Submitting answers & updating your NEET 2027 chapter mastery...'
    );

    try {
      const res = await API.submitSession(
        state.sessionId,
        Object.assign({}, state.answers),
        Object.assign({}, state.states)
      );
      U.hideLoader();

      if (!res.scorecard) {
        throw new Error('Server did not return a scorecard. Please tap Retry.');
      }

      const returnToProfile = state.returnToProfile;
      const chapId = (res.scorecard && res.scorecard.chapterId) || (state.test && state.test.chapterId) || '';
      cleanupExamSession();

      U.toast('Test submitted successfully! Your official scorecard is ready.', 'success', 4000);
      openPostExamScorecard(res.scorecard, chapId, returnToProfile);
    } catch (err) {
      U.hideLoader();
      state.submitting = false;
      openSubmitRetryModal((err && err.message) || 'Could not reach the server.');
    }
  }

  function openPostExamScorecard(scorecard, expandChapterId, preferProfileBack) {
    const chapId = expandChapterId || (scorecard && scorecard.chapterId) || '';
    const hasProfile = Boolean(global.PortalProfile && scorecard && scorecard.profileId);

    const openProfileFn = hasProfile
      ? function () {
          global.PortalProfile.open({
            refresh: true,
            tab: 'chapters',
            expandChapterId: chapId
          });
        }
      : null;

    U.renderScorecardView(scorecard, {
      backLabel: preferProfileBack && openProfileFn ? 'Back to Chapter in Profile' : 'Back to Schedule',
      onBack: function () {
        if (preferProfileBack && openProfileFn) {
          openProfileFn();
        } else if (global.PortalHome) {
          global.PortalHome.openHome({ refresh: true });
        }
      },
      onOpenProfile: (!preferProfileBack && openProfileFn) ? openProfileFn : null
    });
  }

  // --------------------------------------------------------------------------
  // 11. EVENT BINDINGS
  // --------------------------------------------------------------------------
  function init() {
    if (state.initialized) return;
    state.initialized = true;

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Question Action Bar
    const btnPrev = U.byId('btn-q-prev');
    const btnClear = U.byId('btn-q-clear');
    const btnMarkNext = U.byId('btn-q-mark-next');
    const btnSaveMark = U.byId('btn-q-save-mark');
    const btnSaveNext = U.byId('btn-q-save-next');

    if (btnPrev) btnPrev.addEventListener('click', handlePreviousQuestion);
    if (btnClear) btnClear.addEventListener('click', handleClearResponse);
    if (btnMarkNext) btnMarkNext.addEventListener('click', handleMarkForReview);
    if (btnSaveMark) btnSaveMark.addEventListener('click', handleSaveAndMark);
    if (btnSaveNext) btnSaveNext.addEventListener('click', handleSaveAndNext);

    // Submit / Evaluate Triggers
    const btnSubmitTop = U.byId('btn-exam-submit-open');
    const btnSubmitSide = U.byId('btn-exam-submit-sidebar');
    if (btnSubmitTop) btnSubmitTop.addEventListener('click', openSubmitConfirmModal);
    if (btnSubmitSide) btnSubmitSide.addEventListener('click', openSubmitConfirmModal);

    // Live Accountability Modal Controls (Non-Exiting)
    const btnLiveOpen = U.byId('btn-exam-live-takers');
    const btnLiveClose = U.byId('btn-live-takers-close');
    const btnLiveRefresh = U.byId('btn-live-takers-refresh');
    const liveBackdrop = U.byId('modal-live-backdrop');
    if (btnLiveOpen) btnLiveOpen.addEventListener('click', openLiveTakersModal);
    if (btnLiveClose) btnLiveClose.addEventListener('click', closeLiveTakersModal);
    if (liveBackdrop) liveBackdrop.addEventListener('click', closeLiveTakersModal);
    if (btnLiveRefresh) {
      btnLiveRefresh.addEventListener('click', function () {
        fetchLiveTakers(true);
      });
    }

    // Submit Confirmation Modal
    const btnCancelSubmit = U.byId('btn-modal-submit-cancel');
    const btnConfirmSubmit = U.byId('btn-modal-submit-confirm');
    if (btnCancelSubmit) btnCancelSubmit.addEventListener('click', closeSubmitConfirmModal);
    if (btnConfirmSubmit) {
      btnConfirmSubmit.addEventListener('click', function () {
        executeFinalSubmission(false);
      });
    }

    // Weak-Signal Retry Modal
    const btnRetrySubmit = U.byId('btn-modal-retry-submit');
    if (btnRetrySubmit) {
      btnRetrySubmit.addEventListener('click', function () {
        executeFinalSubmission(state.autoSubmitTriggered);
      });
    }

    // Mobile Quick-Grid Bottom Drawer
    const btnMobileGridOpen = U.byId('btn-mobile-grid-toggle');
    const btnMobileGridClose = U.byId('btn-mobile-grid-close');
    const mobileBackdrop = U.byId('mobile-drawer-backdrop');
    if (btnMobileGridOpen) btnMobileGridOpen.addEventListener('click', openMobileDrawer);
    if (btnMobileGridClose) btnMobileGridClose.addEventListener('click', closeMobileDrawer);
    if (mobileBackdrop) mobileBackdrop.addEventListener('click', closeMobileDrawer);

    // Escape closes modals/drawers cleanly without leaving the exam
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || !state.active) return;
      closeMobileDrawer();
      closeSubmitConfirmModal();
      closeLiveTakersModal();
    });
  }

  // --------------------------------------------------------------------------
  // 12. EXPORT PUBLIC NAMESPACE
  // --------------------------------------------------------------------------
  global.PortalCBT = Object.freeze({
    init: init,
    startFromSession: startFromSession,
    startFromRevisionSession: startFromRevisionSession,
    isActive: function () { return state.active; }
  });
})(window);