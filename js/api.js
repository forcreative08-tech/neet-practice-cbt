/**
 * ============================================================================
 * NEET CBT PRACTICE PORTAL v2 — SEALED API CLIENT (Part 5 of 8)
 * ============================================================================
 * - Communicates EXCLUSIVELY with your Google Apps Script Web App (/exec) URL
 * - CORS-preflight-free text/plain POST payloads (works cleanly on PC & Mobile)
 * - Zero cookies (credentials: 'omit'), zero Referer leakage, zero cache
 * - Synchronizes authoritative Server IST Clock on every single response
 * - 1-to-1 typed methods matching every endpoint in backend/Code.gs (v2.1)
 * ============================================================================
 */

'use strict';

(function (global) {
  function getValidatedApiUrl() {
    const url = String((global.PORTAL_CONFIG && global.PORTAL_CONFIG.API_URL) || '').trim();
    if (!url || url === 'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE') {
      const err = new Error('Backend URL is not configured yet. Paste your Google Apps Script Web App URL into js/config.js.');
      err.code = 'CONFIG_MISSING';
      throw err;
    }

    // Strict Sealed-Package Guard: permit ONLY official Google Apps Script HTTPS Web App URLs
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) {
      const err = new Error('Invalid API_URL in js/config.js. It must start with https://script.google.com/macros/s/ and end with /exec.');
      err.code = 'CONFIG_INVALID';
      throw err;
    }

    return url;
  }

  function isConfigured() {
    try {
      getValidatedApiUrl();
      return true;
    } catch (e) {
      return false;
    }
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  async function postAction(action, payload, options) {
    const apiUrl = getValidatedApiUrl();
    const opts = options || {};
    const timeoutMs = Number(opts.timeoutMs) || (global.PORTAL_CONFIG && global.PORTAL_CONFIG.REQUEST_TIMEOUT_MS) || 25000;
    const retries = Number.isInteger(opts.retries) ? opts.retries : 1;

    const bodyText = JSON.stringify(Object.assign({}, payload || {}, { action: action }));
    let lastError = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timerId = controller
        ? window.setTimeout(function () { controller.abort(); }, timeoutMs)
        : null;

      try {
        const response = await fetch(apiUrl, {
          method: 'POST',
          mode: 'cors',
          redirect: 'follow',
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8'
          },
          body: bodyText,
          signal: controller ? controller.signal : undefined
        });

        if (timerId !== null) window.clearTimeout(timerId);

        if (!response.ok) {
          const httpErr = new Error('Server responded with HTTP ' + response.status + '.');
          httpErr.code = 'HTTP_' + response.status;
          httpErr.isNetworkError = true;
          throw httpErr;
        }

        const rawText = await response.text();
        let data;
        try {
          data = JSON.parse(rawText);
        } catch (parseErr) {
          const badJsonErr = new Error(
            'Backend returned non-JSON content. Verify your Apps Script Web App is deployed with "Who has access: Anyone".'
          );
          badJsonErr.code = 'NON_JSON_RESPONSE';
          throw badJsonErr;
        }

        if (data && data.serverNowMs && global.PortalUtils) {
          global.PortalUtils.syncServerClock(data.serverNowMs);
        }

        if (!data || data.ok !== true) {
          const appErr = new Error((data && data.error) || 'Server rejected the request.');
          appErr.code = (data && data.code) || 'SERVER_REJECTED';
          appErr.isAppError = true;
          throw appErr;
        }

        return data;
      } catch (err) {
        if (timerId !== null) window.clearTimeout(timerId);

        if (err && (err.isAppError || err.code === 'NON_JSON_RESPONSE' || err.code === 'CONFIG_MISSING' || err.code === 'CONFIG_INVALID')) {
          throw err;
        }

        if (err && err.name === 'AbortError') {
          lastError = new Error('Request timed out. Please check your internet connection.');
          lastError.code = 'TIMEOUT';
          lastError.isNetworkError = true;
        } else {
          lastError = err instanceof Error ? err : new Error('Network error while contacting exam server.');
          lastError.isNetworkError = true;
        }

        if (attempt < retries) {
          await sleep(700 * (attempt + 1));
          continue;
        }
        throw lastError;
      }
    }

    throw lastError || new Error('Request failed.');
  }

  // --------------------------------------------------------------------------
  // TYPED v2 API METHODS (1-TO-1 MATCH WITH backend/Code.gs v2.1)
  // --------------------------------------------------------------------------
  global.PortalAPI = Object.freeze({
    isConfigured: isConfigured,

    // ----- Public Catalog & Health -----
    ping: function () {
      return postAction('ping', {}, { retries: 1 });
    },

    getPublicCatalog: function () {
      return postAction('getPublicCatalog', {}, { retries: 1 });
    },

    // ----- Name-Only Profiles, Mastery & Friends Leaderboard -----
    profileEnter: function (name, age, targetExam) {
      return postAction('profileEnter', {
        name: name,
        age: age || '',
        targetExam: targetExam || ''
      }, { retries: 0 });
    },

    profileUpdateMeta: function (profileId, age, targetExam) {
      return postAction('profileUpdateMeta', {
        profileId: profileId,
        age: age || '',
        targetExam: targetExam || ''
      }, { retries: 0 });
    },

    profileGet: function (params) {
      const p = params || {};
      return postAction('profileGet', {
        profileId: p.profileId || '',
        name: p.name || ''
      }, { retries: 1 });
    },

    profileSearchNames: function (query, excludeProfileId) {
      return postAction('profileSearchNames', {
        query: query || '',
        excludeProfileId: excludeProfileId || ''
      }, { retries: 0, timeoutMs: 12000 });
    },

    profileAddFriend: function (profileId, friendName, friendProfileId) {
      return postAction('profileAddFriend', {
        profileId: profileId,
        friendName: friendName || '',
        friendProfileId: friendProfileId || ''
      }, { retries: 0 });
    },

    profileRemoveFriend: function (profileId, friendProfileId) {
      return postAction('profileRemoveFriend', {
        profileId: profileId,
        friendProfileId: friendProfileId
      }, { retries: 0 });
    },

    getSubmissionScorecard: function (submissionId) {
      return postAction('getSubmissionScorecard', {
        submissionId: submissionId
      }, { retries: 1 });
    },

    // ----- 3-Stage Chapter Revision Engine (Wrong / Weak / Last -> Correct) -----
    startRevisionSession: function (profileId, chapterId, stage) {
      return postAction('startRevisionSession', {
        profileId: profileId,
        chapterId: chapterId,
        stage: stage
      }, { retries: 0 });
    },

    evaluateRevisionSession: function (profileId, chapterId, stage, answers, timeTakenSeconds) {
      return postAction('evaluateRevisionSession', {
        profileId: profileId,
        chapterId: chapterId,
        stage: stage,
        answers: answers,
        timeTakenSeconds: timeTakenSeconds || 0
      }, { retries: 1, timeoutMs: 30000 });
    },

    // ----- CBT Exam, Seamless Refresh & Live Accountability -----
    startSession: function (sourceType, sourceId, name, age, exam) {
      return postAction('startSession', {
        sourceType: sourceType || 'scheduled',
        sourceId: sourceId,
        name: name,
        age: Number(age),
        exam: exam
      }, { retries: 0 });
    },

    resumeSession: function (sessionId) {
      return postAction('resumeSession', {
        sessionId: sessionId
      }, { retries: 1 });
    },

    syncSession: function (sessionId, answers, states, lastSectionIndex, lastQuestionIndex) {
      return postAction('syncSession', {
        sessionId: sessionId,
        answers: answers,
        states: states,
        lastSectionIndex: lastSectionIndex,
        lastQuestionIndex: lastQuestionIndex
      }, { retries: 1, timeoutMs: 18000 });
    },

    getLiveTakers: function (sessionId, sourceType, sourceId) {
      return postAction('getLiveTakers', {
        sessionId: sessionId || '',
        sourceType: sourceType || '',
        sourceId: sourceId || ''
      }, { retries: 0, timeoutMs: 12000 });
    },

    submitSession: function (sessionId, answers, states) {
      return postAction('submitSession', {
        sessionId: sessionId,
        answers: answers,
        states: states
      }, { retries: 1, timeoutMs: 30000 });
    },

    // ----- Admin Auth -----
    adminLogin: function (password) {
      return postAction('adminLogin', { password: password }, { retries: 0 });
    },

    adminLogout: function (adminToken) {
      return postAction('adminLogout', { adminToken: adminToken }, { retries: 0 });
    },

    adminVerify: function (adminToken) {
      return postAction('adminVerify', { adminToken: adminToken }, { retries: 0 });
    },

    // ----- Admin Protected Actions -----
    adminGetDashboard: function (adminToken) {
      return postAction('adminGetDashboard', { adminToken: adminToken }, { retries: 1 });
    },

    adminGetBankQuestions: function (adminToken, chapterId, topicFilter) {
      return postAction('adminGetBankQuestions', {
        adminToken: adminToken,
        chapterId: chapterId,
        topicFilter: topicFilter || ''
      }, { retries: 1 });
    },

    adminAddBankQuestions: function (adminToken, chapterId, questions) {
      return postAction('adminAddBankQuestions', {
        adminToken: adminToken,
        chapterId: chapterId,
        questions: questions
      }, { retries: 0, timeoutMs: 50000 });
    },

    adminUpdateBankQuestion: function (adminToken, chapterId, qNum, question) {
      return postAction('adminUpdateBankQuestion', {
        adminToken: adminToken,
        chapterId: chapterId,
        qNum: qNum,
        question: question
      }, { retries: 0, timeoutMs: 30000 });
    },

    adminSaveChapterSets: function (adminToken, setsPayload) {
      return postAction('adminSaveChapterSets', Object.assign({
        adminToken: adminToken
      }, setsPayload || {}), { retries: 0, timeoutMs: 30000 });
    },

    adminCreateRandomTest: function (adminToken, testObj) {
      return postAction('adminCreateRandomTest', {
        adminToken: adminToken,
        test: testObj
      }, { retries: 0, timeoutMs: 30000 });
    },

    adminDeleteRandomTest: function (adminToken, testId) {
      return postAction('adminDeleteRandomTest', {
        adminToken: adminToken,
        testId: testId
      }, { retries: 0 });
    },

    adminGetSubmissions: function (adminToken, filters) {
      const f = filters || {};
      return postAction('adminGetSubmissions', {
        adminToken: adminToken,
        chapterId: f.chapterId || '',
        sourceId: f.sourceId || '',
        profileId: f.profileId || ''
      }, { retries: 1 });
    },

    adminGetSubmissionDetail: function (adminToken, submissionId) {
      return postAction('adminGetSubmissionDetail', {
        adminToken: adminToken,
        submissionId: submissionId
      }, { retries: 1 });
    },

    adminFinalizeExpiredSessions: function (adminToken) {
      return postAction('adminFinalizeExpiredSessions', {
        adminToken: adminToken
      }, { retries: 0, timeoutMs: 45000 });
    }
  });
})(window);